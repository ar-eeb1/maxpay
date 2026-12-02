import mongoose from "mongoose";
import Bill from "@/models/Bill";
import Customer from "@/models/Customer";
import { authOptions } from "@/lib/authOptions";
import {
  BillingError,
  billingErrorResponse,
  getBillBalance,
  getCreditField,
  roundMoney,
  serializeBill,
} from "@/lib/billing";
import { USER_ROLES } from "@/lib/userRoles";
import withMongoTransaction from "@/lib/withMongoTransaction";
import { getServerSession } from "next-auth";

export async function DELETE(_request, { params }) {
  const { customerId, billId } = await params;
  if (!mongoose.isValidObjectId(customerId) || !mongoose.isValidObjectId(billId)) {
    return Response.json({ error: "Invalid user or bill ID." }, { status: 400 });
  }

  try {
    const session = await getServerSession(authOptions);
    if (!session?.user) {
      return Response.json({ error: "Authentication required." }, { status: 401 });
    }
    if (session.user.role !== USER_ROLES.ADMIN) {
      return Response.json(
        { error: "Only an Admin can remove unpaid bills." },
        { status: 403 },
      );
    }

    const result = await withMongoTransaction(async (mongoSession) => {
      const bill = await Bill.findOne({
        _id: billId,
        customer: customerId,
        deletedAt: null,
      }).session(mongoSession);
      if (!bill) {
        throw new BillingError(404, "BILL_NOT_FOUND", "Unpaid bill not found.");
      }
      if (getBillBalance(bill) <= 0) {
        throw new BillingError(
          409,
          "BILL_NOT_UNPAID",
          "Only an unpaid bill can be removed from this list.",
        );
      }

      const customer = await Customer.findOne({
        _id: customerId,
        deletedAt: null,
      }).session(mongoSession);
      if (!customer) {
        throw new BillingError(404, "USER_NOT_FOUND", "User not found.");
      }

      const returnedCredit = roundMoney(
        Number(bill.amountReceived || 0) + Number(bill.creditApplied || 0),
      );
      if (returnedCredit > 0) {
        const creditField = getCreditField(bill.serviceType);
        const creditUpdate = await Customer.updateOne(
          { _id: customer._id, deletedAt: null },
          { $inc: { [creditField]: returnedCredit } },
          { session: mongoSession },
        );
        if (creditUpdate.matchedCount !== 1) {
          throw new BillingError(404, "USER_NOT_FOUND", "User not found.");
        }
      }

      bill.deletedAt = new Date();
      await bill.save({ session: mongoSession });

      return {
        bill: serializeBill(bill),
        returnedCredit,
      };
    });

    return Response.json({ data: result });
  } catch (error) {
    return billingErrorResponse(error, "Unable to soft-delete unpaid bill:");
  }
}

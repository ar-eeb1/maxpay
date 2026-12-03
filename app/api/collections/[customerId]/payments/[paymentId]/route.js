import mongoose from "mongoose";
import Bill from "@/models/Bill";
import Customer from "@/models/Customer";
import Payment from "@/models/Payment";
import { authOptions } from "@/lib/authOptions";
import {
  BillingError,
  billingErrorResponse,
  getCreditField,
  getBillBalance,
  roundMoney,
  serializeBill,
} from "@/lib/billing";
import { USER_ROLES } from "@/lib/userRoles";
import withMongoTransaction from "@/lib/withMongoTransaction";
import { getServerSession } from "next-auth";

export async function DELETE(_request, { params }) {
  const { customerId, paymentId } = await params;
  if (
    !mongoose.isValidObjectId(customerId) ||
    !mongoose.isValidObjectId(paymentId)
  ) {
    return Response.json({ error: "Invalid user or payment ID." }, { status: 400 });
  }

  try {
    const session = await getServerSession(authOptions);
    if (!session?.user) {
      return Response.json({ error: "Authentication required." }, { status: 401 });
    }
    if (session.user.role !== USER_ROLES.ADMIN) {
      return Response.json(
        { error: "Only an Admin can mark a payment as unpaid." },
        { status: 403 },
      );
    }

    const result = await withMongoTransaction(async (mongoSession) => {
      const payment = await Payment.findOne({
        _id: paymentId,
        customer: customerId,
      }).session(mongoSession);
      if (!payment) {
        throw new BillingError(404, "PAYMENT_NOT_FOUND", "Payment not found.");
      }
      if (payment.voidedAt) {
        throw new BillingError(
          409,
          "PAYMENT_ALREADY_VOIDED",
          "This payment has already been marked unpaid.",
        );
      }

      const bill = await Bill.findOne({
        _id: payment.bill,
        customer: customerId,
      }).session(mongoSession);
      if (!bill) {
        throw new BillingError(409, "BILL_NOT_FOUND", "The bill no longer exists.");
      }
      if (bill.deletedAt) {
        throw new BillingError(
          409,
          "BILL_ALREADY_DELETED",
          "This bill was deleted and its amounts were already returned as customer credit.",
        );
      }

      const customer = await Customer.findOne({
        _id: customerId,
        deletedAt: null,
      }).session(mongoSession);
      if (!customer) {
        throw new BillingError(404, "USER_NOT_FOUND", "User not found.");
      }

      const amountApplied = roundMoney(Number(payment.amountApplied) || 0);
      const creditAdded = roundMoney(Number(payment.creditAdded) || 0);
      const allocations =
        payment.allocations?.length > 0
          ? payment.allocations.map((allocation) => ({
              billId: allocation.bill,
              amountApplied: roundMoney(Number(allocation.amountApplied) || 0),
            }))
          : [{ billId: bill._id, amountApplied }];

      const allocatedBills = [];
      for (const allocation of allocations) {
        const allocatedBill = await Bill.findOne({
          _id: allocation.billId,
          customer: customerId,
        }).session(mongoSession);
        if (!allocatedBill) {
          throw new BillingError(
            409,
            "BILL_NOT_FOUND",
            "An allocated bill no longer exists.",
          );
        }
        if (allocatedBill.deletedAt) {
          throw new BillingError(
            409,
            "BILL_ALREADY_DELETED",
            "An allocated bill was deleted and its amounts were already returned as customer credit.",
          );
        }
        if (
          Number(allocatedBill.amountReceived || 0) + 0.005 <
          allocation.amountApplied
        ) {
          throw new BillingError(
            409,
            "BILL_BALANCE_CHANGED",
            "A bill balance changed and this payment cannot be safely reversed.",
          );
        }
        allocatedBill.amountReceived = roundMoney(
          Number(allocatedBill.amountReceived || 0) -
            allocation.amountApplied,
        );
        await allocatedBill.save({ session: mongoSession });
        allocatedBills.push(allocatedBill);
      }

      const creditField = getCreditField(payment.serviceType);
      const availableCredit = roundMoney(
        Number(customer[creditField]) || 0,
      );
      if (availableCredit < creditAdded) {
        throw new BillingError(
          409,
          "PAYMENT_CREDIT_SPENT",
          "Some credit from this payment has already been used. Restore that credit before marking the payment unpaid.",
        );
      }

      if (creditAdded > 0) {
        customer[creditField] = roundMoney(availableCredit - creditAdded);
        await customer.save({ session: mongoSession });
      }

      payment.voidedAt = new Date();
      payment.voidedByName = session.user.name || "Admin";
      await payment.save({ session: mongoSession });

      const balance =
        payment.allocateAcrossBills
          ? roundMoney(
              (
                await Bill.find({
                  customer: customerId,
                  deletedAt: null,
                })
                  .session(mongoSession)
                  .select("netAmount amountReceived creditApplied")
              ).reduce(
                (total, currentBill) => total + getBillBalance(currentBill),
                0,
              ),
            )
          : getBillBalance(allocatedBills[0] ?? bill);
      return {
        payment: payment.toObject(),
        bill: serializeBill(allocatedBills[0] ?? bill),
        balance,
      };
    });

    return Response.json({ data: result });
  } catch (error) {
    return billingErrorResponse(error, "Unable to mark payment as unpaid:");
  }
}

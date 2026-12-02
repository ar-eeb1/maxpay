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
      if (
        Number(bill.amountReceived || 0) + 0.005 <
        amountApplied
      ) {
        throw new BillingError(
          409,
          "BILL_BALANCE_CHANGED",
          "The bill balance changed and this payment cannot be safely reversed.",
        );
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

      bill.amountReceived = roundMoney(
        Number(bill.amountReceived || 0) - amountApplied,
      );
      if (creditAdded > 0) {
        customer[creditField] = roundMoney(availableCredit - creditAdded);
        await customer.save({ session: mongoSession });
      }

      payment.voidedAt = new Date();
      payment.voidedByName = session.user.name || "Admin";
      await bill.save({ session: mongoSession });
      await payment.save({ session: mongoSession });

      return {
        payment: payment.toObject(),
        bill: serializeBill(bill),
        balance: getBillBalance(bill),
      };
    });

    return Response.json({ data: result });
  } catch (error) {
    return billingErrorResponse(error, "Unable to mark payment as unpaid:");
  }
}

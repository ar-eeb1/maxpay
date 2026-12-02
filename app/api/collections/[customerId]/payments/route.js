import mongoose from "mongoose";
import Bill from "@/models/Bill";
import Customer from "@/models/Customer";
import Payment from "@/models/Payment";
import RecoveryOfficer from "@/models/RecoveryOfficer";
import TransactionType from "@/models/TransactionType";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/authOptions";
import { getCollectionAccess } from "@/lib/collectionAccess";
import { USER_ROLES } from "@/lib/userRoles";
import {
  BillingError,
  billingErrorResponse,
  getBillBalance,
  roundMoney,
} from "@/lib/billing";
import withMongoTransaction from "@/lib/withMongoTransaction";

export async function POST(request, { params }) {
  const { customerId } = await params;
  if (!mongoose.isValidObjectId(customerId)) {
    return Response.json({ error: "Invalid user ID." }, { status: 400 });
  }

  let input;
  try {
    input = await request.json();
  } catch {
    return Response.json({ error: "Request body must be valid JSON." }, { status: 400 });
  }

  const billId = input?.billId;
  const transactionTypeId = input?.transactionTypeId;
  const receiptId = String(input?.receiptId ?? "").trim();
  const receivedDate = String(input?.receivedDate ?? "");
  const amount = Number(input?.amountReceived);
  const remarks =
    typeof input?.remarks === "string" ? input.remarks.trim().slice(0, 500) : "";

  if (!mongoose.isValidObjectId(billId)) {
    return Response.json({ error: "Select a valid bill." }, { status: 400 });
  }
  if (!mongoose.isValidObjectId(transactionTypeId)) {
    return Response.json({ error: "Select a cash type." }, { status: 400 });
  }
  if (!/^\d{1,32}$/.test(receiptId)) {
    return Response.json(
      { error: "Receipt ID must contain only digits (up to 32 digits)." },
      { status: 400 },
    );
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(receivedDate)) {
    return Response.json(
      { error: "Select a valid receiving date." },
      { status: 400 },
    );
  }
  const receivedAt = new Date(`${receivedDate}T00:00:00.000Z`);
  if (
    Number.isNaN(receivedAt.getTime()) ||
    receivedAt.toISOString().slice(0, 10) !== receivedDate
  ) {
    return Response.json(
      { error: "Select a valid receiving date." },
      { status: 400 },
    );
  }
  if (!Number.isFinite(amount) || amount <= 0) {
    return Response.json(
      { error: "Received amount must be greater than zero." },
      { status: 400 },
    );
  }
  const roundedAmount = roundMoney(amount);
  if (roundedAmount <= 0) {
    return Response.json(
      { error: "Received amount must be at least one cent." },
      { status: 400 },
    );
  }

  try {
    const authSession = await getServerSession(authOptions);
    if (!authSession?.user) {
      return Response.json({ error: "Authentication required." }, { status: 401 });
    }
    if (
      ![USER_ROLES.ADMIN, USER_ROLES.RECOVERY_OFFICER].includes(
        authSession.user.role,
      )
    ) {
      return Response.json({ error: "You cannot record payments." }, { status: 403 });
    }

    const payment = await withMongoTransaction(async (session) => {
      const customer = await Customer.findOne({
        _id: customerId,
        deletedAt: null,
      })
        .session(session)
        .select("_id name userNumber internetId cell1 sublocality");
      if (!customer) {
        throw new BillingError(404, "USER_NOT_FOUND", "User not found.");
      }
      const access = await getCollectionAccess(authSession, customer, session);
      if (!access.allowed) {
        throw new BillingError(
          access.status,
          "COLLECTION_ACCESS_DENIED",
          access.error,
        );
      }

      const bill = await Bill.findOne({
        _id: billId,
        customer: customerId,
        deletedAt: null,
      }).session(session);
      if (!bill) {
        throw new BillingError(404, "BILL_NOT_FOUND", "Bill not found.");
      }

      const transactionType = await TransactionType.findOne({
        _id: transactionTypeId,
        status: "ACTIVATED",
      })
        .session(session)
        .select("_id name title transactionType");
      if (!transactionType) {
        throw new BillingError(
          400,
          "TRANSACTION_TYPE_NOT_ACTIVE",
          "Select an active transaction type.",
        );
      }

      const balance = getBillBalance(bill);
      if (balance <= 0) {
        throw new BillingError(
          409,
          "BILL_ALREADY_PAID",
          "This bill has no remaining balance.",
        );
      }

      const amountReceived = roundedAmount;
      const amountApplied = Math.min(balance, amountReceived);
      const creditAdded = roundMoney(amountReceived - amountApplied);
      bill.amountReceived = roundMoney(bill.amountReceived + amountApplied);
      await bill.save({ session });

      if (creditAdded > 0) {
        const creditField =
          bill.serviceType === "INTERNET"
            ? "internetCreditBalance"
            : "cableCreditBalance";
        const creditResult = await Customer.updateOne(
          { _id: customerId },
          { $inc: { [creditField]: creditAdded } },
          { session },
        );
        if (creditResult.matchedCount !== 1) {
          throw new BillingError(404, "USER_NOT_FOUND", "User not found.");
        }
      }

      const [record] = await Payment.create(
        [
          {
            receiptId,
            bill: bill._id,
            customer: bill.customer,
            serviceType: bill.serviceType,
            paymentType: bill.paymentType,
            transactionType: transactionType._id,
            transactionTypeName: transactionType.name,
            transactionTypeTitle: transactionType.title,
            transactionChannel: transactionType.transactionType,
            amountReceived,
            amountApplied,
            creditAdded,
            receivedBy: access.officer?._id,
            receivedByRole: access.officer
              ? USER_ROLES.RECOVERY_OFFICER
              : USER_ROLES.ADMIN,
            receivedByName: access.officer?.name ?? authSession.user.name ?? "Admin",
            receivedByOperatorId: access.officer?.operatorId ?? null,
            receivedByCell: access.officer?.cell ?? "",
            receivedAt,
            remarks,
          },
        ],
        { session },
      );

      return record.toObject();
    });

    return Response.json({ data: payment }, { status: 201 });
  } catch (error) {
    if (error?.code === 11000 && error.keyPattern?.receiptId) {
      return Response.json(
        { error: "This receipt ID already exists. Enter a different ID." },
        { status: 409 },
      );
    }
    return billingErrorResponse(error, "Unable to record user payment:");
  }
}

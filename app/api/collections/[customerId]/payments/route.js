import mongoose from "mongoose";
import Bill from "@/models/Bill";
import Customer from "@/models/Customer";
import OfflinePaymentReview from "@/models/OfflinePaymentReview";
import Payment from "@/models/Payment";
import RecoveryOfficer from "@/models/RecoveryOfficer";
import TransactionType from "@/models/TransactionType";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/authOptions";
import { getCollectionAccess } from "@/lib/collectionAccess";
import { USER_ROLES } from "@/lib/userRoles";
import { isValidReceiptId } from "@/lib/receiptId";
import {
  BillingError,
  billingErrorResponse,
  getBillBalance,
  roundMoney,
} from "@/lib/billing";
import withMongoTransaction from "@/lib/withMongoTransaction";
import {
  allocateAmountAcrossBills,
  getBillOutstandingBalance,
  sortBillsOldestFirst,
} from "@/lib/paymentAllocation";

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
  const clientPaymentId =
    typeof input?.clientPaymentId === "string" ? input.clientPaymentId : "";
  const isOfflinePayment = input?.offlinePayment === true;
  const allocateAcrossBills = input?.allocateAcrossBills === true;
  const receiptId = String(input?.receiptId ?? "").trim();
  const receivedAtInput = String(input?.receivedAt ?? "");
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
  if (
    isOfflinePayment &&
    (!/^[\da-f-]{36}$/i.test(clientPaymentId) ||
      (allocateAcrossBills
        ? !Number.isFinite(Number(input?.expectedOutstanding)) ||
          Number(input.expectedOutstanding) < 0
        : !Number.isFinite(Number(input?.expectedBalance)) ||
          Number(input.expectedBalance) < 0))
  ) {
    return Response.json(
      { error: "Offline payment sync details are invalid." },
      { status: 400 },
    );
  }
  if (!isValidReceiptId(receiptId)) {
    return Response.json(
      {
        error:
          "Receipt ID must be 10 letters/numbers or up to 32 numeric digits.",
      },
      { status: 400 },
    );
  }
  let receivedAt;
  if (receivedAtInput) {
    receivedAt = new Date(receivedAtInput);
    if (
      !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(receivedAtInput) ||
      Number.isNaN(receivedAt.getTime()) ||
      receivedAt.toISOString() !== receivedAtInput
    ) {
      return Response.json(
        { error: "Select a valid receiving date and time." },
        { status: 400 },
      );
    }
  } else {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(receivedDate)) {
      return Response.json(
        { error: "Select a valid receiving date and time." },
        { status: 400 },
      );
    }
    receivedAt = new Date(`${receivedDate}T00:00:00.000Z`);
    if (
      Number.isNaN(receivedAt.getTime()) ||
      receivedAt.toISOString().slice(0, 10) !== receivedDate
    ) {
      return Response.json(
        { error: "Select a valid receiving date and time." },
        { status: 400 },
      );
    }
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

    const result = await withMongoTransaction(async (session) => {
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

      if (isOfflinePayment) {
        const [existingPayment, existingReview] = await Promise.all([
          Payment.findOne({ clientPaymentId }).session(session),
          OfflinePaymentReview.findOne({ clientPaymentId }).session(session),
        ]);
        if (existingPayment) {
          return { status: "SYNCED", payment: existingPayment.toObject() };
        }
        if (existingReview) {
          return {
            status: "REVIEW_REQUIRED",
            reviewId: String(existingReview._id),
            receiptId: existingReview.receiptId,
            reviewReason: existingReview.reviewReason,
          };
        }
      }

      const bill = await Bill.findOne({
        _id: billId,
        customer: customerId,
      }).session(session);
      if (!bill) {
        throw new BillingError(404, "BILL_NOT_FOUND", "Bill not found.");
      }

      const transactionType = await TransactionType.findById(transactionTypeId)
        .session(session)
        .select("_id name title transactionType status");
      if (!transactionType && !isOfflinePayment) {
        throw new BillingError(
          400,
          "TRANSACTION_TYPE_NOT_ACTIVE",
          "Select an active transaction type.",
        );
      }

      const targetBills = allocateAcrossBills
        ? sortBillsOldestFirst(
            await Bill.find({
              customer: customerId,
              deletedAt: null,
            }).session(session),
          )
        : [bill];
      const totalOutstanding = roundMoney(
        targetBills.reduce(
          (total, targetBill) => total + getBillBalance(targetBill),
          0,
        ),
      );
      const currentBalance = allocateAcrossBills
        ? totalOutstanding
        : getBillBalance(bill);
      const expectedBalance = Number(
        allocateAcrossBills
          ? input?.expectedOutstanding
          : input?.expectedBalance,
      );
      const hasBalanceConflict =
        isOfflinePayment &&
        (Boolean(bill.deletedAt) ||
          !transactionType ||
          transactionType.status !== "ACTIVATED" ||
          Math.round(currentBalance * 100) !==
            Math.round(expectedBalance * 100));

      if (hasBalanceConflict) {
        const reason = bill.deletedAt
          ? "The selected bill was deleted after this device downloaded data."
          : !transactionType || transactionType.status !== "ACTIVATED"
            ? "The selected transaction type is no longer active."
            : allocateAcrossBills
              ? `The total outstanding changed from ${expectedBalance.toFixed(2)} to ${currentBalance.toFixed(2)} while this device was offline.`
              : `The bill balance changed from ${expectedBalance.toFixed(2)} to ${currentBalance.toFixed(2)} while this device was offline.`;
        const reviewBill =
          allocateAcrossBills
            ? targetBills.find(
                (targetBill) => getBillBalance(targetBill) > 0,
              ) ?? bill
            : bill;
        const [review] = await OfflinePaymentReview.create(
          [
            {
              allocationMode: allocateAcrossBills,
              clientPaymentId,
              receiptId,
              customer: customer._id,
              bill: reviewBill._id,
              serviceType: reviewBill.serviceType,
              paymentType: reviewBill.paymentType,
              month: reviewBill.month,
              year: reviewBill.year,
              netAmount: reviewBill.netAmount,
              expectedBalance,
              actualBalance: currentBalance,
              transactionType: transactionTypeId,
              transactionTypeName:
                transactionType?.name ??
                String(input?.transactionTypeName ?? "Offline payment").slice(
                  0,
                  120,
                ),
              transactionTypeTitle:
                transactionType?.title ??
                String(input?.transactionTypeTitle ?? "Offline payment").slice(
                  0,
                  120,
                ),
              transactionChannel:
                transactionType?.transactionType ??
                String(input?.transactionChannel ?? "Unavailable").slice(0, 120),
              amountReceived: roundedAmount,
              receivedAt,
              remarks,
              receivedBy: access.officer?._id,
              receivedByRole: access.officer
                ? USER_ROLES.RECOVERY_OFFICER
                : USER_ROLES.ADMIN,
              receivedByName:
                access.officer?.name ?? authSession.user.name ?? "Admin",
              receivedByOperatorId: access.officer?.operatorId ?? null,
              receivedByCell: access.officer?.cell ?? "",
              createdByUser: authSession.user.id,
              reviewReason: reason,
              status: "OPEN",
            },
          ],
          { session },
        );
        return {
          status: "REVIEW_REQUIRED",
          reviewId: String(review._id),
          receiptId,
          reviewReason: reason,
        };
      }

      if (!isOfflinePayment && transactionType?.status !== "ACTIVATED") {
        throw new BillingError(
          400,
          "TRANSACTION_TYPE_NOT_ACTIVE",
          "Select an active transaction type.",
        );
      }

      if (currentBalance <= 0) {
        throw new BillingError(
          409,
          "BILL_ALREADY_PAID",
          "This user has no remaining balance.",
        );
      }

      const amountReceived = roundedAmount;
      const allocationResult = allocateAmountAcrossBills(
        targetBills,
        amountReceived,
      );
      const allocations = allocationResult.allocations;
      const amountApplied = allocationResult.amountApplied;
      const creditAdded = allocationResult.creditAdded;
      const primaryBill = allocations[0]?.bill ?? bill;

      for (const allocation of allocations) {
        const allocatedBill = targetBills.find(
          (targetBill) => String(targetBill._id) === allocation.billId,
        );
        if (!allocatedBill) continue;
        allocatedBill.amountReceived = roundMoney(
          Number(allocatedBill.amountReceived || 0) +
            allocation.amountApplied,
        );
        await allocatedBill.save({ session });
      }

      const balanceAfter = allocateAcrossBills
        ? roundMoney(
            targetBills.reduce(
              (total, targetBill) => total + getBillBalance(targetBill),
              0,
            ),
          )
        : getBillBalance(primaryBill);

      if (creditAdded > 0) {
        const creditField =
          primaryBill.serviceType === "INTERNET"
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
            clientPaymentId: isOfflinePayment ? clientPaymentId : undefined,
            receiptId,
            bill: primaryBill._id,
            allocateAcrossBills,
            allocations: allocations.map((allocation) => ({
              bill: allocation.bill._id,
              amountApplied: allocation.amountApplied,
            })),
            customer: primaryBill.customer,
            serviceType: primaryBill.serviceType,
            paymentType: primaryBill.paymentType,
            transactionType: transactionType._id,
            transactionTypeName:
              transactionType?.name ??
              String(input?.transactionTypeName ?? "Offline payment").slice(
                0,
                120,
              ),
            transactionTypeTitle:
              transactionType?.title ??
              String(input?.transactionTypeTitle ?? "Offline payment").slice(
                0,
                120,
              ),
            transactionChannel:
              transactionType?.transactionType ??
              String(input?.transactionChannel ?? "Unavailable").slice(0, 120),
            amountReceived,
            amountApplied,
            creditAdded,
            balanceAfter,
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

      return { status: "SYNCED", payment: record.toObject() };
    });

    return Response.json(
      { data: result },
      { status: result.status === "REVIEW_REQUIRED" ? 202 : 201 },
    );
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

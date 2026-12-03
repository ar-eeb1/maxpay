import Bill from "@/models/Bill";
import Customer from "@/models/Customer";
import OfflinePaymentReview from "@/models/OfflinePaymentReview";
import Payment from "@/models/Payment";
import { authOptions } from "@/lib/authOptions";
import { getBillBalance, roundMoney } from "@/lib/billing";
import connectDB from "@/lib/connectDB";
import withMongoTransaction from "@/lib/withMongoTransaction";
import { getServerSession } from "next-auth";
import mongoose from "mongoose";
import { USER_ROLES } from "@/lib/userRoles";
import { isValidReceiptId } from "@/lib/receiptId";
import {
  allocateAmountAcrossBills,
  sortBillsOldestFirst,
} from "@/lib/paymentAllocation";

async function requireAdmin() {
  const session = await getServerSession(authOptions);
  if (!session?.user) {
    return {
      error: Response.json(
        { error: "Authentication required." },
        { status: 401 },
      ),
    };
  }
  if (session.user.role !== USER_ROLES.ADMIN) {
    return {
      error: Response.json(
        { error: "Admin access is required." },
        { status: 403 },
      ),
    };
  }
  return { session };
}

export async function GET() {
  const auth = await requireAdmin();
  if (auth.error) return auth.error;

  try {
    await connectDB();
    const records = await OfflinePaymentReview.find({ status: "OPEN" })
      .populate({
        path: "customer",
        match: { deletedAt: null },
        select: "userNumber internetId name cell1 address",
      })
      .populate(
        "bill",
        "serviceType paymentType month year netAmount amountReceived creditApplied deletedAt",
      )
      .populate("receivedBy", "name operatorId cell")
      .sort({ createdAt: 1 })
      .lean();
    return Response.json({
      data: records.filter((record) => record.customer),
    });
  } catch (error) {
    console.error("Unable to load offline payment reviews:", error);
    return Response.json(
      { error: "Unable to load offline payments for review." },
      { status: 500 },
    );
  }
}

export async function PATCH(request) {
  const auth = await requireAdmin();
  if (auth.error) return auth.error;

  let input;
  try {
    input = await request.json();
  } catch {
    return Response.json(
      { error: "Request body must be valid JSON." },
      { status: 400 },
    );
  }

  const reviewId = input?.reviewId;
  const resolution = input?.resolution;
  const receiptId = String(input?.receiptId ?? "").trim();
  if (
    !mongoose.isValidObjectId(reviewId) ||
    !["APPLIED_TO_BILL", "CREDITED_TO_ACCOUNT"].includes(resolution) ||
    !isValidReceiptId(receiptId)
  ) {
    return Response.json(
      {
        error:
          "Review and resolution are required with a valid receipt ID.",
      },
      { status: 400 },
    );
  }

  try {
    const result = await withMongoTransaction(async (mongoSession) => {
      const review = await OfflinePaymentReview.findOne({
        _id: reviewId,
        status: "OPEN",
      }).session(mongoSession);
      if (!review) {
        return { status: 404, error: "Offline payment review not found." };
      }

      const duplicateReceipt = await Payment.exists({ receiptId }).session(
        mongoSession,
      );
      if (duplicateReceipt) {
        return {
          status: 409,
          error: "This receipt ID is already in use. Enter a different ID.",
        };
      }

      const [customer, reviewBill] = await Promise.all([
        Customer.findOne({
          _id: review.customer,
          deletedAt: null,
        }).session(mongoSession),
        Bill.findOne({
          _id: review.bill,
          customer: review.customer,
        }).session(mongoSession),
      ]);
      if (!customer || (!review.allocationMode && !reviewBill)) {
        return {
          status: 409,
          error:
            "The customer or bill no longer exists. Restore the record before resolving this payment.",
        };
      }

      const outstandingBills = review.allocationMode
        ? sortBillsOldestFirst(
            await Bill.find({
              customer: review.customer,
              deletedAt: null,
            }).session(mongoSession),
          )
        : [reviewBill];
      const currentBalance = review.allocationMode
        ? roundMoney(
            outstandingBills.reduce(
              (total, currentBill) => total + getBillBalance(currentBill),
              0,
            ),
          )
        : reviewBill.deletedAt
          ? 0
          : getBillBalance(reviewBill);
      const allocationResult =
        resolution === "APPLIED_TO_BILL"
          ? allocateAmountAcrossBills(
              outstandingBills,
              review.amountReceived,
            )
          : { allocations: [], amountApplied: 0, creditAdded: 0 };
      const allocations = allocationResult.allocations;
      const amountApplied = allocationResult.amountApplied;
      const primaryBill =
        allocations[0]?.bill ?? reviewBill ?? outstandingBills[0];
      if (!primaryBill) {
        return {
          status: 409,
          error: "No bill is available to record this offline payment.",
        };
      }
      for (const allocation of allocations) {
        const allocatedBill = outstandingBills.find(
          (currentBill) => String(currentBill._id) === allocation.billId,
        );
        if (!allocatedBill) continue;
        allocatedBill.amountReceived = roundMoney(
          Number(allocatedBill.amountReceived || 0) +
            allocation.amountApplied,
        );
        await allocatedBill.save({ session: mongoSession });
      }
      const balanceAfter = review.allocationMode
        ? roundMoney(
            outstandingBills.reduce(
              (total, currentBill) => total + getBillBalance(currentBill),
              0,
            ),
          )
        : roundMoney(Math.max(0, currentBalance - amountApplied));
      const creditAdded = roundMoney(review.amountReceived - amountApplied);

      if (creditAdded > 0) {
        const creditField =
          primaryBill.serviceType === "INTERNET"
            ? "internetCreditBalance"
            : "cableCreditBalance";
        await Customer.updateOne(
          { _id: customer._id },
          { $inc: { [creditField]: creditAdded } },
          { session: mongoSession },
        );
      }

      const [payment] = await Payment.create(
        [
          {
            clientPaymentId: review.clientPaymentId,
            receiptId,
            bill: primaryBill._id,
            allocateAcrossBills: review.allocationMode,
            allocations: allocations.map((allocation) => ({
              bill: allocation.bill._id,
              amountApplied: allocation.amountApplied,
            })),
            customer: review.customer,
            serviceType: primaryBill.serviceType,
            paymentType: primaryBill.paymentType,
            transactionType: review.transactionType,
            transactionTypeName: review.transactionTypeName,
            transactionTypeTitle: review.transactionTypeTitle,
            transactionChannel: review.transactionChannel,
            amountReceived: review.amountReceived,
            amountApplied,
            creditAdded,
            balanceAfter,
            receivedBy: review.receivedBy,
            receivedByRole: review.receivedByRole,
            receivedByName: review.receivedByName,
            receivedByOperatorId: review.receivedByOperatorId,
            receivedByCell: review.receivedByCell,
            receivedAt: review.receivedAt,
            remarks: review.remarks,
          },
        ],
        { session: mongoSession },
      );

      review.status = "RESOLVED";
      review.resolution = resolution;
      review.resolvedPayment = payment._id;
      review.resolvedAt = new Date();
      await review.save({ session: mongoSession });

      return {
        data: {
          reviewId: String(review._id),
          receiptId,
          amountApplied,
          creditAdded,
          resolution,
        },
      };
    });

    if (result.error) {
      return Response.json(
        { error: result.error },
        { status: result.status },
      );
    }
    return Response.json(result);
  } catch (error) {
    if (error?.code === 11000) {
      return Response.json(
        { error: "This payment or receipt was already recorded." },
        { status: 409 },
      );
    }
    console.error("Unable to resolve offline payment:", error);
    return Response.json(
      { error: "Unable to resolve offline payment. Please try again." },
      { status: 500 },
    );
  }
}

import mongoose from "mongoose";
import Customer from "@/models/Customer";
import Payment from "@/models/Payment";
import connectDB from "@/lib/connectDB";
import { authOptions } from "@/lib/authOptions";
import { getBillStatus } from "@/lib/billing";
import { getServerSession } from "next-auth";
import { USER_ROLES } from "@/lib/userRoles";

const COLLECTION_TYPES = ["MONTHLY", "NEW_AMOUNT", "RECHARGE"];
const CONNECTION_TYPES = ["INTERNET", "CABLE", "BOTH"];
const SORT_OPTIONS = ["billId", "receivingDate", "userId"];

function isValidDate(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value ?? "")) return false;
  const date = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

function compareRows(sortBy, left, right) {
  if (sortBy === "receivingDate") {
    return new Date(left.receivedAt) - new Date(right.receivedAt);
  }
  if (sortBy === "userId") {
    return left.internetId.localeCompare(right.internetId);
  }
  return (
    Number(left.billNumber ?? 0) - Number(right.billNumber ?? 0) ||
    new Date(left.receivedAt) - new Date(right.receivedAt)
  );
}

export async function GET(request) {
  const session = await getServerSession(authOptions);
  if (!session?.user) {
    return Response.json({ error: "Authentication required." }, { status: 401 });
  }
  if (session.user.role !== USER_ROLES.ADMIN) {
    return Response.json({ error: "Admin access is required." }, { status: 403 });
  }

  const params = request.nextUrl.searchParams;
  const fromDate = params.get("fromDate") ?? "";
  const toDate = params.get("toDate") ?? "";
  const reportType = params.get("reportType") || "COLLECTED";
  const transactionTypeId = params.get("transactionTypeId") ?? "";
  const collectionType = params.get("collectionType") ?? "";
  const sublocalityId = params.get("sublocalityId") ?? "";
  const connectionType = params.get("connectionType") ?? "";
  const customerId = params.get("customerId") ?? "";
  const sortBy = params.get("sortBy") || "billId";

  if (
    !isValidDate(fromDate) ||
    !isValidDate(toDate) ||
    fromDate > toDate ||
    reportType !== "COLLECTED" ||
    (transactionTypeId && !mongoose.isValidObjectId(transactionTypeId)) ||
    (collectionType && !COLLECTION_TYPES.includes(collectionType)) ||
    (sublocalityId && !mongoose.isValidObjectId(sublocalityId)) ||
    (connectionType && !CONNECTION_TYPES.includes(connectionType)) ||
    (customerId && !mongoose.isValidObjectId(customerId)) ||
    !SORT_OPTIONS.includes(sortBy)
  ) {
    return Response.json(
      { error: "Choose valid collection report filters." },
      { status: 400 },
    );
  }

  try {
    await connectDB();
    const customerFilter = { deletedAt: null };
    if (customerId) customerFilter._id = customerId;
    if (sublocalityId) customerFilter.sublocality = sublocalityId;
    if (connectionType) customerFilter.connectionType = connectionType;

    const customerIds = await Customer.distinct("_id", customerFilter);
    if (customerIds.length === 0) {
      return Response.json({
        data: { rows: [], totalConnections: 0, totalAmount: 0 },
      });
    }

    const start = new Date(`${fromDate}T00:00:00.000+05:00`);
    const end = new Date(`${toDate}T00:00:00.000+05:00`);
    end.setUTCDate(end.getUTCDate() + 1);
    const paymentFilter = {
      customer: { $in: customerIds },
      receivedAt: { $gte: start, $lt: end },
      voidedAt: null,
    };
    if (transactionTypeId) paymentFilter.transactionType = transactionTypeId;
    if (collectionType) paymentFilter.paymentType = collectionType;

    const payments = await Payment.find(paymentFilter)
      .populate({
        path: "customer",
        match: { deletedAt: null },
        select: "userNumber internetId name address connectionType",
      })
      .populate({
        path: "bill",
        select:
          "userNumber month year netAmount amountReceived creditApplied deletedAt",
      })
      .populate({
        path: "allocations.bill",
        select: "month year paymentType",
      })
      .sort({ receivedAt: 1 })
      .lean();

    const rows = payments
      .filter((payment) => payment.customer)
      .map((payment) => {
        const allocationBills = (payment.allocations ?? [])
          .map((allocation) => allocation.bill)
          .filter(Boolean);
        const periods = [
          ...new Set(
            (allocationBills.length > 0
              ? allocationBills
              : payment.bill
                ? [payment.bill]
                : []
            ).map((bill) => `${bill.month}/${bill.year}`),
          ),
        ];
        const paymentTypes = [
          ...new Set(allocationBills.map((bill) => bill.paymentType)),
        ];
        return {
          _id: String(payment._id),
          billNumber: payment.bill?.userNumber ?? payment.customer.userNumber,
          internetId: payment.customer.internetId,
          name: payment.customer.name,
          address: payment.customer.address,
          month: payment.bill?.month,
          year: payment.bill?.year,
          billPeriods: periods.join(", "),
          amount: Number(payment.amountReceived || 0),
          collectionType:
            paymentTypes.length > 1
              ? "MULTIPLE"
              : paymentTypes[0] ?? payment.paymentType,
          receivedAt: payment.receivedAt,
          status: payment.bill ? getBillStatus(payment.bill) : "UNPAID",
          receivedBy: payment.receivedByName || "—",
        };
      })
      .sort((left, right) => compareRows(sortBy, left, right));

    return Response.json({
      data: {
        rows,
        totalConnections: new Set(
          payments
            .filter((payment) => payment.customer)
            .map((payment) => String(payment.customer._id)),
        ).size,
        totalAmount: rows.reduce((total, row) => total + row.amount, 0),
      },
    });
  } catch (error) {
    console.error("Unable to load user collection report:", error);
    return Response.json(
      { error: "Unable to load the user collection report. Please try again." },
      { status: 500 },
    );
  }
}

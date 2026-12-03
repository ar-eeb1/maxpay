import mongoose from "mongoose";
import Bill from "@/models/Bill";
import Customer from "@/models/Customer";
import Payment from "@/models/Payment";
import {
  BillingError,
  billingErrorResponse,
  getBillBalance,
  getBillStatus,
  roundMoney,
} from "@/lib/billing";
import connectDB from "@/lib/connectDB";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/authOptions";
import { getCollectionAccess } from "@/lib/collectionAccess";

const USER_DETAIL_POPULATE = [
  { path: "box", select: "boxNumber" },
  { path: "internetPackage", select: "packageName salePrice" },
  { path: "cablePackage", select: "packageName salePrice" },
  { path: "sublocality", select: "sublocalityName" },
];

export async function GET(_request, { params }) {
  const { customerId } = await params;
  if (!mongoose.isValidObjectId(customerId)) {
    return Response.json({ error: "Invalid user ID." }, { status: 400 });
  }

  try {
    const session = await getServerSession(authOptions);
    if (!session?.user) {
      return Response.json({ error: "Authentication required." }, { status: 401 });
    }
    await connectDB();
    const customer = await Customer.findOne({
      _id: customerId,
      deletedAt: null,
    })
      .populate(USER_DETAIL_POPULATE)
      .lean();
    if (!customer) {
      return Response.json({ error: "User not found." }, { status: 404 });
    }
    const access = await getCollectionAccess(session, customer);
    if (!access.allowed) {
      return Response.json({ error: access.error }, { status: access.status });
    }

    const [bills, payments] = await Promise.all([
      Bill.find({ customer: customer._id })
        .sort({ year: -1, month: -1, createdAt: -1 })
        .lean(),
      Payment.find({ customer: customer._id })
        .populate({
          path: "transactionType",
          select: "name title transactionType",
        })
        .populate({
          path: "receivedBy",
          select: "name operatorId cell",
        })
        .populate({
          path: "bill",
          select:
            "userNumber customerName internetId serviceType paymentType month year deletedAt netAmount amountReceived creditApplied",
        })
        .populate({
          path: "allocations.bill",
          select:
            "userNumber customerName internetId serviceType paymentType month year deletedAt netAmount amountReceived creditApplied",
        })
        .sort({ receivedAt: -1 })
        .lean(),
    ]);

    const currentBills = bills.filter((bill) => !bill.deletedAt);
    const outstanding = currentBills.reduce(
      (total, bill) => total + getBillBalance(bill),
      0,
    );
    const availableCredit =
      Number(customer.internetCreditBalance || 0) +
      Number(customer.cableCreditBalance || 0);

    return Response.json({
      data: {
        user: {
          ...customer,
          remainingAmount: roundMoney(outstanding - availableCredit),
        },
        bills: bills.map((bill) => ({
          ...bill,
          balance: getBillBalance(bill),
          status: getBillStatus(bill),
        })),
        payments,
      },
    });
  } catch (error) {
    return billingErrorResponse(error, "Unable to load collection history:");
  }
}

import Payment from "@/models/Payment";
import connectDB from "@/lib/connectDB";
import { authOptions } from "@/lib/authOptions";
import { getCollectionAccess } from "@/lib/collectionAccess";
import { getServerSession } from "next-auth";
import { isValidReceiptId } from "@/lib/receiptId";

export async function GET(_request, { params }) {
  const { receiptId } = await params;
  if (!isValidReceiptId(receiptId)) {
    return Response.json({ error: "Invalid receipt ID." }, { status: 400 });
  }

  try {
    const session = await getServerSession(authOptions);
    if (!session?.user) {
      return Response.json({ error: "Authentication required." }, { status: 401 });
    }

    await connectDB();
    const payment = await Payment.findOne({ receiptId })
      .populate({
        path: "customer",
        match: { deletedAt: null },
        select: "userNumber internetId name address cell1 cell2",
      })
      .populate({
        path: "bill",
        select:
          "serviceType paymentType month year netAmount amountReceived creditApplied deletedAt",
      })
      .populate({
        path: "allocations.bill",
        select:
          "serviceType paymentType month year netAmount amountReceived creditApplied deletedAt",
      })
      .lean();
    if (!payment || !payment.customer || !payment.bill) {
      return Response.json({ error: "Receipt not found." }, { status: 404 });
    }

    const access = await getCollectionAccess(session, payment.customer);
    if (!access.allowed) {
      return Response.json({ error: access.error }, { status: access.status });
    }

    return Response.json({ data: payment });
  } catch (error) {
    console.error("Unable to load payment receipt:", error);
    return Response.json(
      { error: "Unable to load the receipt. Please try again." },
      { status: 500 },
    );
  }
}

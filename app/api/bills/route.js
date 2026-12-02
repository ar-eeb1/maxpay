import BillingRun from "@/models/BillingRun";
import { billingErrorResponse } from "@/lib/billing";
import connectDB from "@/lib/connectDB";

export async function GET() {
  try {
    await connectDB();
    const records = await BillingRun.find({})
      .sort({ year: -1, month: -1, createdAt: -1 })
      .lean();

    return Response.json({
      data: records.map((record) => ({
        ...record,
        status: record.deletedAt ? "DELETED" : "CREATED",
      })),
    });
  } catch (error) {
    return billingErrorResponse(error, "Unable to load billing runs:");
  }
}

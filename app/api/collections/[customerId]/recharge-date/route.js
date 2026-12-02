import mongoose from "mongoose";
import Customer from "@/models/Customer";
import connectDB from "@/lib/connectDB";
import { BillingError, billingErrorResponse } from "@/lib/billing";

export async function DELETE(_request, { params }) {
  const { customerId } = await params;
  if (!mongoose.isValidObjectId(customerId)) {
    return Response.json({ error: "Invalid user ID." }, { status: 400 });
  }

  try {
    await connectDB();
    const customer = await Customer.findOneAndUpdate(
      { _id: customerId, deletedAt: null },
      { $set: { rechargeDate: null } },
      { new: true },
    ).select("_id rechargeDate");

    if (!customer) {
      return billingErrorResponse(
        new BillingError(404, "USER_NOT_FOUND", "User not found."),
        "Unable to remove recharge date:",
      );
    }

    return Response.json({ data: customer });
  } catch (error) {
    return billingErrorResponse(error, "Unable to remove recharge date:");
  }
}

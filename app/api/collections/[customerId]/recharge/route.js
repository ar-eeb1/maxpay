import mongoose from "mongoose";
import Customer from "@/models/Customer";
import {
  BillingError,
  billingErrorResponse,
  customerHasService,
  getCustomerCharge,
  rechargeCustomer,
  serializeBill,
} from "@/lib/billing";
import withMongoTransaction from "@/lib/withMongoTransaction";

const CUSTOMER_BILL_POPULATE = [
  { path: "internetPackage", select: "salePrice packageName type" },
  { path: "sublocality", select: "sublocalityName" },
];

export async function POST(_request, { params }) {
  const { customerId } = await params;
  if (!mongoose.isValidObjectId(customerId)) {
    return Response.json({ error: "Invalid user ID." }, { status: 400 });
  }

  try {
    const result = await withMongoTransaction(async (session) => {
      const customer = await Customer.findOne({
        _id: customerId,
        deletedAt: null,
      })
        .populate(CUSTOMER_BILL_POPULATE)
        .session(session);
      if (!customer) {
        throw new BillingError(404, "USER_NOT_FOUND", "User not found.");
      }
      if (!customerHasService(customer, "INTERNET")) {
        throw new BillingError(
          400,
          "INTERNET_NOT_AVAILABLE",
          "This user does not have an Internet service to recharge.",
        );
      }

      const now = new Date();
      const { packageFee, netAmount } = getCustomerCharge(
        customer,
        "INTERNET",
      );
      return rechargeCustomer({
        customer,
        packageFee,
        netAmount,
        month: now.getUTCMonth() + 1,
        year: now.getUTCFullYear(),
        session,
      });
    });

    return Response.json(
      {
        data: {
          bill: serializeBill(result.bill),
          rechargeDate: result.rechargeDate,
        },
      },
      { status: 201 },
    );
  } catch (error) {
    return billingErrorResponse(error, "Unable to recharge user:");
  }
}

import mongoose from "mongoose";
import Customer from "@/models/Customer";
import {
  BILL_PAYMENT_TYPES,
  BILL_SERVICE_TYPES,
  BillingError,
  billingErrorResponse,
  createBillWithCredit,
  customerHasService,
  rechargeCustomer,
  roundMoney,
  serializeBill,
} from "@/lib/billing";
import withMongoTransaction from "@/lib/withMongoTransaction";

const CUSTOMER_BILL_POPULATE = [
  { path: "internetPackage", select: "salePrice packageName type" },
  { path: "cablePackage", select: "salePrice packageName type" },
  { path: "sublocality", select: "sublocalityName" },
];

export async function POST(request) {
  let input;
  try {
    input = await request.json();
  } catch {
    return Response.json({ error: "Request body must be valid JSON." }, { status: 400 });
  }

  const customerId = input?.customerId;
  const serviceType = String(input?.serviceType ?? "").toUpperCase();
  const paymentType = String(input?.paymentType ?? "").toUpperCase();
  const month = Number(input?.month);
  const year = Number(input?.year);
  const packageFee = Number(input?.packageFee);
  const netAmount = Number(input?.netAmount);

  if (!mongoose.isValidObjectId(customerId)) {
    return Response.json({ error: "Select a valid user." }, { status: 400 });
  }
  if (!BILL_SERVICE_TYPES.includes(serviceType)) {
    return Response.json({ error: "Select a valid collection type." }, { status: 400 });
  }
  if (!BILL_PAYMENT_TYPES.includes(paymentType)) {
    return Response.json({ error: "Select a valid payment type." }, { status: 400 });
  }
  if (!Number.isInteger(month) || month < 1 || month > 12) {
    return Response.json({ error: "Select a valid billing month." }, { status: 400 });
  }
  if (!Number.isInteger(year) || year < 2000) {
    return Response.json({ error: "Select a valid billing year." }, { status: 400 });
  }
  if (
    !Number.isFinite(packageFee) ||
    packageFee < 0 ||
    !Number.isFinite(netAmount) ||
    netAmount < 0
  ) {
    return Response.json(
      { error: "Package Fee and Net Amount must be non-negative numbers." },
      { status: 400 },
    );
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
      if (!customerHasService(customer, serviceType)) {
        throw new BillingError(
          400,
          "SERVICE_NOT_AVAILABLE",
          "This user does not have the selected service.",
        );
      }

      const billInput = {
        customer,
        serviceType,
        month,
        year,
        packageFee: roundMoney(packageFee),
        netAmount: roundMoney(netAmount),
      };

      if (paymentType === "RECHARGE") {
        if (serviceType !== "INTERNET") {
          throw new BillingError(
            400,
            "RECHARGE_REQUIRES_INTERNET",
            "Recharge bills are only available for Internet service.",
          );
        }
        return rechargeCustomer({
          ...billInput,
          session,
        });
      }

      const bill = await createBillWithCredit(
        {
          ...billInput,
          paymentType,
        },
        session,
      );
      return { bill, rechargeDate: null };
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
    return billingErrorResponse(error, "Unable to create a manual bill:");
  }
}

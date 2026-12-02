import Bill from "@/models/Bill";
import Customer from "@/models/Customer";

export const BILL_PAYMENT_TYPES = ["MONTHLY", "NEW_AMOUNT", "RECHARGE"];
export const BILL_SERVICE_TYPES = ["INTERNET", "CABLE"];

export class BillingError extends Error {
  constructor(status, code, message) {
    super(message);
    this.name = "BillingError";
    this.status = status;
    this.code = code;
  }
}

export function roundMoney(amount) {
  return Math.round((amount + Number.EPSILON) * 100) / 100;
}

export function getCreditField(serviceType) {
  if (serviceType === "INTERNET") return "internetCreditBalance";
  if (serviceType === "CABLE") return "cableCreditBalance";
  throw new Error("Unsupported bill service type.");
}

export function getServicePackageField(serviceType) {
  if (serviceType === "INTERNET") return "internetPackage";
  if (serviceType === "CABLE") return "cablePackage";
  throw new Error("Unsupported bill service type.");
}

export function customerHasService(customer, serviceType) {
  return (
    (serviceType === "INTERNET" &&
      ["INTERNET", "BOTH"].includes(customer.connectionType)) ||
    (serviceType === "CABLE" &&
      ["CABLE", "BOTH"].includes(customer.connectionType))
  );
}

export function getCustomerCharge(customer, serviceType) {
  const internet = serviceType === "INTERNET";
  const packageField = internet ? "internetPackage" : "cablePackage";
  const amountField = internet ? "internetAmount" : "cableAmount";
  const discountField = internet ? "internetDiscount" : "cableDiscount";
  const servicePackage = customer[packageField];

  if (!servicePackage || typeof servicePackage.salePrice !== "number") {
    throw new BillingError(
      422,
      "PACKAGE_PRICE_MISSING",
      `${internet ? "Internet" : "Cable"} package price is missing for ${customer.internetId}.`,
    );
  }

  const packageFee = roundMoney(servicePackage.salePrice);
  const savedAmount = Number(customer[amountField]) || 0;
  const discount = Number(customer[discountField]) || 0;
  const netAmount =
    savedAmount > 0
      ? roundMoney(savedAmount)
      : roundMoney(packageFee * (1 - discount / 100));

  return { packageFee, netAmount };
}

export function getBillBalance(bill) {
  return Math.max(
    0,
    roundMoney(
      Number(bill.netAmount) -
        Number(bill.amountReceived || 0) -
        Number(bill.creditApplied || 0),
    ),
  );
}

export function getBillStatus(bill) {
  if (bill.deletedAt) return "DELETED";
  const applied =
    Number(bill.amountReceived || 0) + Number(bill.creditApplied || 0);
  if (applied >= Number(bill.netAmount)) return "PAID";
  return applied > 0 ? "PARTIAL" : "UNPAID";
}

export function serializeBill(bill) {
  const value = typeof bill.toObject === "function" ? bill.toObject() : bill;
  return {
    ...value,
    balance: getBillBalance(value),
    status: getBillStatus(value),
  };
}

export async function createBillWithCredit(
  {
    billingRun = null,
    customer,
    serviceType,
    paymentType,
    month,
    year,
    packageFee,
    netAmount,
  },
  session,
) {
  if (!BILL_SERVICE_TYPES.includes(serviceType)) {
    throw new Error("Unsupported bill service type.");
  }
  if (!BILL_PAYMENT_TYPES.includes(paymentType)) {
    throw new Error("Unsupported bill payment type.");
  }

  if (paymentType === "MONTHLY") {
    const existingBill = await Bill.findOne({
      customer: customer._id,
      serviceType,
      month,
      year,
      paymentType: "MONTHLY",
    })
      .session(session)
      .select("_id");

    if (existingBill) {
      throw new BillingError(
        409,
        "BILL_ALREADY_EXISTS",
        `A ${serviceType.toLowerCase()} bill already exists for ${month}/${year}.`,
      );
    }
  }

  const creditField = getCreditField(serviceType);
  const availableCredit = Math.max(0, Number(customer[creditField]) || 0);
  const creditApplied = Math.min(availableCredit, netAmount);

  if (creditApplied > 0) {
    const creditUpdate = await Customer.updateOne(
      { _id: customer._id, [creditField]: { $gte: creditApplied } },
      { $inc: { [creditField]: -creditApplied } },
      { session },
    );

    if (creditUpdate.modifiedCount !== 1) {
      throw new BillingError(
        409,
        "CREDIT_CHANGED",
        "Customer credit changed during bill creation. Please retry.",
      );
    }
  }

  const [bill] = await Bill.create(
    [
      {
        billingRun,
        customer: customer._id,
        userNumber: customer.userNumber ?? null,
        customerName: customer.name,
        internetId: customer.internetId,
        sublocality: customer.sublocality?._id ?? customer.sublocality,
        sublocalityName:
          customer.sublocality?.sublocalityName ?? "Unknown sublocality",
        serviceType,
        paymentType,
        month,
        year,
        packageFee,
        netAmount,
        creditApplied,
      },
    ],
    { session },
  );

  return bill;
}

export async function rechargeCustomer(
  {
    customer,
    packageFee,
    netAmount,
    month,
    year,
    session,
  },
) {
  const durationDays = Number(customer.internetDays);
  if (!Number.isInteger(durationDays) || durationDays < 1) {
    throw new BillingError(
      422,
      "INVALID_RECHARGE_DURATION",
      "The user's Internet duration must be at least one day.",
    );
  }

  const now = new Date();
  const baseDate =
    customer.rechargeDate && customer.rechargeDate.getTime() > now.getTime()
      ? customer.rechargeDate
      : now;
  const rechargeDate = new Date(baseDate);
  rechargeDate.setUTCDate(rechargeDate.getUTCDate() + durationDays);

  const updateResult = await Customer.updateOne(
    { _id: customer._id, deletedAt: null },
    { $set: { status: "ACTIVE", rechargeDate } },
    { session },
  );
  if (updateResult.matchedCount !== 1) {
    throw new BillingError(404, "USER_NOT_FOUND", "User not found.");
  }

  const bill = await createBillWithCredit(
    {
      customer,
      serviceType: "INTERNET",
      paymentType: "RECHARGE",
      month,
      year,
      packageFee,
      netAmount,
    },
    session,
  );

  return { bill, rechargeDate };
}

export function billingErrorResponse(error, label) {
  if (error instanceof BillingError) {
    return Response.json(
      { error: error.message, code: error.code },
      { status: error.status },
    );
  }

  if (error?.name === "ValidationError" || error?.name === "CastError") {
    return Response.json(
      { error: error.message || "The submitted billing data is invalid." },
      { status: 400 },
    );
  }

  if (error?.code === 11000) {
    return Response.json(
      {
        error: "A bill already exists for this customer, service, and month.",
        code: "BILL_ALREADY_EXISTS",
      },
      { status: 409 },
    );
  }

  console.error(label, error);
  return Response.json(
    { error: "Unable to complete the billing request. Please try again." },
    { status: 500 },
  );
}

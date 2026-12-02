import mongoose from "mongoose";
import Bill from "@/models/Bill";
import BillingRun from "@/models/BillingRun";
import Customer from "@/models/Customer";
import SubLocality from "@/models/SubLocality";
import {
  BILL_SERVICE_TYPES,
  BillingError,
  billingErrorResponse,
  customerHasService,
  getCreditField,
  getCustomerCharge,
  roundMoney,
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

  const month = Number(input?.month);
  const year = Number(input?.year);
  const serviceType = String(input?.serviceType ?? "").toUpperCase();
  const sublocalityId = input?.sublocalityId || null;

  if (!Number.isInteger(month) || month < 1 || month > 12) {
    return Response.json({ error: "Select a valid billing month." }, { status: 400 });
  }
  if (!Number.isInteger(year) || year < 2000) {
    return Response.json({ error: "Select a valid billing year." }, { status: 400 });
  }
  if (!["ALL", ...BILL_SERVICE_TYPES].includes(serviceType)) {
    return Response.json({ error: "Select a valid bill type." }, { status: 400 });
  }
  if (sublocalityId && !mongoose.isValidObjectId(sublocalityId)) {
    return Response.json({ error: "Select a valid sublocality." }, { status: 400 });
  }

  try {
    const result = await withMongoTransaction(async (session) => {
      const customerFilter = {
        status: "ACTIVE",
        deletedAt: null,
        connectionType:
          serviceType === "ALL"
            ? { $in: ["INTERNET", "CABLE", "BOTH"] }
            : serviceType === "INTERNET"
              ? { $in: ["INTERNET", "BOTH"] }
              : { $in: ["CABLE", "BOTH"] },
      };
      if (sublocalityId) customerFilter.sublocality = sublocalityId;

      const customers = await Customer.find(customerFilter)
        .populate(CUSTOMER_BILL_POPULATE)
        .session(session);

      if (customers.length === 0) {
        throw new BillingError(
          422,
          "NO_ELIGIBLE_CUSTOMERS",
          "No active users match the selected bill type and sublocality.",
        );
      }

      const services = serviceType === "ALL" ? BILL_SERVICE_TYPES : [serviceType];
      const existingBills = await Bill.find({
        customer: { $in: customers.map((customer) => customer._id) },
        serviceType: { $in: services },
        month,
        year,
        paymentType: "MONTHLY",
      })
        .session(session)
        .select("customer serviceType");
      const existingBillKeys = new Set(
        existingBills.map(
          (bill) => `${String(bill.customer)}:${bill.serviceType}`,
        ),
      );

      const bills = [];
      for (const customer of customers) {
        for (const billService of services) {
          if (!customerHasService(customer, billService)) continue;
          if (
            existingBillKeys.has(`${String(customer._id)}:${billService}`)
          ) {
            continue;
          }
          const { packageFee, netAmount } = getCustomerCharge(
            customer,
            billService,
          );
          const creditField = getCreditField(billService);
          const creditApplied = Math.min(
            Math.max(0, Number(customer[creditField]) || 0),
            netAmount,
          );

          bills.push({
            customer,
            serviceType: billService,
            packageFee,
            netAmount,
            creditApplied,
          });
        }
      }

      if (bills.length === 0) {
        throw new BillingError(
          409,
          "BILL_ALREADY_EXISTS",
          "Bills already exist for all matching users and services. No new bills were created.",
        );
      }

      const customerIds = new Set(
        bills.map((bill) => String(bill.customer._id)),
      );
      const totalAmount = bills.reduce(
        (total, bill) => total + bill.netAmount,
        0,
      );
      const totalCreditApplied = bills.reduce(
        (total, bill) => total + bill.creditApplied,
        0,
      );
      const sublocality = sublocalityId
        ? await SubLocality.findById(sublocalityId)
            .session(session)
            .select("sublocalityName")
        : null;

      if (sublocalityId && !sublocality) {
        throw new BillingError(404, "SUBLOCALITY_NOT_FOUND", "Sublocality not found.");
      }

      const [run] = await BillingRun.create(
        [
          {
            month,
            year,
            serviceType,
            sublocality: sublocalityId,
            sublocalityName: sublocality?.sublocalityName ?? "All",
            customerCount: customerIds.size,
            billCount: bills.length,
            totalAmount: roundMoney(totalAmount),
            creditApplied: roundMoney(totalCreditApplied),
          },
        ],
        { session },
      );

      const creditOperations = bills
        .filter((bill) => bill.creditApplied > 0)
        .map((bill) => {
          const creditField = getCreditField(bill.serviceType);
          return {
            updateOne: {
              filter: {
                _id: bill.customer._id,
                [creditField]: { $gte: bill.creditApplied },
              },
              update: { $inc: { [creditField]: -bill.creditApplied } },
            },
          };
        });

      if (creditOperations.length > 0) {
        const creditResult = await Customer.bulkWrite(creditOperations, {
          session,
          ordered: true,
        });
        if (creditResult.matchedCount !== creditOperations.length) {
          throw new BillingError(
            409,
            "CREDIT_CHANGED",
            "A user's credit changed during bill creation. Please retry.",
          );
        }
      }

      await Bill.insertMany(
        bills.map((bill) => ({
          billingRun: run._id,
          customer: bill.customer._id,
          userNumber: bill.customer.userNumber ?? null,
          customerName: bill.customer.name,
          internetId: bill.customer.internetId,
          sublocality: bill.customer.sublocality?._id,
          sublocalityName:
            bill.customer.sublocality?.sublocalityName ?? "Unknown sublocality",
          serviceType: bill.serviceType,
          paymentType: "MONTHLY",
          month,
          year,
          packageFee: bill.packageFee,
          netAmount: bill.netAmount,
          creditApplied: bill.creditApplied,
        })),
        { session, ordered: true },
      );

      return run.toObject();
    });

    return Response.json(
      { data: { ...result, status: "CREATED" } },
      { status: 201 },
    );
  } catch (error) {
    return billingErrorResponse(error, "Unable to create monthly bills:");
  }
}

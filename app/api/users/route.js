import Customer from "@/models/Customer";
import connectDB from "@/lib/connectDB";
import withMongoTransaction from "@/lib/withMongoTransaction";
import {
  syncLinkedUserAccount,
  UserAccountError,
} from "@/lib/userAuth";
import {
  BillingError,
  createBillWithCredit,
  customerHasService,
  getCustomerCharge,
} from "@/lib/billing";
import {
  pickUserFields,
  populateUser,
  populateUsers,
} from "@/lib/usersApi";

const CUSTOMER_BILL_POPULATE = [
  { path: "internetPackage", select: "salePrice" },
  { path: "cablePackage", select: "salePrice" },
  { path: "sublocality", select: "sublocalityName" },
];

function getCurrentBillingPeriod() {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "Asia/Karachi",
    year: "numeric",
    month: "numeric",
  }).formatToParts(new Date());
  return {
    month: Number(parts.find((part) => part.type === "month")?.value),
    year: Number(parts.find((part) => part.type === "year")?.value),
  };
}

export async function GET() {
  try {
    await connectDB();
    const records = await populateUsers(
      Customer.find({ deletedAt: null }).sort({ createdAt: -1 }),
    );

    return Response.json({ data: records });
  } catch (error) {
    console.error("Unable to load users:", error);
    return Response.json(
      { error: "Unable to load users. Please try again." },
      { status: 500 },
    );
  }
}

export async function POST(request) {
  let submittedData;
  try {
    submittedData = await request.json();
  } catch {
    return Response.json({ error: "Request body must be valid JSON." }, { status: 400 });
  }

  if (!submittedData || typeof submittedData !== "object" || Array.isArray(submittedData)) {
    return Response.json({ error: "Request body must be an object." }, { status: 400 });
  }

  try {
    const recordId = await withMongoTransaction(async (session) => {
      const record = await Customer.createWithNumericId(
        pickUserFields(submittedData),
        { session },
      );
      if (record.status === "ACTIVE") {
        const customer = await Customer.findOne({
          _id: record._id,
          deletedAt: null,
        })
          .populate(CUSTOMER_BILL_POPULATE)
          .session(session);
        if (!customer) {
          throw new BillingError(404, "USER_NOT_FOUND", "User not found.");
        }
        const { month, year } = getCurrentBillingPeriod();

        for (const serviceType of ["INTERNET", "CABLE"]) {
          if (!customerHasService(customer, serviceType)) continue;
          const { packageFee, netAmount } = getCustomerCharge(
            customer,
            serviceType,
          );
          await createBillWithCredit(
            {
              customer,
              serviceType,
              paymentType: "MONTHLY",
              month,
              year,
              packageFee,
              netAmount,
            },
            session,
          );
        }
      }
      await syncLinkedUserAccount({
        role: "CUSTOMER",
        referenceField: "customer",
        referenceId: record._id,
        loginId: String(record.userNumber),
        name: record.name,
        password: submittedData.password,
        status: record.status === "ACTIVE" ? "ACTIVATED" : "DEACTIVATED",
        session,
      });
      return record._id;
    });
    const record = await Customer.findOne({ _id: recordId, deletedAt: null });
    if (!record) {
      return Response.json({ error: "User not found." }, { status: 404 });
    }
    await populateUser(record);

    return Response.json({ data: record }, { status: 201 });
  } catch (error) {
    if (error instanceof UserAccountError) {
      return Response.json({ error: error.message }, { status: error.status });
    }
    if (error instanceof BillingError) {
      return Response.json(
        { error: error.message, code: error.code },
        { status: error.status },
      );
    }
    if (error?.code === 11000) {
      return Response.json(
        { error: "A user with this Internet ID already exists." },
        { status: 409 },
      );
    }
    if (error?.name === "ValidationError" || error?.name === "CastError") {
      return Response.json(
        { error: error.message || "The submitted user data is invalid." },
        { status: 400 },
      );
    }

    console.error("Unable to create user:", error);
    return Response.json(
      { error: "Unable to save the user. Please try again." },
      { status: 500 },
    );
  }
}

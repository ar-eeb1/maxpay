import RecoveryOfficer from "@/models/RecoveryOfficer";
import connectDB from "@/lib/connectDB";
import withMongoTransaction from "@/lib/withMongoTransaction";
import { syncLinkedUserAccount, UserAccountError } from "@/lib/userAuth";
import { USER_ROLES } from "@/lib/userRoles";
import {
  getRecoveryOfficerInput,
  stripRecoveryOfficerPassword,
} from "@/lib/recoveryOfficerApi";

export async function GET() {
  try {
    await connectDB();
    const records = await RecoveryOfficer.find({}).sort({ createdAt: -1 });

    return Response.json({ data: records });
  } catch (error) {
    console.error("Unable to load recovery officers:", error);
    return Response.json(
      { error: "Unable to load recovery officers. Please try again." },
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

  const { values, error } = getRecoveryOfficerInput(submittedData);
  if (error) {
    return Response.json({ error }, { status: 400 });
  }

  try {
    const recordId = await withMongoTransaction(async (session) => {
      const [record] = await RecoveryOfficer.create(
        [stripRecoveryOfficerPassword(values)],
        { session },
      );
      await syncLinkedUserAccount({
        role: USER_ROLES.RECOVERY_OFFICER,
        referenceField: "recoveryOfficer",
        referenceId: record._id,
        loginId: record.operatorId == null ? "" : String(record.operatorId),
        name: record.name,
        password: values.password,
        status: record.status,
        session,
      });
      return record._id;
    });
    const record = await RecoveryOfficer.findById(recordId);

    return Response.json({ data: record }, { status: 201 });
  } catch (error) {
    if (error instanceof UserAccountError) {
      return Response.json({ error: error.message }, { status: error.status });
    }
    if (error?.code === 11000) {
      return Response.json(
        { error: "A recovery officer with this ID already exists." },
        { status: 409 },
      );
    }
    if (error?.name === "ValidationError" || error?.name === "CastError") {
      return Response.json(
        { error: error.message || "The recovery officer data is invalid." },
        { status: 400 },
      );
    }

    console.error("Unable to create recovery officer:", error);
    return Response.json(
      { error: "Unable to save the recovery officer. Please try again." },
      { status: 500 },
    );
  }
}

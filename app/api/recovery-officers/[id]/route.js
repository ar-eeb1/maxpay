import AreaAllocation from "@/models/AreaAllocation";
import Payment from "@/models/Payment";
import RecoveryOfficer from "@/models/RecoveryOfficer";
import withMongoTransaction from "@/lib/withMongoTransaction";
import User from "@/models/User";
import { syncLinkedUserAccount, UserAccountError } from "@/lib/userAuth";
import { USER_ROLES } from "@/lib/userRoles";
import {
  getRecoveryOfficerInput,
  stripRecoveryOfficerPassword,
} from "@/lib/recoveryOfficerApi";

function isValidationError(error) {
  return error?.name === "ValidationError" || error?.name === "CastError";
}

export async function PATCH(request, { params }) {
  const { id } = await params;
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
  if (Object.keys(values).length === 0) {
    return Response.json({ error: "No editable officer fields were provided." }, { status: 400 });
  }

  try {
    const officerId = await withMongoTransaction(async (session) => {
      const officer = await RecoveryOfficer.findById(id).session(session);
      if (!officer) return null;

      Object.assign(officer, stripRecoveryOfficerPassword(values));
      await officer.save({ session });
      await syncLinkedUserAccount({
        role: USER_ROLES.RECOVERY_OFFICER,
        referenceField: "recoveryOfficer",
        referenceId: officer._id,
        loginId:
          officer.operatorId == null ? "" : String(officer.operatorId),
        name: officer.name,
        password: values.password,
        status: officer.status,
        session,
      });
      if (values.password) {
        await RecoveryOfficer.updateOne(
          { _id: officer._id },
          { $unset: { passwordHash: 1 } },
          { session },
        );
      }
      return officer._id;
    });
    if (!officerId) {
      return Response.json({ error: "Recovery officer not found." }, { status: 404 });
    }
    const officer = await RecoveryOfficer.findById(officerId);

    return Response.json({ data: officer });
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
    if (isValidationError(error)) {
      return Response.json(
        { error: error.message || "The recovery officer data is invalid." },
        { status: 400 },
      );
    }

    console.error("Unable to update recovery officer:", error);
    return Response.json(
      { error: "Unable to update the recovery officer. Please try again." },
      { status: 500 },
    );
  }
}

export async function DELETE(_request, { params }) {
  const { id } = await params;

  try {
    const result = await withMongoTransaction(async (session) => {
      const allocation = await AreaAllocation.findOne({ officer: id }).session(
        session,
      );
      if ((allocation?.sublocalities?.length ?? 0) > 0) {
        return {
          status: 409,
          error: "Remove this officer's area allocation before deleting the officer.",
        };
      }

      const hasPaymentHistory = await Payment.exists({ receivedBy: id }).session(
        session,
      );
      if (hasPaymentHistory) {
        return {
          status: 409,
          error:
            "This officer has received payments and cannot be deleted. Deactivate the officer instead.",
        };
      }

      const officer = await RecoveryOfficer.findById(id).session(session);
      if (!officer) return { status: 404, error: "Recovery officer not found." };
      if (allocation) await allocation.deleteOne({ session });
      await User.deleteOne({ recoveryOfficer: officer._id }, { session });
      await officer.deleteOne({ session });
      return { data: { _id: officer._id } };
    });
    if (result.error) {
      return Response.json({ error: result.error }, { status: result.status });
    }
    return Response.json(result);
  } catch (error) {
    if (isValidationError(error)) {
      return Response.json(
        { error: error.message || "The recovery officer ID is invalid." },
        { status: 400 },
      );
    }

    console.error("Unable to delete recovery officer:", error);
    return Response.json(
      { error: "Unable to delete the recovery officer. Please try again." },
      { status: 500 },
    );
  }
}

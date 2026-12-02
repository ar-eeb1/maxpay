import Bill from "@/models/Bill";
import Customer from "@/models/Customer";
import Payment from "@/models/Payment";
import withMongoTransaction from "@/lib/withMongoTransaction";
import User from "@/models/User";
import {
  syncLinkedUserAccount,
  UserAccountError,
} from "@/lib/userAuth";
import { pickUserFields, populateUser } from "@/lib/usersApi";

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

  const updates = pickUserFields(submittedData);
  if (Object.keys(updates).length === 0 && !submittedData.password) {
    return Response.json({ error: "No editable user fields were provided." }, { status: 400 });
  }

  try {
    const userId = await withMongoTransaction(async (session) => {
      const user = await Customer.findById(id).session(session);
      if (!user) return null;

      Object.assign(user, updates);
      await Customer.saveWithNumericId(user, { session });
      await syncLinkedUserAccount({
        role: "CUSTOMER",
        referenceField: "customer",
        referenceId: user._id,
        loginId: String(user.userNumber),
        name: user.name,
        password: submittedData.password,
        status: user.status === "ACTIVE" ? "ACTIVATED" : "DEACTIVATED",
        session,
      });
      return user._id;
    });
    if (!userId) {
      return Response.json({ error: "User not found." }, { status: 404 });
    }
    const user = await Customer.findById(userId);
    await populateUser(user);

    return Response.json({ data: user });
  } catch (error) {
    if (error instanceof UserAccountError) {
      return Response.json({ error: error.message }, { status: error.status });
    }
    if (error?.code === 11000) {
      return Response.json(
        { error: "A user with this Internet ID already exists." },
        { status: 409 },
      );
    }
    if (isValidationError(error)) {
      return Response.json(
        { error: error.message || "The submitted user data is invalid." },
        { status: 400 },
      );
    }

    console.error("Unable to update user:", error);
    return Response.json(
      { error: "Unable to update the user. Please try again." },
      { status: 500 },
    );
  }
}

export async function DELETE(_request, { params }) {
  const { id } = await params;

  try {
    const result = await withMongoTransaction(async (session) => {
      const user = await Customer.findById(id).session(session);
      if (!user) return { status: 404, error: "User not found." };

      const [hasBillingHistory, hasPaymentHistory] = await Promise.all([
        Bill.exists({ customer: user._id }).session(session),
        Payment.exists({ customer: user._id }).session(session),
      ]);
      if (
        hasBillingHistory ||
        hasPaymentHistory ||
        user.internetCreditBalance > 0 ||
        user.cableCreditBalance > 0
      ) {
        return {
          status: 409,
          error:
            "This user has bill or credit history and cannot be deleted. Deactivate the user instead.",
        };
      }

      await User.deleteOne({ customer: user._id }, { session });
      await user.deleteOne({ session });
      return { data: { _id: user._id } };
    });
    if (result.error) {
      return Response.json({ error: result.error }, { status: result.status });
    }
    return Response.json(result);
  } catch (error) {
    if (isValidationError(error)) {
      return Response.json(
        { error: error.message || "The user ID is invalid." },
        { status: 400 },
      );
    }

    console.error("Unable to delete user:", error);
    return Response.json(
      { error: "Unable to delete the user. Please try again." },
      { status: 500 },
    );
  }
}

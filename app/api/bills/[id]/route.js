import mongoose from "mongoose";
import Bill from "@/models/Bill";
import BillingRun from "@/models/BillingRun";
import Customer from "@/models/Customer";
import {
  BillingError,
  billingErrorResponse,
  getCreditField,
  roundMoney,
} from "@/lib/billing";
import withMongoTransaction from "@/lib/withMongoTransaction";

export async function DELETE(_request, { params }) {
  const { id } = await params;
  if (!mongoose.isValidObjectId(id)) {
    return Response.json({ error: "Invalid bill run ID." }, { status: 400 });
  }

  try {
    const result = await withMongoTransaction(async (session) => {
      const run = await BillingRun.findById(id).session(session);
      if (!run) {
        throw new BillingError(404, "BILL_RUN_NOT_FOUND", "Bill run not found.");
      }
      if (run.deletedAt) {
        throw new BillingError(
          409,
          "BILL_RUN_ALREADY_DELETED",
          "This bill run has already been deleted.",
        );
      }

      const bills = await Bill.find({
        billingRun: run._id,
        deletedAt: null,
      }).session(session);
      const creditsByAccount = new Map();

      for (const bill of bills) {
        const key = `${bill.customer}:${bill.serviceType}`;
        const previous = creditsByAccount.get(key) ?? {
          customerId: bill.customer,
          serviceType: bill.serviceType,
          amount: 0,
        };
        previous.amount += bill.amountReceived + bill.creditApplied;
        creditsByAccount.set(key, previous);
      }

      const creditOperations = [...creditsByAccount.values()]
        .filter((credit) => credit.amount > 0)
        .map((credit) => ({
          updateOne: {
            filter: { _id: credit.customerId },
            update: {
              $inc: {
                [getCreditField(credit.serviceType)]: roundMoney(credit.amount),
              },
            },
          },
        }));

      if (creditOperations.length > 0) {
        const creditResult = await Customer.bulkWrite(creditOperations, {
          session,
          ordered: true,
        });
        if (creditResult.matchedCount !== creditOperations.length) {
          throw new BillingError(
            409,
            "CUSTOMER_MISSING",
            "A bill belongs to a deleted user. The run cannot be safely deleted.",
          );
        }
      }

      const deletedAt = new Date();
      await Bill.updateMany(
        { billingRun: run._id, deletedAt: null },
        { $set: { deletedAt } },
        { session },
      );
      run.deletedAt = deletedAt;
      await run.save({ session });

      const returnedCredit = [...creditsByAccount.values()].reduce(
        (total, credit) => total + credit.amount,
        0,
      );
      return { run: run.toObject(), returnedCredit: roundMoney(returnedCredit) };
    });

    return Response.json({
      data: {
        ...result.run,
        status: "DELETED",
        returnedCredit: result.returnedCredit,
      },
    });
  } catch (error) {
    return billingErrorResponse(error, "Unable to delete bill run:");
  }
}

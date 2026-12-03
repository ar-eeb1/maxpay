import mongoose from "mongoose";
import { isValidReceiptId } from "@/lib/receiptId";

const paymentSchema = new mongoose.Schema(
  {
    clientPaymentId: { type: String, trim: true },
    receiptId: {
      type: String,
      required: true,
      trim: true,
      validate: {
        validator: isValidReceiptId,
        message:
          "Receipt ID must be 10 letters/numbers or up to 32 numeric digits.",
      },
    },
    bill: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Bill",
      required: true,
      index: true,
    },
    allocations: [
      {
        bill: {
          type: mongoose.Schema.Types.ObjectId,
          ref: "Bill",
          required: true,
        },
        amountApplied: { type: Number, min: 0.01, required: true },
      },
    ],
    allocateAcrossBills: { type: Boolean, default: false },
    customer: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Customer",
      required: true,
      index: true,
    },
    serviceType: {
      type: String,
      enum: ["INTERNET", "CABLE"],
      required: true,
    },
    paymentType: {
      type: String,
      enum: ["MONTHLY", "NEW_AMOUNT", "RECHARGE"],
      required: true,
    },
    transactionType: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "TransactionType",
      required: true,
    },
    transactionTypeName: { type: String, required: true, trim: true },
    transactionTypeTitle: { type: String, required: true, trim: true },
    transactionChannel: { type: String, required: true, trim: true },
    amountReceived: { type: Number, min: 0.01, required: true },
    amountApplied: { type: Number, min: 0, required: true },
    creditAdded: { type: Number, min: 0, default: 0 },
    balanceAfter: { type: Number, min: 0, default: null },
    receivedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "RecoveryOfficer",
    },
    receivedByRole: {
      type: String,
      enum: ["ADMIN", "RECOVERY_OFFICER"],
      default: "ADMIN",
    },
    receivedByName: { type: String, default: "Admin", trim: true },
    receivedByOperatorId: { type: Number, default: null },
    receivedByCell: { type: String, default: "", trim: true },
    receivedAt: { type: Date, default: Date.now, required: true },
    remarks: { type: String, trim: true, default: "" },
    voidedAt: { type: Date, default: null },
    voidedByName: { type: String, default: "", trim: true },
  },
  { timestamps: true },
);

paymentSchema.index({ customer: 1, receivedAt: -1 });
paymentSchema.index(
  { clientPaymentId: 1 },
  {
    unique: true,
    partialFilterExpression: { clientPaymentId: { $type: "string" } },
  },
);
paymentSchema.index(
  { receiptId: 1 },
  {
    unique: true,
    partialFilterExpression: { receiptId: { $type: "string" } },
  },
);

const cachedPaymentModel = mongoose.models.Payment;
if (
  cachedPaymentModel &&
  !cachedPaymentModel.schema.path("allocations")?.schema.path("bill")
) {
  mongoose.deleteModel("Payment");
}

const Payment =
  mongoose.models.Payment || mongoose.model("Payment", paymentSchema);

export default Payment;

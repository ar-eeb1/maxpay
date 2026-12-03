import mongoose from "mongoose";

const offlinePaymentReviewSchema = new mongoose.Schema(
  {
    clientPaymentId: { type: String, required: true, unique: true },
    receiptId: { type: String, required: true, trim: true },
    allocationMode: { type: Boolean, default: false },
    customer: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Customer",
      required: true,
      index: true,
    },
    bill: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Bill",
      required: true,
    },
    serviceType: { type: String, enum: ["INTERNET", "CABLE"], required: true },
    paymentType: {
      type: String,
      enum: ["MONTHLY", "NEW_AMOUNT", "RECHARGE"],
      required: true,
    },
    month: { type: Number, min: 1, max: 12, required: true },
    year: { type: Number, min: 2000, required: true },
    netAmount: { type: Number, min: 0, required: true },
    expectedBalance: { type: Number, min: 0, required: true },
    actualBalance: { type: Number, min: 0, required: true },
    transactionType: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "TransactionType",
      required: true,
    },
    transactionTypeName: { type: String, required: true, trim: true },
    transactionTypeTitle: { type: String, required: true, trim: true },
    transactionChannel: { type: String, required: true, trim: true },
    amountReceived: { type: Number, min: 0.01, required: true },
    receivedAt: { type: Date, required: true },
    remarks: { type: String, trim: true, default: "" },
    receivedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "RecoveryOfficer",
    },
    receivedByRole: {
      type: String,
      enum: ["ADMIN", "RECOVERY_OFFICER"],
      required: true,
    },
    receivedByName: { type: String, required: true, trim: true },
    receivedByOperatorId: { type: Number, default: null },
    receivedByCell: { type: String, default: "", trim: true },
    createdByUser: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    reviewReason: { type: String, required: true, trim: true },
    status: {
      type: String,
      enum: ["OPEN", "RESOLVED"],
      default: "OPEN",
      required: true,
      index: true,
    },
    resolution: {
      type: String,
      enum: ["APPLIED_TO_BILL", "CREDITED_TO_ACCOUNT"],
    },
    resolvedPayment: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Payment",
    },
    resolvedAt: { type: Date },
  },
  { timestamps: true },
);

offlinePaymentReviewSchema.index({ status: 1, createdAt: 1 });

const OfflinePaymentReview =
  mongoose.models.OfflinePaymentReview ||
  mongoose.model("OfflinePaymentReview", offlinePaymentReviewSchema);

export default OfflinePaymentReview;

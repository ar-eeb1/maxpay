import mongoose from "mongoose";

const billSchema = new mongoose.Schema(
  {
    billingRun: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "BillingRun",
      default: null,
      index: true,
    },
    customer: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Customer",
      required: true,
      index: true,
    },
    userNumber: { type: Number, default: null },
    customerName: { type: String, required: true, trim: true },
    internetId: { type: String, required: true, trim: true },
    sublocality: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "SubLocality",
      required: true,
      index: true,
    },
    sublocalityName: { type: String, required: true, trim: true },
    serviceType: {
      type: String,
      enum: ["INTERNET", "CABLE"],
      required: true,
      index: true,
    },
    paymentType: {
      type: String,
      enum: ["MONTHLY", "NEW_AMOUNT", "RECHARGE"],
      required: true,
      index: true,
    },
    month: { type: Number, min: 1, max: 12, required: true },
    year: { type: Number, min: 2000, required: true },
    packageFee: { type: Number, min: 0, required: true },
    netAmount: { type: Number, min: 0, required: true },
    amountReceived: { type: Number, min: 0, default: 0 },
    creditApplied: { type: Number, min: 0, default: 0 },
    deletedAt: { type: Date, default: null, index: true },
  },
  { timestamps: true },
);

billSchema.index(
  { customer: 1, serviceType: 1, year: 1, month: 1 },
  {
    unique: true,
    partialFilterExpression: { paymentType: "MONTHLY" },
  },
);
billSchema.index({ billingRun: 1, deletedAt: 1 });

const Bill = mongoose.models.Bill || mongoose.model("Bill", billSchema);

export default Bill;

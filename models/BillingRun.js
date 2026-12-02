import mongoose from "mongoose";

const billingRunSchema = new mongoose.Schema(
  {
    month: { type: Number, min: 1, max: 12, required: true },
    year: { type: Number, min: 2000, required: true },
    serviceType: {
      type: String,
      enum: ["INTERNET", "CABLE", "ALL"],
      required: true,
    },
    sublocality: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "SubLocality",
      default: null,
    },
    sublocalityName: { type: String, default: "All" },
    customerCount: { type: Number, min: 0, required: true },
    billCount: { type: Number, min: 0, required: true },
    totalAmount: { type: Number, min: 0, required: true },
    creditApplied: { type: Number, min: 0, default: 0 },
    deletedAt: { type: Date, default: null, index: true },
  },
  { timestamps: true },
);

billingRunSchema.index({ year: -1, month: -1, createdAt: -1 });

const BillingRun =
  mongoose.models.BillingRun ||
  mongoose.model("BillingRun", billingRunSchema);

export default BillingRun;

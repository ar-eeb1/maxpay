import mongoose from "mongoose";

const packageSchema = new mongoose.Schema(
  {
    packageName: { type: String, required: true, trim: true },
    company: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Company",
      required: true,
      index: true,
    },
    type: {
      type: String,
      enum: ["INTERNET", "CABLE"],
      required: true,
      trim: true,
    },
    salePrice: { type: Number, required: true, min: 0 },
    purchasePrice: { type: Number, required: true, min: 0 },
    description: { type: String, trim: true },
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true }
);

packageSchema.index({ company: 1, packageName: 1 });
packageSchema.index({ company: 1, type: 1, isActive: 1 });

const Package =
  mongoose.models.Package || mongoose.model("Package", packageSchema);

export default Package;

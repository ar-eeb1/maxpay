import mongoose from "mongoose";

const companySchema = new mongoose.Schema(
  {
    companyId: {
      type: String,
      required: true,
      unique: true,
      trim: true
    },
    companyName: {
      type: String,
      required: true,
      trim: true
    },
    address: {
      type: String,
      trim: true
    },
    phone1: {
      type: String,
      trim: true
    },
    phone2: {
      type: String,
      trim: true
    },
    email: {
      type: String,
      trim: true,
      lowercase: true
    },
    description: {
      type: String,
      trim: true
    },
    isActive: {
      type: Boolean,
      default: true
    },
  },
  { timestamps: true }
);

companySchema.index({ companyName: 1 });
companySchema.index({ isActive: 1 });

const Company = mongoose.models.Company || mongoose.model("Company", companySchema);

export default Company;

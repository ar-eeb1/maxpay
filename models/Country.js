import mongoose from "mongoose";

const countrySchema = new mongoose.Schema(
  {
    countryName: { type: String, required: true, unique: true, trim: true },
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true }
);

countrySchema.index({ isActive: 1 });

const Country =
  mongoose.models.Country || mongoose.model("Country", countrySchema);

export default Country;

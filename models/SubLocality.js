import mongoose from "mongoose";

const subLocalitySchema = new mongoose.Schema(
  {
    country: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Country",
      required: true,
      index: true,
    },
    city: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "City",
      required: true,
      index: true,
    },
    locality: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Locality",
      required: true,
      index: true,
    },
    sublocalityName: { type: String, required: true, trim: true },
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true }
);

subLocalitySchema.index(
  { locality: 1, sublocalityName: 1 },
  { unique: true }
);
subLocalitySchema.index({ country: 1, city: 1, locality: 1 });
subLocalitySchema.index({ isActive: 1 });

const SubLocality =
  mongoose.models.SubLocality ||
  mongoose.model("SubLocality", subLocalitySchema);

export default SubLocality;

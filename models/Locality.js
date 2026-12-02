import mongoose from "mongoose";

const localitySchema = new mongoose.Schema(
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
    localityName: { type: String, required: true, trim: true },
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true }
);

localitySchema.index({ city: 1, localityName: 1 }, { unique: true });
localitySchema.index({ country: 1, city: 1 });
localitySchema.index({ isActive: 1 });

const Locality =
  mongoose.models.Locality || mongoose.model("Locality", localitySchema);

export default Locality;

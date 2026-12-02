import mongoose from "mongoose";

const citySchema = new mongoose.Schema(
  {
    country: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Country",
      required: true,
      index: true,
    },
    cityName: {
      type: String,
      required: true,
      trim: true
    },

  },
  { timestamps: true }
);

citySchema.index({ country: 1, cityName: 1 }, { unique: true });
citySchema.index({ isActive: 1 });

const City = mongoose.models.City || mongoose.model("City", citySchema);

export default City;

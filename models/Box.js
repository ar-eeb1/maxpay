import mongoose from "mongoose";

const boxSchema = new mongoose.Schema(
  {
    sublocality: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "SubLocality",
      required: true,
      index: true,
    },
    boxNumber: {
      type: String,
      required: true,
      trim: true
    },

    description: {
      type: String,
      trim: true
    },

  },
  { timestamps: true }
);

boxSchema.index({ sublocality: 1, boxNumber: 1 }, { unique: true });
boxSchema.index({ isActive: 1 });

const Box = mongoose.models.Box || mongoose.model("Box", boxSchema);

export default Box;

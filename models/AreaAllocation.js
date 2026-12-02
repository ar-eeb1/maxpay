import mongoose from "mongoose";

const areaAllocationSchema = new mongoose.Schema(
  {
    officer: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "RecoveryOfficer",
      required: true,
      unique: true,
    },
    sublocalities: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: "SubLocality",
      },
    ],
  },
  { timestamps: true },
);

areaAllocationSchema.index({ sublocalities: 1 }, { unique: true });

const AreaAllocation =
  mongoose.models.AreaAllocation ||
  mongoose.model("AreaAllocation", areaAllocationSchema);

export default AreaAllocation;

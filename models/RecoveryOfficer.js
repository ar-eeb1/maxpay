import mongoose from "mongoose";

const recoveryOfficerSchema = new mongoose.Schema(
  {
    operatorId: {
      type: Number,
      min: 1,
      sparse: true,
      unique: true,
      validate: {
        validator: (value) => value == null || Number.isInteger(value),
        message: "ID must be a whole number.",
      },
    },
    name: { type: String, required: true, trim: true },
    passwordHash: { type: String, select: false },
    address: { type: String, required: true, trim: true },
    cnic: { type: String, required: true, trim: true },
    cell: { type: String, required: true, trim: true },
    joiningDate: { type: Date, required: true },
    salary: { type: Number, required: true, min: 0 },
    status: {
      type: String,
      enum: ["ACTIVATED", "DEACTIVATED"],
      default: "ACTIVATED",
      required: true,
    },
  },
  {
    timestamps: true,
    toJSON: {
      transform(_document, result) {
        delete result.passwordHash;
        return result;
      },
    },
  },
);

const RecoveryOfficer =
  mongoose.models.RecoveryOfficer ||
  mongoose.model("RecoveryOfficer", recoveryOfficerSchema);

export default RecoveryOfficer;

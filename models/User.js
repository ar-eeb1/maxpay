import mongoose from "mongoose";
import { USER_ROLES } from "../lib/userRoles.js";

const userSchema = new mongoose.Schema(
  {
    role: {
      type: String,
      enum: Object.values(USER_ROLES),
      required: true,
      index: true,
    },
    loginId: {
      type: String,
      required: true,
      trim: true
    },
    name: {
      type: String,
      required: true,
      trim: true
    },
    passwordHash: {
      type: String,
      required: true,
      select: false
    },
    status: {
      type: String,
      enum: ["ACTIVATED", "DEACTIVATED"],
      default: "ACTIVATED",
      required: true,
      index: true,
    },
    recoveryOfficer: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "RecoveryOfficer",
    },
    customer: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Customer",
    },
  },
  { timestamps: true },
);

userSchema.index({ role: 1, loginId: 1 }, { unique: true });
userSchema.index({ recoveryOfficer: 1 }, { unique: true, sparse: true });
userSchema.index({ customer: 1 }, { unique: true, sparse: true });

userSchema.pre("validate", function () {
  if (
    this.role === USER_ROLES.RECOVERY_OFFICER &&
    (!this.recoveryOfficer || this.customer)
  ) {
    this.invalidate(
      "recoveryOfficer",
      "Recovery Officer accounts must link to one recovery officer.",
    );
  }
  if (this.role === USER_ROLES.CUSTOMER && (!this.customer || this.recoveryOfficer)) {
    this.invalidate("customer", "Customer accounts must link to one customer.");
  }
  if (
    this.role === USER_ROLES.ADMIN &&
    (this.customer || this.recoveryOfficer)
  ) {
    this.invalidate("role", "Admin accounts cannot link to customer records.");
  }
});

const User = mongoose.models.User || mongoose.model("User", userSchema);

export default User;

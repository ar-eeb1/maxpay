import mongoose from "mongoose";
import { TRANSACTION_CHANNELS } from "@/lib/transactionTypeOptions";

const transactionTypeSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    openingBalance: { type: Number, min: 0, required: true },
    title: { type: String, required: true, trim: true },
    transactionType: {
      type: String,
      enum: TRANSACTION_CHANNELS,
      required: true,
    },
    status: {
      type: String,
      enum: ["ACTIVATED", "DEACTIVATED"],
      default: "ACTIVATED",
      required: true,
      index: true,
    },
  },
  { timestamps: true },
);

const TransactionType =
  mongoose.models.TransactionType ||
  mongoose.model("TransactionType", transactionTypeSchema);

export default TransactionType;

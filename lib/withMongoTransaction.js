import mongoose from "mongoose";
import connectDB from "@/lib/connectDB";

export default async function withMongoTransaction(operation) {
  await connectDB();
  const session = await mongoose.startSession();

  try {
    let result;
    await session.withTransaction(async () => {
      result = await operation(session);
    });
    return result;
  } finally {
    await session.endSession();
  }
}

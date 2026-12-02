import nextEnv from "@next/env";

const { loadEnvConfig } = nextEnv;

loadEnvConfig(process.cwd());

const [{ default: mongoose }, { default: connectDB }, { default: Customer }] =
  await Promise.all([
    import("mongoose"),
    import("../lib/connectDB.js"),
    import("../models/Customer.js"),
  ]);

try {
  await connectDB();
  await Customer.init();
  const users = await Customer.find({})
    .sort({ createdAt: 1, _id: 1 })
    .select("_id userNumber");
  const usedNumbers = new Set(
    users
      .map((user) => user.userNumber)
      .filter((userNumber) => Number.isInteger(userNumber) && userNumber > 0),
  );
  let nextNumber = 1;
  let assignedCount = 0;

  for (const user of users) {
    if (Number.isInteger(user.userNumber) && user.userNumber > 0) continue;

    while (usedNumbers.has(nextNumber)) nextNumber += 1;
    user.userNumber = nextNumber;
    usedNumbers.add(nextNumber);
    await Customer.updateOne(
      { _id: user._id },
      { $set: { userNumber: nextNumber } },
      { timestamps: false },
    );
    assignedCount += 1;
    nextNumber += 1;
  }

  console.log(`Assigned numeric IDs to ${assignedCount} existing users.`);
} catch (error) {
  console.error("Unable to backfill numeric user IDs:", error);
  process.exitCode = 1;
} finally {
  await mongoose.disconnect();
}

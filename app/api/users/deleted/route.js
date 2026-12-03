import connectDB from "@/lib/connectDB";
import Customer from "@/models/Customer";
import { populateUsers } from "@/lib/usersApi";

export async function GET() {
  try {
    await connectDB();
    const records = await populateUsers(
      Customer.find({ deletedAt: { $ne: null } }).sort({ deletedAt: -1 }),
    );

    return Response.json({ data: records });
  } catch (error) {
    console.error("Unable to load deleted users:", error);
    return Response.json(
      { error: "Unable to load deleted users. Please try again." },
      { status: 500 },
    );
  }
}

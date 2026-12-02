import AreaAllocation from "@/models/AreaAllocation";
import Bill from "@/models/Bill";
import Customer from "@/models/Customer";
import RecoveryOfficer from "@/models/RecoveryOfficer";
import TransactionType from "@/models/TransactionType";
import { authOptions } from "@/lib/authOptions";
import connectDB from "@/lib/connectDB";
import { getBillBalance, getBillStatus } from "@/lib/billing";
import { getServerSession } from "next-auth";
import mongoose from "mongoose";
import { USER_ROLES } from "@/lib/userRoles";

const PAGE_SIZE = 200;
const CUSTOMER_FIELDS =
  "userNumber internetId name address cell1 cell2 status connectionType internetDays internetAmount internetDiscount internetCreditBalance cableAmount cableDiscount cableCreditBalance rechargeDate internetPackage cablePackage sublocality";

export async function GET(request) {
  const session = await getServerSession(authOptions);
  if (!session?.user) {
    return Response.json({ error: "Authentication required." }, { status: 401 });
  }
  if (
    ![USER_ROLES.ADMIN, USER_ROLES.RECOVERY_OFFICER].includes(
      session.user.role,
    )
  ) {
    return Response.json(
      { error: "Only Admins and Recovery Officers can download collection data." },
      { status: 403 },
    );
  }

  const cursor = request.nextUrl.searchParams.get("cursor");
  if (cursor && !mongoose.isValidObjectId(cursor)) {
    return Response.json({ error: "Invalid snapshot cursor." }, { status: 400 });
  }

  try {
    await connectDB();
    const filter = { deletedAt: null };
    if (cursor) filter._id = { $gt: new mongoose.Types.ObjectId(cursor) };

    if (session.user.role === USER_ROLES.RECOVERY_OFFICER) {
      if (!session.user.recoveryOfficerId) {
        return Response.json(
          { error: "Recovery Officer account is not linked." },
          { status: 403 },
        );
      }

      const officer = await RecoveryOfficer.findOne({
        _id: session.user.recoveryOfficerId,
        status: "ACTIVATED",
      }).select("_id");
      if (!officer) {
        return Response.json(
          { error: "Recovery Officer account is inactive." },
          { status: 403 },
        );
      }

      const allocation = await AreaAllocation.findOne({
        officer: officer._id,
      }).select("sublocalities");
      filter.sublocality = { $in: allocation?.sublocalities ?? [] };
    }

    const [customers, moreCustomers] = await Promise.all([
      Customer.find(filter)
        .select(CUSTOMER_FIELDS)
        .populate([
          { path: "internetPackage", select: "packageName salePrice" },
          { path: "cablePackage", select: "packageName salePrice" },
          { path: "sublocality", select: "sublocalityName" },
        ])
        .sort({ _id: 1 })
        .limit(PAGE_SIZE)
        .lean(),
      Customer.exists(
        cursor
          ? {
              ...filter,
              _id: { $gt: new mongoose.Types.ObjectId(cursor) },
            }
          : filter,
      ),
    ]);

    const customerIds = customers.map((customer) => customer._id);
    const bills = customerIds.length
      ? await Bill.find({
          customer: { $in: customerIds },
          deletedAt: null,
          $expr: {
            $gt: [
              {
                $subtract: [
                  "$netAmount",
                  {
                    $add: [
                      { $ifNull: ["$amountReceived", 0] },
                      { $ifNull: ["$creditApplied", 0] },
                    ],
                  },
                ],
              },
              0,
            ],
          },
        })
          .sort({ customer: 1, year: -1, month: -1 })
          .lean()
      : [];

    const transactionTypes = cursor
      ? []
      : await TransactionType.find({ status: "ACTIVATED" })
          .select("name title transactionType status")
          .sort({ title: 1 })
          .lean();

    const lastCustomer = customers[customers.length - 1];
    return Response.json({
      data: {
        customers,
        bills: bills.map((bill) => ({
          ...bill,
          balance: getBillBalance(bill),
          status: getBillStatus(bill),
        })),
        transactionTypes,
        nextCursor:
          moreCustomers && lastCustomer ? String(lastCustomer._id) : null,
        syncedAt: new Date().toISOString(),
      },
    });
  } catch (error) {
    console.error("Unable to prepare offline collection data:", error);
    return Response.json(
      { error: "Unable to download offline collection data. Please try again." },
      { status: 500 },
    );
  }
}

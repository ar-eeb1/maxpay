import mongoose from "mongoose";
import Bill from "@/models/Bill";
import Customer from "@/models/Customer";
import AreaAllocation from "@/models/AreaAllocation";
import RecoveryOfficer from "@/models/RecoveryOfficer";
import connectDB from "@/lib/connectDB";
import { billingErrorResponse, getBillBalance } from "@/lib/billing";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/authOptions";
import { USER_ROLES } from "@/lib/userRoles";

const USER_SUMMARY_POPULATE = [
  { path: "box", select: "boxNumber" },
  { path: "internetPackage", select: "packageName salePrice" },
  { path: "cablePackage", select: "packageName salePrice" },
  { path: "sublocality", select: "sublocalityName" },
];

function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export async function GET(request) {
  const params = request.nextUrl.searchParams;
  const search = params.get("search")?.trim() ?? "";
  const browse = params.get("browse") === "true";
  const areaId = params.get("areaId") ?? "";
  const status = params.get("status") || "ALL";
  const boxId = params.get("boxId") ?? "";
  const connectionType = params.get("connectionType") ?? "";
  if (
    (!browse && search.length < 2) ||
    (areaId && !mongoose.isValidObjectId(areaId)) ||
    (boxId && !mongoose.isValidObjectId(boxId)) ||
    !["ALL", "UNPAID", "PAID"].includes(status) ||
    (connectionType && !["INTERNET", "CABLE", "BOTH"].includes(connectionType))
  ) {
    if (!browse && search.length < 2) return Response.json({ data: [] });
    return Response.json({ error: "Choose valid collection filters." }, { status: 400 });
  }
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user) {
      return Response.json({ error: "Authentication required." }, { status: 401 });
    }
    if (session.user.role === USER_ROLES.CUSTOMER) {
      return Response.json({ error: "You cannot search customer records." }, { status: 403 });
    }
    await connectDB();
    const customerFilter = {
      deletedAt: null,
    };
    if (search) {
      const expression = new RegExp(escapeRegex(search), "i");
      const filters = [
        { internetId: expression },
        { name: expression },
        { address: expression },
      ];
      if (/^\d+$/.test(search)) {
        filters.push({ userNumber: Number(search) });
      }
      customerFilter.$or = filters;
    }
    if (areaId) customerFilter.sublocality = areaId;
    if (boxId) customerFilter.box = boxId;
    if (connectionType) customerFilter.connectionType = connectionType;
    if (session.user.role === USER_ROLES.RECOVERY_OFFICER) {
      if (!session.user.recoveryOfficerId) {
        return Response.json({ error: "Recovery Officer account is not linked." }, { status: 403 });
      }
      const officer = await RecoveryOfficer.findOne({
        _id: session.user.recoveryOfficerId,
        status: "ACTIVATED",
      }).select("_id");
      if (!officer) {
        return Response.json({ error: "Recovery Officer account is inactive." }, { status: 403 });
      }
      const allocation = await AreaAllocation.findOne({
        officer: officer._id,
      }).select("sublocalities");
      const allowedSublocalities = allocation?.sublocalities ?? [];
      if (
        areaId &&
        !allowedSublocalities.some((id) => String(id) === areaId)
      ) {
        return Response.json({ data: [] });
      }
      if (!areaId) {
        customerFilter.sublocality = { $in: allowedSublocalities };
      }
    } else if (session.user.role !== USER_ROLES.ADMIN) {
      return Response.json({ error: "You cannot search customer records." }, { status: 403 });
    }

    const users = await Customer.find(customerFilter)
      .select(
        "userNumber internetId name address cell1 status connectionType internetDays internetAmount internetDiscount internetCreditBalance cableAmount cableDiscount cableCreditBalance rechargeDate internetPackage cablePackage sublocality box",
      )
      .populate(USER_SUMMARY_POPULATE)
      .sort({ userNumber: 1 })
      .limit(browse ? 2000 : 30)
      .lean();

    const bills = users.length
      ? await Bill.find({
          customer: { $in: users.map((user) => user._id) },
          deletedAt: null,
        })
          .select("customer serviceType paymentType netAmount amountReceived creditApplied month year")
          .sort({ year: -1, month: -1, createdAt: -1 })
          .lean()
      : [];
    const billsByCustomer = new Map();
    for (const bill of bills) {
      const balance = getBillBalance(bill);
      if (balance <= 0) continue;

      const customerKey = String(bill.customer);
      const current = billsByCustomer.get(customerKey) ?? {
        dueAmount: 0,
        dueBillCount: 0,
        dueSummary: "",
      };
      current.dueAmount += balance;
      current.dueBillCount += 1;
      if (!current.dueSummary) {
        const collectionType = {
          MONTHLY: "Monthly",
          NEW_AMOUNT: "New Amount",
          RECHARGE: "Recharge",
        }[bill.paymentType] ?? bill.paymentType;
        const serviceType =
          bill.serviceType === "CABLE" ? "Cable" : "Internet";
        current.dueSummary = `${collectionType} ${serviceType} = ${balance}`;
      }
      billsByCustomer.set(customerKey, current);
    }

    const usersWithBalance = users.map((user) => {
      const due = billsByCustomer.get(String(user._id)) ?? {
        dueAmount: 0,
        dueBillCount: 0,
        dueSummary: "",
      };
      return {
        ...user,
        dueAmount: Math.round(due.dueAmount * 100) / 100,
        dueBillCount: due.dueBillCount,
        dueSummary: due.dueSummary,
        collectionStatus: due.dueAmount > 0 ? "UNPAID" : "PAID",
      };
    });
    const filteredUsers =
      status === "ALL"
        ? usersWithBalance
        : usersWithBalance.filter(
            (user) => user.collectionStatus === status,
          );

    return Response.json({ data: filteredUsers });
  } catch (error) {
    return billingErrorResponse(error, "Unable to search collection users:");
  }
}

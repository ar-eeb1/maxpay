import Customer from "@/models/Customer";
import AreaAllocation from "@/models/AreaAllocation";
import RecoveryOfficer from "@/models/RecoveryOfficer";
import connectDB from "@/lib/connectDB";
import { billingErrorResponse } from "@/lib/billing";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/authOptions";
import { USER_ROLES } from "@/lib/userRoles";

const USER_SUMMARY_POPULATE = [
  { path: "internetPackage", select: "packageName salePrice" },
  { path: "cablePackage", select: "packageName salePrice" },
  { path: "sublocality", select: "sublocalityName" },
];

function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export async function GET(request) {
  const search = request.nextUrl.searchParams.get("search")?.trim() ?? "";
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user) {
      return Response.json({ error: "Authentication required." }, { status: 401 });
    }
    if (session.user.role === USER_ROLES.CUSTOMER) {
      return Response.json({ error: "You cannot search customer records." }, { status: 403 });
    }
    if (search.length < 2) {
      return Response.json({ data: [] });
    }

    await connectDB();
    const expression = new RegExp(escapeRegex(search), "i");
    const filters = [
      { internetId: expression },
      { name: expression },
      { address: expression },
    ];
    if (/^\d+$/.test(search)) {
      filters.push({ userNumber: Number(search) });
    }

    const customerFilter = {
      deletedAt: null,
      $or: filters,
    };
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
      customerFilter.sublocality = { $in: allocation?.sublocalities ?? [] };
    } else if (session.user.role !== USER_ROLES.ADMIN) {
      return Response.json({ error: "You cannot search customer records." }, { status: 403 });
    }

    const users = await Customer.find(customerFilter)
      .select(
        "userNumber internetId name address cell1 status connectionType internetDays internetAmount internetDiscount internetCreditBalance cableAmount cableDiscount cableCreditBalance rechargeDate internetPackage cablePackage sublocality",
      )
      .populate(USER_SUMMARY_POPULATE)
      .sort({ userNumber: 1 })
      .limit(30)
      .lean();

    return Response.json({ data: users });
  } catch (error) {
    return billingErrorResponse(error, "Unable to search collection users:");
  }
}

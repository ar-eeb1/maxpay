import AreaAllocation from "@/models/AreaAllocation";
import RecoveryOfficer from "@/models/RecoveryOfficer";
import { USER_ROLES } from "@/lib/userRoles";

export async function getCollectionAccess(session, customer, mongoSession) {
  const user = session?.user;
  if (!user || !customer) {
    return { allowed: false, status: 401, error: "Authentication required." };
  }
  if (user.role === USER_ROLES.ADMIN) {
    return { allowed: true, officer: null };
  }
  if (user.role === USER_ROLES.CUSTOMER) {
    return String(user.customerId) === String(customer._id)
      ? { allowed: true, officer: null }
      : { allowed: false, status: 403, error: "You cannot access this customer." };
  }
  if (user.role !== USER_ROLES.RECOVERY_OFFICER || !user.recoveryOfficerId) {
    return { allowed: false, status: 403, error: "You cannot access this customer." };
  }

  let officerQuery = RecoveryOfficer.findOne({
    _id: user.recoveryOfficerId,
    status: "ACTIVATED",
  }).select("_id name operatorId cell");
  if (mongoSession) officerQuery = officerQuery.session(mongoSession);
  const officer = await officerQuery;
  if (!officer) {
    return { allowed: false, status: 403, error: "Recovery Officer account is inactive." };
  }

  let allocationQuery = AreaAllocation.findOne({
    officer: officer._id,
    sublocalities: customer.sublocality?._id ?? customer.sublocality,
  }).select("_id");
  if (mongoSession) allocationQuery = allocationQuery.session(mongoSession);
  const allocation = await allocationQuery;
  if (!allocation) {
    return { allowed: false, status: 403, error: "This customer is outside your assigned areas." };
  }

  return { allowed: true, officer };
}

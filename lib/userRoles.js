export const USER_ROLES = Object.freeze({
  ADMIN: "ADMIN",
  RECOVERY_OFFICER: "RECOVERY_OFFICER",
  CUSTOMER: "CUSTOMER",
});

export const USER_ROLE_OPTIONS = [
  { value: USER_ROLES.ADMIN, label: "Admin" },
  { value: USER_ROLES.RECOVERY_OFFICER, label: "Recovery Officer" },
  { value: USER_ROLES.CUSTOMER, label: "Customer" },
];

export function normalizeLoginId(role, value) {
  const loginId = String(value ?? "").trim();
  if (!loginId) return null;

  if (role === USER_ROLES.ADMIN) {
    return loginId.toLowerCase();
  }

  if (!/^\d+$/.test(loginId)) return null;
  const numericId = Number(loginId);
  return Number.isSafeInteger(numericId) && numericId > 0
    ? String(numericId)
    : null;
}

import bcrypt from "bcrypt";
import User from "@/models/User";
import { normalizeLoginId, USER_ROLES } from "@/lib/userRoles";

export class UserAccountError extends Error {
  constructor(status, message) {
    super(message);
    this.name = "UserAccountError";
    this.status = status;
  }
}

export function getPasswordValidationError(password) {
  if (password == null || password === "") return null;
  if (typeof password !== "string" || password.length < 8) {
    return "Password must be at least 8 characters.";
  }
  if (Buffer.byteLength(password, "utf8") > 72) {
    return "Password must not exceed 72 bytes.";
  }
  return null;
}

export async function hashLoginPassword(password) {
  const error = getPasswordValidationError(password);
  if (error) throw new UserAccountError(400, error);
  return bcrypt.hash(password, 12);
}

export async function syncLinkedUserAccount({
  role,
  referenceField,
  referenceId,
  loginId,
  name,
  password,
  status,
  session,
}) {
  const accountFilter = { role, [referenceField]: referenceId };
  let accountQuery = User.findOne(accountFilter).select("+passwordHash");
  if (session) accountQuery = accountQuery.session(session);
  const account = await accountQuery;

  if (!account && !password) return null;

  const normalizedLoginId = normalizeLoginId(role, loginId);
  if (!normalizedLoginId) {
    throw new UserAccountError(
      400,
      role === USER_ROLES.RECOVERY_OFFICER
        ? "A numeric Operator ID is required to create or retain this login."
        : "A numeric User ID is required to create this login.",
    );
  }

  const passwordError = getPasswordValidationError(password);
  if (passwordError) throw new UserAccountError(400, passwordError);

  const linkedAccount =
    account ??
    new User({
      role,
      [referenceField]: referenceId,
    });

  linkedAccount.loginId = normalizedLoginId;
  linkedAccount.name = name;
  linkedAccount.status = status;
  if (password) {
    linkedAccount.passwordHash = await hashLoginPassword(password);
  }
  await linkedAccount.save(session ? { session } : undefined);

  return linkedAccount;
}

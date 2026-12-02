import bcrypt from "bcrypt";
import CredentialsProvider from "next-auth/providers/credentials";
import RecoveryOfficer from "@/models/RecoveryOfficer";
import User from "@/models/User";
import connectDB from "@/lib/connectDB";
import { normalizeLoginId, USER_ROLES } from "@/lib/userRoles";
import { verifyOperatorPassword } from "@/lib/operatorPasswords";

async function getAccount(role, loginId, password) {
  const account = await User.findOne({
    role,
    loginId,
    status: "ACTIVATED",
  }).select("+passwordHash");

  if (account) {
    return (await bcrypt.compare(password, account.passwordHash))
      ? account
      : null;
  }

  if (role !== USER_ROLES.RECOVERY_OFFICER) return null;

  const officer = await RecoveryOfficer.findOne({
    operatorId: Number(loginId),
    status: "ACTIVATED",
  }).select("+passwordHash");
  if (
    !officer?.passwordHash ||
    !(await verifyOperatorPassword(password, officer.passwordHash))
  ) {
    return null;
  }

  const passwordHash = await bcrypt.hash(password, 12);
  let migratedAccount;
  try {
    [migratedAccount] = await User.create([
      {
        role,
        loginId,
        name: officer.name,
        passwordHash,
        status: "ACTIVATED",
        recoveryOfficer: officer._id,
      },
    ]);
  } catch (error) {
    if (error?.code !== 11000) throw error;
    migratedAccount = await User.findOne({
      role,
      loginId,
      status: "ACTIVATED",
    }).select("+passwordHash");
    if (
      !migratedAccount ||
      !(await bcrypt.compare(password, migratedAccount.passwordHash))
    ) {
      return null;
    }
  }

  await RecoveryOfficer.updateOne(
    { _id: officer._id },
    { $unset: { passwordHash: 1 } },
  );
  return migratedAccount;
}

export const authOptions = {
  secret: process.env.NEXTAUTH_SECRET,
  pages: { signIn: "/sign-in" },
  session: { strategy: "jwt" },
  providers: [
    CredentialsProvider({
      name: "MaxPay",
      credentials: {
        role: { label: "Role", type: "text" },
        loginId: { label: "Email or ID", type: "text" },
        password: { label: "Password", type: "password" },
      },
      async authorize(credentials) {
        const role = credentials?.role;
        const loginId = normalizeLoginId(role, credentials?.loginId);
        const password = credentials?.password;

        if (
          !Object.values(USER_ROLES).includes(role) ||
          !loginId ||
          typeof password !== "string" ||
          password.length === 0
        ) {
          return null;
        }

        await connectDB();
        const account = await getAccount(role, loginId, password);
        if (!account) return null;

        return {
          id: String(account._id),
          name: account.name,
          role: account.role,
          customerId: account.customer ? String(account.customer) : null,
          recoveryOfficerId: account.recoveryOfficer
            ? String(account.recoveryOfficer)
            : null,
        };
      },
    }),
  ],
  callbacks: {
    async jwt({ token, user }) {
      if (user) {
        token.role = user.role;
        token.customerId = user.customerId;
        token.recoveryOfficerId = user.recoveryOfficerId;
      }
      return token;
    },
    async session({ session, token }) {
      if (session.user) {
        session.user.id = token.sub;
        session.user.role = token.role;
        session.user.customerId = token.customerId ?? null;
        session.user.recoveryOfficerId = token.recoveryOfficerId ?? null;
      }
      return session;
    },
  },
};

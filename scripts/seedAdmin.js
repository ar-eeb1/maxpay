import nextEnv from "@next/env";
import bcrypt from "bcrypt";
import mongoose from "mongoose";
import User from "../models/User.js";
import { USER_ROLES } from "../lib/userRoles.js";

nextEnv.loadEnvConfig(process.cwd());

async function seedAdmin() {
  const email = process.env.ADMIN_EMAIL?.trim().toLowerCase();
  const password = process.env.ADMIN_PASSWORD;
  const name = process.env.ADMIN_NAME?.trim() || "Admin";

  if (!email || !password) {
    throw new Error("Set ADMIN_EMAIL and ADMIN_PASSWORD before seeding Admin.");
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new Error("ADMIN_EMAIL must be a valid email address.");
  }
  if (password.length < 8 || Buffer.byteLength(password, "utf8") > 72) {
    throw new Error("ADMIN_PASSWORD must be 8–72 bytes long.");
  }
  if (!process.env.MONGODB_URI) {
    throw new Error("MONGODB_URI is not defined.");
  }

  await mongoose.connect(process.env.MONGODB_URI);
  const existingAdmin = await User.exists({
    role: USER_ROLES.ADMIN,
    loginId: email,
  });
  if (existingAdmin) {
    throw new Error("An Admin account with this email already exists.");
  }

  await User.create({
    role: USER_ROLES.ADMIN,
    loginId: email,
    name,
    passwordHash: await bcrypt.hash(password, 12),
    status: "ACTIVATED",
  });
  console.log("Admin account created. Sign in with ADMIN_EMAIL.");
}

seedAdmin()
  .catch((error) => {
    console.error("Unable to seed Admin:", error.message);
    process.exitCode = 1;
  })
  .finally(async () => {
    await mongoose.disconnect();
  });

import {
  randomBytes,
  scrypt as scryptCallback,
  timingSafeEqual,
} from "node:crypto";
import { promisify } from "node:util";

const scrypt = promisify(scryptCallback);

export async function hashOperatorPassword(password) {
  const salt = randomBytes(16).toString("hex");
  const derivedKey = await scrypt(password, salt, 64);

  return `${salt}:${Buffer.from(derivedKey).toString("hex")}`;
}

export async function verifyOperatorPassword(password, passwordHash) {
  if (typeof password !== "string" || typeof passwordHash !== "string") {
    return false;
  }

  const [salt, storedKey, ...extra] = passwordHash.split(":");
  if (
    extra.length > 0 ||
    !/^[\da-f]{32}$/i.test(salt ?? "") ||
    !/^[\da-f]{128}$/i.test(storedKey ?? "")
  ) {
    return false;
  }

  const expectedKey = Buffer.from(storedKey, "hex");
  const actualKey = Buffer.from(await scrypt(password, salt, expectedKey.length));
  return timingSafeEqual(actualKey, expectedKey);
}

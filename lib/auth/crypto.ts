import argon2, { type HashOptions } from "argon2";
import {
  createCipheriv,
  createDecipheriv,
  createHash,
  createHmac,
  randomBytes,
  timingSafeEqual,
} from "node:crypto";

const ARGON2_OPTIONS: HashOptions = {
  type: argon2.argon2id,
  memoryCost: 19_456,
  timeCost: 2,
  parallelism: 1,
  hashLength: 32,
};

function encryptionKey(): Buffer {
  const value = process.env.TOTP_ENCRYPTION_KEY;

  if (!value || !/^[\da-fA-F]{64}$/.test(value)) {
    throw new Error("TOTP_ENCRYPTION_KEY must be a 32-byte key encoded as 64 hexadecimal characters.");
  }

  return Buffer.from(value, "hex");
}

export function validatePassword(password: string): string | null {
  if (password.length < 10) {
    return "Password harus memiliki minimal 10 karakter.";
  }

  if (password.length > 200) {
    return "Password tidak boleh lebih dari 200 karakter.";
  }

  return null;
}

export function hashPassword(password: string): Promise<string> {
  const policyError = validatePassword(password);
  if (policyError) {
    throw new Error(policyError);
  }

  return argon2.hash(password, ARGON2_OPTIONS);
}

export function hashPasswordForMigration(password: string): Promise<string> {
  if (password.length > 200) {
    throw new Error("Legacy password exceeds the supported maximum length.");
  }

  return argon2.hash(password, ARGON2_OPTIONS);
}

export async function verifyPassword(
  password: string,
  encodedHash: string,
): Promise<boolean> {
  const isArgon2idHash =
    /^\$argon2id\$v=19\$(?:m=\d+,p=\d+,t=\d+|m=\d+,t=\d+,p=\d+)\$[A-Za-z0-9+/]+=*\$[A-Za-z0-9+/]+=*$/.test(
      encodedHash,
    );

  if (!isArgon2idHash || password.length > 200) {
    return false;
  }

  return argon2.verify(encodedHash, password);
}

export function verifyLegacyPassword(
  password: string,
  salt: string,
  expectedHash: string,
): boolean {
  const pepper = process.env.LEGACY_PASSWORD_PEPPER;
  if (!pepper) {
    throw new Error(
      "LEGACY_PASSWORD_PEPPER is required to verify an imported legacy password.",
    );
  }
  if (
    password.length > 200 ||
    salt.length > 256 ||
    !/^[\da-fA-F]{64}$/.test(expectedHash)
  ) {
    return false;
  }

  const key = Buffer.from(`${pepper}:${salt}`, "utf8");
  let digest = createHmac("sha256", key)
    .update(`${salt}:${password}`, "utf8")
    .digest();

  for (let iteration = 1; iteration < 1200; iteration += 1) {
    digest = createHmac("sha256", key).update(digest).digest();
  }

  const expected = Buffer.from(expectedHash, "hex");
  return expected.length === digest.length && timingSafeEqual(digest, expected);
}

export async function hashRecoveryCode(code: string): Promise<string> {
  const normalized = code.replaceAll("-", "").trim().toUpperCase();
  if (!/^[\dA-F]{20}$/.test(normalized)) {
    throw new Error("Recovery code has an invalid format.");
  }

  return argon2.hash(normalized, ARGON2_OPTIONS);
}

export async function verifyRecoveryCode(
  code: string,
  encodedHash: string,
): Promise<boolean> {
  const normalized = code.replaceAll("-", "").trim().toUpperCase();
  if (
    !/^[\dA-F]{20}$/.test(normalized) ||
    !encodedHash.startsWith("$argon2id$")
  ) {
    return false;
  }

  return argon2.verify(encodedHash, normalized);
}

export function encryptTotpSecret(secret: string): string {
  if (!secret || secret.length > 256) {
    throw new Error("Invalid TOTP secret.");
  }

  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", encryptionKey(), iv);
  const ciphertext = Buffer.concat([
    cipher.update(secret, "utf8"),
    cipher.final(),
  ]);
  const tag = cipher.getAuthTag();

  return [
    "v1",
    iv.toString("base64url"),
    tag.toString("base64url"),
    ciphertext.toString("base64url"),
  ].join(".");
}

export function decryptTotpSecret(encrypted: string): string {
  const [version, encodedIv, encodedTag, encodedCiphertext, extra] =
    encrypted.split(".");

  if (
    version !== "v1" ||
    !encodedIv ||
    !encodedTag ||
    !encodedCiphertext ||
    extra !== undefined
  ) {
    throw new Error("Stored TOTP secret has an unsupported encrypted format.");
  }

  const iv = Buffer.from(encodedIv, "base64url");
  const tag = Buffer.from(encodedTag, "base64url");
  const ciphertext = Buffer.from(encodedCiphertext, "base64url");

  if (iv.length !== 12 || tag.length !== 16 || ciphertext.length === 0) {
    throw new Error("Stored TOTP secret has invalid encrypted data.");
  }

  const decipher = createDecipheriv("aes-256-gcm", encryptionKey(), iv);
  decipher.setAuthTag(tag);

  return Buffer.concat([
    decipher.update(ciphertext),
    decipher.final(),
  ]).toString("utf8");
}

export function hashOpaqueToken(token: string): string {
  return createHash("sha256").update(token, "utf8").digest("hex");
}

export function hashThrottleIdentifier(identifier: string): string {
  return createHmac("sha256", encryptionKey())
    .update("dashboard-cod-qris:login-throttle:v1\0", "utf8")
    .update(identifier, "utf8")
    .digest("hex");
}

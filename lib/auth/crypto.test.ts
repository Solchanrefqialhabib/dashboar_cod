import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { test } from "node:test";
import { generate } from "otplib";
import {
  decryptTotpSecret,
  encryptTotpSecret,
  hashPassword,
  hashRecoveryCode,
  validatePassword,
  verifyLegacyPassword,
  verifyPassword,
  verifyRecoveryCode,
} from "./crypto";
import { createTotpSecret, verifyTotpCode } from "./totp";

test("TOTP secrets are authenticated-encrypted and reject tampering", () => {
  const previousKey = process.env.TOTP_ENCRYPTION_KEY;
  process.env.TOTP_ENCRYPTION_KEY =
    "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef";

  try {
    const secret = "JBSWY3DPEHPK3PXP";
    const encrypted = encryptTotpSecret(secret);

    assert.notEqual(encrypted, secret);
    assert.equal(decryptTotpSecret(encrypted), secret);
    const parts = encrypted.split(".");
    const replacement = parts[2][0] === "A" ? "B" : "A";
    parts[2] = `${replacement}${parts[2].slice(1)}`;
    assert.throws(() => decryptTotpSecret(parts.join(".")));
  } finally {
    if (previousKey === undefined) {
      delete process.env.TOTP_ENCRYPTION_KEY;
    } else {
      process.env.TOTP_ENCRYPTION_KEY = previousKey;
    }
  }
});

test("Argon2id password hashing verifies only the matching password", async () => {
  assert.equal(validatePassword("short"), "Password harus memiliki minimal 10 karakter.");

  const hash = await hashPassword("correct-horse-123");
  assert.match(hash, /^\$argon2id\$/);
  assert.equal(await verifyPassword("correct-horse-123", hash), true);
  assert.equal(await verifyPassword("wrong-password", hash), false);
});

test("legacy GAS HMAC password hashes can be verified for one-time upgrade", () => {
  const password = "legacy-password-123";
  const salt = "0123456789abcdef0123456789abcdef";
  const pepper = "legacy-pepper-only-for-this-test";
  const key = Buffer.from(`${pepper}:${salt}`, "utf8");
  let digest = createHmac("sha256", key)
    .update(`${salt}:${password}`, "utf8")
    .digest();

  for (let iteration = 1; iteration < 1200; iteration += 1) {
    digest = createHmac("sha256", key).update(digest).digest();
  }

  const previousPepper = process.env.LEGACY_PASSWORD_PEPPER;
  process.env.LEGACY_PASSWORD_PEPPER = pepper;
  try {
    assert.equal(
      verifyLegacyPassword(password, salt, digest.toString("hex")),
      true,
    );
    assert.equal(
      verifyLegacyPassword("incorrect-password", salt, digest.toString("hex")),
      false,
    );
  } finally {
    if (previousPepper === undefined) {
      delete process.env.LEGACY_PASSWORD_PEPPER;
    } else {
      process.env.LEGACY_PASSWORD_PEPPER = previousPepper;
    }
  }
});

test("TOTP validation accepts the current six-digit time step only", async () => {
  const secret = createTotpSecret();
  const now = new Date(1_700_000_000_000);
  const epoch = Math.floor(now.getTime() / 1000);
  const token = await generate({
    secret,
    epoch,
    digits: 6,
    period: 30,
  });
  const wrongToken = `${token.slice(0, 5)}${(Number(token[5]) + 1) % 10}`;

  assert.equal(
    await verifyTotpCode(secret, token, now),
    Math.floor(epoch / 30),
  );
  assert.equal(await verifyTotpCode(secret, wrongToken, now), null);
  assert.equal(await verifyTotpCode(secret, "12345", now), null);
});

test("recovery codes are stored as Argon2id hashes and match by value", async () => {
  const code = "ABCD-EF01-2345-6789-ABCD";
  const hash = await hashRecoveryCode(code);

  assert.match(hash, /^\$argon2id\$/);
  assert.equal(await verifyRecoveryCode(code, hash), true);
  assert.equal(await verifyRecoveryCode("FFFF-FFFF-FFFF-FFFF-FFFF", hash), false);
});

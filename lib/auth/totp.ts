import { generateSecret, generateURI, verify } from "otplib";

export function createTotpSecret(): string {
  return generateSecret({ length: 20 });
}

export function createTotpUri(secret: string, email: string): string {
  return generateURI({
    issuer: "Dashboard COD & QRIS BCA",
    label: email,
    secret,
    algorithm: "sha1",
    digits: 6,
    period: 30,
  });
}

export async function verifyTotpCode(
  secret: string,
  token: string,
  now: Date = new Date(),
): Promise<number | null> {
  if (!/^\d{6}$/.test(token)) {
    return null;
  }

  const result = await verify({
    secret,
    token,
    epoch: Math.floor(now.getTime() / 1000),
    epochTolerance: 30,
    digits: 6,
    period: 30,
  });

  return result.valid
    ? Math.floor(now.getTime() / 30_000) + result.delta
    : null;
}

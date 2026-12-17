import { randomBytes } from "node:crypto";
import { prisma } from "@/lib/prisma";
import { hashRecoveryCode } from "./crypto";

const RECOVERY_CODE_COUNT = 10;

export async function generateRecoveryCodes(): Promise<{
  codes: string[];
  hashes: string[];
}> {
  const codes = Array.from({ length: RECOVERY_CODE_COUNT }, () => {
    const raw = randomBytes(10).toString("hex").toUpperCase();
    return Array.from({ length: 5 }, (_, index) =>
      raw.slice(index * 4, index * 4 + 4),
    ).join("-");
  });
  const codeHashes: string[] = [];

  for (const code of codes) {
    codeHashes.push(await hashRecoveryCode(code));
  }

  return { codes, hashes: codeHashes };
}

export async function replaceRecoveryCodes(userId: string): Promise<string[]> {
  const { codes, hashes } = await generateRecoveryCodes();

  await prisma.$transaction(async (transaction) => {
    await transaction.recoveryCode.deleteMany({
      where: { userId, usedAt: null },
    });
    await transaction.recoveryCode.createMany({
      data: hashes.map((codeHash) => ({ userId, codeHash })),
    });
  });

  return codes;
}

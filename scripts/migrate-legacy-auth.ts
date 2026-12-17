import "dotenv/config";
import { prisma } from "../lib/prisma";
import { encryptTotpSecret, hashRecoveryCode } from "../lib/auth/crypto";

async function migrateLegacyAuthData(): Promise<void> {
  const users = await prisma.user.findMany({
    where: {
      OR: [
        { legacyTotpSecret: { not: null } },
        { legacyRecoveryCodes: { isEmpty: false } },
      ],
    },
    select: {
      id: true,
      legacyTotpSecret: true,
      totpSecretEncrypted: true,
      legacyRecoveryCodes: true,
    },
  });

  let migratedTotpSecrets = 0;
  let migratedRecoveryCodes = 0;

  for (const user of users) {
    const secret =
      user.legacyTotpSecret && !user.totpSecretEncrypted
        ? user.legacyTotpSecret.startsWith("v1.")
          ? user.legacyTotpSecret
          : encryptTotpSecret(user.legacyTotpSecret)
        : user.totpSecretEncrypted;

    const legacyCodes = [...new Set(user.legacyRecoveryCodes)];
    const hashedCodes: string[] = [];
    for (const code of legacyCodes) {
      hashedCodes.push(await hashRecoveryCode(code));
    }

    await prisma.$transaction(async (transaction) => {
      if (hashedCodes.length > 0) {
        await transaction.recoveryCode.createMany({
          data: hashedCodes.map((codeHash) => ({
            userId: user.id,
            codeHash,
          })),
        });
      }

      await transaction.user.update({
        where: { id: user.id },
        data: {
          ...(user.legacyTotpSecret && !user.totpSecretEncrypted
            ? { totpSecretEncrypted: secret }
            : {}),
          legacyTotpSecret: null,
          legacyRecoveryCodes: [],
        },
      });
    });

    if (user.legacyTotpSecret && !user.totpSecretEncrypted) {
      migratedTotpSecrets += 1;
    }
    migratedRecoveryCodes += hashedCodes.length;
  }

  console.info(
    `Migrated ${migratedTotpSecrets} TOTP secret(s) and ${migratedRecoveryCodes} recovery code(s).`,
  );
}

migrateLegacyAuthData()
  .catch(() => {
    console.error(
      "Legacy authentication data migration failed; inspect the database and retry after correcting the reported issue.",
    );
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });

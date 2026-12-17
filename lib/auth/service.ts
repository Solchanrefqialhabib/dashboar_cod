import { randomBytes } from "node:crypto";
import { prisma } from "@/lib/prisma";
import {
  decryptTotpSecret,
  encryptTotpSecret,
  hashOpaqueToken,
  hashThrottleIdentifier,
  hashPasswordForMigration,
  validatePassword,
  verifyPassword,
  verifyLegacyPassword,
  verifyRecoveryCode,
} from "./crypto";
import {
  createTotpSecret,
  createTotpUri,
  verifyTotpCode,
} from "./totp";
import { generateRecoveryCodes } from "./recovery";

const CHALLENGE_LIFETIME_MS = 5 * 60 * 1000;
export const TOTP_ENROLLMENT_LIFETIME_MS = 24 * 60 * 60 * 1000;
const CHALLENGE_ATTEMPT_LIMIT = 5;
const IDLE_SESSION_MS = 30 * 60 * 1000;
const ABSOLUTE_SESSION_MS = 6 * 60 * 60 * 1000;
const SESSION_TOUCH_INTERVAL_MS = 60 * 1000;

export const SESSION_COOKIE_NAME =
  process.env.NODE_ENV === "production"
    ? "__Host-cod_session"
    : "cod_session";

type ThrottleState = {
  failures: number;
  lockedUntil: Date | null;
};

type LoginUser = {
  id: string;
  name: string;
  email: string;
  avatarDataUrl: string | null;
  role: "ADMIN" | "STAF" | "VIEWER";
  mustChangePassword: boolean;
};

export type PasswordLoginResult =
  | { kind: "invalid" }
  | { kind: "locked"; lockedUntil: Date }
  | { kind: "totp_setup_required" }
  | { kind: "challenge"; challenge: string; expiresAt: Date };

export type TotpLoginResult =
  | { kind: "invalid" }
  | { kind: "locked"; lockedUntil: Date }
  | {
      kind: "authenticated";
      sessionToken: string;
      expiresAt: Date;
      user: LoginUser;
    };

export type TotpEnrollmentStartResult =
  | { kind: "invalid" }
  | { kind: "locked"; lockedUntil: Date }
  | { kind: "enrollment"; secret: string; uri: string };

export type TotpEnrollmentResult =
  | { kind: "invalid" }
  | { kind: "locked"; lockedUntil: Date }
  | {
      kind: "authenticated";
      sessionToken: string;
      expiresAt: Date;
      recoveryCodes: string[];
      user: LoginUser;
    };

export type AuthenticatedSession = {
  id: string;
  name: string;
  email: string;
  avatarDataUrl: string | null;
  role: LoginUser["role"];
  mustChangePassword: boolean;
};

function normalizedEmail(email: string): string {
  return email.trim().toLowerCase();
}

function throttleKey(email: string): string {
  return hashThrottleIdentifier(normalizedEmail(email));
}

function lockedUntilFrom(
  state: Pick<ThrottleState, "lockedUntil"> | null,
): Date | null {
  return state?.lockedUntil && state.lockedUntil.getTime() > Date.now()
    ? state.lockedUntil
    : null;
}

async function getThrottleState(email: string): Promise<ThrottleState | null> {
  return prisma.loginThrottle.findUnique({
    where: { keyHash: throttleKey(email) },
    select: { failures: true, lockedUntil: true },
  });
}

async function recordFailure(
  email: string,
  userId: string | null,
  action: string,
  challengeId?: string,
  challengePurpose: "LOGIN" | "TOTP_ENROLLMENT" = "LOGIN",
): Promise<{ lockedUntil: Date | null; challengeAccepted: boolean }> {
  const keyHash = throttleKey(email);

  return prisma.$transaction(async (transaction) => {
    if (challengeId) {
      const updated = await transaction.authChallenge.updateMany({
        where: {
          id: challengeId,
          purpose: challengePurpose,
          consumedAt: null,
          expiresAt: { gt: new Date() },
          attempts: { lt: CHALLENGE_ATTEMPT_LIMIT },
        },
        data: { attempts: { increment: 1 } },
      });

      if (updated.count !== 1) {
        return { lockedUntil: null, challengeAccepted: false };
      }

      const challenge = await transaction.authChallenge.findUnique({
        where: { id: challengeId },
        select: { attempts: true },
      });

      if (challenge && challenge.attempts >= CHALLENGE_ATTEMPT_LIMIT) {
        await transaction.authChallenge.updateMany({
          where: { id: challengeId, consumedAt: null },
          data: { consumedAt: new Date() },
        });
      }
    }

    const rows = await transaction.$queryRaw<ThrottleState[]>`
      INSERT INTO "LoginThrottle"
        ("keyHash", "failures", "windowStartedAt", "lockedUntil", "expiresAt", "updatedAt")
      VALUES
        (${keyHash}, 1, CURRENT_TIMESTAMP, NULL,
         CURRENT_TIMESTAMP + INTERVAL '24 hours', CURRENT_TIMESTAMP)
      ON CONFLICT ("keyHash") DO UPDATE SET
        "failures" = CASE
          WHEN "LoginThrottle"."windowStartedAt" <= CURRENT_TIMESTAMP - INTERVAL '15 minutes'
            THEN 1
          ELSE "LoginThrottle"."failures" + 1
        END,
        "windowStartedAt" = CASE
          WHEN "LoginThrottle"."windowStartedAt" <= CURRENT_TIMESTAMP - INTERVAL '15 minutes'
            THEN CURRENT_TIMESTAMP
          ELSE "LoginThrottle"."windowStartedAt"
        END,
        "lockedUntil" = CASE
          WHEN (
            CASE
              WHEN "LoginThrottle"."windowStartedAt" <= CURRENT_TIMESTAMP - INTERVAL '15 minutes'
                THEN 1
              ELSE "LoginThrottle"."failures" + 1
            END
          ) >= 5
            THEN CURRENT_TIMESTAMP + INTERVAL '15 minutes'
          ELSE NULL
        END,
        "expiresAt" = CURRENT_TIMESTAMP + INTERVAL '24 hours',
        "updatedAt" = CURRENT_TIMESTAMP
      RETURNING "failures", "lockedUntil"
    `;
    const state = rows[0];

    if (!state) {
      throw new Error("Login throttle update did not return a row.");
    }

    await transaction.authAuditEvent.create({
      data: { userId, action, succeeded: false },
    });

    return {
      lockedUntil: lockedUntilFrom(state),
      challengeAccepted: true,
    };
  });
}

function generateOpaqueToken(): string {
  return randomBytes(32).toString("base64url");
}

export function normalizeLoginEmail(value: unknown): string | null {
  if (typeof value !== "string") {
    return null;
  }

  const email = normalizedEmail(value);
  if (
    email.length > 254 ||
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
  ) {
    return null;
  }

  return email;
}

export async function startPasswordLogin(
  email: string,
  password: string,
): Promise<PasswordLoginResult> {
  const existingThrottle = await getThrottleState(email);
  const existingLock = lockedUntilFrom(existingThrottle);
  if (existingLock) {
    return { kind: "locked", lockedUntil: existingLock };
  }

  const user = await prisma.user.findUnique({
    where: { email },
    select: {
      id: true,
      isActive: true,
      passwordHash: true,
      passwordHashVersion: true,
      legacyPasswordSalt: true,
      mustChangePassword: true,
      totpEnabled: true,
      totpSecretEncrypted: true,
    },
  });

  let passwordMatches = false;
  let migratedPasswordHash: string | undefined;
  if (user?.passwordHashVersion === 1) {
    passwordMatches = await verifyPassword(password, user.passwordHash);
  } else if (
    user?.passwordHashVersion === 0 &&
    user.legacyPasswordSalt
  ) {
    passwordMatches = verifyLegacyPassword(
      password,
      user.legacyPasswordSalt,
      user.passwordHash,
    );
    migratedPasswordHash = await hashPasswordForMigration(password);
  } else {
    await hashPasswordForMigration(password);
  }

  if (!user || !user.isActive || !passwordMatches) {
    const failure = await recordFailure(
      email,
      user?.id ?? null,
      "LOGIN_PASSWORD_DENIED",
    );

    return failure.lockedUntil
      ? { kind: "locked", lockedUntil: failure.lockedUntil }
      : { kind: "invalid" };
  }

  if (user.passwordHashVersion === 0 && user.legacyPasswordSalt) {
    const upgradedHash =
      migratedPasswordHash ?? (await hashPasswordForMigration(password));
    const changed = await prisma.$transaction(async (transaction) => {
      const updated = await transaction.user.updateMany({
        where: {
          id: user.id,
          passwordHashVersion: 0,
          passwordHash: user.passwordHash,
          legacyPasswordSalt: user.legacyPasswordSalt,
        },
        data: {
          passwordHash: upgradedHash,
          passwordHashVersion: 1,
          legacyPasswordSalt: null,
          mustChangePassword:
            user.mustChangePassword || validatePassword(password) !== null,
        },
      });

      if (updated.count === 1) {
        await transaction.authAuditEvent.create({
          data: {
            userId: user.id,
            action: "PASSWORD_HASH_UPGRADED",
            succeeded: true,
          },
        });
        return true;
      }

      const currentUser = await transaction.user.findUnique({
        where: { id: user.id },
        select: { passwordHash: true, passwordHashVersion: true },
      });

      return currentUser?.passwordHashVersion === 1
        ? verifyPassword(password, currentUser.passwordHash)
        : false;
    });

    if (!changed) {
      const failure = await recordFailure(
        email,
        user.id,
        "LOGIN_PASSWORD_DENIED",
      );
      return failure.lockedUntil
        ? { kind: "locked", lockedUntil: failure.lockedUntil }
        : { kind: "invalid" };
    }
  }

  if (!user.totpEnabled || !user.totpSecretEncrypted) {
    await prisma.authAuditEvent.create({
      data: {
        userId: user.id,
        action: "LOGIN_DENIED_TOTP_NOT_ENROLLED",
        succeeded: false,
      },
    });
    return { kind: "totp_setup_required" };
  }

  const latestThrottle = lockedUntilFrom(await getThrottleState(email));
  if (latestThrottle) {
    return { kind: "locked", lockedUntil: latestThrottle };
  }

  const challenge = generateOpaqueToken();
  const expiresAt = new Date(Date.now() + CHALLENGE_LIFETIME_MS);

  await prisma.$transaction([
    prisma.authChallenge.create({
      data: {
        userId: user.id,
        tokenHash: hashOpaqueToken(challenge),
        purpose: "LOGIN",
        expiresAt,
      },
    }),
    prisma.authAuditEvent.create({
      data: {
        userId: user.id,
        action: "LOGIN_PASSWORD_ACCEPTED",
        succeeded: true,
      },
    }),
  ]);

  return { kind: "challenge", challenge, expiresAt };
}

export async function startTotpEnrollment(
  enrollmentToken: string,
): Promise<TotpEnrollmentStartResult> {
  if (!/^[A-Za-z0-9_-]{43}$/.test(enrollmentToken)) {
    return { kind: "invalid" };
  }

  const challenge = await prisma.authChallenge.findUnique({
    where: { tokenHash: hashOpaqueToken(enrollmentToken) },
    include: {
      user: {
        select: {
          id: true,
          email: true,
          isActive: true,
          totpEnabled: true,
        },
      },
    },
  });
  const now = new Date();

  if (
    !challenge ||
    challenge.purpose !== "TOTP_ENROLLMENT" ||
    challenge.consumedAt ||
    challenge.expiresAt <= now ||
    challenge.attempts >= CHALLENGE_ATTEMPT_LIMIT ||
    !challenge.user.isActive ||
    challenge.user.totpEnabled
  ) {
    return { kind: "invalid" };
  }

  const activeLock = lockedUntilFrom(
    await getThrottleState(challenge.user.email),
  );
  if (activeLock) {
    return { kind: "locked", lockedUntil: activeLock };
  }

  let encryptedSecret = challenge.totpSecretEncrypted;
  if (!encryptedSecret) {
    const candidate = encryptTotpSecret(createTotpSecret());
    const saved = await prisma.authChallenge.updateMany({
      where: {
        id: challenge.id,
        purpose: "TOTP_ENROLLMENT",
        consumedAt: null,
        expiresAt: { gt: now },
        attempts: { lt: CHALLENGE_ATTEMPT_LIMIT },
        totpSecretEncrypted: null,
      },
      data: { totpSecretEncrypted: candidate },
    });

    if (saved.count === 1) {
      encryptedSecret = candidate;
    } else {
      const current = await prisma.authChallenge.findUnique({
        where: { id: challenge.id },
        select: { totpSecretEncrypted: true },
      });
      encryptedSecret = current?.totpSecretEncrypted ?? null;
    }
  }

  if (!encryptedSecret) {
    return { kind: "invalid" };
  }

  const secret = decryptTotpSecret(encryptedSecret);
  return {
    kind: "enrollment",
    secret,
    uri: createTotpUri(secret, challenge.user.email),
  };
}

export async function completeTotpEnrollment(
  enrollmentToken: string,
  code: string,
): Promise<TotpEnrollmentResult> {
  if (
    !/^[A-Za-z0-9_-]{43}$/.test(enrollmentToken) ||
    !/^\d{6}$/.test(code)
  ) {
    return { kind: "invalid" };
  }

  const challenge = await prisma.authChallenge.findUnique({
    where: { tokenHash: hashOpaqueToken(enrollmentToken) },
    include: {
      user: {
        select: {
          id: true,
          name: true,
          email: true,
          avatarDataUrl: true,
          role: true,
          isActive: true,
          mustChangePassword: true,
          totpEnabled: true,
        },
      },
    },
  });
  const now = new Date();

  if (
    !challenge ||
    challenge.purpose !== "TOTP_ENROLLMENT" ||
    challenge.consumedAt ||
    challenge.expiresAt <= now ||
    challenge.attempts >= CHALLENGE_ATTEMPT_LIMIT ||
    !challenge.totpSecretEncrypted ||
    !challenge.user.isActive ||
    challenge.user.totpEnabled
  ) {
    return { kind: "invalid" };
  }

  const activeLock = lockedUntilFrom(
    await getThrottleState(challenge.user.email),
  );
  if (activeLock) {
    return { kind: "locked", lockedUntil: activeLock };
  }

  const secret = decryptTotpSecret(challenge.totpSecretEncrypted);
  const timeStep = await verifyTotpCode(secret, code, now);
  if (timeStep === null) {
    const failure = await recordFailure(
      challenge.user.email,
      challenge.user.id,
      "TOTP_ENROLLMENT_DENIED",
      challenge.id,
      "TOTP_ENROLLMENT",
    );
    if (!failure.challengeAccepted) {
      return { kind: "invalid" };
    }

    return failure.lockedUntil
      ? { kind: "locked", lockedUntil: failure.lockedUntil }
      : { kind: "invalid" };
  }

  const { codes: recoveryCodes, hashes: recoveryCodeHashes } =
    await generateRecoveryCodes();
  const sessionToken = generateOpaqueToken();
  const sessionExpiresAt = new Date(Date.now() + ABSOLUTE_SESSION_MS);

  const result = await prisma.$transaction(async (transaction) => {
    const throttle = await transaction.loginThrottle.findUnique({
      where: { keyHash: throttleKey(challenge.user.email) },
      select: { lockedUntil: true },
    });
    const activeEnrollmentLock = lockedUntilFrom(throttle);
    if (activeEnrollmentLock) {
      return { kind: "locked" as const, lockedUntil: activeEnrollmentLock };
    }

    const claimedChallenge = await transaction.authChallenge.updateMany({
      where: {
        id: challenge.id,
        purpose: "TOTP_ENROLLMENT",
        consumedAt: null,
        expiresAt: { gt: new Date() },
        attempts: { lt: CHALLENGE_ATTEMPT_LIMIT },
      },
      data: {
        consumedAt: new Date(),
        totpSecretEncrypted: null,
      },
    });
    if (claimedChallenge.count !== 1) {
      return { kind: "invalid" as const };
    }

    const enabled = await transaction.user.updateMany({
      where: {
        id: challenge.user.id,
        isActive: true,
        totpEnabled: false,
      },
      data: {
        totpEnabled: true,
        totpSecretEncrypted: challenge.totpSecretEncrypted,
        lastTotpStep: timeStep,
      },
    });
    if (enabled.count !== 1) {
      return { kind: "invalid" as const };
    }

    await transaction.recoveryCode.createMany({
      data: recoveryCodeHashes.map((codeHash) => ({
        userId: challenge.user.id,
        codeHash,
      })),
    });
    await transaction.authSession.create({
      data: {
        userId: challenge.user.id,
        tokenHash: hashOpaqueToken(sessionToken),
        lastSeenAt: new Date(),
        expiresAt: sessionExpiresAt,
      },
    });
    await transaction.loginThrottle.deleteMany({
      where: { keyHash: throttleKey(challenge.user.email) },
    });
    await transaction.authAuditEvent.create({
      data: {
        userId: challenge.user.id,
        action: "TOTP_ENROLLMENT_COMPLETED",
        succeeded: true,
      },
    });
    await transaction.activityEvent.create({
      data: {
        actorUserId: challenge.user.id,
        action: "AUTHENTICATOR_ENROLLED",
        summary: "Menyelesaikan pendaftaran autentikator.",
      },
    });

    return { kind: "authenticated" as const };
  });

  if (result.kind !== "authenticated") {
    return result;
  }

  return {
    kind: "authenticated",
    sessionToken,
    expiresAt: sessionExpiresAt,
    recoveryCodes,
    user: {
      id: challenge.user.id,
      name: challenge.user.name,
      email: challenge.user.email,
      avatarDataUrl: challenge.user.avatarDataUrl,
      role: challenge.user.role,
      mustChangePassword: challenge.user.mustChangePassword,
    },
  };
}

export async function completeTotpLogin(
  challengeToken: string,
  code: string,
): Promise<TotpLoginResult> {
  if (!/^[A-Za-z0-9_-]{43}$/.test(challengeToken)) {
    return { kind: "invalid" };
  }

  const challenge = await prisma.authChallenge.findUnique({
    where: { tokenHash: hashOpaqueToken(challengeToken) },
    include: {
      user: {
        select: {
          id: true,
          name: true,
          email: true,
          avatarDataUrl: true,
          role: true,
          isActive: true,
          mustChangePassword: true,
          totpEnabled: true,
          totpSecretEncrypted: true,
          lastTotpStep: true,
        },
      },
    },
  });

  const now = new Date();
  if (
    !challenge ||
    challenge.purpose !== "LOGIN" ||
    challenge.consumedAt ||
    challenge.expiresAt <= now ||
    challenge.attempts >= CHALLENGE_ATTEMPT_LIMIT ||
    !challenge.user.isActive ||
    !challenge.user.totpEnabled ||
    !challenge.user.totpSecretEncrypted
  ) {
    return { kind: "invalid" };
  }

  const priorThrottle = lockedUntilFrom(
    await getThrottleState(challenge.user.email),
  );
  if (priorThrottle) {
    return { kind: "locked", lockedUntil: priorThrottle };
  }

  const secret = decryptTotpSecret(challenge.user.totpSecretEncrypted);
  const timeStep = await verifyTotpCode(secret, code, now);
  let recoveryCodeId: string | null = null;

  if (timeStep === null && /^[\dA-Fa-f-]{20,32}$/.test(code)) {
    const recoveryCodes = await prisma.recoveryCode.findMany({
      where: { userId: challenge.user.id, usedAt: null },
      select: { id: true, codeHash: true },
    });

    for (const recoveryCode of recoveryCodes) {
      if (await verifyRecoveryCode(code, recoveryCode.codeHash)) {
        recoveryCodeId = recoveryCode.id;
        break;
      }
    }
  }

  if (timeStep === null && recoveryCodeId === null) {
    const failure = await recordFailure(
      challenge.user.email,
      challenge.user.id,
      "LOGIN_TOTP_DENIED",
      challenge.id,
      "LOGIN",
    );

    if (!failure.challengeAccepted) {
      return { kind: "invalid" };
    }

    return failure.lockedUntil
      ? { kind: "locked", lockedUntil: failure.lockedUntil }
      : { kind: "invalid" };
  }

  const sessionToken = generateOpaqueToken();
  const sessionTokenHash = hashOpaqueToken(sessionToken);
  const sessionExpiresAt = new Date(Date.now() + ABSOLUTE_SESSION_MS);

  const result = await prisma.$transaction(async (transaction) => {
    const throttle = await transaction.loginThrottle.findUnique({
      where: { keyHash: throttleKey(challenge.user.email) },
      select: { lockedUntil: true },
    });
    const activeLock = lockedUntilFrom(throttle);
    if (activeLock) {
      return { kind: "locked" as const, lockedUntil: activeLock };
    }

    const claimedChallenge = await transaction.authChallenge.updateMany({
      where: {
        id: challenge.id,
        purpose: "LOGIN",
        consumedAt: null,
        expiresAt: { gt: new Date() },
        attempts: { lt: CHALLENGE_ATTEMPT_LIMIT },
      },
      data: { consumedAt: new Date() },
    });
    if (claimedChallenge.count !== 1) {
      return { kind: "invalid" as const };
    }

    if (recoveryCodeId) {
      const recoveryCode = await transaction.recoveryCode.updateMany({
        where: {
          id: recoveryCodeId,
          userId: challenge.user.id,
          usedAt: null,
        },
        data: { usedAt: new Date() },
      });
      if (recoveryCode.count !== 1) {
        return { kind: "replay" as const };
      }
    } else if (timeStep !== null) {
      const advancedTotpStep = await transaction.user.updateMany({
        where: {
          id: challenge.user.id,
          isActive: true,
          totpEnabled: true,
          totpSecretEncrypted: challenge.user.totpSecretEncrypted,
          OR: [
            { lastTotpStep: null },
            { lastTotpStep: { lt: timeStep } },
          ],
        },
        data: { lastTotpStep: timeStep },
      });
      if (advancedTotpStep.count !== 1) {
        return { kind: "replay" as const };
      }
    }

    await transaction.authSession.create({
      data: {
        userId: challenge.user.id,
        tokenHash: sessionTokenHash,
        lastSeenAt: new Date(),
        expiresAt: sessionExpiresAt,
      },
    });
    await transaction.loginThrottle.deleteMany({
      where: { keyHash: throttleKey(challenge.user.email) },
    });
    await transaction.authAuditEvent.create({
      data: {
        userId: challenge.user.id,
        action: recoveryCodeId
          ? "SESSION_CREATED_WITH_RECOVERY_CODE"
          : "SESSION_CREATED",
        succeeded: true,
      },
    });
    await transaction.activityEvent.create({
      data: {
        actorUserId: challenge.user.id,
        action: "LOGIN_SUCCESS",
        summary: "Berhasil masuk ke dashboard.",
      },
    });

    return { kind: "authenticated" as const };
  });

  if (result.kind === "locked") {
    return result;
  }

  if (result.kind === "replay") {
    const failure = await recordFailure(
      challenge.user.email,
      challenge.user.id,
      "LOGIN_TOTP_REPLAY_DENIED",
    );

    return failure.lockedUntil
      ? { kind: "locked", lockedUntil: failure.lockedUntil }
      : { kind: "invalid" };
  }

  if (result.kind !== "authenticated") {
    return { kind: "invalid" };
  }

  return {
    kind: "authenticated",
    sessionToken,
    expiresAt: sessionExpiresAt,
    user: {
      id: challenge.user.id,
      name: challenge.user.name,
      email: challenge.user.email,
      avatarDataUrl: challenge.user.avatarDataUrl,
      role: challenge.user.role,
      mustChangePassword: challenge.user.mustChangePassword,
    },
  };
}

export async function findAuthenticatedSession(
  sessionToken: string | undefined,
): Promise<AuthenticatedSession | null> {
  if (!sessionToken || !/^[A-Za-z0-9_-]{43}$/.test(sessionToken)) {
    return null;
  }

  const session = await prisma.authSession.findUnique({
    where: { tokenHash: hashOpaqueToken(sessionToken) },
    include: {
      user: {
        select: {
          id: true,
          name: true,
          email: true,
          avatarDataUrl: true,
          role: true,
          isActive: true,
          mustChangePassword: true,
        },
      },
    },
  });

  if (!session) {
    return null;
  }

  const now = new Date();
  if (
    session.revokedAt ||
    session.expiresAt <= now ||
    session.lastSeenAt <= new Date(now.getTime() - IDLE_SESSION_MS) ||
    !session.user.isActive
  ) {
    await prisma.authSession.updateMany({
      where: { id: session.id, revokedAt: null },
      data: { revokedAt: now },
    });
    return null;
  }

  if (session.lastSeenAt <= new Date(now.getTime() - SESSION_TOUCH_INTERVAL_MS)) {
    const touched = await prisma.authSession.updateMany({
      where: {
        id: session.id,
        revokedAt: null,
        expiresAt: { gt: now },
        lastSeenAt: { gt: new Date(now.getTime() - IDLE_SESSION_MS) },
      },
      data: { lastSeenAt: now },
    });
    if (touched.count !== 1) {
      return null;
    }
  }

  return {
    id: session.user.id,
    name: session.user.name,
    email: session.user.email,
    avatarDataUrl: session.user.avatarDataUrl,
    role: session.user.role,
    mustChangePassword: session.user.mustChangePassword,
  };
}

export async function revokeSession(sessionToken: string | undefined): Promise<void> {
  if (!sessionToken || !/^[A-Za-z0-9_-]{43}$/.test(sessionToken)) {
    return;
  }

  const tokenHash = hashOpaqueToken(sessionToken);
  await prisma.$transaction(async (transaction) => {
    const session = await transaction.authSession.findUnique({
      where: { tokenHash },
      select: { id: true, userId: true, revokedAt: true },
    });

    if (!session || session.revokedAt) {
      return;
    }

    const revoked = await transaction.authSession.updateMany({
      where: { id: session.id, revokedAt: null },
      data: { revokedAt: new Date() },
    });

    if (revoked.count === 1) {
      await transaction.authAuditEvent.create({
        data: {
          userId: session.userId,
          action: "SESSION_REVOKED",
          succeeded: true,
        },
      });
      await transaction.activityEvent.create({
        data: {
          actorUserId: session.userId,
          action: "LOGOUT",
          summary: "Keluar dari dashboard.",
        },
      });
    }
  });
}

export const SESSION_MAX_AGE_SECONDS =
  ABSOLUTE_SESSION_MS / 1000;

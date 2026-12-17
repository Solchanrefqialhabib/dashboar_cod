import { randomBytes } from "node:crypto";
import type { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import {
  hashOpaqueToken,
  hashPassword,
  validatePassword,
} from "@/lib/auth/crypto";
import { TOTP_ENROLLMENT_LIFETIME_MS } from "@/lib/auth/service";
import { apiJson, isSameOriginPost, readJsonObject } from "@/lib/auth/http";

export async function POST(request: NextRequest) {
  if (!isSameOriginPost(request)) {
    return apiJson({ error: "Permintaan tidak diizinkan." }, 403);
  }
  const parsed = await readJsonObject(request);
  if (parsed.kind !== "ok") {
    return apiJson({ error: "Format permintaan tidak valid." }, 400);
  }
  const { token, password } = parsed.value;
  if (
    typeof token !== "string" ||
    !/^[A-Za-z0-9_-]{43}$/.test(token) ||
    typeof password !== "string"
  ) {
    return apiJson({ error: "Tautan aktivasi atau password tidak valid." }, 400);
  }
  const passwordError = validatePassword(password);
  if (passwordError) return apiJson({ error: passwordError }, 400);

  const tokenHash = hashOpaqueToken(token);
  const invitation = await prisma.userInvitation.findUnique({
    where: { tokenHash },
    select: {
      id: true,
      userId: true,
      consumedAt: true,
      expiresAt: true,
      user: { select: { name: true, isActive: true, totpEnabled: true } },
    },
  });
  if (
    !invitation ||
    invitation.consumedAt ||
    invitation.expiresAt <= new Date() ||
    invitation.user.isActive
  ) {
    return apiJson({ error: "Tautan aktivasi tidak valid atau kedaluwarsa." }, 401);
  }

  const passwordHash = await hashPassword(password);
  const enrollmentToken = randomBytes(32).toString("base64url");
  const now = new Date();
  const activated = await prisma.$transaction(async (transaction) => {
    const claimed = await transaction.userInvitation.updateMany({
      where: { id: invitation.id, consumedAt: null, expiresAt: { gt: now } },
      data: { consumedAt: now },
    });
    if (claimed.count !== 1) return false;

    await transaction.user.update({
      where: { id: invitation.userId },
      data: { passwordHash, passwordHashVersion: 1, isActive: true },
    });
    await transaction.authChallenge.create({
      data: {
        userId: invitation.userId,
        tokenHash: hashOpaqueToken(enrollmentToken),
        purpose: "TOTP_ENROLLMENT",
        expiresAt: new Date(now.getTime() + TOTP_ENROLLMENT_LIFETIME_MS),
      },
    });
    await transaction.activityEvent.create({
      data: {
        actorUserId: invitation.userId,
        action: "USER_ACTIVATED",
        summary: "User menyelesaikan aktivasi dan menyiapkan autentikator.",
      },
    });
    return true;
  });
  if (!activated) {
    return apiJson({ error: "Tautan aktivasi tidak valid atau kedaluwarsa." }, 401);
  }

  return apiJson({ enrollmentToken, name: invitation.user.name });
}

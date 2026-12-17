import { randomBytes } from "node:crypto";
import type { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { getRequestUser } from "@/lib/auth/admin";
import { hashOpaqueToken } from "@/lib/auth/crypto";
import { TOTP_ENROLLMENT_LIFETIME_MS } from "@/lib/auth/service";
import { apiJson, isSameOriginPost } from "@/lib/auth/http";

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ userId: string }> },
) {
  if (!isSameOriginPost(request)) {
    return apiJson({ error: "Permintaan tidak diizinkan." }, 403);
  }
  const actor = await getRequestUser(request);
  if (!actor) return apiJson({ error: "Sesi tidak valid." }, 401);
  if (actor.role !== "ADMIN") return apiJson({ error: "Akses ditolak." }, 403);

  const { userId } = await context.params;
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { id: true, email: true, isActive: true, totpEnabled: true },
  });
  if (!user) return apiJson({ error: "User tidak ditemukan." }, 404);
  if (!user.isActive || user.totpEnabled) {
    return apiJson({ error: "Akun ini tidak memerlukan tautan setup autentikator." }, 409);
  }

  const token = randomBytes(32).toString("base64url");
  const now = new Date();
  await prisma.$transaction(async (transaction) => {
    await transaction.authChallenge.updateMany({
      where: {
        userId,
        purpose: "TOTP_ENROLLMENT",
        consumedAt: null,
      },
      data: { consumedAt: now, totpSecretEncrypted: null },
    });
    await transaction.authChallenge.create({
      data: {
        userId,
        tokenHash: hashOpaqueToken(token),
        purpose: "TOTP_ENROLLMENT",
        expiresAt: new Date(now.getTime() + TOTP_ENROLLMENT_LIFETIME_MS),
      },
    });
    await transaction.activityEvent.create({
      data: {
        actorUserId: actor.id,
        action: "USER_ENROLLMENT_REISSUED",
        summary: `Tautan setup autentikator diperbarui untuk ${user.email}.`,
      },
    });
  });

  return apiJson({ enrollmentToken: token });
}

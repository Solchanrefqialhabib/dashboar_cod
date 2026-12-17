import { randomBytes } from "node:crypto";
import type { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { getRequestUser } from "@/lib/auth/admin";
import { hashOpaqueToken } from "@/lib/auth/crypto";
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
  if (user.isActive || user.totpEnabled) {
    return apiJson({ error: "Akun ini sudah diaktifkan. Gunakan tautan setup autentikator bila diperlukan." }, 409);
  }

  const token = randomBytes(32).toString("base64url");
  const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000);
  await prisma.$transaction(async (transaction) => {
    await transaction.userInvitation.updateMany({
      where: { userId, consumedAt: null },
      data: { consumedAt: new Date() },
    });
    await transaction.userInvitation.create({
      data: {
        userId,
        createdById: actor.id,
        tokenHash: hashOpaqueToken(token),
        expiresAt,
      },
    });
    await transaction.activityEvent.create({
      data: {
        actorUserId: actor.id,
        action: "USER_INVITATION_REISSUED",
        summary: `Tautan aktivasi diperbarui untuk ${user.email}.`,
      },
    });
  });

  return apiJson({ activationToken: token });
}

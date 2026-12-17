import type { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { hashOpaqueToken } from "@/lib/auth/crypto";
import { apiJson, isSameOriginPost, readJsonObject } from "@/lib/auth/http";

export async function POST(request: NextRequest) {
  if (!isSameOriginPost(request)) {
    return apiJson({ error: "Permintaan tidak diizinkan." }, 403);
  }
  const parsed = await readJsonObject(request);
  const token = parsed.kind === "ok" ? parsed.value.token : null;
  if (typeof token !== "string" || !/^[A-Za-z0-9_-]{43}$/.test(token)) {
    return apiJson({ error: "Tautan aktivasi tidak valid atau kedaluwarsa." }, 401);
  }

  const invitation = await prisma.userInvitation.findUnique({
    where: { tokenHash: hashOpaqueToken(token) },
    include: { user: { select: { name: true, isActive: true } } },
  });
  if (
    !invitation ||
    invitation.consumedAt ||
    invitation.expiresAt <= new Date() ||
    invitation.user.isActive
  ) {
    return apiJson({ error: "Tautan aktivasi tidak valid atau kedaluwarsa." }, 401);
  }
  return apiJson({ name: invitation.user.name });
}

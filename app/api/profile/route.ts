import type { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { getRequestUser } from "@/lib/auth/admin";
import { apiJson, isSameOriginPost, readJsonObject } from "@/lib/auth/http";

const MAX_AVATAR_DATA_URL_LENGTH = 700_000;

export async function PATCH(request: NextRequest) {
  if (!isSameOriginPost(request)) {
    return apiJson({ error: "Permintaan tidak diizinkan." }, 403);
  }
  const actor = await getRequestUser(request);
  if (!actor) return apiJson({ error: "Sesi tidak valid." }, 401);

  const parsed = await readJsonObject(request, 768 * 1024);
  if (parsed.kind !== "ok") {
    return apiJson({ error: "Format permintaan tidak valid." }, 400);
  }

  const name = parsed.value.name;
  const email = parsed.value.email;
  const avatarDataUrl = parsed.value.avatarDataUrl;
  if (
    typeof name !== "string" ||
    name.trim().length < 2 ||
    name.trim().length > 100 ||
    typeof email !== "string" ||
    email.trim().length > 254 ||
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim()) ||
    !(
      avatarDataUrl === null ||
      typeof avatarDataUrl === "string" &&
        avatarDataUrl.length <= MAX_AVATAR_DATA_URL_LENGTH &&
        /^data:image\/(?:jpeg|png|webp);base64,[A-Za-z0-9+/]+={0,2}$/.test(
          avatarDataUrl,
        )
    )
  ) {
    return apiJson({ error: "Nama, email, atau foto profil tidak valid." }, 400);
  }

  const normalizedEmail = email.trim().toLowerCase();
  try {
    const updated = await prisma.$transaction(async (transaction) => {
      const current = await transaction.user.findUnique({
        where: { id: actor.id },
        select: { name: true, email: true, avatarDataUrl: true },
      });
      if (!current) return null;

      const user = await transaction.user.update({
        where: { id: actor.id },
        data: {
          name: name.trim(),
          email: normalizedEmail,
          avatarDataUrl,
        },
        select: {
          id: true,
          name: true,
          email: true,
          avatarDataUrl: true,
          role: true,
          mustChangePassword: true,
        },
      });
      await transaction.activityEvent.create({
        data: {
          actorUserId: actor.id,
          action: "PROFILE_UPDATED",
          summary: `Memperbarui profil${current.email !== normalizedEmail ? " dan email login" : ""}.`,
        },
      });
      return user;
    });

    return updated
      ? apiJson({ user: updated })
      : apiJson({ error: "Akun tidak ditemukan." }, 404);
  } catch (error) {
    if (
      typeof error === "object" &&
      error !== null &&
      "code" in error &&
      error.code === "P2002"
    ) {
      return apiJson({ error: "Email tersebut sudah digunakan akun lain." }, 409);
    }
    throw error;
  }
}

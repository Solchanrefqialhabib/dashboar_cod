import type { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { getRequestUser } from "@/lib/auth/admin";
import { apiJson, isSameOriginPost, readJsonObject } from "@/lib/auth/http";

type UserRole = "ADMIN" | "STAF" | "VIEWER";

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ userId: string }> },
) {
  if (!isSameOriginPost(request)) {
    return apiJson({ error: "Permintaan tidak diizinkan." }, 403);
  }
  const actor = await getRequestUser(request);
  if (!actor) return apiJson({ error: "Sesi tidak valid." }, 401);
  if (actor.role !== "ADMIN") return apiJson({ error: "Akses ditolak." }, 403);

  const parsed = await readJsonObject(request);
  if (parsed.kind !== "ok") {
    return apiJson({ error: "Format permintaan tidak valid." }, 400);
  }
  const { userId } = await context.params;
  const role = parsed.value.role;
  const isActive = parsed.value.isActive;
  if (
    (role !== undefined &&
      role !== "ADMIN" &&
      role !== "STAF" &&
      role !== "VIEWER") ||
    (isActive !== undefined && typeof isActive !== "boolean") ||
    (role === undefined && isActive === undefined)
  ) {
    return apiJson({ error: "Perubahan role atau status tidak valid." }, 400);
  }
  if (
    userId === actor.id &&
    (role !== undefined && role !== "ADMIN" || isActive === false)
  ) {
    return apiJson({ error: "Admin tidak dapat menonaktifkan atau menurunkan role akunnya sendiri." }, 409);
  }

  try {
    const result = await prisma.$transaction(async (transaction) => {
      const target = await transaction.user.findUnique({
        where: { id: userId },
        select: { email: true, role: true, isActive: true },
      });
      if (!target) return { kind: "missing" as const };

      const removesActiveAdmin =
        target.role === "ADMIN" &&
        target.isActive &&
        (role !== undefined && role !== "ADMIN" || isActive === false);
      if (removesActiveAdmin) {
        const activeAdmins = await transaction.user.count({
          where: { role: "ADMIN", isActive: true },
        });
        if (activeAdmins <= 1) {
          return { kind: "last_admin" as const };
        }
      }

      const user = await transaction.user.update({
        where: { id: userId },
        data: {
          ...(role !== undefined ? { role: role as UserRole } : {}),
          ...(isActive !== undefined ? { isActive } : {}),
        },
        select: {
          id: true,
          name: true,
          email: true,
          role: true,
          isActive: true,
          totpEnabled: true,
          createdAt: true,
        },
      });

      if (isActive === false) {
        await transaction.authSession.updateMany({
          where: { userId, revokedAt: null },
          data: { revokedAt: new Date() },
        });
        await transaction.userInvitation.updateMany({
          where: { userId, consumedAt: null },
          data: { consumedAt: new Date() },
        });
      }

      const changes = [
        role !== undefined ? `role menjadi ${role}` : "",
        isActive !== undefined ? `akun ${isActive ? "diaktifkan" : "dinonaktifkan"}` : "",
      ].filter(Boolean);
      await transaction.activityEvent.create({
        data: {
          actorUserId: actor.id,
          action: "USER_UPDATED",
          summary: `${target.email}: ${changes.join(", ")}.`,
        },
      });
      return { kind: "updated" as const, user };
    }, { isolationLevel: "Serializable" });

    if (result.kind === "missing") {
      return apiJson({ error: "User tidak ditemukan." }, 404);
    }
    return result.kind === "updated"
      ? apiJson({ user: result.user })
      : apiJson({ error: "Minimal satu Admin aktif harus tetap tersedia." }, 409);
  } catch (error) {
    if (
      typeof error === "object" &&
      error !== null &&
      "code" in error &&
      error.code === "P2034"
    ) {
      return apiJson({ error: "Data berubah bersamaan. Muat ulang lalu coba lagi." }, 409);
    }
    throw error;
  }
}

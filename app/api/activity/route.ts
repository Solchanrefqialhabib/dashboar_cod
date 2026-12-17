import type { NextRequest } from "next/server";
import { getRequestUser } from "@/lib/auth/admin";
import { recordActivity } from "@/lib/activity";
import { prisma } from "@/lib/prisma";
import {
  apiJson,
  isSameOriginPost,
  readJsonObject,
} from "@/lib/auth/http";

const actionSummaries: Record<string, (count?: number) => string> = {
  DATA_IMPORTED_MASTER: (count) =>
    `Mengganti data demo dengan impor${count === undefined ? "." : ` (${count} baris).`}`,
  DATA_IMPORTED_UPDATE: (count) =>
    `Memperbarui data demo melalui impor${count === undefined ? "." : ` (${count} baris).`}`,
  DATA_EXPORTED: () => "Mengekspor data demo.",
  TRANSFER_CREATED: () => "Menambahkan bukti transfer demo.",
  TRANSFER_UPDATED: () => "Memperbarui bukti transfer demo.",
  TRANSFER_DELETED: () => "Menghapus bukti transfer demo.",
  MASTER_USER_CREATED: () => "Menambahkan entri User ID pada master demo.",
  MASTER_USER_UPDATED: () => "Memperbarui entri User ID pada master demo.",
  MASTER_USER_DELETED: () => "Menghapus entri User ID pada master demo.",
  MASTER_ZONE_CREATED: () => "Menambahkan entri zona pada master demo.",
  MASTER_ZONE_UPDATED: () => "Memperbarui entri zona pada master demo.",
  MASTER_ZONE_DELETED: () => "Menghapus entri zona pada master demo.",
  MASTER_USER_IMPORTED: (count) =>
    `Mengimpor master User ID demo${count === undefined ? "." : ` (${count} baris).`}`,
  MASTER_ZONE_IMPORTED: (count) =>
    `Mengimpor master zona demo${count === undefined ? "." : ` (${count} baris).`}`,
};

const authSummaries: Record<string, string> = {
  LOGIN_PASSWORD_ACCEPTED: "Password berhasil diverifikasi.",
  LOGIN_PASSWORD_DENIED: "Password login tidak cocok atau akun tidak aktif.",
  LOGIN_TOTP_DENIED: "Kode autentikator tidak valid.",
  LOGIN_TOTP_REPLAY_DENIED: "Kode autentikator yang sama terdeteksi digunakan ulang.",
  TOTP_ENROLLMENT_DENIED: "Kode pendaftaran autentikator tidak valid.",
  LOGIN_DENIED_TOTP_NOT_ENROLLED: "Login ditolak karena autentikator belum disiapkan.",
};

export async function GET(request: NextRequest) {
  const actor = await getRequestUser(request);
  if (!actor) return apiJson({ error: "Sesi tidak valid." }, 401);
  if (actor.role !== "ADMIN") return apiJson({ error: "Akses ditolak." }, 403);

  const [activity, authentication] = await Promise.all([
    prisma.activityEvent.findMany({
      take: 100,
      orderBy: { createdAt: "desc" },
      include: { actor: { select: { name: true, email: true } } },
    }),
    prisma.authAuditEvent.findMany({
      take: 100,
      orderBy: { createdAt: "desc" },
      where: {
        action: {
          notIn: [
            "SESSION_CREATED",
            "SESSION_CREATED_WITH_RECOVERY_CODE",
            "SESSION_REVOKED",
            "TOTP_ENROLLMENT_COMPLETED",
          ],
        },
      },
      include: { user: { select: { name: true, email: true } } },
    }),
  ]);
  const events = [
    ...activity.map((event) => ({
      id: event.id,
      action: event.action,
      summary: event.summary,
      actorName: event.actor?.name ?? "Akun dihapus",
      actorEmail: event.actor?.email ?? "",
      createdAt: event.createdAt.toISOString(),
      succeeded: true,
    })),
    ...authentication.map((event) => ({
      id: `auth-${event.id}`,
      action: event.action,
      summary: authSummaries[event.action] ?? event.action.replaceAll("_", " ").toLowerCase(),
      actorName: "Belum terverifikasi",
      actorEmail: event.user ? `Akun target: ${event.user.email}` : "Akun tidak dikenal",
      createdAt: event.createdAt.toISOString(),
      succeeded: event.succeeded,
    })),
  ]
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .slice(0, 100);

  return apiJson({ events });
}

export async function POST(request: NextRequest) {
  if (!isSameOriginPost(request)) {
    return apiJson({ error: "Permintaan tidak diizinkan." }, 403);
  }
  const actor = await getRequestUser(request);
  if (!actor) return apiJson({ error: "Sesi tidak valid." }, 401);
  const parsed = await readJsonObject(request);
  if (parsed.kind !== "ok") {
    return apiJson({ error: "Format permintaan tidak valid." }, 400);
  }

  const action = parsed.value.action;
  const count = parsed.value.count;
  if (
    typeof action !== "string" ||
    !Object.hasOwn(actionSummaries, action) ||
    (count !== undefined &&
      (typeof count !== "number" ||
        !Number.isInteger(count) ||
        count < 0 ||
        count > 100_000))
  ) {
    return apiJson({ error: "Jenis aktivitas tidak valid." }, 400);
  }

  await recordActivity(
    actor.id,
    action,
    actionSummaries[action](typeof count === "number" ? count : undefined),
  );
  return apiJson({ recorded: true }, 201);
}

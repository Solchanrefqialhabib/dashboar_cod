import { randomBytes } from "node:crypto";
import type { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { hashOpaqueToken, hashPassword } from "@/lib/auth/crypto";
import { getRequestUser } from "@/lib/auth/admin";
import { normalizeLoginEmail } from "@/lib/auth/service";
import {
  apiJson,
  isSameOriginPost,
  readJsonObject,
} from "@/lib/auth/http";

const roles = ["ADMIN", "STAF", "VIEWER"] as const;

export async function GET(request: NextRequest) {
  const actor = await getRequestUser(request);
  if (!actor) return apiJson({ error: "Sesi tidak valid." }, 401);
  if (actor.role !== "ADMIN") return apiJson({ error: "Akses ditolak." }, 403);

  const rows = await prisma.user.findMany({
    orderBy: [{ createdAt: "desc" }],
    select: {
      id: true,
      name: true,
      email: true,
      role: true,
      isActive: true,
      totpEnabled: true,
      createdAt: true,
      userInvitations: {
        where: { consumedAt: null },
        take: 1,
        select: { id: true },
      },
    },
  });
  const users = rows.map(({ userInvitations, ...user }) => ({
    ...user,
    pendingInvitation: userInvitations.length > 0,
  }));

  return apiJson({ users });
}

export async function POST(request: NextRequest) {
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
  const name = parsed.value.name;
  const email =
    typeof parsed.value.email === "string"
      ? normalizeLoginEmail(parsed.value.email)
      : null;
  const role = parsed.value.role;
  if (
    typeof name !== "string" ||
    name.trim().length < 2 ||
    name.trim().length > 100 ||
    !email ||
    typeof role !== "string" ||
    !roles.includes(role as (typeof roles)[number])
  ) {
    return apiJson({ error: "Nama, email, atau role tidak valid." }, 400);
  }

  const randomPassword = randomBytes(32).toString("base64url");
  const passwordHash = await hashPassword(randomPassword);
  const token = randomBytes(32).toString("base64url");
  const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000);
  try {
    const user = await prisma.$transaction(async (transaction) => {
      const created = await transaction.user.create({
        data: {
          name: name.trim(),
          email,
          role: role as (typeof roles)[number],
          passwordHash,
          isActive: false,
          userInvitations: {
            create: {
              tokenHash: hashOpaqueToken(token),
              createdById: actor.id,
              expiresAt,
            },
          },
        },
        select: { id: true, name: true, email: true, role: true },
      });
      await transaction.activityEvent.create({
        data: {
          actorUserId: actor.id,
          action: "USER_INVITED",
          summary: `Undangan dibuat untuk ${created.email}.`,
        },
      });
      return created;
    });
    return apiJson({ user, activationToken: token }, 201);
  } catch (error) {
    if (
      typeof error === "object" &&
      error !== null &&
      "code" in error &&
      error.code === "P2002"
    ) {
      return apiJson({ error: "Email tersebut sudah terdaftar." }, 409);
    }
    throw error;
  }
}

import type { NextRequest } from "next/server";
import {
  apiJson,
  isSameOriginPost,
  parseRetryAfter,
  readJsonObject,
} from "@/lib/auth/http";
import {
  normalizeLoginEmail,
  startPasswordLogin,
} from "@/lib/auth/service";

export async function POST(request: NextRequest) {
  if (!isSameOriginPost(request)) {
    return apiJson({ error: "Permintaan tidak diizinkan." }, 403);
  }

  const body = await readJsonObject(request);
  if (body.kind === "unsupported") {
    return apiJson({ error: "Content-Type harus application/json." }, 415);
  }
  if (body.kind === "too_large") {
    return apiJson({ error: "Ukuran permintaan melebihi batas." }, 413);
  }
  if (body.kind === "invalid") {
    return apiJson({ error: "Format permintaan tidak valid." }, 400);
  }

  const email = normalizeLoginEmail(body.value.email);
  const password = body.value.password;
  if (
    !email ||
    typeof password !== "string" ||
    password.length === 0 ||
    password.length > 200
  ) {
    return apiJson({ error: "Email atau password salah." }, 401);
  }

  const result = await startPasswordLogin(email, password);
  if (result.kind === "locked") {
    const retryAfter = parseRetryAfter(result.lockedUntil);
    return apiJson(
      {
        error: "Terlalu banyak percobaan. Silakan coba lagi nanti.",
        retryAfter,
      },
      429,
      { "Retry-After": String(retryAfter) },
    );
  }
  if (result.kind === "invalid") {
    return apiJson({ error: "Email atau password salah." }, 401);
  }
  if (result.kind === "totp_setup_required") {
    return apiJson(
      { error: "Akun belum memiliki autentikator terdaftar. Hubungi admin." },
      403,
    );
  }

  return apiJson({
    challenge: result.challenge,
    expiresAt: result.expiresAt.toISOString(),
    requiresTotp: true,
  });
}

import type { NextRequest } from "next/server";
import {
  apiJson,
  isSameOriginPost,
  parseRetryAfter,
  readJsonObject,
} from "@/lib/auth/http";
import {
  completeTotpLogin,
  SESSION_COOKIE_NAME,
  SESSION_MAX_AGE_SECONDS,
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

  const challenge = body.value.challenge;
  const code = body.value.code;
  if (
    typeof challenge !== "string" ||
    challenge.length > 128 ||
    typeof code !== "string" ||
    code.length > 32
  ) {
    return apiJson({ error: "Kode autentikasi tidak valid." }, 401);
  }

  const result = await completeTotpLogin(challenge, code);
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
    return apiJson({ error: "Kode autentikasi tidak valid atau telah kedaluwarsa." }, 401);
  }

  const response = apiJson({
    authenticated: true,
    expiresAt: result.expiresAt.toISOString(),
    user: result.user,
  });

  response.cookies.set(SESSION_COOKIE_NAME, result.sessionToken, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: SESSION_MAX_AGE_SECONDS,
    expires: result.expiresAt,
  });

  return response;
}

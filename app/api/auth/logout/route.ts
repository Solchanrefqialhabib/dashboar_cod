import type { NextRequest } from "next/server";
import { apiJson, isSameOriginPost } from "@/lib/auth/http";
import {
  revokeSession,
  SESSION_COOKIE_NAME,
} from "@/lib/auth/service";

export async function POST(request: NextRequest) {
  if (!isSameOriginPost(request)) {
    return apiJson({ error: "Permintaan tidak diizinkan." }, 403);
  }

  await revokeSession(request.cookies.get(SESSION_COOKIE_NAME)?.value);

  const response = apiJson({ authenticated: false });
  response.cookies.set(SESSION_COOKIE_NAME, "", {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: 0,
    expires: new Date(0),
  });

  return response;
}

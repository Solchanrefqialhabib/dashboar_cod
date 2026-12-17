import type { NextRequest } from "next/server";
import { apiJson } from "@/lib/auth/http";
import {
  findAuthenticatedSession,
  SESSION_COOKIE_NAME,
} from "@/lib/auth/service";

export async function GET(request: NextRequest) {
  const user = await findAuthenticatedSession(
    request.cookies.get(SESSION_COOKIE_NAME)?.value,
  );

  return user
    ? apiJson({ authenticated: true, user })
    : apiJson({ authenticated: false }, 401);
}

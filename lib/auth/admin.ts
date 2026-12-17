import type { NextRequest } from "next/server";
import {
  findAuthenticatedSession,
  SESSION_COOKIE_NAME,
  type AuthenticatedSession,
} from "@/lib/auth/service";

export async function getRequestUser(
  request: NextRequest,
): Promise<AuthenticatedSession | null> {
  return findAuthenticatedSession(
    request.cookies.get(SESSION_COOKIE_NAME)?.value,
  );
}

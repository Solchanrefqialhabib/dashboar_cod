import QRCode from "qrcode";
import type { NextRequest } from "next/server";
import {
  apiJson,
  isSameOriginPost,
  parseRetryAfter,
  readJsonObject,
} from "@/lib/auth/http";
import { startTotpEnrollment } from "@/lib/auth/service";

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

  const token = body.value.token;
  if (typeof token !== "string" || token.length > 128) {
    return apiJson({ error: "Tautan enrollment tidak valid atau kedaluwarsa." }, 401);
  }

  const result = await startTotpEnrollment(token);
  if (result.kind === "locked") {
    const retryAfter = parseRetryAfter(result.lockedUntil);
    return apiJson(
      { error: "Terlalu banyak percobaan. Silakan coba lagi nanti." },
      429,
      { "Retry-After": String(retryAfter) },
    );
  }
  if (result.kind === "invalid") {
    return apiJson({ error: "Tautan enrollment tidak valid atau kedaluwarsa." }, 401);
  }

  const qrCode = await QRCode.toDataURL(result.uri, {
    errorCorrectionLevel: "M",
    margin: 1,
    width: 240,
  });

  return apiJson({
    qrCode,
    secret: result.secret,
  });
}

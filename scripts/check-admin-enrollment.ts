import "dotenv/config";
import { createHash } from "node:crypto";
import { emitKeypressEvents } from "node:readline";
import { stdin, stdout } from "node:process";
import { prisma } from "../lib/prisma";

function readHidden(prompt: string): Promise<string> {
  if (!stdin.isTTY || !stdin.setRawMode) {
    throw new Error("Jalankan pemeriksaan dari terminal interaktif.");
  }

  emitKeypressEvents(stdin);
  stdin.setRawMode(true);
  stdin.resume();
  stdout.write(prompt);

  return new Promise((resolve, reject) => {
    let value = "";
    const finish = (error?: Error) => {
      stdin.removeListener("keypress", onKeypress);
      stdin.setRawMode(false);
      stdout.write("\n");
      if (error) reject(error);
      else resolve(value);
    };

    const onKeypress = (
      character: string,
      key: { name?: string; ctrl?: boolean; meta?: boolean },
    ) => {
      if (key.ctrl && key.name === "c") {
        finish(new Error("Pemeriksaan dibatalkan."));
      } else if (key.name === "return" || key.name === "enter") {
        finish();
      } else if (key.name === "backspace") {
        value = value.slice(0, -1);
      } else if (!key.ctrl && !key.meta && character) {
        value += character;
      }
    };

    stdin.on("keypress", onKeypress);
  });
}

function readEnrollmentToken(input: string): string | null {
  let value = input.trim();
  if (value.includes("#")) {
    try {
      value = new URL(value).hash.slice(1);
    } catch {
      return null;
    }
  } else if (value.startsWith("#")) {
    value = value.slice(1);
  }

  return /^[A-Za-z0-9_-]{43}$/.test(value) ? value : null;
}

function normalizeOrigin(value: string): string {
  const url = new URL(value);
  const localhost =
    url.hostname === "localhost" || url.hostname === "127.0.0.1";
  if (
    (url.protocol !== "https:" && !(localhost && url.protocol === "http:")) ||
    url.username ||
    url.password ||
    url.pathname !== "/" ||
    url.search ||
    url.hash
  ) {
    throw new Error("Gunakan origin HTTPS (HTTP hanya untuk localhost).");
  }
  return url.origin;
}

async function checkEnrollment(): Promise<void> {
  const appOrigin = normalizeOrigin(
    process.env.AUTH_APP_ORIGIN ||
      (await new Promise<string>((resolve) => {
        stdout.write("Origin aplikasi [http://localhost:3000]: ");
        stdin.once("data", (input: Buffer) => resolve(input.toString().trim()));
      })) ||
      "http://localhost:3000",
  );
  const token = readEnrollmentToken(
    await readHidden("Tempel token/tautan enrollment (tidak akan ditampilkan): "),
  );
  if (!token) {
    throw new Error("Input bukan token atau tautan enrollment yang valid.");
  }

  const tokenHash = createHash("sha256").update(token, "utf8").digest("hex");
  const challenge = await prisma.authChallenge.findUnique({
    where: { tokenHash },
    select: {
      purpose: true,
      consumedAt: true,
      expiresAt: true,
      attempts: true,
      user: {
        select: {
          role: true,
          isActive: true,
          totpEnabled: true,
        },
      },
    },
  });

  if (!challenge) {
    console.error(
      "Hasil: token tidak cocok dengan database yang dibaca perintah ini.",
    );
    console.error(
      "Kemungkinan memakai token rotasi lain atau DATABASE_URL terminal berbeda dari server aplikasi.",
    );
    process.exitCode = 1;
    return;
  }

  const now = new Date();
  const state = {
    enrollmentPurpose: challenge.purpose === "TOTP_ENROLLMENT",
    consumed: challenge.consumedAt !== null,
    expired: challenge.expiresAt <= now,
    attemptLimitReached: challenge.attempts >= 5,
    adminActive:
      challenge.user.role === "ADMIN" && challenge.user.isActive,
    totpAlreadyEnabled: challenge.user.totpEnabled,
  };
  console.info("Token cocok dengan database. Status:", state);

  if (
    !state.enrollmentPurpose ||
    state.consumed ||
    state.expired ||
    state.attemptLimitReached ||
    !state.adminActive ||
    state.totpAlreadyEnabled
  ) {
    console.error("Hasil: record token tidak dapat digunakan untuk enrollment.");
    process.exitCode = 1;
    return;
  }

  const response = await fetch(`${appOrigin}/api/auth/enroll/start`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Origin: appOrigin,
    },
    body: JSON.stringify({ token }),
    signal: AbortSignal.timeout(10_000),
  });
  const result: unknown = await response.json().catch(() => null);
  if (
    response.ok &&
    typeof result === "object" &&
    result !== null &&
    "qrCode" in result &&
    typeof result.qrCode === "string"
  ) {
    console.info("Hasil: endpoint aplikasi menerima token dan menyiapkan enrollment.");
    console.info("Tidak ada token, secret, atau QR yang dicetak.");
    return;
  }

  console.error(`Hasil: endpoint aplikasi menolak token (HTTP ${response.status}).`);
  if (response.status === 401) {
    console.error(
      "Pastikan server aplikasi dan terminal memakai database dan konfigurasi environment yang sama, lalu restart server dev.",
    );
  } else if (
    typeof result === "object" &&
    result !== null &&
    "error" in result &&
    typeof result.error === "string"
  ) {
    console.error("Pesan endpoint:", result.error);
  }
  process.exitCode = 1;
}

checkEnrollment()
  .catch((error: unknown) => {
    console.error("Pemeriksaan enrollment gagal.");
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });

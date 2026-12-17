import "dotenv/config";
import { spawn } from "node:child_process";
import { randomBytes } from "node:crypto";
import { createInterface } from "node:readline/promises";
import { stdin, stdout } from "node:process";
import { prisma } from "../lib/prisma";
import { hashOpaqueToken } from "../lib/auth/crypto";
import {
  normalizeLoginEmail,
  TOTP_ENROLLMENT_LIFETIME_MS,
} from "../lib/auth/service";

function copyEnrollmentLink(url: string): Promise<void> {
  if (process.platform !== "win32") {
    return Promise.reject(
      new Error("Penyalinan tautan otomatis hanya didukung di Windows."),
    );
  }

  const clipboard = spawn("clip.exe", [], {
    stdio: ["pipe", "ignore", "ignore"],
    windowsHide: true,
  });

  return new Promise((resolve, reject) => {
    clipboard.once("error", reject);
    clipboard.once("close", (code) => {
      if (code === 0) {
        resolve();
      } else {
        reject(new Error("Gagal menyalin tautan ke clipboard."));
      }
    });
    clipboard.stdin.end(url);
  });
}

function validatedAppOrigin(value: string): string {
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    throw new Error("Alamat aplikasi harus berupa origin URL yang valid.");
  }

  const isLocalhost =
    url.hostname === "localhost" || url.hostname === "127.0.0.1";
  if (
    (url.protocol !== "https:" && !(isLocalhost && url.protocol === "http:")) ||
    url.username ||
    url.password ||
    url.pathname !== "/" ||
    url.search ||
    url.hash
  ) {
    throw new Error("Gunakan origin HTTPS aplikasi (HTTP hanya di localhost).");
  }

  return url.origin;
}

async function rotateAdminEnrollment(): Promise<void> {
  if (!stdin.isTTY || !stdout.isTTY) {
    throw new Error("Jalankan perintah dari terminal interaktif.");
  }

  const terminal = createInterface({ input: stdin, output: stdout });
  let email: string;
  let appOrigin: string;
  try {
    const inputEmail = normalizeLoginEmail(
      await terminal.question("Email admin yang belum selesai enrollment: "),
    );
    if (!inputEmail) {
      throw new Error("Format email admin tidak valid.");
    }
    email = inputEmail;
    appOrigin = validatedAppOrigin(
      await terminal.question(
        "Origin aplikasi (contoh https://dashboard.example.com): ",
      ),
    );
    const confirmation = await terminal.question(
      "Ketik ROTATE untuk membatalkan token lama dan membuat tautan baru: ",
    );
    if (confirmation !== "ROTATE") {
      throw new Error("Rotasi dibatalkan.");
    }
  } finally {
    terminal.close();
  }

  const enrollmentToken = randomBytes(32).toString("base64url");
  const expiresAt = new Date(Date.now() + TOTP_ENROLLMENT_LIFETIME_MS);

  await prisma.$transaction(async (transaction) => {
    await transaction.$queryRaw<
      Array<{ lock_acquired: string }>
    >`SELECT pg_advisory_xact_lock(1040270347)::text AS lock_acquired`;

    const user = await transaction.user.findUnique({
      where: { email },
      select: { id: true, role: true, isActive: true, totpEnabled: true },
    });
    if (
      !user ||
      user.role !== "ADMIN" ||
      !user.isActive ||
      user.totpEnabled
    ) {
      throw new Error(
        "Admin aktif yang belum menyelesaikan enrollment tidak ditemukan.",
      );
    }

    await transaction.authChallenge.updateMany({
      where: {
        userId: user.id,
        purpose: "TOTP_ENROLLMENT",
        consumedAt: null,
      },
      data: { consumedAt: new Date(), totpSecretEncrypted: null },
    });
    await transaction.authChallenge.create({
      data: {
        userId: user.id,
        tokenHash: hashOpaqueToken(enrollmentToken),
        purpose: "TOTP_ENROLLMENT",
        expiresAt,
      },
    });
    await transaction.authAuditEvent.create({
      data: {
        userId: user.id,
        action: "ADMIN_ENROLLMENT_TOKEN_ROTATED",
        succeeded: true,
      },
    });
  });

  const enrollmentUrl = `${appOrigin}/enroll#${enrollmentToken}`;
  let enrollmentEndpointReady = false;
  try {
    const response = await fetch(`${appOrigin}/api/auth/enroll/start`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Origin: appOrigin,
      },
      body: JSON.stringify({ token: enrollmentToken }),
      signal: AbortSignal.timeout(10_000),
    });
    if (response.ok) {
      const result: unknown = await response.json();
      enrollmentEndpointReady =
        typeof result === "object" &&
        result !== null &&
        "qrCode" in result &&
        typeof result.qrCode === "string";
    }
    if (!enrollmentEndpointReady) {
      console.error(
        `Aplikasi menolak atau belum siap untuk enrollment (HTTP ${response.status}).`,
      );
      console.error(
        "Pastikan server lokal memakai database dan kunci TOTP yang sama dengan perintah ini.",
      );
    }
  } catch (error) {
    console.error("Endpoint aplikasi tidak dapat diverifikasi.");
    console.error(error instanceof Error ? error.message : error);
  }

  console.info("\nTautan enrollment baru berhasil dibuat dan berlaku 24 jam.");
  console.info("Simpan tautan ini secara lokal dan jangan bagikan:");
  console.info(enrollmentUrl);
  try {
    await copyEnrollmentLink(enrollmentUrl);
    console.info("Tautan sudah disalin. Buka browser, tekan Ctrl+L lalu Ctrl+V dan Enter.");
    console.info("Clipboard berisi tautan rahasia.");
  } catch (error) {
    console.error("Tautan tidak dapat disalin otomatis.");
    console.error(error instanceof Error ? error.message : error);
  }
  console.info(
    enrollmentEndpointReady
      ? "Endpoint aplikasi menerima token dan menyiapkan enrollment."
      : "Endpoint belum terverifikasi; periksa konfigurasi sebelum menggunakan tautan.",
  );
  if (!enrollmentEndpointReady) {
    console.info("Jangan gunakan tautan sampai endpoint menerima token.");
  }
  console.info("Jangan kirim tautan atau screenshot terminal ini ke chat.");
}

rotateAdminEnrollment()
  .catch((error: unknown) => {
    console.error("Rotasi enrollment gagal.");
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });

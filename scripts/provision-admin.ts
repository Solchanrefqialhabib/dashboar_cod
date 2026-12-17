import "dotenv/config";
import { randomBytes } from "node:crypto";
import { createInterface, emitKeypressEvents } from "node:readline";
import { prisma } from "../lib/prisma";
import {
  hashOpaqueToken,
  hashPassword,
  validatePassword,
} from "../lib/auth/crypto";
import {
  normalizeLoginEmail,
  TOTP_ENROLLMENT_LIFETIME_MS,
} from "../lib/auth/service";

function ask(question: string): Promise<string> {
  const terminal = createInterface({
    input: process.stdin,
    output: process.stdout,
  });

  return new Promise((resolve) => {
    terminal.question(question, (answer) => {
      terminal.close();
      resolve(answer.trim());
    });
  });
}

function askHidden(question: string): Promise<string> {
  const input = process.stdin;
  if (!input.isTTY || !input.setRawMode) {
    throw new Error("Jalankan provisioning dari terminal interaktif.");
  }

  emitKeypressEvents(input);
  input.setRawMode(true);
  input.resume();
  process.stdout.write(question);

  return new Promise((resolve, reject) => {
    let answer = "";

    const finish = (error?: Error) => {
      input.removeListener("keypress", onKeypress);
      input.setRawMode(false);
      process.stdout.write("\n");
      if (error) {
        reject(error);
      } else {
        resolve(answer);
      }
    };

    const onKeypress = (character: string, key: { name?: string; ctrl?: boolean; meta?: boolean }) => {
      if (key.ctrl && key.name === "c") {
        finish(new Error("Provisioning dibatalkan."));
      } else if (key.name === "return" || key.name === "enter") {
        finish();
      } else if (key.name === "backspace") {
        answer = answer.slice(0, -1);
      } else if (!key.ctrl && !key.meta && character) {
        answer += character;
      }
    };

    input.on("keypress", onKeypress);
  });
}

function validatedAppOrigin(value: string): string {
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    throw new Error("Alamat aplikasi harus berupa origin URL yang valid.");
  }

  const isLocalhost = url.hostname === "localhost" || url.hostname === "127.0.0.1";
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

async function provisionAdmin(): Promise<void> {
  if (!process.stdin.isTTY || !process.stdout.isTTY) {
    throw new Error("Jalankan provisioning dari terminal interaktif.");
  }

  const name = await ask("Nama admin: ");
  if (!name || name.length > 120) {
    throw new Error("Nama admin wajib diisi dan maksimal 120 karakter.");
  }

  const email = normalizeLoginEmail(await ask("Email admin: "));
  if (!email) {
    throw new Error("Format email admin tidak valid.");
  }

  const appOrigin = validatedAppOrigin(
    await ask("Origin aplikasi (contoh https://dashboard.example.com): "),
  );
  const password = await askHidden("Password awal (minimal 10 karakter): ");
  const passwordError = validatePassword(password);
  if (passwordError) {
    throw new Error(passwordError);
  }
  if (password !== (await askHidden("Ulangi password awal: "))) {
    throw new Error("Konfirmasi password tidak cocok.");
  }

  const passwordHash = await hashPassword(password);
  const enrollmentToken = randomBytes(32).toString("base64url");
  const enrollmentExpiresAt = new Date(
    Date.now() + TOTP_ENROLLMENT_LIFETIME_MS,
  );

  await prisma.$transaction(async (transaction) => {
    await transaction.$queryRaw<
      Array<{ lock_acquired: string }>
    >`SELECT pg_advisory_xact_lock(1040270347)::text AS lock_acquired`;

    const existingAdmins = await transaction.user.count({
      where: { role: "ADMIN" },
    });
    if (existingAdmins > 0) {
      throw new Error(
        "Admin sudah ada. Bootstrap hanya dapat membuat admin pertama.",
      );
    }

    const user = await transaction.user.create({
      data: {
        name,
        email,
        passwordHash,
        passwordHashVersion: 1,
        role: "ADMIN",
      },
      select: { id: true },
    });

    await transaction.authChallenge.create({
      data: {
        userId: user.id,
        tokenHash: hashOpaqueToken(enrollmentToken),
        purpose: "TOTP_ENROLLMENT",
        expiresAt: enrollmentExpiresAt,
      },
    });

    await transaction.authAuditEvent.create({
      data: {
        userId: user.id,
        action: "INITIAL_ADMIN_PROVISIONED",
        succeeded: true,
      },
    });
  });

  console.info("\nAdmin awal berhasil dibuat.");
  console.info("Selesaikan pendaftaran autentikator dalam 24 jam melalui:");
  console.info(`${appOrigin}/enroll#${enrollmentToken}`);
  console.info("Jangan bagikan tautan ini. Tautan hanya ditampilkan sekali.");
}

provisionAdmin()
  .catch((error: unknown) => {
    console.error(
      "Provisioning gagal. Pastikan migrasi database telah diterapkan dan periksa konfigurasi koneksi.",
    );
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });

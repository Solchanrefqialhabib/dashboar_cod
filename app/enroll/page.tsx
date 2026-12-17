"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useRef, useState, type FormEvent } from "react";

type EnrollmentData = {
  qrCode: string;
  secret: string;
};

type EnrolledUser = {
  name: string;
  email: string;
};

async function responseError(response: Response): Promise<string> {
  const body = (await response.json().catch(() => null)) as
    | { error?: string }
    | null;
  return body?.error ?? "Permintaan gagal. Silakan coba lagi.";
}

export default function EnrollPage() {
  const enrollmentTokenRef = useRef<string | null>(null);
  const [token, setToken] = useState("");
  const [data, setData] = useState<EnrollmentData | null>(null);
  const [recoveryCodes, setRecoveryCodes] = useState<string[] | null>(null);
  const [user, setUser] = useState<EnrolledUser | null>(null);
  const [linkInput, setLinkInput] = useState("");
  const [code, setCode] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(true);
  const [copied, setCopied] = useState(false);

  async function loadEnrollment(enrollmentToken: string) {
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/auth/enroll/start", {
        method: "POST",
        cache: "no-store",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token: enrollmentToken }),
      });
      if (!response.ok) {
        throw new Error(await responseError(response));
      }
      const enrollment = (await response.json()) as EnrollmentData;
      setToken(enrollmentToken);
      setData(enrollment);
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : "Tidak dapat memulai enrollment. Coba periksa tautan.",
      );
    } finally {
      setBusy(false);
    }
  }

  async function submitEnrollmentLink(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    let candidate = linkInput.trim();

    if (candidate.includes("#")) {
      try {
        candidate = new URL(candidate).hash.slice(1);
      } catch {
        setError("Masukkan token atau tautan enrollment yang valid.");
        return;
      }
    } else if (candidate.startsWith("#")) {
      candidate = candidate.slice(1);
    }

    if (!/^[A-Za-z0-9_-]{43}$/.test(candidate)) {
      setError("Masukkan token atau tautan enrollment yang valid.");
      return;
    }

    await loadEnrollment(candidate);
  }

  useEffect(() => {
    let active = true;
    if (enrollmentTokenRef.current === null) {
      enrollmentTokenRef.current = window.location.hash.slice(1);
      window.history.replaceState(null, "", window.location.pathname);
    }

    async function beginEnrollment() {
      await Promise.resolve();
      const enrollmentToken = enrollmentTokenRef.current ?? "";

      if (!/^[A-Za-z0-9_-]{43}$/.test(enrollmentToken)) {
        if (active) setBusy(false);
        return;
      }

      if (active) {
        setToken(enrollmentToken);
      }
      if (active) {
        await loadEnrollment(enrollmentToken);
      }
    }

    void beginEnrollment();
    return () => {
      active = false;
    };
  }, []);

  async function confirmEnrollment(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");

    try {
      const response = await fetch("/api/auth/enroll/confirm", {
        method: "POST",
        cache: "no-store",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token, code }),
      });
      if (!response.ok) {
        throw new Error(await responseError(response));
      }

      const result = (await response.json()) as {
        recoveryCodes: string[];
        user: EnrolledUser;
      };
      setRecoveryCodes(result.recoveryCodes);
      setUser(result.user);
      setCode("");
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : "Tidak dapat memverifikasi kode. Coba lagi.",
      );
    } finally {
      setBusy(false);
    }
  }

  async function copyRecoveryCodes() {
    if (!recoveryCodes) {
      return;
    }

    try {
      await navigator.clipboard.writeText(recoveryCodes.join("\n"));
      setCopied(true);
    } catch {
      setError("Clipboard tidak tersedia. Salin kode pemulihan secara manual.");
    }
  }

  return (
    <main className="flex min-h-screen flex-1 items-center justify-center bg-slate-100 px-4 py-10 text-slate-900">
      <section className="w-full max-w-xl rounded-2xl border border-slate-200 bg-white p-7 shadow-xl shadow-slate-900/5 sm:p-9">
        <p className="text-sm font-semibold uppercase tracking-[0.18em] text-teal-700">
          COD &amp; QRIS
        </p>
        <h1 className="mt-3 text-2xl font-bold tracking-tight">
          Daftarkan autentikator
        </h1>

        {busy && !data && (
          <p className="mt-6 text-sm text-slate-600" role="status">
            Memulai enrollment...
          </p>
        )}

        {!busy && !data && !recoveryCodes && (
          <form className="mt-5 space-y-4" onSubmit={submitEnrollmentLink}>
            <p className="text-sm leading-6 text-slate-600">
              Buka tautan lengkap dari terminal. Jika halaman ini dibuka tanpa
              token, tempel tautan atau tokennya di sini. Token hanya dikirim
              ke server aplikasi ini; jangan bagikan kepada siapa pun.
            </p>
            <label className="block text-sm font-medium text-slate-700">
              Tautan atau token enrollment
              <input
                autoComplete="off"
                className="mt-2 w-full rounded-lg border border-slate-300 px-3 py-3 font-mono text-sm outline-none transition focus:border-teal-600 focus:ring-2 focus:ring-teal-100"
                onChange={(event) => setLinkInput(event.target.value)}
                spellCheck={false}
                type="password"
                value={linkInput}
              />
            </label>
            <button
              className="w-full rounded-lg bg-teal-800 px-4 py-3 text-sm font-semibold text-white transition hover:bg-teal-900 disabled:cursor-not-allowed disabled:opacity-60"
              disabled={busy}
              type="submit"
            >
              Mulai enrollment
            </button>
          </form>
        )}

        {error && (
          <p className="mt-5 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800" role="alert">
            {error}
          </p>
        )}

        {data && !recoveryCodes && (
          <>
            <p className="mt-4 text-sm leading-6 text-slate-600">
              Pindai QR dengan aplikasi autentikator, lalu masukkan kode 6
              digit untuk mengonfirmasi pendaftaran. Jika tidak dapat memindai,
              masukkan secret secara manual.
            </p>
            <div className="mt-6 flex flex-col items-center gap-4 rounded-xl bg-slate-50 p-5">
              <Image
                alt="QR autentikator"
                className="h-60 w-60 rounded-lg bg-white p-2"
                height={240}
                src={data.qrCode}
                unoptimized
                width={240}
              />
              <p className="text-center text-xs font-medium text-slate-500">
                Secret manual
              </p>
              <code className="max-w-full break-all text-center font-mono text-sm tracking-wider text-slate-800">
                {data.secret}
              </code>
            </div>
            <form className="mt-6 space-y-4" onSubmit={confirmEnrollment}>
              <label className="block text-sm font-medium text-slate-700">
                Kode autentikator
                <input
                  autoComplete="one-time-code"
                  autoFocus
                  className="mt-2 w-full rounded-lg border border-slate-300 px-3 py-3 text-center font-mono text-xl tracking-[0.2em] outline-none transition focus:border-teal-600 focus:ring-2 focus:ring-teal-100"
                  inputMode="numeric"
                  maxLength={6}
                  onChange={(event) => setCode(event.target.value)}
                  pattern="[0-9]{6}"
                  required
                  type="text"
                  value={code}
                />
              </label>
              <button
                className="w-full rounded-lg bg-teal-800 px-4 py-3 text-sm font-semibold text-white transition hover:bg-teal-900 disabled:cursor-not-allowed disabled:opacity-60"
                disabled={busy}
                type="submit"
              >
                {busy ? "Memverifikasi..." : "Konfirmasi autentikator"}
              </button>
            </form>
          </>
        )}

        {recoveryCodes && user && (
          <div className="mt-5 space-y-5">
            <div className="rounded-lg border border-amber-300 bg-amber-50 p-4 text-sm leading-6 text-amber-950">
              <p className="font-semibold">
                Simpan kode pemulihan sekarang. Kode hanya ditampilkan satu
                kali.
              </p>
              <p className="mt-1">
                Setiap kode hanya dapat digunakan sekali. Simpan di tempat
                aman, terpisah dari perangkat autentikator.
              </p>
            </div>
            <ol
              aria-label="Kode pemulihan sekali pakai"
              className="grid grid-cols-1 gap-2 rounded-xl bg-slate-50 p-4 font-mono text-sm sm:grid-cols-2"
            >
              {recoveryCodes.map((recoveryCode) => (
                <li key={recoveryCode}>{recoveryCode}</li>
              ))}
            </ol>
            <button
              className="w-full rounded-lg border border-slate-300 px-4 py-3 text-sm font-semibold text-slate-700 transition hover:bg-slate-50"
              onClick={copyRecoveryCodes}
              type="button"
            >
              {copied ? "Kode disalin" : "Salin kode pemulihan"}
            </button>
            <p className="text-sm text-slate-600">
              Autentikator berhasil didaftarkan untuk {user.email}. Anda sudah
              masuk sebagai admin.
            </p>
            <Link
              className="block w-full rounded-lg bg-teal-800 px-4 py-3 text-center text-sm font-semibold text-white transition hover:bg-teal-900"
              href="/"
            >
              Lanjutkan ke dashboard
            </Link>
          </div>
        )}
      </section>
    </main>
  );
}

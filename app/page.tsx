"use client";

import { useEffect, useState, type FormEvent } from "react";
import DashboardShell, { type AuthUser } from "./dashboard-shell";

type ApiError = {
  error?: string;
};

async function responseError(response: Response): Promise<string> {
  const body = (await response.json().catch(() => null)) as ApiError | null;
  return body?.error ?? "Permintaan gagal. Silakan coba lagi.";
}

export default function Home() {
  const [loading, setLoading] = useState(true);
  const [stage, setStage] = useState<"password" | "totp" | "signed-in">(
    "password",
  );
  const [user, setUser] = useState<AuthUser | null>(null);
  const [challenge, setChallenge] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let active = true;

    fetch("/api/auth/session", { cache: "no-store" })
      .then(async (response) => {
        if (!active || !response.ok) {
          return;
        }
        const body = (await response.json()) as { user: AuthUser };
        setUser(body.user);
        setStage("signed-in");
      })
      .catch(() => {
        if (active) {
          setError("Status sesi tidak dapat diperiksa. Coba muat ulang halaman.");
        }
      })
      .finally(() => {
        if (active) {
          setLoading(false);
        }
      });

    return () => {
      active = false;
    };
  }, []);

  async function submitPassword(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");

    try {
      const response = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });
      if (!response.ok) {
        throw new Error(await responseError(response));
      }

      const body = (await response.json()) as {
        challenge: string;
        requiresTotp: boolean;
      };
      setChallenge(body.challenge);
      setPassword("");
      setStage("totp");
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : "Tidak dapat menghubungi server. Coba lagi.",
      );
    } finally {
      setBusy(false);
    }
  }

  async function submitTotp(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");

    try {
      const response = await fetch("/api/auth/totp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ challenge, code }),
      });
      if (!response.ok) {
        throw new Error(await responseError(response));
      }

      const body = (await response.json()) as { user: AuthUser };
      setUser(body.user);
      setCode("");
      setChallenge("");
      setStage("signed-in");
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : "Tidak dapat menghubungi server. Coba lagi.",
      );
    } finally {
      setBusy(false);
    }
  }

  async function signOut() {
    setBusy(true);
    setError("");

    try {
      const response = await fetch("/api/auth/logout", { method: "POST" });
      if (!response.ok) {
        throw new Error(await responseError(response));
      }

      setUser(null);
      setEmail("");
      setStage("password");
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : "Tidak dapat keluar. Coba lagi.",
      );
    } finally {
      setBusy(false);
    }
  }

  if (!loading && stage === "signed-in" && user) {
    return (
      <DashboardShell
        busy={busy}
        error={error}
        onUserUpdate={setUser}
        onSignOut={signOut}
        user={user}
      />
    );
  }

  return (
    <main className="login-theme relative flex min-h-screen flex-1 items-center justify-center overflow-hidden bg-[#0b0c16] px-4 py-8 text-slate-100 sm:px-8">
      <div aria-hidden="true" className="pointer-events-none absolute -left-36 -top-40 h-[28rem] w-[28rem] rounded-full bg-teal-600/10 blur-3xl" />
      <div aria-hidden="true" className="pointer-events-none absolute -bottom-48 -right-36 h-[34rem] w-[34rem] rounded-full bg-cyan-500/10 blur-3xl" />
      <section className="relative grid w-full max-w-5xl overflow-hidden rounded-[2rem] border border-white/80 bg-white shadow-[0_32px_100px_-40px_rgba(15,50,54,0.35)] lg:min-h-[620px] lg:grid-cols-[1.05fr_0.95fr]">
        <aside className="relative hidden flex-col justify-between overflow-hidden bg-gradient-to-br from-[#1b1c31] to-[#10111d] p-10 text-white lg:flex xl:p-14">
          <div aria-hidden="true" className="absolute -right-32 -top-24 h-96 w-96 rounded-full border border-white/10" />
          <div aria-hidden="true" className="absolute -right-16 -top-8 h-64 w-64 rounded-full border border-white/10" />
          <div className="relative">
            <div className="flex items-center gap-3">
              <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-white/10 text-sm font-black tracking-wide ring-1 ring-white/15">CQ</div>
              <div>
                <p className="text-sm font-bold tracking-wide">COD &amp; QRIS</p>
                <p className="mt-0.5 text-xs text-teal-100/70">OPERASIONAL</p>
              </div>
            </div>
            <div className="mt-20 max-w-md">
              <p className="text-xs font-bold uppercase tracking-[0.22em] text-teal-200">Ringkasan operasional</p>
              <h2 className="mt-5 text-4xl font-semibold leading-[1.15] tracking-tight xl:text-5xl">
                Semua transaksi, lebih mudah dipantau.
              </h2>
              <p className="mt-5 max-w-sm text-sm leading-7 text-teal-50/75">
                Pantau COD, QRIS, bukti transfer, dan data wilayah dalam satu dashboard.
              </p>
            </div>
          </div>
          <div className="relative rounded-2xl border border-white/10 bg-white/[0.07] p-5 backdrop-blur-sm">
            <div className="mb-5 flex items-center justify-between">
              <div>
                <p className="text-xs text-teal-100/70">Aktivitas transaksi</p>
                <p className="mt-1 text-sm font-semibold">Ringkasan harian</p>
              </div>
              <span className="rounded-full bg-emerald-300/15 px-2.5 py-1 text-[10px] font-semibold text-emerald-200">DATA DEMO</span>
            </div>
            <div className="flex h-24 items-end gap-2">
              {[34, 52, 43, 74, 58, 88, 68, 100, 79, 91, 62, 82].map((height, index) => (
                <span className={`flex-1 rounded-t-md ${index === 7 ? "bg-teal-200" : "bg-white/25"}`} key={index} style={{ height: `${height}%` }} />
              ))}
            </div>
            <div className="mt-3 flex justify-between text-[10px] text-teal-100/55">
              <span>Sen</span><span>Sel</span><span>Rab</span><span>Kam</span><span>Jum</span><span>Sab</span><span>Min</span>
            </div>
          </div>
        </aside>

        <div className="flex flex-col justify-center px-6 py-10 sm:px-12 lg:px-12 xl:px-16">
          <header className="mb-9">
            <div className="mb-8 flex items-center gap-3 lg:hidden">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#35d69a] text-xs font-black text-[#10111d]">CQ</div>
              <div>
                <p className="text-sm font-bold text-slate-900">COD &amp; QRIS</p>
                <p className="text-xs text-slate-500">Dashboard Operasional</p>
              </div>
            </div>
            <p className="text-xs font-bold uppercase tracking-[0.18em] text-teal-700">
              {stage === "totp" ? "Verifikasi keamanan · 2 dari 2" : "Portal operasional"}
            </p>
            <h1 className="mt-3 text-3xl font-semibold tracking-tight text-slate-950">
              {stage === "totp" ? "Verifikasi identitas" : "Selamat datang"}
            </h1>
            <p className="mt-2 text-sm leading-6 text-slate-500">
              {stage === "totp"
                ? "Masukkan kode autentikasi untuk melanjutkan."
                : "Masuk untuk mengakses dashboard COD & QRIS."}
            </p>
          </header>

          {loading ? (
            <div className="flex items-center gap-3 rounded-xl bg-slate-50 p-4 text-sm text-slate-600" role="status">
              <span className="h-4 w-4 animate-spin rounded-full border-2 border-teal-700/25 border-t-teal-700" />
              Memeriksa sesi...
            </div>
          ) : stage === "password" ? (
            <form className="space-y-5" onSubmit={submitPassword}>
              <label className="block text-sm font-medium text-slate-700">
                Email
                <input
                  autoComplete="username"
                  className="mt-2 w-full rounded-xl border border-slate-200 bg-slate-50/60 px-4 py-3.5 text-base outline-none transition placeholder:text-slate-400 hover:border-slate-300 focus:border-teal-600 focus:bg-white focus:ring-4 focus:ring-teal-600/10"
                  maxLength={254}
                  onChange={(event) => setEmail(event.target.value)}
                  placeholder="nama@perusahaan.com"
                  required
                  type="email"
                  value={email}
                />
              </label>
              <label className="block text-sm font-medium text-slate-700">
                Password
                <input
                  autoComplete="current-password"
                  className="mt-2 w-full rounded-xl border border-slate-200 bg-slate-50/60 px-4 py-3.5 text-base outline-none transition hover:border-slate-300 focus:border-teal-600 focus:bg-white focus:ring-4 focus:ring-teal-600/10"
                  maxLength={200}
                  onChange={(event) => setPassword(event.target.value)}
                  placeholder="Masukkan password"
                  required
                  type="password"
                  value={password}
                />
              </label>
              {error && (
                <p className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700" role="alert">
                  {error}
                </p>
              )}
              <button
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#0b6663] px-4 py-3.5 text-sm font-semibold text-white shadow-lg shadow-teal-900/15 transition hover:-translate-y-0.5 hover:bg-[#095653] hover:shadow-xl disabled:cursor-not-allowed disabled:opacity-60"
                disabled={busy}
                type="submit"
              >
                {busy ? "Memeriksa..." : "Lanjutkan"}
                {!busy && <span aria-hidden="true">→</span>}
              </button>
            </form>
          ) : (
            <form className="space-y-5" onSubmit={submitTotp}>
              <p className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm leading-6 text-slate-600">
                Gunakan kode dari aplikasi autentikator, atau masukkan salah satu kode pemulihan.
              </p>
              <label className="block text-sm font-medium text-slate-700">
                Kode autentikasi
                <input
                  autoComplete="one-time-code"
                  autoFocus
                  className="mt-2 w-full rounded-xl border border-slate-200 bg-slate-50/60 px-4 py-4 text-center font-mono text-2xl tracking-[0.3em] outline-none transition focus:border-teal-600 focus:bg-white focus:ring-4 focus:ring-teal-600/10"
                  maxLength={32}
                  onChange={(event) => setCode(event.target.value)}
                  placeholder="000000"
                  required
                  type="text"
                  value={code}
                />
              </label>
              {error && (
                <p className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700" role="alert">
                  {error}
                </p>
              )}
              <button
                className="w-full rounded-xl bg-[#0b6663] px-4 py-3.5 text-sm font-semibold text-white shadow-lg shadow-teal-900/15 transition hover:bg-[#095653] disabled:cursor-not-allowed disabled:opacity-60"
                disabled={busy}
                type="submit"
              >
                {busy ? "Memverifikasi..." : "Verifikasi dan masuk"}
              </button>
              <button
                className="w-full rounded-xl px-4 py-2.5 text-sm font-medium text-slate-500 transition hover:bg-slate-50 hover:text-slate-900"
                disabled={busy}
                onClick={() => {
                  setCode("");
                  setChallenge("");
                  setError("");
                  setStage("password");
                }}
                type="button"
              >
                ← Kembali ke login
              </button>
            </form>
          )}
          <footer className="mt-8 border-t border-slate-100 pt-5">
            <p className="flex items-center justify-center gap-2 text-xs text-slate-400">
              <svg aria-hidden="true" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.7" viewBox="0 0 24 24">
                <rect height="11" rx="2" width="14" x="5" y="10" />
                <path d="M8 10V7a4 4 0 0 1 8 0v3" />
              </svg>
              Akses aman · Hanya untuk pengguna terdaftar
            </p>
          </footer>
        </div>
      </section>
    </main>
  );
}

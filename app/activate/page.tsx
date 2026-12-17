"use client";

import { useEffect, useState, type FormEvent } from "react";

async function errorMessage(response: Response) {
  const result = (await response.json().catch(() => null)) as
    | { error?: string }
    | null;
  return result?.error ?? "Permintaan gagal. Silakan coba lagi.";
}

export default function ActivatePage() {
  const [token, setToken] = useState("");
  const [name, setName] = useState("");
  const [password, setPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(true);

  useEffect(() => {
    let active = true;
    async function beginActivation() {
      await Promise.resolve();
      const invitationToken = window.location.hash.slice(1);
      window.history.replaceState(null, "", window.location.pathname);
      if (!/^[A-Za-z0-9_-]{43}$/.test(invitationToken)) {
        if (active) {
          setError("Tautan aktivasi tidak valid atau kedaluwarsa.");
          setBusy(false);
        }
        return;
      }

      if (active) setToken(invitationToken);
      try {
        const response = await fetch("/api/users/activate/start", {
          method: "POST",
          cache: "no-store",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ token: invitationToken }),
        });
        if (!response.ok) throw new Error(await errorMessage(response));
        const result = (await response.json()) as { name: string };
        if (active) setName(result.name);
      } catch (cause) {
        if (active) {
          setError(
            cause instanceof Error
              ? cause.message
              : "Tidak dapat memeriksa tautan aktivasi.",
          );
        }
      } finally {
        if (active) setBusy(false);
      }
    }

    void beginActivation();
    return () => {
      active = false;
    };
  }, []);

  async function activate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    if (password !== confirmation) {
      setError("Konfirmasi password tidak sama.");
      return;
    }
    setBusy(true);
    try {
      const response = await fetch("/api/users/activate/complete", {
        method: "POST",
        cache: "no-store",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token, password }),
      });
      if (!response.ok) throw new Error(await errorMessage(response));
      const result = (await response.json()) as { enrollmentToken: string };
      window.location.replace(`/enroll#${result.enrollmentToken}`);
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : "Aktivasi akun gagal.",
      );
      setBusy(false);
    }
  }

  return (
    <main className="login-theme flex min-h-screen flex-1 items-center justify-center bg-[#0b0c16] px-4 py-10 text-slate-100">
      <section className="w-full max-w-lg rounded-2xl border border-[#303144] bg-[#121320] p-7 shadow-2xl sm:p-9">
        <p className="text-xs font-bold uppercase tracking-[0.18em] text-[#63e6b2]">
          COD &amp; QRIS · Aktivasi user
        </p>
        <h1 className="mt-4 text-2xl font-semibold tracking-tight text-white">
          Siapkan akun Anda
        </h1>
        <p className="mt-2 text-sm leading-6 text-[#a4a4b9]">
          {busy && !name ? "Memeriksa tautan aktivasi..." : `Halo${name ? `, ${name}` : ""}. Buat password baru untuk akun Anda.`}
        </p>

        {error && (
          <p className="mt-5 rounded-xl border border-red-400/30 bg-red-400/10 px-4 py-3 text-sm text-red-200" role="alert">
            {error}
          </p>
        )}

        {name && (
          <form className="mt-6 space-y-4" onSubmit={(event) => void activate(event)}>
            <label className="block text-sm font-medium text-[#d6d5e4]">
              Password baru
              <input
                autoComplete="new-password"
                className="mt-2 w-full rounded-lg border border-[#38394f] bg-[#151624] px-3 py-3 text-white outline-none focus:border-[#48d9a8] focus:ring-2 focus:ring-[#48d9a8]/15"
                minLength={10}
                onChange={(event) => setPassword(event.target.value)}
                required
                type="password"
                value={password}
              />
            </label>
            <label className="block text-sm font-medium text-[#d6d5e4]">
              Ulangi password
              <input
                autoComplete="new-password"
                className="mt-2 w-full rounded-lg border border-[#38394f] bg-[#151624] px-3 py-3 text-white outline-none focus:border-[#48d9a8] focus:ring-2 focus:ring-[#48d9a8]/15"
                onChange={(event) => setConfirmation(event.target.value)}
                required
                type="password"
                value={confirmation}
              />
            </label>
            <p className="text-xs leading-5 text-[#8989a2]">
              Minimal 10 karakter. Setelah disimpan, Anda akan mendaftarkan aplikasi autentikator.
            </p>
            <button
              className="w-full rounded-lg bg-[#35d69a] px-4 py-3 text-sm font-bold text-[#11121f] transition hover:bg-[#59e7b0] disabled:cursor-not-allowed disabled:opacity-60"
              disabled={busy}
              type="submit"
            >
              {busy ? "Memproses..." : "Simpan password dan lanjut"}
            </button>
          </form>
        )}
      </section>
    </main>
  );
}

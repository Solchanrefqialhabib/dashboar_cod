"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";

type ManagedUser = {
  id: string;
  name: string;
  email: string;
  role: "ADMIN" | "STAF" | "VIEWER";
  isActive: boolean;
  totpEnabled: boolean;
  pendingInvitation: boolean;
  createdAt: string;
};

type Activity = {
  id: string;
  action: string;
  summary: string;
  actorName: string;
  actorEmail: string;
  createdAt: string;
  succeeded: boolean;
};

async function requestJson<T>(url: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url, {
    cache: "no-store",
    ...init,
    headers: {
      ...(init?.body ? { "Content-Type": "application/json" } : {}),
      ...init?.headers,
    },
  });
  const body = (await response.json().catch(() => null)) as
    | (T & { error?: string })
    | null;
  if (!response.ok) {
    throw new Error(body?.error ?? "Permintaan gagal. Silakan coba lagi.");
  }
  if (!body) throw new Error("Respons server tidak valid.");
  return body;
}

function AdminPanel({
  children,
  title,
}: {
  children: React.ReactNode;
  title: string;
}) {
  return (
    <section className="rounded-2xl border border-[#303144] bg-[#151624] p-5 shadow-[0_12px_36px_-28px_rgba(0,0,0,0.9)] sm:p-6">
      <div className="mb-5 flex items-center gap-3">
        <span aria-hidden="true" className="h-5 w-1 rounded-full bg-[#42dda7]" />
        <h2 className="text-sm font-bold text-white">{title}</h2>
      </div>
      {children}
    </section>
  );
}

export function UserManagementPage({ currentUserId }: { currentUserId: string }) {
  const [users, setUsers] = useState<ManagedUser[]>([]);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<ManagedUser["role"]>("VIEWER");
  const [activationLink, setActivationLink] = useState("");
  const [linkPurpose, setLinkPurpose] = useState<"activation" | "authenticator">("activation");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [busyUserId, setBusyUserId] = useState("");
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  const loadUsers = useCallback(async () => {
    setError("");
    try {
      const result = await requestJson<{ users: ManagedUser[] }>("/api/admin/users");
      setUsers(result.users);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Daftar user gagal dimuat.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void Promise.resolve().then(loadUsers);
  }, [loadUsers]);

  async function addUser(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setError("");
    setMessage("");
    setActivationLink("");
    try {
      const result = await requestJson<{
        user: ManagedUser;
        activationToken: string;
      }>("/api/admin/users", {
        method: "POST",
        body: JSON.stringify({ name, email, role }),
      });
      setActivationLink(`${window.location.origin}/activate#${result.activationToken}`);
      setLinkPurpose("activation");
      setCopied(false);
      setName("");
      setEmail("");
      setRole("VIEWER");
      setMessage(`User ${result.user.name} berhasil dibuat. Salin tautan aktivasi untuk dikirim dengan aman.`);
      await loadUsers();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "User gagal dibuat.");
    } finally {
      setSaving(false);
    }
  }

  async function updateUser(userId: string, change: Partial<ManagedUser>) {
    setBusyUserId(userId);
    setError("");
    setMessage("");
    try {
      await requestJson(`/api/admin/users/${encodeURIComponent(userId)}`, {
        method: "PATCH",
        body: JSON.stringify(change),
      });
      await loadUsers();
      setMessage("Perubahan user tersimpan.");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Perubahan user gagal.");
    } finally {
      setBusyUserId("");
    }
  }

  async function makeInvitation(userId: string, emailAddress: string) {
    setBusyUserId(userId);
    setError("");
    setActivationLink("");
    try {
      const result = await requestJson<{ activationToken: string }>(
        `/api/admin/users/${encodeURIComponent(userId)}/invitation`,
        { method: "POST", body: "{}" },
      );
      setActivationLink(`${window.location.origin}/activate#${result.activationToken}`);
      setLinkPurpose("activation");
      setCopied(false);
      setMessage(`Tautan aktivasi baru untuk ${emailAddress} dibuat. Tautan lama dibatalkan.`);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Tautan aktivasi gagal dibuat.");
    } finally {
      setBusyUserId("");
    }
  }

  async function makeEnrollmentLink(userId: string, emailAddress: string) {
    setBusyUserId(userId);
    setError("");
    setActivationLink("");
    try {
      const result = await requestJson<{ enrollmentToken: string }>(
        `/api/admin/users/${encodeURIComponent(userId)}/enrollment`,
        { method: "POST", body: "{}" },
      );
      setActivationLink(`${window.location.origin}/enroll#${result.enrollmentToken}`);
      setLinkPurpose("authenticator");
      setCopied(false);
      setMessage(`Tautan setup autentikator untuk ${emailAddress} dibuat.`);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Tautan setup gagal dibuat.");
    } finally {
      setBusyUserId("");
    }
  }

  async function copyInvitation() {
    try {
      await navigator.clipboard.writeText(activationLink);
      setCopied(true);
      setMessage("Tautan aktivasi berhasil disalin.");
    } catch {
      setError("Clipboard tidak tersedia. Salin tautan dari kotak teks secara manual.");
    }
  }

  return (
    <div className="space-y-5">
      <header className="mb-6 border-b border-[#27283b] pb-5">
        <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#85859c]">
          Administrasi
        </p>
        <h1 className="mt-2 text-2xl font-semibold tracking-tight text-white">
          Manajemen User
        </h1>
        <p className="mt-2 text-sm text-[#a2a2b7]">
          Buat akun, tentukan role, dan kelola akses pengguna dashboard.
        </p>
      </header>

      <div className="rounded-xl border border-[#51462d] bg-[#252115] px-4 py-3 text-sm leading-6 text-[#e9cb74]">
        Akun baru aktif melalui tautan satu kali, lalu wajib membuat password dan mendaftarkan autentikator.
      </div>

      <AdminPanel title="Tambah user">
        <form className="grid gap-3 md:grid-cols-2 xl:grid-cols-4" onSubmit={(event) => void addUser(event)}>
          <label className="text-xs font-semibold text-[#b2b1c6]">
            Nama lengkap
            <input autoComplete="name" className="mt-2 w-full rounded-lg border border-[#38394f] bg-[#151624] px-3 py-2.5 text-sm font-normal text-white outline-none focus:border-[#48d9a8]" maxLength={100} minLength={2} onChange={(event) => setName(event.target.value)} required value={name} />
          </label>
          <label className="text-xs font-semibold text-[#b2b1c6]">
            Email
            <input autoComplete="email" className="mt-2 w-full rounded-lg border border-[#38394f] bg-[#151624] px-3 py-2.5 text-sm font-normal text-white outline-none focus:border-[#48d9a8]" onChange={(event) => setEmail(event.target.value)} required type="email" value={email} />
          </label>
          <label className="text-xs font-semibold text-[#b2b1c6]">
            Role akses
            <select className="mt-2 w-full rounded-lg border border-[#38394f] bg-[#151624] px-3 py-2.5 text-sm font-normal text-white outline-none focus:border-[#48d9a8]" onChange={(event) => setRole(event.target.value as ManagedUser["role"])} value={role}>
              <option value="VIEWER">Viewer</option>
              <option value="STAF">Staf</option>
              <option value="ADMIN">Admin</option>
            </select>
          </label>
          <div className="flex items-end">
            <button className="w-full rounded-lg bg-[#35d69a] px-4 py-2.5 text-sm font-bold text-[#11121f] transition hover:bg-[#59e7b0] disabled:opacity-60" disabled={saving} type="submit">
              {saving ? "Membuat..." : "Buat akun"}
            </button>
          </div>
        </form>
      </AdminPanel>

      {activationLink && (
        <AdminPanel title={linkPurpose === "activation" ? "Tautan aktivasi sekali pakai" : "Tautan setup autentikator sekali pakai"}>
          <div className="flex flex-col gap-3 sm:flex-row">
            <input aria-label="Tautan aktivasi" className="min-w-0 flex-1 rounded-lg border border-[#38394f] bg-[#10111d] px-3 py-2.5 font-mono text-xs text-[#d6d5e4]" readOnly value={activationLink} />
            <button className="rounded-lg border border-[#42dda7]/50 px-4 py-2.5 text-sm font-semibold text-[#63e6b2] hover:bg-[#42dda7]/10" onClick={() => void copyInvitation()} type="button">
              {copied ? "Tersalin" : "Salin tautan"}
            </button>
          </div>
          <p className="mt-3 text-xs leading-5 text-[#8989a2]">
            Berlaku 24 jam dan hanya bisa digunakan sekali. Kirim lewat kanal aman; tautan ini tidak dikirim otomatis lewat email.
          </p>
        </AdminPanel>
      )}

      {error && <p className="rounded-xl border border-red-400/30 bg-red-400/10 px-4 py-3 text-sm text-red-200" role="alert">{error}</p>}
      {message && <p className="rounded-xl border border-[#42dda7]/25 bg-[#42dda7]/[0.07] px-4 py-3 text-sm text-[#9bf0ce]" role="status">{message}</p>}

      <AdminPanel title={`Akun terdaftar · ${users.length}`}>
        {loading ? (
          <p className="py-8 text-center text-sm text-[#8989a2]">Memuat daftar akun...</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] text-left text-sm">
              <thead className="text-xs uppercase tracking-wide text-[#8989a2]">
                <tr>
                  <th className="px-3 py-3 font-semibold">Nama / email</th>
                  <th className="px-3 py-3 font-semibold">Role</th>
                  <th className="px-3 py-3 font-semibold">Status</th>
                  <th className="px-3 py-3 font-semibold">Aksi</th>
                </tr>
              </thead>
              <tbody>
                {users.map((user) => {
                  const pendingActivation = !user.isActive && user.pendingInvitation;
                  return (
                    <tr className="border-t border-[#303144]" key={user.id}>
                      <td className="px-3 py-4">
                        <p className="font-semibold text-[#f2f1fa]">{user.name}</p>
                        <p className="mt-1 text-xs text-[#8989a2]">{user.email}</p>
                      </td>
                      <td className="px-3 py-4">
                        <select aria-label={`Role ${user.name}`} className="rounded-lg border border-[#38394f] bg-[#151624] px-2.5 py-2 text-xs text-white disabled:opacity-50" disabled={busyUserId === user.id || user.id === currentUserId} onChange={(event) => void updateUser(user.id, { role: event.target.value as ManagedUser["role"] })} value={user.role}>
                          <option value="ADMIN">Admin</option>
                          <option value="STAF">Staf</option>
                          <option value="VIEWER">Viewer</option>
                        </select>
                      </td>
                      <td className="px-3 py-4">
                        <span className={`inline-flex rounded-full px-2.5 py-1 text-xs font-semibold ${user.isActive && user.totpEnabled ? "bg-[#42dda7]/10 text-[#63e6b2]" : "bg-[#f0cb63]/10 text-[#f1d57e]"}`}>
                          {user.isActive && user.totpEnabled ? "Aktif" : pendingActivation ? "Menunggu aktivasi" : !user.isActive ? "Nonaktif" : "Setup autentikator"}
                        </span>
                      </td>
                      <td className="px-3 py-4">
                        <div className="flex flex-wrap gap-2">
                          {pendingActivation ? (
                            <button className="rounded-lg border border-[#38394f] px-3 py-2 text-xs font-semibold text-[#d6d5e4] hover:border-[#48d9a8] disabled:opacity-50" disabled={busyUserId === user.id} onClick={() => void makeInvitation(user.id, user.email)} type="button">
                              Buat ulang tautan
                            </button>
                          ) : (
                            <>
                              {user.isActive && !user.totpEnabled && (
                                <button className="rounded-lg border border-[#42dda7]/30 px-3 py-2 text-xs font-semibold text-[#63e6b2] hover:bg-[#42dda7]/10 disabled:opacity-50" disabled={busyUserId === user.id} onClick={() => void makeEnrollmentLink(user.id, user.email)} type="button">
                                  Buat tautan setup
                                </button>
                              )}
                              <button className={`rounded-lg border px-3 py-2 text-xs font-semibold disabled:opacity-50 ${user.isActive ? "border-red-400/30 text-red-200 hover:bg-red-400/10" : "border-[#42dda7]/30 text-[#63e6b2] hover:bg-[#42dda7]/10"}`} disabled={busyUserId === user.id || user.id === currentUserId} onClick={() => void updateUser(user.id, { isActive: !user.isActive })} type="button">
                                {user.isActive ? "Nonaktifkan" : "Aktifkan"}
                              </button>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
                {!users.length && <tr><td className="px-3 py-8 text-center text-sm text-[#8989a2]" colSpan={4}>Belum ada akun.</td></tr>}
              </tbody>
            </table>
          </div>
        )}
      </AdminPanel>
    </div>
  );
}

const actionLabels: Record<string, string> = {
  LOGIN_SUCCESS: "Login berhasil",
  LOGOUT: "Logout",
  LOGIN_PASSWORD_ACCEPTED: "Password login benar",
  LOGIN_PASSWORD_DENIED: "Password login ditolak",
  LOGIN_TOTP_DENIED: "Kode autentikator ditolak",
  LOGIN_TOTP_REPLAY_DENIED: "Kode autentikator digunakan ulang",
  TOTP_ENROLLMENT_DENIED: "Pendaftaran autentikator gagal",
  LOGIN_DENIED_TOTP_NOT_ENROLLED: "Login tanpa autentikator aktif",
  USER_INVITED: "User diundang",
  USER_INVITATION_REISSUED: "Tautan aktivasi diperbarui",
  USER_ENROLLMENT_REISSUED: "Tautan autentikator diperbarui",
  USER_UPDATED: "Akun user diperbarui",
  PROFILE_UPDATED: "Profil diperbarui",
  USER_ACTIVATED: "User mengaktifkan akun",
  AUTHENTICATOR_ENROLLED: "Autentikator didaftarkan",
  DATA_IMPORTED_MASTER: "Impor master data",
  DATA_IMPORTED_UPDATE: "Impor pembaruan data",
  DATA_EXPORTED: "Ekspor data",
  TRANSFER_CREATED: "Bukti transfer ditambahkan",
  TRANSFER_UPDATED: "Bukti transfer diperbarui",
  TRANSFER_DELETED: "Bukti transfer dihapus",
  MASTER_USER_CREATED: "Master User ID ditambahkan",
  MASTER_USER_UPDATED: "Master User ID diperbarui",
  MASTER_USER_DELETED: "Master User ID dihapus",
  MASTER_ZONE_CREATED: "Master zona ditambahkan",
  MASTER_ZONE_UPDATED: "Master zona diperbarui",
  MASTER_ZONE_DELETED: "Master zona dihapus",
  MASTER_USER_IMPORTED: "Master User ID diimpor",
  MASTER_ZONE_IMPORTED: "Master zona diimpor",
};

function dateTimeLabel(value: string) {
  return new Intl.DateTimeFormat("id-ID", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(value));
}

export function ActivityHistoryPage() {
  const [events, setEvents] = useState<Activity[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    setError("");
    try {
      const result = await requestJson<{ events: Activity[] }>("/api/activity");
      setEvents(result.events);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Histori gagal dimuat.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void Promise.resolve().then(load);
  }, [load]);

  return (
    <div className="space-y-5">
      <header className="mb-6 flex flex-wrap items-end justify-between gap-4 border-b border-[#27283b] pb-5">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#85859c]">Audit aktivitas</p>
          <h1 className="mt-2 text-2xl font-semibold tracking-tight text-white">Histori User</h1>
          <p className="mt-2 text-sm text-[#a2a2b7]">Login, pengelolaan akun, dan aktivitas data demo. Menampilkan 100 aktivitas terbaru.</p>
        </div>
        <button className="rounded-lg border border-[#38394f] px-3.5 py-2 text-sm font-semibold text-[#d6d5e4] transition hover:border-[#48d9a8] hover:text-white" onClick={() => void load()} type="button">
          Muat ulang
        </button>
      </header>

      {error && <p className="rounded-xl border border-red-400/30 bg-red-400/10 px-4 py-3 text-sm text-red-200" role="alert">{error}</p>}

      <AdminPanel title={`Aktivitas · ${events.length}`}>
        {loading ? (
          <p className="py-10 text-center text-sm text-[#8989a2]">Memuat histori...</p>
        ) : events.length ? (
          <ol className="divide-y divide-[#303144]">
            {events.map((event) => (
              <li className="grid gap-2 py-4 sm:grid-cols-[minmax(160px,0.7fr)_minmax(220px,1fr)_minmax(0,1.5fr)_auto] sm:items-center sm:gap-4" key={event.id}>
                <time className="text-xs tabular-nums text-[#8989a2]" dateTime={event.createdAt}>{dateTimeLabel(event.createdAt)}</time>
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold text-[#f2f1fa]">{event.actorName}</p>
                  <p className="truncate text-xs text-[#8989a2]">{event.actorEmail || "—"}</p>
                </div>
                <div>
                  <p className="text-sm font-medium text-[#d6d5e4]">{actionLabels[event.action] ?? event.action.replaceAll("_", " ")}</p>
                  <p className="mt-1 text-xs text-[#8989a2]">{event.summary}</p>
                </div>
                <span className={`w-fit rounded-full px-2.5 py-1 text-xs font-semibold ${event.succeeded ? "bg-[#42dda7]/10 text-[#63e6b2]" : "bg-red-400/10 text-red-200"}`}>
                  {event.succeeded ? "Sukses" : "Gagal"}
                </span>
              </li>
            ))}
          </ol>
        ) : (
          <p className="py-10 text-center text-sm text-[#8989a2]">Belum ada aktivitas tercatat.</p>
        )}
      </AdminPanel>
    </div>
  );
}

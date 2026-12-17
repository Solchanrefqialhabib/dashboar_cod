"use client";

import { useMemo, useState, type FormEvent } from "react";
import { toPng } from "html-to-image";
import { ActivityHistoryPage, UserManagementPage } from "./admin-modules";
import { recordDemoActivity } from "./activity-client";
import {
  DemoMasterUpload,
  TransferProofPage,
  UserZonePage,
} from "./dashboard-modules";

export type AuthUser = {
  id: string;
  name: string;
  email: string;
  avatarDataUrl?: string | null;
  role: "ADMIN" | "STAF" | "VIEWER";
  mustChangePassword: boolean;
};

const sections = [
  { id: "overview", label: "Dashboard Utama", icon: "overview" },
  { id: "transfer", label: "Bukti Transfer", icon: "transfer" },
  { id: "area", label: "User ID / Zona", icon: "area" },
  { id: "users", label: "Manajemen User", icon: "users", adminOnly: true },
  { id: "history", label: "Histori User", icon: "history", adminOnly: true },
] as const;

const roleLabels: Record<AuthUser["role"], string> = {
  ADMIN: "Admin",
  STAF: "Staf",
  VIEWER: "Viewer",
};

type SectionId = (typeof sections)[number]["id"];
type DashboardShellProps = {
  busy: boolean;
  error: string;
  onSignOut: () => void;
  onUserUpdate: (user: AuthUser) => void;
  user: AuthUser;
};

type DemoTransaction = {
  id: string;
  type: "COD" | "QRIS";
  date: string;
  scanDate: string;
  amount: number;
  outstanding: number;
  age: number;
  branch: string;
  zone: string;
  courier: string;
  ots: string;
  paymentCategory: string;
  scanNo: string;
};

const demoTransactions: DemoTransaction[] = [
  { id: "DUMMY-COD-001", type: "COD", date: "2026-10-26", scanDate: "2026-10-26", amount: 1_250_000, outstanding: 250_000, age: 10, branch: "Jakarta Pusat", zone: "Zona 1", courier: "BCA Express", ots: "OTS", paymentCategory: "COD", scanNo: "SCN-D001" },
  { id: "DUMMY-QRIS-001", type: "QRIS", date: "2026-10-26", scanDate: "2026-10-26", amount: 325_000, outstanding: 0, age: 0, branch: "Jakarta Pusat", zone: "Zona 1", courier: "BCA Express", ots: "OTS", paymentCategory: "QRIS BCA", scanNo: "SCN-Q001" },
  { id: "DUMMY-COD-002", type: "COD", date: "2026-10-25", scanDate: "2026-10-25", amount: 2_000_000, outstanding: 0, age: 0, branch: "Bandung", zone: "Zona 2", courier: "Nusantara Cargo", ots: "Non OTS", paymentCategory: "COD", scanNo: "SCN-D002" },
  { id: "DUMMY-QRIS-002", type: "QRIS", date: "2026-10-25", scanDate: "2026-10-26", amount: 780_000, outstanding: 0, age: 0, branch: "Surabaya", zone: "Zona 3", courier: "BCA Express", ots: "OTS", paymentCategory: "QRIS BCA", scanNo: "" },
  { id: "DUMMY-COD-003", type: "COD", date: "2026-10-24", scanDate: "2026-10-24", amount: 3_500_000, outstanding: 450_000, age: 6, branch: "Bandung", zone: "Zona 2", courier: "Jawa Logistics", ots: "OTS", paymentCategory: "COD", scanNo: "SCN-D003" },
  { id: "DUMMY-QRIS-003", type: "QRIS", date: "2026-10-24", scanDate: "2026-10-25", amount: 150_000, outstanding: 0, age: 0, branch: "Jakarta Pusat", zone: "Zona 1", courier: "Jawa Logistics", ots: "Non OTS", paymentCategory: "QRIS BCA", scanNo: "SCN-Q003" },
  { id: "DUMMY-COD-004", type: "COD", date: "2026-10-22", scanDate: "2026-10-22", amount: 1_800_000, outstanding: 200_000, age: 14, branch: "Surabaya", zone: "Zona 3", courier: "Nusantara Cargo", ots: "OTS", paymentCategory: "COD", scanNo: "SCN-D004" },
  { id: "DUMMY-QRIS-004", type: "QRIS", date: "2026-10-22", scanDate: "2026-10-23", amount: 1_250_000, outstanding: 0, age: 0, branch: "Bandung", zone: "Zona 2", courier: "BCA Express", ots: "OTS", paymentCategory: "QRIS BCA", scanNo: "" },
  { id: "DUMMY-COD-005", type: "COD", date: "2026-10-20", scanDate: "2026-10-20", amount: 2_600_000, outstanding: 0, age: 0, branch: "Jakarta Pusat", zone: "Zona 1", courier: "Jawa Logistics", ots: "Non OTS", paymentCategory: "COD", scanNo: "SCN-D005" },
  { id: "DUMMY-QRIS-005", type: "QRIS", date: "2026-10-20", scanDate: "2026-10-21", amount: 420_000, outstanding: 0, age: 0, branch: "Surabaya", zone: "Zona 3", courier: "Nusantara Cargo", ots: "OTS", paymentCategory: "QRIS BCA", scanNo: "SCN-Q005" },
];

const currency = new Intl.NumberFormat("id-ID", {
  style: "currency",
  currency: "IDR",
  maximumFractionDigits: 0,
});

function formatCurrency(amount: number) {
  return currency.format(amount);
}

function formatShortDate(date: string) {
  return new Intl.DateTimeFormat("id-ID", {
    day: "2-digit",
    month: "short",
  }).format(new Date(`${date}T00:00:00`));
}

function csvCell(value: string | number) {
  const text = String(value);
  const safeText = /^[\t\r\n ]*[=+\-@]/.test(text) ? `'${text}` : text;
  return `"${safeText.replaceAll('"', '""')}"`;
}

function downloadTransactions(rows: DemoTransaction[]) {
  const header = [
    "tanggal_laporan",
    "tanggal_transaksi",
    "tanggal_scan",
    "jenis_transaksi",
    "id_transaksi",
    "jumlah",
    "sisa_cod",
    "umur_bucket_hari",
    "status",
    "cabang",
    "zona",
    "courier",
    "status_ots",
    "payment_category",
    "scan_no",
  ];
  const csvRows = rows.map((row) =>
    [
      row.date,
      row.date,
      row.scanDate,
      row.type,
      row.id,
      row.amount,
      row.outstanding,
      row.age,
      row.outstanding ? "Outstanding" : "Berhasil",
      row.branch,
      row.zone,
      row.courier,
      row.ots,
      row.paymentCategory,
      row.scanNo,
    ].map(csvCell).join(","),
  );
  const blob = new Blob(["\uFEFF", [header.join(","), ...csvRows].join("\r\n")], {
    type: "text/csv;charset=utf-8",
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = "dashboard-cod-qris-data-dummy.csv";
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function parseDemoTransactions(rows: string[][]) {
  const headers = (rows[0] ?? []).map((header) => header.trim().toLowerCase());
  const column = (...names: string[]) =>
    names.map((name) => headers.indexOf(name)).find((index) => index >= 0) ?? -1;
  const columns = {
    id: column("id_transaksi", "id"),
    date: column("tanggal_transaksi", "tanggal", "date"),
    scanDate: column("tanggal_scan", "scan_date"),
    type: column("jenis_transaksi", "jenis", "type"),
    amount: column("jumlah", "amount"),
    outstanding: column("sisa_cod", "outstanding"),
    age: column("umur_bucket_hari", "age"),
    status: column("status"),
    branch: column("cabang", "branch"),
    zone: column("zona", "zone"),
    courier: column("courier"),
    ots: column("status_ots", "ots"),
    paymentCategory: column("payment_category"),
    scanNo: column("scan_no"),
  };
  const required = ["id", "date", "type", "amount"] as const;
  const missing = required.filter((key) => columns[key] < 0);
  if (missing.length) {
    return {
      rows: [],
      errors: [`Kolom wajib tidak ditemukan: ${missing.join(", ")}.`],
    };
  }

  const parsed: DemoTransaction[] = [];
  const errors: string[] = [];
  const seenIds = new Set<string>();
  const isIsoDate = (value: string) => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
    const date = new Date(`${value}T00:00:00Z`);
    return !Number.isNaN(date.valueOf()) && date.toISOString().slice(0, 10) === value;
  };

  rows.slice(1).forEach((cells, index) => {
    const rowNumber = index + 2;
    const cell = (key: keyof typeof columns) =>
      columns[key] < 0 ? "" : (cells[columns[key]] ?? "").trim();
    const id = cell("id");
    const date = cell("date");
    const type = cell("type").toUpperCase();
    const amountText = cell("amount");
    const amount = Number(amountText);
    const outstanding = Number(cell("outstanding") || "0");
    const age = Number(cell("age") || "0");
    const scanDate = cell("scanDate") || date;
    const rowErrors: string[] = [];

    if (!id) rowErrors.push("ID transaksi kosong");
    if (id && seenIds.has(id)) rowErrors.push(`ID transaksi duplikat: ${id}`);
    if (id) seenIds.add(id);
    if (!isIsoDate(date)) rowErrors.push("tanggal transaksi harus YYYY-MM-DD yang valid");
    if (cell("scanDate") && !isIsoDate(scanDate)) rowErrors.push("tanggal scan harus YYYY-MM-DD yang valid");
    if (type !== "COD" && type !== "QRIS") rowErrors.push("jenis transaksi harus COD atau QRIS");
    if (!amountText || !Number.isFinite(amount) || amount < 0) rowErrors.push("jumlah harus angka nol atau lebih");
    if (!Number.isFinite(outstanding) || outstanding < 0 || outstanding > amount) {
      rowErrors.push("sisa COD harus angka antara nol dan jumlah");
    }
    if (!Number.isInteger(age) || age < 0) rowErrors.push("umur bucket harus bilangan bulat nol atau lebih");

    if (rowErrors.length) {
      errors.push(`Baris ${rowNumber}: ${rowErrors.join(", ")}.`);
      return;
    }

    const status = cell("status").toUpperCase();
    const ots = cell("ots").toUpperCase() || status;
    parsed.push({
      id,
      type: type === "COD" ? "COD" : "QRIS",
      date,
      scanDate,
      amount,
      outstanding: type === "COD" ? outstanding : 0,
      age: type === "COD" ? age : 0,
      branch: cell("branch") || "Tidak ditentukan",
      zone: cell("zone") || "Tidak ditentukan",
      courier: cell("courier") || "Tidak ditentukan",
      ots: ots === "NON OTS" ? "Non OTS" : ots || "Tidak ditentukan",
      paymentCategory: cell("paymentCategory") || (type === "COD" ? "COD" : "QRIS BCA"),
      scanNo: cell("scanNo"),
    });
  });

  return {
    rows: errors.length ? [] : parsed,
    errors: errors.slice(0, 5).concat(
      errors.length > 5 ? [`dan ${errors.length - 5} kesalahan lainnya.`] : [],
    ),
  };
}

function NavigationIcon({
  name,
}: {
  name:
    | (typeof sections)[number]["icon"]
    | "cod"
    | "qris"
    | "reconciliation";
}) {
  const paths = {
    overview: (
      <>
        <rect x="3" y="3" width="7" height="7" rx="1" />
        <rect x="14" y="3" width="7" height="7" rx="1" />
        <rect x="14" y="14" width="7" height="7" rx="1" />
        <rect x="3" y="14" width="7" height="7" rx="1" />
      </>
    ),
    cod: (
      <>
        <path d="M4 5h16M4 12h16M4 19h16" />
        <path d="M8 5v14" />
      </>
    ),
    qris: (
      <>
        <path d="M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4z" />
        <path d="M14 14h2v2h-2zM18 14h2M14 18v2h6v-4" />
      </>
    ),
    reconciliation: (
      <>
        <path d="M20 7h-7l-3-3H4a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2Z" />
        <path d="m8 14 2 2 5-5" />
      </>
    ),
    transfer: (
      <>
        <rect x="2" y="5" width="20" height="14" rx="2" />
        <path d="M2 10h20M6 15h4" />
      </>
    ),
    area: (
      <>
        <path d="M21 10c0 7-9 12-9 12S3 17 3 10a9 9 0 0 1 18 0Z" />
        <circle cx="12" cy="10" r="3" />
      </>
    ),
    users: (
      <>
        <path d="M16 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" />
        <circle cx="10" cy="7" r="4" />
        <path d="M20 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75" />
      </>
    ),
    history: (
      <>
        <path d="M3 12a9 9 0 1 0 3-6.7L3 8" />
        <path d="M3 3v5h5M12 7v5l3 2" />
      </>
    ),
  };

  return (
    <svg
      aria-hidden="true"
      className="h-5 w-5 shrink-0"
      fill="none"
      stroke="currentColor"
      strokeLinecap="round"
      strokeLinejoin="round"
      strokeWidth="1.7"
      viewBox="0 0 24 24"
    >
      {paths[name]}
    </svg>
  );
}

function initials(name: string) {
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0])
    .join("")
    .toUpperCase();
}

async function capturePanel(panel: HTMLElement, title: string) {
  const image = await toPng(panel, {
    backgroundColor: "#151624",
    cacheBust: true,
    pixelRatio: 2,
    filter: (node) =>
      !(node instanceof HTMLElement && node.hasAttribute("data-capture-control")),
  });
  const link = document.createElement("a");
  link.download = `${title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "dashboard-panel"}.png`;
  link.href = image;
  link.click();
}

export default function DashboardShell({
  busy,
  error,
  onSignOut,
  onUserUpdate,
  user,
}: DashboardShellProps) {
  const [activeSection, setActiveSection] = useState<SectionId>("overview");
  const [profileOpen, setProfileOpen] = useState(false);
  const currentSection = sections.find(
    (section) => section.id === activeSection,
  );

  function renderNavigation(mobile = false) {
    const visibleSections = sections.filter(
      (section) => !("adminOnly" in section) || user.role === "ADMIN",
    );
    return (
      <nav
        aria-label="Navigasi utama"
        className={
          mobile
            ? "flex min-w-max gap-2 px-4 pb-3"
            : "space-y-2 px-4 py-5"
        }
      >
        {visibleSections.map((section) => {
          const active = section.id === activeSection;

          return (
            <button
              aria-current={active ? "page" : undefined}
              className={`relative flex items-center gap-3 rounded-xl text-sm font-medium transition ${
                mobile
                  ? "px-3 py-2.5"
                  : "w-full px-3.5 py-3.5 text-left"
              } ${
                active
                  ? "bg-[#25263a] text-white shadow-sm shadow-black/20 before:absolute before:bottom-2 before:left-0 before:top-2 before:w-1 before:rounded-full before:bg-[#42dda7]"
                  : "text-[#9999b0] hover:bg-white/[0.04] hover:text-white"
              }`}
              key={section.id}
              onClick={() => setActiveSection(section.id)}
              type="button"
            >
              <NavigationIcon name={section.icon} />
              <span>{section.label}</span>
            </button>
          );
        })}
      </nav>
    );
  }

  return (
    <main className="dashboard-theme min-h-screen flex-1 bg-[#0b0c16] text-slate-100">
      <aside className="fixed inset-y-0 left-0 z-20 hidden w-[260px] flex-col border-r border-[#27283b] bg-[#11121f] lg:flex">
        <div className="border-b border-[#27283b] px-5 py-6">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#35d69a] text-sm font-black text-[#10111d] shadow-[0_8px_24px_-10px_rgba(53,214,154,0.8)]">
              CQ
            </div>
            <div>
              <p className="text-sm font-bold tracking-wide text-white">COD &amp; QRIS</p>
              <p className="mt-1 text-xs text-[#8b8ba2]">Dashboard Operasional</p>
            </div>
          </div>
        </div>
        <div className="px-5 pb-1 pt-7 text-[11px] font-bold uppercase tracking-[0.16em] text-[#74748d]">
          Menu utama
        </div>
        {renderNavigation()}
        <div className="mt-auto border-t border-[#27283b] p-4">
          <div className="rounded-xl border border-[#303145] bg-[#191a2b] p-3.5">
            <p className="text-[11px] font-bold uppercase tracking-[0.12em] text-[#85859c]">
              Status data
            </p>
            <p className="mt-2.5 flex items-center gap-2.5 text-sm font-medium text-[#d3d3e2]">
              <span aria-hidden="true" className="relative flex h-2.5 w-2.5">
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-[#42dda7] opacity-30" />
                <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-[#42dda7]" />
              </span>
              Data demo aktif
            </p>
            <p className="mt-2 pl-5 text-xs leading-5 text-[#85859c]">
              Perubahan hanya berlaku selama sesi ini.
            </p>
          </div>
        </div>
      </aside>

      <div className="min-h-screen lg:pl-[260px]">
        <header className="sticky top-0 z-10 border-b border-[#27283b] bg-[#0f101c]/95 backdrop-blur-xl">
          <div className="mx-auto flex min-h-[84px] max-w-[1600px] items-center justify-between gap-4 px-4 sm:px-7 lg:px-9">
            <div className="flex min-w-0 items-center gap-3 lg:hidden">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#35d69a] text-xs font-black text-[#10111d]">
                CQ
              </div>
              <div className="min-w-0">
                <p className="truncate text-sm font-bold text-white">COD &amp; QRIS</p>
                <p className="truncate text-xs text-[#8b8ba2]">{currentSection?.label}</p>
              </div>
            </div>
            <div className="hidden min-w-0 lg:block">
              <p className="text-sm font-semibold text-white">
                COD &amp; QRIS <span className="mx-2 text-[#505166]">/</span>
                <span className="font-normal text-[#a2a2b7]">Operasional</span>
              </p>
              <p className="mt-1 text-xs text-[#85859c]">
                Data pengiriman dan pembayaran dalam satu dashboard
              </p>
            </div>
            <div className="ml-auto flex shrink-0 items-center gap-3 sm:gap-4">
              <span className="hidden items-center gap-2 rounded-full border border-[#51462d] bg-[#252115] px-3 py-1.5 text-xs font-semibold text-[#e9cb74] sm:inline-flex">
                <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-[#e9cb74]" />
                DATA DEMO
              </span>
              <div className="hidden h-9 w-px bg-[#303145] sm:block" />
              <button
                aria-label={`Edit profil ${user.name}`}
                className="group flex items-center gap-2.5 rounded-xl p-1 text-left transition hover:bg-white/[0.04] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#63e6b2]"
                onClick={() => setProfileOpen(true)}
                title="Edit profil"
                type="button"
              >
                {user.avatarDataUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    alt=""
                    className="h-10 w-10 rounded-full border border-[#47505a] object-cover"
                    src={user.avatarDataUrl}
                  />
                ) : (
                  <span
                    aria-hidden="true"
                    className="flex h-10 w-10 items-center justify-center rounded-full border border-[#47505a] bg-[#253039] text-xs font-bold text-[#88e6bd]"
                  >
                    {initials(user.name)}
                  </span>
                )}
                <span className="hidden min-w-28 sm:block">
                  <span className="block truncate text-sm font-semibold text-white">{user.name}</span>
                  <span className="mt-0.5 block text-xs text-[#85859c]">{roleLabels[user.role]}</span>
                </span>
                <svg aria-hidden="true" className="hidden h-4 w-4 text-[#85859c] transition group-hover:text-[#63e6b2] sm:block" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.8" viewBox="0 0 24 24">
                  <path d="m15 5 4 4M4 20l4-.8L19 8a2.1 2.1 0 0 0-3-3L5 16l-1 4Z" />
                </svg>
              </button>
              <button
                className="rounded-lg border border-[#34354b] px-3.5 py-2 text-sm font-medium text-[#b8b8c9] transition hover:border-[#575870] hover:bg-white/[0.04] hover:text-white disabled:cursor-not-allowed disabled:opacity-60"
                disabled={busy}
                onClick={onSignOut}
                type="button"
              >
                {busy ? "..." : "Keluar"}
              </button>
            </div>
          </div>
          <div className="overflow-x-auto border-t border-[#27283b] lg:hidden">
            {renderNavigation(true)}
          </div>
        </header>

        <div className="mx-auto max-w-[1600px] px-4 py-7 sm:px-7 sm:py-8 lg:px-9">
          {error && (
            <p
              className="mb-6 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800"
              role="alert"
            >
              {error}
            </p>
          )}
          {user.mustChangePassword && (
            <p className="mb-6 rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-950">
              Password akun ini perlu diperbarui sebelum digunakan untuk
              aktivitas operasional. Hubungi admin untuk menyelesaikan
              perubahan password.
            </p>
          )}

          <div className={activeSection === "overview" ? "" : "hidden"}>
            <Overview name={user.name} />
          </div>
          <div className={activeSection === "transfer" ? "" : "hidden"}>
            <TransferProofPage />
          </div>
          <div className={activeSection === "area" ? "" : "hidden"}>
            <UserZonePage />
          </div>
          {user.role === "ADMIN" && (
            <>
              <div className={activeSection === "users" ? "" : "hidden"}>
                <UserManagementPage currentUserId={user.id} />
              </div>
              <div className={activeSection === "history" ? "" : "hidden"}>
                <ActivityHistoryPage />
              </div>
            </>
          )}
        </div>
      </div>
      {profileOpen && (
        <ProfileEditor
          onClose={() => setProfileOpen(false)}
          onSaved={(updatedUser) => {
            onUserUpdate(updatedUser);
            setProfileOpen(false);
          }}
          user={user}
        />
      )}
    </main>
  );
}

function ProfileEditor({
  onClose,
  onSaved,
  user,
}: {
  onClose: () => void;
  onSaved: (user: AuthUser) => void;
  user: AuthUser;
}) {
  const [name, setName] = useState(user.name);
  const [email, setEmail] = useState(user.email);
  const [avatarDataUrl, setAvatarDataUrl] = useState(user.avatarDataUrl ?? null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function chooseAvatar(file: File | undefined) {
    if (!file) return;
    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
      setError("Foto harus berformat JPG, PNG, atau WebP.");
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setError("Ukuran file foto maksimal 5 MB.");
      return;
    }
    try {
      const bitmap = await createImageBitmap(file);
      const canvas = document.createElement("canvas");
      const size = 512;
      canvas.width = size;
      canvas.height = size;
      const context = canvas.getContext("2d");
      if (!context) throw new Error("Browser tidak mendukung pemrosesan foto.");
      const cropSize = Math.min(bitmap.width, bitmap.height);
      const cropX = (bitmap.width - cropSize) / 2;
      const cropY = (bitmap.height - cropSize) / 2;
      context.drawImage(bitmap, cropX, cropY, cropSize, cropSize, 0, 0, size, size);
      bitmap.close();
      const optimized = canvas.toDataURL("image/webp", 0.8);
      if (optimized.length > 700_000) {
        throw new Error("Foto terlalu besar setelah diproses. Pilih foto yang lebih sederhana.");
      }
      setAvatarDataUrl(optimized);
      setError("");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Foto profil tidak dapat diproses.");
    }
  }

  async function saveProfile(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/profile", {
        method: "PATCH",
        cache: "no-store",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, email, avatarDataUrl }),
      });
      const result = (await response.json().catch(() => null)) as
        | { user?: AuthUser; error?: string }
        | null;
      if (!response.ok || !result?.user) {
        throw new Error(result?.error ?? "Profil tidak dapat disimpan.");
      }
      onSaved(result.user);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Profil tidak dapat disimpan.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#080912]/80 p-4 backdrop-blur-sm"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !busy) onClose();
      }}
    >
      <section
        aria-labelledby="profile-editor-title"
        aria-modal="true"
        className="w-full max-w-lg rounded-2xl border border-[#34354b] bg-[#151624] p-6 shadow-2xl sm:p-7"
        role="dialog"
      >
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.14em] text-[#63e6b2]">Pengaturan akun</p>
            <h2 className="mt-2 text-xl font-semibold text-white" id="profile-editor-title">Edit profil</h2>
          </div>
          <button aria-label="Tutup" className="rounded-lg px-3 py-2 text-[#8989a2] hover:bg-white/[0.06] hover:text-white" disabled={busy} onClick={onClose} type="button">✕</button>
        </div>
        <form className="mt-6 space-y-4" onSubmit={(event) => void saveProfile(event)}>
          <div className="flex items-center gap-4">
            {avatarDataUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img alt="Pratinjau foto profil" className="h-16 w-16 rounded-full border border-[#41435b] object-cover" src={avatarDataUrl} />
            ) : (
              <span className="flex h-16 w-16 items-center justify-center rounded-full border border-[#41435b] bg-[#253039] text-lg font-bold text-[#88e6bd]">{initials(name || user.name)}</span>
            )}
            <div className="flex flex-wrap gap-2">
              <label className="cursor-pointer rounded-lg border border-[#41435b] px-3 py-2 text-xs font-semibold text-[#d6d5e4] transition hover:border-[#48d9a8] hover:text-[#63e6b2]">
                Pilih foto
                <input accept="image/jpeg,image/png,image/webp" className="sr-only" onChange={(event) => void chooseAvatar(event.target.files?.[0])} type="file" />
              </label>
              {avatarDataUrl && <button className="rounded-lg px-3 py-2 text-xs font-semibold text-[#a2a2b7] hover:bg-white/[0.05]" onClick={() => setAvatarDataUrl(null)} type="button">Hapus foto</button>}
            </div>
          </div>
          <p className="-mt-2 text-xs text-[#8989a2]">JPG, PNG, atau WebP. File otomatis dipotong persegi dan disimpan maksimal 512 × 512 px.</p>
          <label className="block text-sm font-medium text-[#d6d5e4]">
            Nama tampilan
            <input autoComplete="name" className="mt-2 w-full rounded-lg border border-[#38394f] bg-[#10111d] px-3 py-2.5 text-sm text-white outline-none focus:border-[#48d9a8]" maxLength={100} minLength={2} onChange={(event) => setName(event.target.value)} required value={name} />
          </label>
          <label className="block text-sm font-medium text-[#d6d5e4]">
            Email login
            <input autoComplete="email" className="mt-2 w-full rounded-lg border border-[#38394f] bg-[#10111d] px-3 py-2.5 text-sm text-white outline-none focus:border-[#48d9a8]" maxLength={254} onChange={(event) => setEmail(event.target.value)} required type="email" value={email} />
          </label>
          {error && <p className="rounded-lg border border-red-400/30 bg-red-400/10 px-3 py-2.5 text-sm text-red-200" role="alert">{error}</p>}
          <div className="flex justify-end gap-2 border-t border-[#303144] pt-4">
            <button className="rounded-lg px-4 py-2.5 text-sm font-semibold text-[#a2a2b7] hover:bg-white/[0.05] disabled:opacity-50" disabled={busy} onClick={onClose} type="button">Batal</button>
            <button className="rounded-lg bg-[#35d69a] px-4 py-2.5 text-sm font-bold text-[#11121f] transition hover:bg-[#59e7b0] disabled:opacity-60" disabled={busy} type="submit">{busy ? "Menyimpan..." : "Simpan profil"}</button>
          </div>
        </form>
      </section>
    </div>
  );
}

function Overview({ name }: { name: string }) {
  const [transactions, setTransactions] = useState(demoTransactions);
  const [activityError, setActivityError] = useState("");
  const [summaryFocus, setSummaryFocus] = useState<"all" | "COD" | "QRIS" | "outstanding">("all");
  const [dateBasedOn, setDateBasedOn] = useState("Pod Date");
  const [branch, setBranch] = useState("Semua cabang");
  const [zone, setZone] = useState("Semua zona");
  const [ots, setOts] = useState("Semua");
  const [paymentCategory, setPaymentCategory] = useState("Semua");
  const [startDate, setStartDate] = useState("2026-10-20");
  const [endDate, setEndDate] = useState("2026-10-26");
  const [period, setPeriod] = useState("20–26 Okt 2026");

  const filteredTransactions = useMemo(
    () =>
      transactions.filter((row) => {
        const transactionDate = dateBasedOn === "Scan Date" ? row.scanDate : row.date;
        return (
          transactionDate >= startDate &&
          transactionDate <= endDate &&
          (summaryFocus === "all" ||
            (summaryFocus === "outstanding"
              ? row.type === "COD" && row.outstanding > 0
              : row.type === summaryFocus)) &&
          (branch === "Semua cabang" || row.branch === branch) &&
          (zone === "Semua zona" || row.zone === zone) &&
          (ots === "Semua" || row.ots === ots) &&
          (paymentCategory === "Semua" ||
            row.paymentCategory === paymentCategory)
        );
      }),
    [branch, dateBasedOn, endDate, ots, paymentCategory, startDate, summaryFocus, transactions, zone],
  );

  const filteredCod = filteredTransactions.filter((row) => row.type === "COD");
  const filteredQris = filteredTransactions.filter((row) => row.type === "QRIS");
  const totalCod = filteredCod.reduce((sum, row) => sum + row.amount, 0);
  const totalQris = filteredQris.reduce((sum, row) => sum + row.amount, 0);
  const outstanding = filteredCod.reduce((sum, row) => sum + row.outstanding, 0);
  const validDateRange = startDate <= endDate;
  const dsoDenominator = filteredCod.reduce((sum, row) => sum + row.amount, 0);
  const dsoNumerator = filteredCod.reduce(
    (sum, row) => sum + row.outstanding * row.age,
    0,
  );
  const dso = dsoDenominator ? Math.round(dsoNumerator / dsoDenominator) : 0;

  const branches = [...new Set(transactions.map((row) => row.branch))];
  const zones = [...new Set(transactions.map((row) => row.zone))];
  const couriers = [...new Set(filteredTransactions.map((row) => row.courier))];
  const branchOutstanding = branches
    .map((name) => ({
      name,
      amount: filteredCod
        .filter((row) => row.branch === name)
        .reduce((sum, row) => sum + row.outstanding, 0),
    }))
    .filter((row) => row.amount > 0);
  const unscannedQris = filteredQris.filter((row) => !row.scanNo);
  const codShare = totalCod + totalQris
    ? Math.round((totalCod / (totalCod + totalQris)) * 100)
    : 0;
  const qrisShare = totalCod + totalQris ? 100 - codShare : 0;

  function resetFilters() {
    setDateBasedOn("Pod Date");
    setBranch("Semua cabang");
    setZone("Semua zona");
    setOts("Semua");
    setPaymentCategory("Semua");
    setSummaryFocus("all");
    setStartDate("2026-10-20");
    setEndDate("2026-10-26");
    setPeriod("20–26 Okt 2026");
  }

  function updateDateRange(which: "start" | "end", value: string) {
    if (which === "start") setStartDate(value);
    else setEndDate(value);
    setPeriod("Rentang pilihan");
  }

  function selectPeriod(value: string) {
    setPeriod(value);
    if (value === "20–26 Okt 2026" || value === "7 hari terakhir") {
      setStartDate("2026-10-20");
      setEndDate("2026-10-26");
    } else if (value === "30 hari terakhir") {
      setStartDate("2026-09-27");
      setEndDate("2026-10-26");
    }
  }

  function applyTransactions(mode: "master" | "update", rows: string[][]) {
    const result = parseDemoTransactions(rows);
    if (result.errors.length) {
      return { applied: 0, skipped: 0, errors: result.errors };
    }
    setTransactions((current) => {
      if (mode === "master") return result.rows;
      const merged = new Map(current.map((row) => [row.id, row]));
      result.rows.forEach((row) => merged.set(row.id, row));
      return [...merged.values()];
    });
    setBranch("Semua cabang");
    setZone("Semua zona");
    void recordDemoActivity(
      mode === "master" ? "DATA_IMPORTED_MASTER" : "DATA_IMPORTED_UPDATE",
      result.rows.length,
    ).catch((cause: unknown) => {
      setActivityError(
        cause instanceof Error ? cause.message : "Histori aktivitas gagal dicatat.",
      );
    });
    return { applied: result.rows.length, skipped: 0, errors: [] };
  }

  function exportTransactions() {
    downloadTransactions(filteredTransactions);
    void recordDemoActivity("DATA_EXPORTED").catch((cause: unknown) => {
      setActivityError(
        cause instanceof Error ? cause.message : "Histori aktivitas gagal dicatat.",
      );
    });
  }

  return (
    <>
      <section className="mb-6 flex flex-col justify-between gap-5 border-b border-[#27283b] pb-6 sm:flex-row sm:items-end">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#85859c]">
            Dashboard operasional
          </p>
          <h2 className="mt-2 text-2xl font-semibold tracking-tight text-white sm:text-[28px]">
            Dashboard Utama
          </h2>
          <p className="mt-2 text-sm text-[#a2a2b7]">
            Selamat datang, {name}. Pantau transaksi COD dan QRIS pada periode yang dipilih.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <a className="rounded-xl border border-[#34354b] bg-[#191a2b] px-4 py-2.5 text-sm font-semibold text-[#d0d0df] transition hover:border-[#55566e] hover:bg-[#202136]" download href="/templates/transaksi-cod-qris.csv">
            Unduh template
          </a>
          <DemoMasterUpload onImport={applyTransactions} />
        </div>
      </section>

      <section aria-label="Ringkasan transaksi" className="mb-5 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <SummaryCard active={summaryFocus === "COD"} detail={`${filteredCod.length} transaksi`} onClick={() => setSummaryFocus(summaryFocus === "COD" ? "all" : "COD")} title="Total COD" value={formatCurrency(totalCod)} />
        <SummaryCard active={summaryFocus === "QRIS"} detail={`${filteredQris.length} transaksi`} onClick={() => setSummaryFocus(summaryFocus === "QRIS" ? "all" : "QRIS")} title="Total QRIS BCA" value={formatCurrency(totalQris)} />
        <SummaryCard active={summaryFocus === "outstanding"} detail="COD yang belum tertagih" onClick={() => setSummaryFocus(summaryFocus === "outstanding" ? "all" : "outstanding")} title="Outstanding" value={formatCurrency(outstanding)} />
        <SummaryCard active={summaryFocus === "all"} detail={`Periode ${period}`} onClick={() => setSummaryFocus("all")} title="Jumlah transaksi" value={filteredTransactions.length.toLocaleString("id-ID")} />
      </section>

      <section aria-label="Filter dashboard" className="mb-3 rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm shadow-slate-900/[0.02]">
        <div className="mb-4 flex flex-wrap items-end justify-between gap-2">
          <div>
            <h3 className="text-sm font-semibold text-white">Filter transaksi</h3>
            <p className="mt-1 text-xs text-[#85859c]">Persempit ringkasan berdasarkan atribut transaksi.</p>
          </div>
          <span className="text-xs text-[#85859c]">Semua nilai menggunakan data demo</span>
        </div>
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-6">
          <FilterSelect label="Tanggal berdasarkan" value={dateBasedOn} onChange={setDateBasedOn} options={["Pod Date", "Scan Date"]} />
          <FilterSelect label="Nama cabang" value={branch} onChange={setBranch} options={["Semua cabang", ...branches]} />
          <FilterSelect label="Zona" value={zone} onChange={setZone} options={["Semua zona", ...zones]} />
          <FilterSelect label="Keterangan OTS" value={ots} onChange={setOts} options={["Semua", "OTS", "Non OTS"]} />
          <FilterSelect label="Payment Category" value={paymentCategory} onChange={setPaymentCategory} options={["Semua", "COD", "QRIS BCA"]} />
          <div className="flex items-end pb-2 text-xs leading-5 text-[#85859c]">
            QRIS BCA otomatis dari Payment Category.
          </div>
        </div>
      </section>

      <section aria-label="Periode data" className="mb-4 rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm shadow-slate-900/[0.02]">
        <div className="mb-4 flex flex-wrap items-end justify-between gap-2">
          <div>
            <h3 className="text-sm font-semibold text-white">Periode laporan</h3>
            <p className="mt-1 text-xs text-[#85859c]">Pilih rentang tanggal untuk laporan dan grafik.</p>
          </div>
          <button className="rounded-lg border border-[#34354b] px-3 py-2 text-xs font-semibold text-[#b8b8c9] transition hover:bg-white/[0.04] hover:text-white" onClick={resetFilters} type="button">Reset filter</button>
        </div>
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-[1.2fr_1fr_1fr_auto] xl:items-end">
          <label className="block text-xs font-medium text-slate-500">
            Periode cepat
            <select className="mt-2 w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm font-normal text-slate-800" onChange={(event) => selectPeriod(event.target.value)} value={period}>
              <option>20–26 Okt 2026</option>
              <option>7 hari terakhir</option>
              <option>30 hari terakhir</option>
              <option>Rentang pilihan</option>
            </select>
          </label>
          <label className="block text-xs font-medium text-slate-500">
            Tanggal mulai
            <input className="mt-2 w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm font-normal text-slate-800" onChange={(event) => updateDateRange("start", event.target.value)} type="date" value={startDate} />
          </label>
          <label className="block text-xs font-medium text-slate-500">
            Tanggal sampai
            <input className="mt-2 w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm font-normal text-slate-800" onChange={(event) => updateDateRange("end", event.target.value)} type="date" value={endDate} />
          </label>
          <button className="flex items-center justify-center gap-2 rounded-lg bg-blue-900 px-5 py-2.5 text-sm font-semibold text-white shadow-sm shadow-emerald-950/20 transition hover:bg-blue-950" onClick={exportTransactions} type="button">
            <span aria-hidden="true">↓</span> Export hasil
          </button>
        </div>
      </section>
      <p className="mb-5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500">
        <span className="rounded-full bg-teal-50 px-2.5 py-1 font-semibold text-teal-800">DATA DUMMY</span>
        <span>Periode aktif: {period}</span><span aria-hidden="true">·</span>
        <span>{filteredTransactions.length} transaksi contoh</span><span aria-hidden="true">·</span>
        <span>Tanggal berdasarkan {dateBasedOn}</span>
      </p>
      {!validDateRange && (
        <p className="-mt-3 mb-5 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700" role="alert">
          Tanggal mulai harus sebelum atau sama dengan tanggal sampai.
        </p>
      )}
      {activityError && <p className="mb-5 rounded-lg border border-red-400/30 bg-red-400/10 px-4 py-3 text-sm text-red-200" role="alert">{activityError}</p>}

      <div className="grid gap-3 xl:grid-cols-[minmax(260px,0.8fr)_minmax(0,2.2fr)]">
        <section className="group rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm shadow-slate-900/[0.02]" data-capture-panel>
          <FeatureTitle title="Porsi QRIS BCA dari total COD" onCapture={capturePanel} />
          <p className="mt-5 text-center text-sm font-semibold">Berdasarkan jumlah transaksi</p>
          <ShareBar left={filteredCod.length} right={filteredQris.length} leftLabel="COD" rightLabel="QRIS BCA" />
          <p className="mt-7 text-center text-sm font-semibold">Berdasarkan nominal</p>
          <ShareBar left={totalCod} right={totalQris} leftLabel="COD" rightLabel="QRIS BCA" format={formatCurrency} />
        </section>

        <div className="grid gap-3">
          <FeaturePanel title="QRIS BCA Connote" onCapture={capturePanel}>
            <DailyBars onSelectDate={(date) => {
              setStartDate(date);
              setEndDate(date);
              setPeriod("Rentang pilihan");
            }} rows={filteredQris} />
          </FeaturePanel>
          <FeaturePanel title="QRIS BCA Amount" onCapture={capturePanel}>
            <DailyBars amount onSelectDate={(date) => {
              setStartDate(date);
              setEndDate(date);
              setPeriod("Rentang pilihan");
            }} rows={filteredQris} />
          </FeaturePanel>
        </div>
      </div>

      <section className="mt-3 grid gap-3 sm:grid-cols-2">
        <FeaturePanel title="Top 20 - QRIS BCA" onCapture={capturePanel}>
          <RankedList rows={filteredQris.slice().sort((a, b) => b.amount - a.amount).slice(0, 5).map((row) => ({ label: row.id, value: formatCurrency(row.amount) }))} />
        </FeaturePanel>
        <FeaturePanel title="All Courier" onCapture={capturePanel}>
          <RankedList rows={couriers.map((courier) => ({ label: courier, value: `${filteredTransactions.filter((row) => row.courier === courier).length} transaksi` }))} />
        </FeaturePanel>
        <FeaturePanel title="Outstanding Cabang" onCapture={capturePanel}>
          <RankedList rows={branchOutstanding.map((row) => ({ label: row.name, value: formatCurrency(row.amount) }))} />
        </FeaturePanel>
        <FeaturePanel title="QRIS BCA Belum Proses Scan No" onCapture={capturePanel}>
          <RankedList rows={unscannedQris.map((row) => ({ label: row.id, value: formatCurrency(row.amount) }))} empty="Semua QRIS contoh sudah memiliki Scan No." />
        </FeaturePanel>
      </section>

      <section className="mt-3 grid gap-3 lg:grid-cols-3">
        <FeaturePanel title="Transaksi Cabang" onCapture={capturePanel}>
          <RankedList rows={branches.map((name) => ({ label: name, value: `${filteredTransactions.filter((row) => row.branch === name).length} transaksi` }))} />
        </FeaturePanel>
        <FeaturePanel title="Transaksi Zona" onCapture={capturePanel}>
          <RankedList rows={zones.map((name) => ({ label: name, value: `${filteredTransactions.filter((row) => row.zone === name).length} transaksi` }))} />
        </FeaturePanel>
        <FeaturePanel title="DCC COD" onCapture={capturePanel}>
          <div className="py-4 text-center"><p className="text-2xl font-bold">{filteredCod.length}</p><p className="text-xs text-slate-500">transaksi COD contoh</p></div>
        </FeaturePanel>
      </section>

      <section className="mt-3 grid gap-3 lg:grid-cols-2">
        <FeaturePanel title="All Transaksi" onCapture={capturePanel}>
          <div className="grid grid-cols-2 gap-3 py-2">
            <SummaryCard detail={`${filteredCod.length} transaksi`} title="COD" value={formatCurrency(totalCod)} />
            <SummaryCard detail={`${filteredQris.length} transaksi`} title="QRIS BCA" value={formatCurrency(totalQris)} />
          </div>
        </FeaturePanel>
        <FeaturePanel title="Persentase All Transaksi" onCapture={capturePanel}>
          <div className="py-2"><ShareBar left={codShare} right={qrisShare} leftLabel={`COD ${codShare}%`} rightLabel={`QRIS BCA ${qrisShare}%`} format={(value) => `${value}%`} /></div>
        </FeaturePanel>
      </section>

      <section className="mt-3">
        <FeaturePanel title="DAILY REPORT COD" onCapture={capturePanel}>
          <div className="grid gap-3 py-2 sm:grid-cols-3">
            <SummaryCard detail={`${filteredCod.length} paket COD`} title="Total COD" value={formatCurrency(totalCod)} />
            <SummaryCard detail="Outstanding contoh" title="Sisa COD" value={formatCurrency(outstanding)} />
            <SummaryCard detail="Rumus contoh: Σ(outstanding × umur) / total COD" title="DSO" value={`${dso} hari`} />
          </div>
          <SampleTransactionTable rows={filteredTransactions} />
        </FeaturePanel>
      </section>
    </>
  );
}

function FilterSelect({
  label,
  onChange,
  options,
  value,
}: {
  label: string;
  onChange: (value: string) => void;
  options: string[];
  value: string;
}) {
  return (
    <label className="block min-w-0 text-xs font-medium text-slate-600">
      {label}
      <select
        className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-normal text-slate-800 outline-none focus:border-blue-700 focus:ring-2 focus:ring-blue-100"
        onChange={(event) => onChange(event.target.value)}
        value={value}
      >
        {options.map((option) => (
          <option key={option}>{option}</option>
        ))}
      </select>
    </label>
  );
}

function FeatureTitle({
  onCapture,
  title,
}: {
  onCapture: (panel: HTMLElement, title: string) => Promise<void>;
  title: string;
}) {
  const [capturing, setCapturing] = useState(false);
  const [captureError, setCaptureError] = useState("");

  async function handleCapture(button: HTMLButtonElement) {
    const panel = button.closest<HTMLElement>("[data-capture-panel]");
    if (!panel) {
      setCaptureError("Panel tidak dapat dipilih untuk capture.");
      return;
    }

    setCapturing(true);
    setCaptureError("");
    try {
      await onCapture(panel, title);
    } catch {
      setCaptureError("Capture gagal. Coba lagi atau gunakan browser terbaru.");
    } finally {
      setCapturing(false);
    }
  }

  return (
    <div className="flex items-center justify-between gap-3">
      <div className="flex min-w-0 items-center gap-3">
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[#393a50] bg-[#202132] text-[#63e6b2]">
          <svg aria-hidden="true" className="h-[18px] w-[18px]" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.7" viewBox="0 0 24 24">
            {title.toLowerCase().includes("qris") ? (
              <>
                <path d="M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4z" />
                <path d="M14 14h2v2h-2zM18 14h2M14 18v2h6v-4" />
              </>
            ) : title.toLowerCase().includes("outstanding") ? (
              <>
                <circle cx="12" cy="12" r="9" />
                <path d="M12 8v5M12 16h.01" />
              </>
            ) : title.toLowerCase().includes("courier") || title.toLowerCase().includes("cabang") || title.toLowerCase().includes("zona") ? (
              <>
                <path d="M21 10c0 7-9 12-9 12S3 17 3 10a9 9 0 0 1 18 0Z" />
                <circle cx="12" cy="10" r="3" />
              </>
            ) : (
              <>
                <path d="M3 17l6-6 4 3 8-8" />
                <path d="M15 6h6v6M4 21h16" />
              </>
            )}
          </svg>
        </span>
        <h2 className="truncate text-sm font-bold text-[#e2e1ed]">{title}</h2>
      </div>
      <button
        className="capture-control inline-flex shrink-0 items-center gap-2 rounded-lg border border-[#41435b] bg-[#1d1e30] px-3 py-1.5 text-xs font-semibold text-[#c8c8d8] opacity-0 transition hover:border-[#42dda7]/50 hover:bg-[#42dda7]/10 hover:text-[#63e6b2] focus-visible:opacity-100 group-hover:opacity-100 max-sm:opacity-100"
        data-capture-control
        disabled={capturing}
        onClick={(event) => void handleCapture(event.currentTarget)}
        title="Unduh panel ini sebagai gambar PNG"
        type="button"
      >
        <svg aria-hidden="true" className="h-4 w-4" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.7" viewBox="0 0 24 24">
          <rect height="14" rx="2" width="18" x="3" y="5" />
          <circle cx="12" cy="12" r="3" />
          <path d="M7 5l1-2h8l1 2" />
        </svg>
        {capturing ? "Menyimpan..." : "PNG"}
      </button>
      {captureError && <span className="capture-control text-xs text-red-300" data-capture-control role="alert">{captureError}</span>}
    </div>
  );
}

function FeaturePanel({
  children,
  onCapture,
  title,
}: {
  children: React.ReactNode;
  onCapture: (panel: HTMLElement, title: string) => Promise<void>;
  title: string;
}) {
  return (
    <article className="group rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm shadow-slate-900/[0.02]" data-capture-panel>
      <FeatureTitle onCapture={onCapture} title={title} />
      <div className="mt-3">{children}</div>
    </article>
  );
}

function ShareBar({
  format = (value) => value.toLocaleString("id-ID"),
  left,
  leftLabel,
  right,
  rightLabel,
}: {
  format?: (value: number) => string;
  left: number;
  leftLabel: string;
  right: number;
  rightLabel: string;
}) {
  const total = left + right;
  const leftPercent = total ? (left / total) * 100 : 0;
  const rightPercent = total ? (right / total) * 100 : 0;

  return (
    <div className="mt-4">
      <div className="flex h-3 overflow-hidden rounded-full bg-slate-100">
        <span className="bg-blue-900" style={{ width: `${leftPercent}%` }} />
        <span className="bg-sky-400" style={{ width: `${rightPercent}%` }} />
      </div>
      <div className="mt-2 flex justify-between gap-3 text-xs text-slate-600">
        <span>{leftLabel}: {format(left)}</span>
        <span>{rightLabel}: {format(right)}</span>
      </div>
    </div>
  );
}

function DailyBars({
  amount = false,
  onSelectDate,
  rows,
}: {
  amount?: boolean;
  onSelectDate: (date: string) => void;
  rows: DemoTransaction[];
}) {
  const daily = [...new Set(rows.map((row) => row.date))]
    .sort()
    .map((date) => ({
      date,
      value: rows
        .filter((row) => row.date === date)
        .reduce((sum, row) => sum + (amount ? row.amount : 1), 0),
    }));
  const maximum = Math.max(...daily.map((day) => day.value), 1);

  if (daily.length === 0) {
    return (
      <p className="flex h-32 items-center justify-center text-sm text-slate-400">
        Tidak ada data pada filter ini.
      </p>
    );
  }

  return (
    <div className="relative flex h-48 items-end justify-around gap-3 overflow-hidden rounded-xl border border-[#303144] bg-[#11121f] px-3 pb-2 pt-5">
      <div aria-hidden="true" className="pointer-events-none absolute inset-x-3 bottom-9 top-6 flex flex-col justify-between">
        {[0, 1, 2].map((line) => (
          <span className="border-t border-dashed border-white/[0.07]" key={line} />
        ))}
      </div>
      {daily.map((day) => (
        <div className="relative z-[1] flex h-full min-w-0 flex-1 flex-col items-center justify-end gap-1" key={day.date}>
          <span className="text-[10px] font-medium tabular-nums text-[#a2a2b7]">
            {amount ? formatCurrency(day.value) : day.value}
          </span>
          <button
            aria-label={`Filter tanggal ${formatShortDate(day.date)}, ${amount ? formatCurrency(day.value) : `${day.value} transaksi`}`}
            className="group/bar flex w-full flex-1 flex-col items-center justify-end rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-[#63e6b2]"
            onClick={() => onSelectDate(day.date)}
            title={`Klik untuk filter ${formatShortDate(day.date)}`}
            type="button"
          >
            <span
              className="relative w-full max-w-11 rounded-t-lg bg-gradient-to-t from-[#26a77d] via-[#3ed8a4] to-[#83f0ca] shadow-[0_0_24px_-12px_rgba(66,221,167,0.9)] transition-all duration-200 group-hover/bar:brightness-125 group-hover/bar:shadow-[0_0_28px_-8px_rgba(66,221,167,0.85)]"
              style={{ height: `${Math.max((day.value / maximum) * 68, 7)}%` }}
            />
            <span className="mt-1 whitespace-nowrap pb-1 text-[10px] text-[#8989a2] transition-colors group-hover/bar:text-[#f2f1fa]">{formatShortDate(day.date)}</span>
          </button>
        </div>
      ))}
    </div>
  );
}

function RankedList({
  empty = "Belum ada data untuk pilihan filter ini.",
  rows,
}: {
  empty?: string;
  rows: { label: string; value: string }[];
}) {
  if (rows.length === 0) {
    return <p className="py-6 text-center text-sm text-slate-400">{empty}</p>;
  }

  return (
    <ul className="divide-y divide-slate-100">
      {rows.map((row) => (
        <li className="flex items-center justify-between gap-4 py-2.5 text-sm" key={row.label}>
          <span className="truncate text-slate-600">{row.label}</span>
          <span className="shrink-0 font-semibold tabular-nums text-slate-800">{row.value}</span>
        </li>
      ))}
    </ul>
  );
}

function SummaryCard({
  active = false,
  detail,
  onClick,
  title,
  value,
}: {
  active?: boolean;
  detail: string;
  onClick?: () => void;
  title: string;
  value: string;
}) {
  const metricType = title.toLowerCase();
  const metricIcon = metricType.includes("qris")
    ? "qris"
    : metricType.includes("outstanding") || metricType.includes("sisa")
      ? "alert"
      : metricType.includes("dso")
        ? "clock"
        : "trend";
  const contents = (
    <>
      <div className="flex items-center justify-between gap-2">
        <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">{title}</p>
        <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border transition-colors ${
          active
            ? "border-[#42dda7]/30 bg-[#42dda7]/10 text-[#63e6b2]"
            : "border-[#38394f] bg-[#202132] text-[#85859c] group-hover:border-[#42dda7]/30 group-hover:text-[#63e6b2]"
        }`}>
          <svg aria-hidden="true" className="h-[18px] w-[18px]" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.7" viewBox="0 0 24 24">
            {metricIcon === "qris" ? (
              <>
                <path d="M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4z" />
                <path d="M14 14h2v2h-2zM18 14h2M14 18v2h6v-4" />
              </>
            ) : metricIcon === "alert" ? (
              <>
                <circle cx="12" cy="12" r="9" />
                <path d="M12 8v5M12 16h.01" />
              </>
            ) : metricIcon === "clock" ? (
              <>
                <circle cx="12" cy="12" r="9" />
                <path d="M12 7v5l3 2" />
              </>
            ) : (
              <>
                <path d="M3 17l6-6 4 3 8-8" />
                <path d="M15 6h6v6M4 21h16" />
              </>
            )}
          </svg>
        </span>
      </div>
      <p className="mt-3 break-words text-xl font-bold tracking-tight text-slate-950 sm:text-2xl">{value}</p>
      <div className="mt-2 flex items-center justify-between gap-2">
        <p className="text-xs text-slate-500">{detail}</p>
        {onClick && (
          <span className="text-xs text-[#818199] transition-colors group-hover:text-[#63e6b2]">
            {active ? "Aktif" : "Lihat"} <span aria-hidden="true">→</span>
          </span>
        )}
      </div>
    </>
  );
  const className = `group min-w-0 rounded-2xl border bg-white p-4 text-left shadow-sm shadow-slate-900/[0.02] sm:p-5 ${
    onClick
      ? `cursor-pointer transition-all duration-200 hover:-translate-y-0.5 hover:border-[#54556e] hover:shadow-lg hover:shadow-black/20 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-300 ${
          active ? "border-[#42dda7] ring-1 ring-[#42dda7]/30" : "border-slate-200/80"
        }`
      : "border-slate-200/80"
  }`;

  if (onClick) {
    return (
      <button aria-pressed={active} className={className} onClick={onClick} type="button">
        {contents}
      </button>
    );
  }
  return <article className={className}>{contents}</article>;
}

function StatusBadge({ status }: { status: string }) {
  const style =
    status === "Cocok" || status === "Terkirim" || status === "Berhasil"
      ? "bg-emerald-50 text-emerald-700"
      : status === "Perlu review" || status === "Outstanding"
        ? "bg-amber-50 text-amber-800"
        : "bg-slate-100 text-slate-600";

  return (
    <span className={`inline-flex rounded-full px-2.5 py-1 text-xs font-semibold ${style}`}>
      {status}
    </span>
  );
}

function SampleTransactionTable({
  rows = demoTransactions,
}: {
  rows?: DemoTransaction[];
}) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[680px] text-left text-sm">
        <thead className="border-y border-slate-100 text-xs uppercase tracking-wide text-slate-500">
          <tr>
            <th className="py-3 pr-4 font-semibold">ID transaksi</th>
            <th className="py-3 pr-4 font-semibold">Jenis</th>
            <th className="py-3 pr-4 font-semibold">Tanggal</th>
            <th className="py-3 pr-4 text-right font-semibold">Jumlah</th>
            <th className="py-3 text-right font-semibold">Status</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {rows.map((row) => (
            <tr className="text-slate-700" key={row.id}>
              <td className="py-3 pr-4 font-mono text-xs">{row.id}</td>
              <td className="py-3 pr-4">{row.type}</td>
              <td className="py-3 pr-4">{formatShortDate(row.date)}</td>
              <td className="py-3 pr-4 text-right tabular-nums">{formatCurrency(row.amount)}</td>
              <td className="py-3 text-right"><StatusBadge status={row.type === "QRIS" && !row.scanNo ? "Belum scan" : row.outstanding ? "Outstanding" : "Berhasil"} /></td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

"use client";

import { useMemo, useState, type ChangeEvent, type FormEvent } from "react";
import { recordDemoActivity } from "./activity-client";

const branches = [
  "Kantor Pusat Tegal",
  "Hub Ketanggungan",
  "KP Brebes",
  "Hub Slawi",
];
const transferTypes = ["CDM", "Transfer", "BRINKS+TF"] as const;

type TransferType = (typeof transferTypes)[number];
type TransferRecord = {
  id: string;
  branch: string;
  scoNumber: string;
  scoDate: string;
  transferDate: string;
  amount: number;
  type: TransferType;
  files: string[];
};

type MasterUser = { userId: string; branch: string };
type MasterZone = { syscode: string; zone: string };

const initialTransfers: TransferRecord[] = [
  { id: "TRF-DUMMY-001", branch: branches[0], scoNumber: "TGL/SCO/00031078", scoDate: "2026-10-25", transferDate: "2026-10-26", amount: 1_500_000, type: "CDM", files: ["bukti-cdm-demo.png"] },
  { id: "TRF-DUMMY-002", branch: branches[1], scoNumber: "TGL/SCO/00031079", scoDate: "2026-10-24", transferDate: "2026-10-25", amount: 2_250_000, type: "Transfer", files: ["bukti-transfer-demo.pdf"] },
  { id: "TRF-DUMMY-003", branch: branches[2], scoNumber: "TGL/SCO/00031080", scoDate: "2026-10-23", transferDate: "2026-10-24", amount: 980_000, type: "BRINKS+TF", files: [] },
  { id: "TRF-DUMMY-004", branch: branches[3], scoNumber: "TGL/SCO/00031081", scoDate: "2026-10-22", transferDate: "2026-10-24", amount: 1_875_000, type: "CDM", files: ["bukti-cdm-2-demo.jpg"] },
];

const initialUsers: MasterUser[] = [
  { userId: "TGL1473", branch: branches[0] },
  { userId: "TGL2041", branch: branches[1] },
  { userId: "TGL3580", branch: branches[2] },
  { userId: "TGL5122", branch: branches[3] },
];

const initialZones: MasterZone[] = [
  { syscode: "TGL10000", zone: "A" },
  { syscode: "TGL10001", zone: "A" },
  { syscode: "TGL20000", zone: "B" },
  { syscode: "TGL30000", zone: "C" },
];

const money = new Intl.NumberFormat("id-ID", {
  style: "currency",
  currency: "IDR",
  maximumFractionDigits: 0,
});

function dateLabel(date: string) {
  return date
    ? new Intl.DateTimeFormat("id-ID", {
        day: "2-digit",
        month: "short",
        year: "numeric",
      }).format(new Date(`${date}T00:00:00`))
    : "—";
}

function csvCell(value: string | number) {
  const text = String(value);
  const safeText = /^[\t\r\n ]*[=+\-@]/.test(text) ? `'${text}` : text;
  return `"${safeText.replaceAll('"', '""')}"`;
}

function downloadCsv(name: string, rows: (string | number)[][]) {
  const csv = rows.map((row) => row.map(csvCell).join(",")).join("\r\n");
  const blob = new Blob(["\uFEFF", csv], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function Panel({
  children,
  title,
}: {
  children: React.ReactNode;
  title: string;
}) {
  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
      <h2 className="border-l-[3px] border-blue-800 pl-2 text-sm font-bold text-slate-900">
        {title}
      </h2>
      <div className="mt-4">{children}</div>
    </section>
  );
}

function DummyNote() {
  return (
    <div className="mb-5 rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-950">
      <strong>DATA DUMMY:</strong> Perubahan hanya ada selama halaman ini
      terbuka. Tidak ada data atau lampiran yang disimpan ke database.
    </div>
  );
}

function TableFrame({ children }: { children: React.ReactNode }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[700px] border-collapse text-left text-sm">
        {children}
      </table>
    </div>
  );
}

function TableHead({ children }: { children: React.ReactNode }) {
  return (
    <thead className="bg-slate-100 text-xs uppercase tracking-wide text-slate-600">
      <tr>{children}</tr>
    </thead>
  );
}

function Th({ children, right = false }: { children: React.ReactNode; right?: boolean }) {
  return (
    <th className={`whitespace-nowrap px-3 py-3 font-semibold ${right ? "text-right" : ""}`}>
      {children}
    </th>
  );
}

function Td({ children, right = false }: { children: React.ReactNode; right?: boolean }) {
  return (
    <td className={`whitespace-nowrap border-b border-slate-100 px-3 py-3 text-slate-700 ${right ? "text-right tabular-nums" : ""}`}>
      {children}
    </td>
  );
}

function ActionButton({
  children,
  onClick,
  tone = "secondary",
  type = "button",
}: {
  children: React.ReactNode;
  onClick?: () => void;
  tone?: "primary" | "secondary" | "danger";
  type?: "button" | "submit";
}) {
  const styles = {
    primary: "border-blue-900 bg-blue-900 text-white hover:bg-blue-950",
    secondary: "border-slate-300 bg-white text-slate-700 hover:bg-slate-50",
    danger: "border-red-200 bg-red-50 text-red-700 hover:bg-red-100",
  };
  return (
    <button
      className={`rounded-lg border px-3 py-2 text-sm font-semibold transition ${styles[tone]}`}
      onClick={onClick}
      type={type}
    >
      {children}
    </button>
  );
}

function TextField({
  label,
  onChange,
  type = "text",
  value,
}: {
  label: string;
  onChange: (value: string) => void;
  type?: string;
  value: string;
}) {
  return (
    <label className="block text-xs font-semibold text-slate-600">
      {label}
      <input
        className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm font-normal text-slate-900 outline-none focus:border-blue-700 focus:ring-2 focus:ring-blue-100"
        onChange={(event) => onChange(event.target.value)}
        type={type}
        value={value}
      />
    </label>
  );
}

function SelectField({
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
    <label className="block text-xs font-semibold text-slate-600">
      {label}
      <select
        className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm font-normal text-slate-900 outline-none focus:border-blue-700 focus:ring-2 focus:ring-blue-100"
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

function Modal({
  children,
  onClose,
  title,
}: {
  children: React.ReactNode;
  onClose: () => void;
  title: string;
}) {
  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/50 p-0 sm:items-center sm:p-6"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <section
        aria-labelledby="demo-modal-title"
        aria-modal="true"
        className="max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-t-2xl bg-white p-5 shadow-2xl sm:rounded-2xl sm:p-6"
        role="dialog"
      >
        <div className="mb-5 flex items-center justify-between gap-4">
          <h2 className="text-lg font-bold text-slate-900" id="demo-modal-title">
            {title}
          </h2>
          <button
            aria-label="Tutup"
            className="rounded-lg px-3 py-2 text-slate-500 hover:bg-slate-100"
            onClick={onClose}
            type="button"
          >
            ✕
          </button>
        </div>
        {children}
      </section>
    </div>
  );
}

type TransferForm = Omit<TransferRecord, "id">;
const blankTransfer: TransferForm = {
  branch: "",
  scoNumber: "",
  scoDate: "",
  transferDate: "",
  amount: 0,
  type: "CDM",
  files: [],
};

export function TransferProofPage() {
  const [records, setRecords] = useState(initialTransfers);
  const [query, setQuery] = useState("");
  const [filterBranch, setFilterBranch] = useState("Semua cabang");
  const [filterType, setFilterType] = useState("Semua");
  const [scoFrom, setScoFrom] = useState("");
  const [scoTo, setScoTo] = useState("");
  const [transferFrom, setTransferFrom] = useState("");
  const [transferTo, setTransferTo] = useState("");
  const [sort, setSort] = useState("Tanggal transfer");
  const [direction, setDirection] = useState("Terbaru / terbesar");
  const [pageSize, setPageSize] = useState(10);
  const [page, setPage] = useState(1);
  const [form, setForm] = useState<TransferForm>(blankTransfer);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [previewFiles, setPreviewFiles] = useState<string[] | null>(null);
  const [error, setError] = useState("");
  const [activityError, setActivityError] = useState("");

  function logActivity(action: Parameters<typeof recordDemoActivity>[0]) {
    void recordDemoActivity(action).catch((cause: unknown) => {
      setActivityError(
        cause instanceof Error ? cause.message : "Histori aktivitas gagal dicatat.",
      );
    });
  }

  const filtered = useMemo(() => {
    const rows = records.filter((row) => {
      return (
        row.scoNumber.toLowerCase().includes(query.toLowerCase()) &&
        (filterBranch === "Semua cabang" || row.branch === filterBranch) &&
        (filterType === "Semua" || row.type === filterType) &&
        (!scoFrom || row.scoDate >= scoFrom) &&
        (!scoTo || row.scoDate <= scoTo) &&
        (!transferFrom || row.transferDate >= transferFrom) &&
        (!transferTo || row.transferDate <= transferTo)
      );
    });
    const key =
      sort === "Nominal transfer"
        ? "amount"
        : sort === "Tanggal SCO"
          ? "scoDate"
          : "transferDate";
    return rows.sort((a, b) => {
      const comparison =
        typeof a[key] === "number"
          ? Number(a[key]) - Number(b[key])
          : String(a[key]).localeCompare(String(b[key]));
      return direction === "Terbaru / terbesar" ? -comparison : comparison;
    });
  }, [direction, filterBranch, filterType, query, records, scoFrom, scoTo, sort, transferFrom, transferTo]);
  const pageCount = Math.max(1, Math.ceil(filtered.length / pageSize));
  const currentPage = Math.min(page, pageCount);
  const visibleRows = filtered.slice((currentPage - 1) * pageSize, currentPage * pageSize);
  const total = filtered.reduce((sum, row) => sum + row.amount, 0);

  function openForm(record?: TransferRecord) {
    setError("");
    setEditingId(record?.id ?? null);
    setForm(record ? { ...record } : { ...blankTransfer });
    setModalOpen(true);
  }

  function updateForm<K extends keyof TransferForm>(key: K, value: TransferForm[K]) {
    setForm((previous) => ({ ...previous, [key]: value }));
  }

  function handleFiles(event: ChangeEvent<HTMLInputElement>) {
    const files = Array.from(event.target.files ?? []);
    const invalid = files.find(
      (file) =>
        !/\.(jpe?g|png|pdf)$/i.test(file.name) || file.size > 10 * 1024 * 1024,
    );
    if (invalid) {
      setError("Berkas harus JPG, JPEG, PNG, atau PDF dengan ukuran maksimal 10 MB.");
      event.target.value = "";
      return;
    }
    if (files.length + form.files.length > 2) {
      setError("Maksimal dua berkas bukti untuk satu transaksi.");
      event.target.value = "";
      return;
    }
    setError("");
    updateForm("files", [...form.files, ...files.map((file) => file.name)]);
    event.target.value = "";
  }

  function saveTransfer(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!form.branch || !form.scoNumber.trim() || !form.scoDate || !form.transferDate || form.amount <= 0) {
      setError("Lengkapi semua kolom wajib dan isi nominal lebih dari nol.");
      return;
    }
    if (/^[=+\-@]/.test(form.scoNumber.trim())) {
      setError("No SCO tidak boleh diawali =, +, - atau @.");
      return;
    }
    if (records.some((row) => row.scoNumber === form.scoNumber.trim() && row.id !== editingId)) {
      setError("No SCO ini sudah ada di data contoh.");
      return;
    }
    if (editingId) {
      setRecords((rows) =>
        rows.map((row) =>
          row.id === editingId
            ? { ...form, scoNumber: form.scoNumber.trim(), id: editingId }
            : row,
        ),
      );
      logActivity("TRANSFER_UPDATED");
    } else {
      setRecords((rows) => [
        { ...form, scoNumber: form.scoNumber.trim(), id: `TRF-DEMO-${Date.now()}` },
        ...rows,
      ]);
      logActivity("TRANSFER_CREATED");
    }
    setModalOpen(false);
  }

  function resetFilters() {
    setQuery("");
    setFilterBranch("Semua cabang");
    setFilterType("Semua");
    setScoFrom("");
    setScoTo("");
    setTransferFrom("");
    setTransferTo("");
    setPage(1);
  }

  return (
    <div>
      <DummyNote />
      {activityError && <p className="mb-4 rounded-lg border border-red-400/30 bg-red-400/10 px-4 py-3 text-sm text-red-200" role="alert">{activityError}</p>}
      <div className="mb-5 flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
        <div>
          <p className="text-sm font-semibold text-blue-800">Operasional</p>
          <h1 className="mt-1 text-2xl font-bold">Bukti Transfer</h1>
          <p className="mt-1 text-sm text-slate-500">
            Kelola transaksi transfer dan lampiran buktinya.
          </p>
        </div>
        <ActionButton onClick={() => openForm()} tone="primary">
          + Tambah transaksi
        </ActionButton>
      </div>

      <section className="mb-5 grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
        {[
          ["Total transaksi", String(records.length)],
          ["Total nominal transfer", money.format(records.reduce((sum, row) => sum + row.amount, 0))],
          ["Keterangan CDM", String(records.filter((row) => row.type === "CDM").length)],
          ["Keterangan Transfer", String(records.filter((row) => row.type === "Transfer").length)],
          ["Sudah ada bukti", String(records.filter((row) => row.files.length > 0).length)],
        ].map(([title, value]) => (
          <article className="rounded-xl border border-slate-200 border-l-4 border-l-blue-700 bg-white p-4" key={title}>
            <p className="text-xs font-semibold uppercase text-slate-500">{title}</p>
            <p className="mt-2 text-lg font-bold tabular-nums">{value}</p>
          </article>
        ))}
      </section>

      <Panel title="Riwayat bukti transfer">
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <TextField label="Cari No SCO" onChange={(value) => { setQuery(value); setPage(1); }} value={query} />
          <SelectField label="Cabang" onChange={(value) => { setFilterBranch(value); setPage(1); }} options={["Semua cabang", ...branches]} value={filterBranch} />
          <SelectField label="Keterangan" onChange={(value) => { setFilterType(value); setPage(1); }} options={["Semua", ...transferTypes]} value={filterType} />
          <TextField label="Tanggal SCO dari" onChange={(value) => { setScoFrom(value); setPage(1); }} type="date" value={scoFrom} />
          <TextField label="Tanggal SCO sampai" onChange={(value) => { setScoTo(value); setPage(1); }} type="date" value={scoTo} />
          <TextField label="Tanggal transfer dari" onChange={(value) => { setTransferFrom(value); setPage(1); }} type="date" value={transferFrom} />
          <TextField label="Tanggal transfer sampai" onChange={(value) => { setTransferTo(value); setPage(1); }} type="date" value={transferTo} />
          <SelectField label="Urutkan" onChange={setSort} options={["Tanggal transfer", "Tanggal SCO", "Nominal transfer"]} value={sort} />
          <SelectField label="Arah" onChange={setDirection} options={["Terbaru / terbesar", "Terlama / terkecil"]} value={direction} />
          <SelectField label="Baris per halaman" onChange={(value) => { setPageSize(Number(value)); setPage(1); }} options={["10", "25", "50"]} value={String(pageSize)} />
          <div className="flex items-end">
            <ActionButton onClick={resetFilters}>Reset filter</ActionButton>
          </div>
        </div>
        <div className="mt-5">
          <TableFrame>
            <TableHead>
              <Th>Cabang</Th><Th>No SCO</Th><Th>Tanggal SCO</Th><Th>Tanggal Transfer</Th><Th right>Nominal Transfer</Th><Th>Bukti Transfer</Th><Th>Keterangan</Th><Th>Aksi</Th>
            </TableHead>
            <tbody>
              {visibleRows.map((row) => (
                <tr key={row.id}>
                  <Td>{row.branch}</Td><Td>{row.scoNumber}</Td><Td>{dateLabel(row.scoDate)}</Td><Td>{dateLabel(row.transferDate)}</Td><Td right>{money.format(row.amount)}</Td>
                  <Td>
                    {row.files.length ? (
                      <button className="font-semibold text-blue-800 underline" onClick={() => setPreviewFiles(row.files)} type="button">
                        Lihat ({row.files.length})
                      </button>
                    ) : <span className="text-slate-400">Belum ada</span>}
                  </Td>
                  <Td>{row.type}</Td>
                  <Td>
                    <div className="flex gap-2">
                      <ActionButton onClick={() => openForm(row)}>Edit</ActionButton>
                      <ActionButton onClick={() => {
                        if (window.confirm(`Hapus transaksi ${row.scoNumber} dari data demo?`)) {
                          setRecords((items) => items.filter((item) => item.id !== row.id));
                          logActivity("TRANSFER_DELETED");
                        }
                      }} tone="danger">Hapus</ActionButton>
                    </div>
                  </Td>
                </tr>
              ))}
              {!visibleRows.length && <tr><td className="px-3 py-8 text-center text-slate-500" colSpan={8}>Tidak ada data untuk filter ini.</td></tr>}
            </tbody>
            <tfoot className="bg-slate-50 font-bold">
              <tr><Td>Grand Total</Td><Td>{filtered.length} transaksi</Td><Td>—</Td><Td>—</Td><Td right>{money.format(total)}</Td><Td>—</Td><Td>—</Td><Td>—</Td></tr>
            </tfoot>
          </TableFrame>
        </div>
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 text-sm text-slate-500">
          <span>Halaman {currentPage} dari {pageCount} · {filtered.length} transaksi</span>
          <div className="flex gap-2">
            <ActionButton onClick={() => setPage(Math.max(1, currentPage - 1))}>Sebelumnya</ActionButton>
            <ActionButton onClick={() => setPage(Math.min(pageCount, currentPage + 1))}>Berikutnya</ActionButton>
            <ActionButton onClick={() => {
              downloadCsv("riwayat-bukti-transfer-dummy.csv", [["Cabang", "No SCO", "Tanggal SCO", "Tanggal Transfer", "Nominal", "Keterangan"], ...filtered.map((row) => [row.branch, row.scoNumber, row.scoDate, row.transferDate, row.amount, row.type])]);
              logActivity("DATA_EXPORTED");
            }}>Export CSV</ActionButton>
          </div>
        </div>
      </Panel>

      {modalOpen && (
        <Modal onClose={() => setModalOpen(false)} title={editingId ? "Edit transaksi" : "Tambah transaksi"}>
          <form className="space-y-4" onSubmit={saveTransfer}>
            <div className="grid gap-4 sm:grid-cols-2">
              <SelectField label="Cabang *" onChange={(value) => updateForm("branch", value === "Pilih cabang" ? "" : value)} options={["Pilih cabang", ...branches]} value={form.branch || "Pilih cabang"} />
              <TextField label="No SCO *" onChange={(value) => updateForm("scoNumber", value)} value={form.scoNumber} />
              <TextField label="Tanggal SCO *" onChange={(value) => updateForm("scoDate", value)} type="date" value={form.scoDate} />
              <TextField label="Tanggal transfer *" onChange={(value) => updateForm("transferDate", value)} type="date" value={form.transferDate} />
              <TextField label="Nominal transfer (Rp) *" onChange={(value) => updateForm("amount", Number(value.replace(/\D/g, "")))} type="number" value={String(form.amount || "")} />
              <SelectField label="Keterangan *" onChange={(value) => updateForm("type", value as TransferType)} options={[...transferTypes]} value={form.type} />
              <label className="block text-xs font-semibold text-slate-600 sm:col-span-2">
                Bukti transfer (JPG, JPEG, PNG, PDF; maks. 10 MB per file, 2 file)
                <input accept=".jpg,.jpeg,.png,.pdf" className="mt-1.5 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-normal" multiple onChange={handleFiles} type="file" />
                <span className="mt-1 block font-normal text-slate-500">
                  {form.files.length ? `Berkas: ${form.files.join(", ")}` : "Belum ada berkas."}
                </span>
                {form.files.length > 0 && (
                  <span className="mt-2 flex flex-wrap gap-2">
                    {form.files.map((file) => (
                      <button
                        className="rounded-md border border-slate-300 bg-white px-2 py-1 text-xs font-medium text-slate-600 hover:border-red-300 hover:text-red-700"
                        key={file}
                        onClick={() => updateForm("files", form.files.filter((item) => item !== file))}
                        type="button"
                      >
                        Hapus {file}
                      </button>
                    ))}
                  </span>
                )}
              </label>
            </div>
            {error && <p className="rounded-lg bg-red-50 p-3 text-sm text-red-700" role="alert">{error}</p>}
            <div className="flex justify-end gap-2 border-t border-slate-100 pt-4">
              <ActionButton onClick={() => setModalOpen(false)}>Batal</ActionButton>
              <ActionButton tone="primary" type="submit">Simpan demo</ActionButton>
            </div>
          </form>
        </Modal>
      )}
      {previewFiles && (
        <Modal onClose={() => setPreviewFiles(null)} title="Preview bukti transfer">
          <p className="mb-4 text-sm text-slate-500">Lampiran contoh ditampilkan sebagai nama berkas saja; file dummy tidak berisi dokumen asli.</p>
          <ul className="space-y-2">
            {previewFiles.map((file) => <li className="rounded-lg bg-slate-50 p-3 text-sm" key={file}>{file}</li>)}
          </ul>
        </Modal>
      )}
    </div>
  );
}

export function parseCsv(text: string) {
  const source = text.replace(/^\uFEFF/, "");
  const rows: string[][] = [];
  let row: string[] = [];
  let value = "";
  let quoted = false;

  for (let index = 0; index < source.length; index += 1) {
    const character = source[index];
    if (character === '"' && quoted && source[index + 1] === '"') {
      value += '"';
      index += 1;
    } else if (character === '"') {
      if (!quoted && value.length > 0) {
        throw new Error("CSV contains a quote inside an unquoted value.");
      }
      quoted = !quoted;
    } else if (character === "," && !quoted) {
      row.push(value.trim());
      value = "";
    } else if ((character === "\n" || character === "\r") && !quoted) {
      if (character === "\r" && source[index + 1] === "\n") index += 1;
      row.push(value.trim());
      if (row.some(Boolean)) rows.push(row);
      row = [];
      value = "";
    } else {
      value += character;
    }
  }

  if (quoted) throw new Error("CSV contains an unclosed quoted value.");
  if (value.length > 0 || row.length > 0) {
    row.push(value.trim());
    if (row.some(Boolean)) rows.push(row);
  }
  return rows;
}

function MasterCsvUpload({
  label,
  onImport,
  requiredHeaders,
}: {
  label: string;
  onImport: (rows: string[][]) => { applied: number; skipped: number };
  requiredHeaders: string[];
}) {
  const [fileName, setFileName] = useState("");
  const [preview, setPreview] = useState<string[][]>([]);
  const [parsed, setParsed] = useState<string[][]>([]);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  async function readFile(event: ChangeEvent<HTMLInputElement>) {
    const input = event.currentTarget;
    const file = event.target.files?.[0];
    setPreview([]);
    setParsed([]);
    setError("");
    setMessage("");
    setFileName(file?.name ?? "");
    if (!file) return;
    if (!file.name.toLowerCase().endsWith(".csv")) {
      setError("Preview demo saat ini mendukung CSV. Excel dapat ditambahkan pada tahap integrasi impor.");
      input.value = "";
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setError("Ukuran CSV maksimal 5 MB untuk preview demo.");
      input.value = "";
      return;
    }
    try {
      const rows = parseCsv(await file.text());
      const headers = (rows[0] ?? []).map((header) => header.trim().toUpperCase());
      const missing = requiredHeaders.filter((header) => !headers.includes(header));
      if (!rows.length || missing.length) {
        setError(`Kolom wajib tidak ditemukan: ${missing.join(", ") || requiredHeaders.join(", ")}.`);
        return;
      }
      setParsed(rows);
      setPreview(rows.slice(0, 6));
    } catch {
      setError("File tidak dapat dibaca. Pastikan file CSV valid.");
    } finally {
      input.value = "";
    }
  }

  return (
    <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
      <p className="text-sm font-semibold">{label}</p>
      <p className="mt-1 text-xs text-slate-500">
        Upload CSV untuk pratinjau. Tidak ada baris yang disimpan.
      </p>
      <input accept=".csv,text/csv" className="mt-3 block w-full text-sm" onChange={readFile} type="file" />
      {fileName && <p className="mt-2 text-xs text-slate-500">Berkas: {fileName}</p>}
      {error && <p className="mt-2 text-sm text-red-700" role="alert">{error}</p>}
      {preview.length > 0 && (
        <div className="mt-3 overflow-x-auto">
          <table className="w-full min-w-[420px] text-left text-xs">
            <tbody>
              {preview.map((row, rowIndex) => (
                <tr className={rowIndex === 0 ? "font-bold text-blue-900" : "text-slate-600"} key={`${rowIndex}-${row.join("|")}`}>
                  {row.map((cell, columnIndex) => <td className="border-b border-slate-200 px-2 py-1.5" key={`${columnIndex}-${cell}`}>{cell || "—"}</td>)}
                </tr>
              ))}
            </tbody>
          </table>
          <p className="mt-2 text-xs text-amber-800">Preview maksimal 5 baris data. Perubahan belum diterapkan.</p>
        </div>
      )}
      {parsed.length > 1 && (
        <div className="mt-3 flex flex-wrap items-center gap-3">
          <ActionButton
            onClick={() => {
              const result = onImport(parsed);
              setMessage(
                `${result.applied} baris diterapkan ke data dummy di browser saja.${result.skipped ? ` ${result.skipped} baris dilewati karena kolom wajib kosong.` : ""}`,
              );
              setPreview([]);
              setParsed([]);
            }}
            tone="primary"
          >
            Terapkan ke data dummy
          </ActionButton>
          <span className="text-xs text-slate-500">
            Mengubah data selama halaman terbuka; tidak disimpan ke server.
          </span>
        </div>
      )}
      {message && <p className="mt-3 text-sm text-emerald-800" role="status">{message}</p>}
    </div>
  );
}

export function DemoMasterUpload({
  onImport,
}: {
  onImport: (
    mode: "master" | "update",
    rows: string[][],
  ) => { applied: number; skipped: number; errors: string[] };
}) {
  const [message, setMessage] = useState("");
  const [preview, setPreview] = useState<string[][]>([]);
  const [parsed, setParsed] = useState<string[][]>([]);
  const [mode, setMode] = useState<"master" | "update">("master");
  const [fileInputKey, setFileInputKey] = useState(0);

  async function previewFile(
    event: ChangeEvent<HTMLInputElement>,
    selectedMode: "master" | "update",
  ) {
    const file = event.target.files?.[0];
    setPreview([]);
    setParsed([]);
    setMessage("");
    if (!file) return;
    if (!file.name.toLowerCase().endsWith(".csv")) {
      setMessage("Mode demo hanya menerima CSV. Excel belum didukung.");
      setFileInputKey((key) => key + 1);
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setMessage("Ukuran CSV maksimal 5 MB untuk preview demo.");
      setFileInputKey((key) => key + 1);
      return;
    }
    try {
      const rows = parseCsv(await file.text());
      const headers = (rows[0] ?? []).map((value) => value.trim().toLowerCase());
      const required = [
        ["id_transaksi", "id"],
        ["tanggal_transaksi", "tanggal", "date"],
        ["jenis_transaksi", "jenis", "type"],
        ["jumlah", "amount"],
      ];
      const missing = required
        .filter((aliases) => !aliases.some((header) => headers.includes(header)))
        .map((aliases) => aliases[0]);
      if (missing.length) {
        setMessage(`Kolom wajib tidak ditemukan: ${missing.join(", ")}.`);
        return;
      }
      if (rows.length < 2) {
        setMessage("File tidak memiliki baris data untuk diproses.");
        return;
      }
      setMode(selectedMode);
      setParsed(rows);
      setPreview(rows.slice(0, 6));
      setMessage(
        `${selectedMode === "master" ? "Master data" : "Update data"}: ${file.name}. Periksa preview sebelum menerapkan.`,
      );
    } catch {
      setMessage("File tidak dapat dibaca. Pastikan file CSV valid.");
    } finally {
      setFileInputKey((key) => key + 1);
    }
  }

  function applyImport() {
    const result = onImport(mode, parsed);
    if (result.errors.length) {
      setMessage(`Tidak diterapkan: ${result.errors.join(" ")}`);
      return;
    }
    setMessage(
      `${result.applied} baris berhasil ${mode === "master" ? "mengganti master data" : "diterapkan sebagai update"}.${result.skipped ? ` ${result.skipped} baris dilewati.` : ""}`,
    );
    setParsed([]);
    setPreview([]);
  }

  return (
    <div className="flex flex-wrap items-center gap-2">
      <label className="cursor-pointer rounded-lg border border-white/60 bg-white px-3 py-2 text-sm font-semibold text-teal-900 hover:bg-teal-50 focus-within:ring-2 focus-within:ring-white/60">
        Master data (CSV)
        <input accept=".csv,text/csv" className="sr-only" key={`master-${fileInputKey}`} onChange={(event) => void previewFile(event, "master")} type="file" />
      </label>
      <label className="cursor-pointer rounded-lg border border-white/20 bg-white/10 px-3 py-2 text-sm font-semibold text-white hover:bg-white/15 focus-within:ring-2 focus-within:ring-white/60">
        Update data (CSV)
        <input accept=".csv,text/csv" className="sr-only" key={`update-${fileInputKey}`} onChange={(event) => void previewFile(event, "update")} type="file" />
      </label>
      {message && <div className="w-full text-xs text-slate-600" role="status"><p>{message}</p></div>}
      {preview.length > 0 && (
        <div className="w-full rounded-xl border border-slate-200 bg-slate-50 p-3">
          <div className="overflow-auto">
            <table className="min-w-[760px] text-left text-xs">
              <tbody>
                {preview.map((row, rowIndex) => (
                  <tr className={rowIndex === 0 ? "font-bold text-blue-900" : "text-slate-600"} key={`${rowIndex}-${row.join("|")}`}>
                    {row.map((cell, index) => <td className="border-b border-slate-200 px-2 py-1.5" key={`${index}-${cell}`}>{cell || "—"}</td>)}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
            <p className="text-xs text-amber-800">
              {parsed.length - 1} baris akan {mode === "master" ? "mengganti seluruh data dummy" : "ditambahkan atau memperbarui ID yang sama"}.
            </p>
            <button className="rounded-lg bg-blue-900 px-3 py-2 text-sm font-semibold text-white hover:bg-blue-950" onClick={applyImport} type="button">Terapkan ke dashboard</button>
          </div>
        </div>
      )}
    </div>
  );
}

type MasterTab = "user" | "zone";
type MasterForm =
  | { type: "user"; original: string | null; userId: string; branch: string }
  | { type: "zone"; original: string | null; syscode: string; zone: string };

export function UserZonePage() {
  const [tab, setTab] = useState<MasterTab>("user");
  const [users, setUsers] = useState(initialUsers);
  const [zones, setZones] = useState(initialZones);
  const [userQuery, setUserQuery] = useState("");
  const [userBranch, setUserBranch] = useState("Semua cabang");
  const [zoneQuery, setZoneQuery] = useState("");
  const [zoneFilter, setZoneFilter] = useState("Semua zona");
  const [form, setForm] = useState<MasterForm | null>(null);
  const [error, setError] = useState("");
  const [activityError, setActivityError] = useState("");

  function logActivity(action: Parameters<typeof recordDemoActivity>[0], count?: number) {
    void recordDemoActivity(action, count).catch((cause: unknown) => {
      setActivityError(
        cause instanceof Error ? cause.message : "Histori aktivitas gagal dicatat.",
      );
    });
  }

  const filteredUsers = users.filter((row) =>
    row.userId.toLowerCase().includes(userQuery.toLowerCase()) &&
    (userBranch === "Semua cabang" || row.branch === userBranch),
  );
  const filteredZones = zones.filter((row) =>
    row.syscode.toLowerCase().includes(zoneQuery.toLowerCase()) &&
    (zoneFilter === "Semua zona" || row.zone === zoneFilter),
  );
  const userBranches = [...new Set([...branches, ...users.map((row) => row.branch)])];

  function saveMaster(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!form) return;
    if (form.type === "user") {
      const userId = form.userId.trim().toUpperCase();
      if (!userId || !form.branch) {
        setError("USER dan CABANG wajib diisi.");
        return;
      }
      if (users.some((row) => row.userId === userId && row.userId !== form.original)) {
        setError("USER ID tersebut sudah ada.");
        return;
      }
      setUsers((rows) => form.original
        ? rows.map((row) => row.userId === form.original ? { userId, branch: form.branch } : row)
        : [...rows, { userId, branch: form.branch }]);
      logActivity(form.original ? "MASTER_USER_UPDATED" : "MASTER_USER_CREATED");
    } else {
      const syscode = form.syscode.trim().toUpperCase();
      const zone = form.zone.trim().toUpperCase();
      if (!syscode || !zone) {
        setError("SYSCODE dan ZONA wajib diisi.");
        return;
      }
      if (zones.some((row) => row.syscode === syscode && row.syscode !== form.original)) {
        setError("SYSCODE tersebut sudah ada.");
        return;
      }
      setZones((rows) => form.original
        ? rows.map((row) => row.syscode === form.original ? { syscode, zone } : row)
        : [...rows, { syscode, zone }]);
      logActivity(form.original ? "MASTER_ZONE_UPDATED" : "MASTER_ZONE_CREATED");
    }
    setError("");
    setForm(null);
  }

  const zoneOptions = ["Semua zona", ...new Set(zones.map((row) => row.zone))];

  return (
    <div>
      <DummyNote />
      {activityError && <p className="mb-4 rounded-lg border border-red-400/30 bg-red-400/10 px-4 py-3 text-sm text-red-200" role="alert">{activityError}</p>}
      <div className="mb-5">
        <p className="text-sm font-semibold text-blue-800">Data referensi</p>
        <h1 className="mt-1 text-2xl font-bold">User ID / Zona</h1>
        <p className="mt-1 text-sm text-slate-500">
          Contoh master USER/CABANG dan SYSCODE/ZONA.
        </p>
      </div>
      <div className="mb-4 flex gap-2">
        <button className={`rounded-lg px-4 py-2 text-sm font-semibold ${tab === "user" ? "bg-blue-900 text-white" : "border border-slate-300 bg-white text-slate-700"}`} onClick={() => setTab("user")} type="button">Master User</button>
        <button className={`rounded-lg px-4 py-2 text-sm font-semibold ${tab === "zone" ? "bg-blue-900 text-white" : "border border-slate-300 bg-white text-slate-700"}`} onClick={() => setTab("zone")} type="button">Master Zona</button>
      </div>

      {tab === "user" ? (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm text-slate-500">Total master user: <strong className="text-slate-900">{users.length}</strong></p>
            <ActionButton onClick={() => { setError(""); setForm({ type: "user", original: null, userId: "", branch: branches[0] }); }} tone="primary">+ Tambah Master User</ActionButton>
          </div>
          <Panel title="Upload Master User">
            <MasterCsvUpload
              label="Pratinjau USER dan CABANG"
              onImport={(rows) => {
                const headers = rows[0].map((value) => value.toUpperCase());
                const userIndex = headers.indexOf("USER");
                const branchIndex = headers.indexOf("CABANG");
                const candidates = rows.slice(1)
                  .map((row) => ({ userId: row[userIndex]?.trim().toUpperCase() ?? "", branch: row[branchIndex]?.trim() ?? "" }))
                  .filter((row) => row.userId && row.branch);
                setUsers((current) => {
                  const next = [...current];
                  candidates.forEach((row) => {
                    const index = next.findIndex((existing) => existing.userId === row.userId);
                    if (index >= 0) next[index] = row;
                    else next.push(row);
                  });
                  return next;
                });
                logActivity("MASTER_USER_IMPORTED", candidates.length);
                return { applied: candidates.length, skipped: rows.length - 1 - candidates.length };
              }}
              requiredHeaders={["USER", "CABANG"]}
            />
          </Panel>
          <Panel title="Daftar Master User">
            <div className="mb-4 grid gap-3 sm:grid-cols-2">
              <TextField label="Cari USER / User ID" onChange={setUserQuery} value={userQuery} />
              <SelectField label="Filter CABANG" onChange={setUserBranch} options={["Semua cabang", ...userBranches]} value={userBranch} />
            </div>
            <TableFrame>
              <TableHead><Th>USER / User ID</Th><Th>CABANG</Th><Th>Aksi</Th></TableHead>
              <tbody>
                {filteredUsers.map((row) => (
                  <tr key={row.userId}><Td>{row.userId}</Td><Td>{row.branch}</Td><Td><div className="flex gap-2"><ActionButton onClick={() => { setError(""); setForm({ type: "user", original: row.userId, ...row }); }}>Edit</ActionButton><ActionButton onClick={() => {
                    if (window.confirm(`Hapus master user ${row.userId} dari data demo?`)) {
                      setUsers((items) => items.filter((item) => item.userId !== row.userId));
                      logActivity("MASTER_USER_DELETED");
                    }
                  }} tone="danger">Hapus</ActionButton></div></Td></tr>
                ))}
                {!filteredUsers.length && <tr><td className="px-3 py-8 text-center text-slate-500" colSpan={3}>Tidak ada master user untuk filter ini.</td></tr>}
              </tbody>
            </TableFrame>
          </Panel>
        </div>
      ) : (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm text-slate-500">Total master zona: <strong className="text-slate-900">{zones.length}</strong></p>
            <ActionButton onClick={() => { setError(""); setForm({ type: "zone", original: null, syscode: "", zone: "" }); }} tone="primary">+ Tambah Master Zona</ActionButton>
          </div>
          <Panel title="Upload Master Zona">
            <MasterCsvUpload
              label="Pratinjau SYSCODE dan ZONA"
              onImport={(rows) => {
                const headers = rows[0].map((value) => value.toUpperCase());
                const syscodeIndex = headers.indexOf("SYSCODE");
                const zoneIndex = headers.indexOf("ZONA");
                const imported = rows.slice(1)
                  .map((row) => ({ syscode: row[syscodeIndex]?.trim().toUpperCase() ?? "", zone: row[zoneIndex]?.trim().toUpperCase() ?? "" }))
                  .filter((row) => row.syscode && row.zone);
                setZones((current) => {
                  const next = [...current];
                  imported.forEach((row) => {
                    const index = next.findIndex((existing) => existing.syscode === row.syscode);
                    if (index >= 0) next[index] = row;
                    else next.push(row);
                  });
                  return next;
                });
                logActivity("MASTER_ZONE_IMPORTED", imported.length);
                return { applied: imported.length, skipped: rows.length - 1 - imported.length };
              }}
              requiredHeaders={["SYSCODE", "ZONA"]}
            />
          </Panel>
          <Panel title="Daftar Master Zona">
            <div className="mb-4 grid gap-3 sm:grid-cols-2">
              <TextField label="Cari SYSCODE" onChange={setZoneQuery} value={zoneQuery} />
              <SelectField label="Filter ZONA" onChange={setZoneFilter} options={zoneOptions} value={zoneFilter} />
            </div>
            <TableFrame>
              <TableHead><Th>SYSCODE</Th><Th>ZONA</Th><Th>Aksi</Th></TableHead>
              <tbody>
                {filteredZones.map((row) => (
                  <tr key={row.syscode}><Td>{row.syscode}</Td><Td>{row.zone}</Td><Td><div className="flex gap-2"><ActionButton onClick={() => { setError(""); setForm({ type: "zone", original: row.syscode, ...row }); }}>Edit</ActionButton><ActionButton onClick={() => {
                    if (window.confirm(`Hapus master zona ${row.syscode} dari data demo?`)) {
                      setZones((items) => items.filter((item) => item.syscode !== row.syscode));
                      logActivity("MASTER_ZONE_DELETED");
                    }
                  }} tone="danger">Hapus</ActionButton></div></Td></tr>
                ))}
                {!filteredZones.length && <tr><td className="px-3 py-8 text-center text-slate-500" colSpan={3}>Tidak ada master zona untuk filter ini.</td></tr>}
              </tbody>
            </TableFrame>
          </Panel>
        </div>
      )}

      {form && (
        <Modal onClose={() => setForm(null)} title={form.type === "user" ? (form.original ? "Edit Master User" : "Tambah Master User") : (form.original ? "Edit Master Zona" : "Tambah Master Zona")}>
          <form className="space-y-4" onSubmit={saveMaster}>
            {form.type === "user" ? (
              <>
                <TextField label="USER / User ID" onChange={(userId) => setForm({ ...form, userId })} value={form.userId} />
                <SelectField label="CABANG" onChange={(branch) => setForm({ ...form, branch })} options={userBranches} value={form.branch} />
              </>
            ) : (
              <>
                <TextField label="SYSCODE" onChange={(syscode) => setForm({ ...form, syscode })} value={form.syscode} />
                <TextField label="ZONA" onChange={(zone) => setForm({ ...form, zone })} value={form.zone} />
              </>
            )}
            {error && <p className="rounded-lg bg-red-50 p-3 text-sm text-red-700" role="alert">{error}</p>}
            <div className="flex justify-end gap-2 border-t border-slate-100 pt-4"><ActionButton onClick={() => setForm(null)}>Batal</ActionButton><ActionButton tone="primary" type="submit">Simpan demo</ActionButton></div>
          </form>
        </Modal>
      )}
    </div>
  );
}

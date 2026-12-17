"use client";

type DemoActivityAction =
  | "DATA_IMPORTED_MASTER"
  | "DATA_IMPORTED_UPDATE"
  | "DATA_EXPORTED"
  | "TRANSFER_CREATED"
  | "TRANSFER_UPDATED"
  | "TRANSFER_DELETED"
  | "MASTER_USER_CREATED"
  | "MASTER_USER_UPDATED"
  | "MASTER_USER_DELETED"
  | "MASTER_ZONE_CREATED"
  | "MASTER_ZONE_UPDATED"
  | "MASTER_ZONE_DELETED"
  | "MASTER_USER_IMPORTED"
  | "MASTER_ZONE_IMPORTED";

export async function recordDemoActivity(
  action: DemoActivityAction,
  count?: number,
) {
  const response = await fetch("/api/activity", {
    method: "POST",
    cache: "no-store",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ action, ...(count !== undefined ? { count } : {}) }),
  });
  if (response.ok) return;

  const body = (await response.json().catch(() => null)) as
    | { error?: string }
    | null;
  throw new Error(body?.error ?? "Histori aktivitas gagal dicatat.");
}

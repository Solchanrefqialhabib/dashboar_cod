import assert from "node:assert/strict";
import { test } from "node:test";
import { parseCsv } from "./dashboard-modules";
import { parseDemoTransactions } from "./dashboard-shell";

test("CSV parser supports escaped quotes and quoted newlines", () => {
  const rows = parseCsv('"id","catatan"\r\n"1","nilai, dengan koma"\r\n"2","baris\nkedua dan ""kutip"""');

  assert.deepEqual(rows, [
    ["id", "catatan"],
    ["1", "nilai, dengan koma"],
    ["2", 'baris\nkedua dan "kutip"'],
  ]);
});

test("CSV parser rejects unclosed quoted values", () => {
  assert.throws(() => parseCsv('id,nama\n1,"belum selesai'));
});

test("transaction importer accepts the published template headers", () => {
  const result = parseDemoTransactions([
    ["tanggal_laporan", "tanggal_transaksi", "jenis_transaksi", "id_transaksi", "jumlah", "sisa_cod", "umur_bucket_hari", "status"],
    ["2026-10-26", "2026-10-25", "COD", "COD-001", "125000", "25000", "2", "Outstanding"],
    ["2026-10-26", "2026-10-26", "QRIS", "QRIS-001", "50000", "", "", "Berhasil"],
  ]);

  assert.deepEqual(result.errors, []);
  assert.equal(result.rows.length, 2);
  assert.equal(result.rows[0].outstanding, 25000);
  assert.equal(result.rows[1].scanDate, "2026-10-26");
  assert.equal(result.rows[1].paymentCategory, "QRIS BCA");
});

test("transaction importer rejects the whole file when rows are invalid", () => {
  const result = parseDemoTransactions([
    ["tanggal_transaksi", "jenis_transaksi", "id_transaksi", "jumlah"],
    ["2026-10-26", "COD", "DUP-001", "100"],
    ["2026-02-30", "COD", "DUP-001", "100"],
  ]);

  assert.equal(result.rows.length, 0);
  assert.match(result.errors.join(" "), /duplikat/);
  assert.match(result.errors.join(" "), /tanggal transaksi/);
});

# Panduan instalasi dan menjalankan Dashboard COD & QRIS

Panduan ini untuk Windows dengan PostgreSQL dan aplikasi Next.js.

## 1. Persyaratan

Pasang perangkat berikut:

- **Node.js 20 atau lebih baru** beserta npm.
- **PostgreSQL 14 atau lebih baru**.
- **Git** bila proyek akan dicopy atau dikloning.
- **VS Code** atau terminal PowerShell.

Periksa versi:

```powershell
node --version
npm --version
psql --version
```

Masuk ke folder proyek:

```powershell
cd C:\Users\user\Documents\dashboard-cod-qris
```

## 2. Pasang dependency

```powershell
npm install
```

Jika `node_modules` sudah ada, sinkronisasi dependency dengan:

```powershell
npm ci
```

Jangan commit folder `node_modules`.

## 3. Buat database PostgreSQL

Buka `psql` sebagai administrator database atau gunakan pgAdmin, lalu buat database:

```sql
CREATE DATABASE dashboard_cod_qris;
```

Contoh URL database lokal:

```text
postgresql://POSTGRES_USER:POSTGRES_PASSWORD@localhost:5432/dashboard_cod_qris?schema=public
```

Ganti `POSTGRES_USER` dan `POSTGRES_PASSWORD` dengan akun PostgreSQL lokal.

## 4. Buat file environment

Buat atau edit file `.env` di root proyek. Jangan commit `.env` atau menaruh rahasia di screenshot/chat.

Minimal:

```dotenv
DATABASE_URL="postgresql://POSTGRES_USER:POSTGRES_PASSWORD@localhost:5432/dashboard_cod_qris?schema=public"
TOTP_ENCRYPTION_KEY="<64 karakter hexadecimal>"
```

Hasilkan kunci TOTP:

```powershell
node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"
```

Salin seluruh hasil, lalu gunakan sebagai `TOTP_ENCRYPTION_KEY`. Nilai ini hanya boleh 64 karakter hexadecimal. Setelah data TOTP produksi dibuat, jangan mengubah kunci tanpa proses re-enkripsi.

## 5. Terapkan migrasi database

Periksa koneksi dan isi database:

```powershell
npx prisma migrate status
```

Jika database belum memiliki skema terbaru:

```powershell
npx prisma migrate deploy
npx prisma generate
npx prisma migrate status
```

Migrasi tidak otomatis dijalankan saat Next.js dibuka. Selalu jalankan `migrate deploy` sebelum provisioning akun atau login ketika ada skema baru.

## 6. Provisoning Admin pertama

Pastikan belum ada Admin di database. Jalankan:

```powershell
npm run provision:admin
```

Perintah akan meminta:

- Nama admin.
- Email admin.
- Origin aplikasi, misalnya `http://localhost:3000`.
- Password awal minimal 10 karakter.

Password awal tidak ditampilkan saat diketik.

Script mencetak tautan enrollment sekali pakai berlaku 24 jam. Perlakuan:

- Buka tautan secara langsung.
- Jangan sebarkan tautan melalui chat atau screenshot terminal.
- Pindai QR dengan aplikasi autentikator.
- Simpan recovery codes yang ditampilkan sekali.
- Tautan hanya boleh digunakan sekali.

Jika tautan hilang atau perlu diganti:

```powershell
npm run rotate:admin-enrollment
```

Untuk memeriksa status enrollment tanpa mencetak token atau rahasia:

```powershell
npm run check:admin-enrollment
```

## 7. Jalankan aplikasi untuk development

Hentikan server lama dengan `Ctrl+C` terlebih dahulu.

```powershell
npx prisma generate
npm run dev
```

Buka:

```text
http://localhost:3000
```

Login dengan email dan password Admin, lalu masukkan kode TOTP 6 digit atau recovery code.

## 8. Jalankan build produksi lokal

```powershell
npm run lint
npx tsc --noEmit --incremental false
npm test
npx prisma migrate deploy
npx prisma generate
npm run build
npm run start
```

Aplikasi produksi default tersedia di:

```text
http://localhost:3000
```

Untuk memilih port lain:

```powershell
npm run start -- --port 3001
```

Jika Next.js memberi peringatan bahwa port sudah dipakai, gunakan port lain atau hentikan proses lama.

## 9. Jalankan agar dapat dibuka dari jaringan LAN

Development:

```powershell
npm run dev -- --hostname 0.0.0.0
```

Kemudian browser lain dapat membuka aplikasi dengan alamat IP komputer server:

```text
http://IP_KOMPUTER:3000
```

Contoh:

```text
http://172.20.10.5:3000
```

Untuk LAN, pastikan Windows Firewall mengizinkan Node.js pada jaringan privat dan origin aplikasi cocok dengan alamat yang digunakan. Perubahan password, login, dan TOTP harus melalui hostname yang sama agar pemeriksaan origin tidak menolak permintaan.

## 10. Perintah pemeriksaan harian

```powershell
npm run lint
npm test
npx prisma migrate status
```

## 11. Masalah umum

### Prisma mengeluh `Unknown field`

Artinya Prisma Client lama masih dimuat. Jalankan:

```powershell
npx prisma generate
```

Lalu hentikan dan mulai ulang server Next.js:

```powershell
npm run dev
```

Jangan hanya reload browser—proses Node.js lama harus dimulai ulang.

### Prisma tidak bisa terhubung ke PostgreSQL

Periksa:

- PostgreSQL berjalan.
- Nama database benar.
- Password dalam `DATABASE_URL` benar.
- Port `5432` tidak tertutup.
- Database sudah dibuat.

Uji status:

```powershell
npx prisma migrate status
```

### Port 3000 sudah dipakai

Cari server Node aktif:

```powershell
Get-NetTCPConnection -LocalPort 3000 -State Listen |
  ForEach-Object { Get-Process -Id $_.OwningProcess }
```

Hentikan proses lama dari terminalnya dengan `Ctrl+C`, atau jalankan Next.js pada port lain:

```powershell
npm run dev -- --port 3001
```

### Halaman tetap `Memeriksa sesi...`

Cek di terminal server apakah ada error API. Pastikan halaman dibuka lewat `localhost` atau hostname yang menjadi `Origin` valid, lalu:

1. Hentikan server lama.
2. Jalankan `npx prisma generate`.
3. Jalankan `npm run dev`.
4. Reload dengan `Ctrl+F5`.
5. Coba `/api/auth/session` langsung di browser; saat logout belum login hasil yang normal adalah:

```json
{"authenticated":false}
```

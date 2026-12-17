# Dashboard COD & QRIS

Dashboard operasional berbasis Next.js. Autentikasi admin menggunakan PostgreSQL; data operasional akan dimasukkan melalui upload file Excel atau CSV.

## Status saat ini

- Login dengan password dan TOTP, termasuk sesi server-side.
- Dashboard menampilkan filter, grafik dan tabel COD/QRIS, outstanding, courier, serta Daily Report COD sesuai contoh.
- Menu Bukti Transfer menyediakan daftar, filter, tambah/edit/hapus transaksi dummy, serta validasi nama/ukuran lampiran.
- Menu User ID / Zona menyediakan daftar, filter, CRUD lokal, serta preview dan penerapan CSV ke data dummy.
- Admin dapat mengundang user dengan tautan aktivasi satu kali, mengatur role/status, dan menerbitkan ulang tautan setup autentikator.
- Admin dapat melihat 100 aktivitas terbaru, termasuk hasil autentikasi dan aksi impor/ekspor/perubahan data demo dengan nama akun pelaku.
- Capture pada kartu grafik menyimpan kartu yang dipilih sebagai PNG; tidak mencetak atau menangkap seluruh dashboard.
- User dapat mengedit nama, email login, dan foto profil melalui tombol nama/avatar di header.
- Data dummy bersifat sementara di browser, bisa diekspor, dan tidak mewakili data operasional.
- Upload Master/Update di dashboard menerima CSV maksimal 5 MB, memvalidasi dan menampilkan preview sebelum diterapkan ke state demo di browser. Master mengganti seluruh data demo; Update menambah atau memperbarui baris berdasarkan ID transaksi. Data tidak disimpan ke server dan Excel belum didukung.
- Rancangan impor: satu file berisi COD dan QRIS; validasi dan preview sebelum impor; jika periode sudah ada, pengguna dapat meninjau lalu memilih untuk mengganti datanya.

Petunjuk provisioning admin dan enrollment autentikator ada di [docs/authentication.md](docs/authentication.md).
Kolom template data dijelaskan di [docs/data-import-template.md](docs/data-import-template.md).
Detail manajemen user, histori, dan batas pencatatan data demo ada di [docs/user-management-activity.md](docs/user-management-activity.md).
Panduan instalasi Windows lengkap dari PostgreSQL hingga menjalankan aplikasi ada di [docs/installation-guide.md](docs/installation-guide.md).

## Menjalankan aplikasi

```bash
npm run dev
```

Buka [http://localhost:3000](http://localhost:3000). Konfigurasi database dan kunci autentikasi perlu disiapkan di environment server sebelum aplikasi dapat digunakan; jangan masukkan rahasia ke source control.
Setelah menyiapkan database, jalankan `npx prisma migrate deploy` untuk menerapkan migrasi, lalu provision akun Admin sesuai petunjuk autentikasi.

## Pemeriksaan

```bash
npm run lint
npm test
npm run build
```

# Manajemen user dan histori aktivitas

## Profil sendiri

Klik avatar/nama pada header untuk mengubah nama tampilan, email login, dan foto profil. Foto JPG, PNG, atau WebP otomatis dipotong persegi 512 × 512 dan dibatasi ukuran hasilnya sebelum disimpan sebagai data gambar pada akun. Email baru harus belum digunakan akun lain.

## Manajemen akun

Menu **Manajemen User** hanya tersedia untuk role `ADMIN` dan seluruh endpoint tetap memeriksa sesi serta role di server. Admin dapat membuat akun `ADMIN`, `STAF`, atau `VIEWER`, mengubah role, dan mengaktifkan/menonaktifkan akun. Akun tidak dihapus agar jejak aktivitas tetap dapat dibaca. Admin tidak dapat menonaktifkan atau menurunkan role akunnya sendiri, dan sistem menolak perubahan yang menghilangkan Admin aktif terakhir.

Akun baru belum aktif. Admin membagikan tautan aktivasi sekali pakai yang berlaku 24 jam melalui kanal aman. User membuat password sendiri lalu mendaftarkan TOTP sebelum dapat login. Tautan tidak dikirim otomatis lewat email. Bila tautan kedaluwarsa, admin dapat membuat tautan baru. Bila setup TOTP terhenti atau kedaluwarsa, admin dapat menerbitkan tautan setup ulang.

## Histori

Menu **Histori User** hanya untuk Admin dan menampilkan 100 peristiwa terbaru dengan nama serta email akun pelaku. Peristiwa mencakup audit autentikasi server-side, undangan/perubahan akun, impor/ekspor, dan perubahan bukti transfer maupun master data demo.

Data operasional saat ini masih state sementara di browser. Karena itu aksi data demo yang terlihat di histori dikirim sebagai catatan aktivitas dari sesi terautentikasi, tetapi baris transaksi dan lampiran tidak disimpan di database. Catatan impor hanya memuat jumlah baris, bukan isi file. Histori bukan pengganti audit trail server untuk data operasional produksi; integrasi impor dan penyimpanan data server harus dilakukan sebelum mengandalkan histori untuk kepatuhan.

## Capture

Tombol **PNG** pada kartu menyimpan hanya kartu yang dipilih sebagai gambar PNG. Nama file berasal dari judul kartu. Fitur ini berjalan di browser dan tidak mengirim gambar ke server.

## Migrasi

Terapkan migrasi baru dengan:

```bash
npx prisma migrate deploy
```

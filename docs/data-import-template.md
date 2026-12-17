# Template data COD & QRIS

Dashboard menggunakan data dummy fiktif untuk tampilan laporan saat ini. Data
tersebut tidak disimpan dan tidak mewakili transaksi nyata.

Unduh `/templates/transaksi-cod-qris.csv` dari dashboard, lalu isi dan simpan
sebagai CSV UTF-8. File dapat dipreview dan diterapkan ke state demo di browser
melalui menu Master data atau Update data. Master mengganti seluruh data demo;
Update menambahkan transaksi baru atau memperbarui ID transaksi yang sama.
Perubahan hilang saat halaman dimuat ulang dan tidak dikirim atau disimpan ke
server. Excel belum didukung.

Setiap baris mewakili satu transaksi. Gunakan nilai `COD` atau `QRIS` pada
kolom `jenis_transaksi`. Tanggal menggunakan format `YYYY-MM-DD`. Isi kolom
`sisa_cod` dan `umur_bucket_hari` hanya untuk COD; biarkan kosong untuk QRIS.
Jangan sertakan nama, nomor telepon, atau alamat pelanggan karena tidak
diperlukan untuk perhitungan ringkasan.

Kolom operasional berikut bersifat opsional. Jika kosong/tidak tersedia, data
akan ditampilkan dengan nilai `Tidak ditentukan` atau kategori default dari
jenis transaksi. Ekspor dashboard juga menyertakan kolom-kolom ini.

| Kolom | Arti |
| --- | --- |
| `tanggal_scan` | Tanggal scan untuk filter Scan Date; jika kosong, tanggal transaksi digunakan. |
| `cabang` | Nama cabang. |
| `zona` | Zona transaksi. |
| `courier` | Nama courier. |
| `status_ots` | `OTS` atau `Non OTS`. |
| `payment_category` | Kategori pembayaran; default `COD` atau `QRIS BCA`. |
| `scan_no` | Nomor scan; dipakai untuk laporan QRIS yang belum diproses scan. |

| Kolom | Arti |
| --- | --- |
| `tanggal_laporan` | Tanggal laporan/snapshot yang menjadi periode data. |
| `tanggal_transaksi` | Tanggal transaksi atau pengiriman. |
| `jenis_transaksi` | Jenis transaksi: `COD` atau `QRIS`. |
| `id_transaksi` | ID transaksi atau nomor resi yang konsisten dan tidak kosong. |
| `jumlah` | Nilai COD kiriman untuk baris COD; nilai pembayaran untuk baris QRIS. |
| `sisa_cod` | Nilai COD yang masih outstanding pada snapshot, khusus COD. |
| `umur_bucket_hari` | Umur bucket outstanding dalam hari, khusus COD. |
| `status` | Status transaksi sesuai sumber data operasional. |

Formula DSO harus tetap dicocokkan dengan referensi Apps Script sebelum laporan
diaktifkan: `round(sum(outstanding × bucket-age-days) / total COD shipment
amount)`. Pada template ini, input yang sesuai adalah `sisa_cod`,
`umur_bucket_hari`, dan `jumlah` untuk baris COD.

Impor menolak seluruh file jika ada ID duplikat, tanggal/jenis/jumlah tidak
valid, atau nilai outstanding/umur tidak sesuai. Fitur ini hanya untuk demo;
aturan penggantian berdasarkan tanggal laporan dan penyimpanan database belum
diaktifkan.

# Tugas Besar Sistem Basis Data — SIAKAD

Proyek sistem informasi akademik berbasis MySQL 8.x (InnoDB) dan backend Go, dengan antarmuka HTML, CSS, dan JavaScript.

## Status pengerjaan

- **Tahap 1 — Perancangan:** skema, ERD, dan daftar query tersedia.
- **Tahap 2 — Data sintetis:** generator tersedia. Data sudah dibuat; menurut catatan kelompok, bukti jumlah baris, ukuran tabel, dan durasi pembuatan telah disimpan.
- **Tahap 3 — Aplikasi:** aplikasi awal tersedia dan backend pernah berhasil dijalankan serta terhubung ke MySQL. Fitur dan bukti tahap ini masih perlu diperiksa terhadap seluruh rubrik.
- **Tahap 4 — Uji beban JMeter:** load test 10 pengguna dan stress test 25/50 pengguna sudah dijalankan. Pengujian dihentikan pada 50 pengguna setelah error melewati ambang; hasil, dashboard, metrik, dan analisis tersedia di `docs/tahap4-hasil-uji.md` serta `jmeter/results/`.
- **Tahap 5 — Backup dan recovery:** belum dikerjakan.
- **Tahap 6 — Keamanan:** skema role dan kontrol keamanan awal tersedia; pengujian dan bukti lengkap masih perlu dikerjakan.
- **Tahap 7 — Laporan dan presentasi:** belum dikerjakan.

> Sesuaikan status ini saat progres kelompok berubah.

## Struktur penting

- `db/schema.sql` — pembuatan database dan struktur tabel.
- `db/security_roles.sql` — role, akun, serta hak akses MySQL.
- `db/indexing_queries.sql` — query untuk tugas indexing.
- `cmd/generate/` — generator data sintetis.
- `cmd/server/` — backend Go.
- `web/` — antarmuka web.
- `docs/erd.md` — rancangan ERD dan keterangan relasi.
- `docs/architecture.md` — diagram arsitektur aplikasi.
- `docs/access-matrix.md` — matriks hak akses aplikasi.
- `docs/data-generation.md` — catatan generator dan data.
- `.env.example` — contoh konfigurasi lokal tanpa kredensial nyata.

## Menjalankan aplikasi secara lokal

Pastikan MySQL berjalan, skema database `siakad` sudah diimpor, role dan akun MySQL sudah disiapkan, dan file `.env` lokal sudah diisi. Dari direktori proyek, jalankan:

```sh
set -a
. ./.env
set +a
go run ./cmd/server
```

Kemudian buka `http://127.0.0.1:8080` di browser. Hentikan server dengan `Ctrl+C`.

Nilai rahasia seperti password, DSN, dan encryption key hanya disimpan di `.env` lokal. Jangan memasukkan `.env` atau kredensial nyata ke Git maupun laporan publik.

## Repositori

Proyek saat ini berada di folder lokal. Belum ada remote GitHub dan belum ada commit yang dapat dibagikan sebagai tautan repositori.

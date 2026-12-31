# Tugas Besar Sistem Basis Data — SIAKAD

Proyek sistem informasi akademik (SIAKAD) berbasis **MySQL 8.x (InnoDB)**, backend **Go**, dan antarmuka **HTML, CSS, serta JavaScript**.

## Status pengerjaan

- **Tahap 1 — Perancangan:** skema (`db/schema.sql`), ERD (`docs/erd.md`), dan query indexing (`db/indexing_queries.sql`) tersedia.
- **Tahap 2 — Data 1 juta baris:** generator Go (`cmd/generate/`) menghasilkan 20.000 mahasiswa, 10.000 mata kuliah, 160.000 pengajuan KRS, dan **1.040.000 detail KRS** (0 baris yatim).
- **Tahap 3 — Aplikasi & Docker:** aplikasi web + backend Go (login multi-role, CRUD mahasiswa & mata kuliah, pencarian KRS berpaginasi, transaksi pengajuan KRS, laporan agregasi), diagram arsitektur (`docs/architecture.md`), serta `Dockerfile` dan `docker-compose.yml` tersedia.
- **Tahap 4 — Stress Test JMeter:** rencana uji non-GUI (`jmeter/siakad-load-test.jmx`), data CSV dinamis, dashboard HTML untuk 10, 25, 50, 100, dan 200 thread, grafik `latency-vs-users.svg`, serta analisis tersedia di `jmeter/results/` dan `docs/tahap4-hasil-uji.md`.
- **Tahap 5 — Backup dan Recovery:** full backup (`mysqldump --single-transaction --routines --triggers`), simulasi bencana + PITR (`mysqlbinlog`, RTO aktual 40,20 detik, verifikasi `COUNT(*)` & `CHECKSUM TABLE` 100% cocok), serta skrip otomatisasi + rotasi (`scripts/backup.ps1`) telah selesai.
- **Tahap 6 — Keamanan:** RBAC & hak kolom (`db/security_roles.sql`, `docs/access-matrix.md`), View, akun aplikasi non-root, enkripsi AES-256-GCM (kolom NIK), hashing bcrypt, prepared statement, dan `audit_log` tersedia.

## Struktur penting

- `db/schema.sql` — pembuatan database `siakad`, tabel InnoDB, constraint, dan View.
- `db/security_roles.sql` — role RBAC, hak akses tingkat kolom, dan contoh user MySQL.
- `db/indexing_queries.sql` — query untuk tugas indexing.
- `cmd/generate/` — generator data sintetis 1.040.000 baris.
- `cmd/server/` — backend Go (`net/http` + `database/sql`).
- `web/` — antarmuka web (HTML, CSS, JavaScript).
- `docker-compose.yml`, `Dockerfile`, `docker/02-docker-users.sql` — konfigurasi container MySQL 8.0 + aplikasi.
- `scripts/backup.ps1` — skrip otomatisasi full backup / binlog + rotasi (Task Scheduler).
- `jmeter/` — rencana uji `.jmx`, `data.csv`, dan hasil dashboard HTML.
- `docs/` — ERD, arsitektur, matriks hak akses, catatan data, dan hasil uji Tahap 4.

---

## Menjalankan dengan Docker Compose

### Persiapan

- Windows: pasang Docker Desktop dengan backend WSL 2 dan gunakan Linux containers.
- Linux: pasang Docker Engine dan plugin Docker Compose.
- macOS: pasang Docker Desktop sesuai arsitektur Mac (Apple silicon atau Intel).
- Jalankan Docker terlebih dahulu. Git diperlukan jika proyek belum diunduh.

### 1. Buka terminal dan masuk ke folder proyek

Jika belum mengunduh proyek, jalankan perintah berikut di PowerShell pada Windows, Terminal pada macOS, atau terminal pada Linux.

```sh
git clone https://github.com/initirta/tubes-sbd.git
cd tubes-sbd
```

Jika folder sudah ada, buka terminal di folder yang berisi `docker-compose.yml`. Periksa bahwa Docker dan Compose tersedia.

```sh
docker --version
docker compose version
docker info
```

### 2. Jalankan aplikasi dan MySQL

Perintah berikut sama untuk Windows, Linux, dan macOS.

```sh
docker compose up -d --build
docker compose ps
```

Buka http://127.0.0.1:8080 di browser. MySQL Docker menggunakan port host 3308 secara bawaan. Jika port sudah dipakai, sesuaikan `APP_HOST_PORT` atau `MYSQL_HOST_PORT` melalui konfigurasi Compose lokal.

### 3. Isi data sintetis

Untuk database Docker yang masih kosong, jalankan generator sekali saja.

```sh
docker compose --profile seed run --rm seed
```

Generator menolak berjalan jika tabel proyek sudah berisi data. Proses dapat memerlukan beberapa menit. Jangan menghapus volume untuk mengulang tanpa terlebih dahulu mencadangkan data yang diperlukan.

### 4. Periksa dan hentikan

```sh
docker compose logs --tail 100 app
docker compose logs --tail 100 db
docker compose down
```

`docker compose down` menghentikan container dan mempertahankan volume database. Untuk menjalankan kembali, gunakan `docker compose up -d`. Jika kode berubah, gunakan `docker compose up -d --build`.

Jika aplikasi tidak terbuka, periksa `docker compose ps` dan log layanan. Jika build gagal saat mengunduh image, periksa koneksi internet dan coba lagi.

## Cara 2 — Menjalankan secara lokal (tanpa Docker)

1. Pastikan MySQL 8.x berjalan, impor `db/schema.sql` dan `db/security_roles.sql` (ganti placeholder password terlebih dahulu).
2. Buat file `.env` di root proyek dan isi nilai kredensial lokal (contoh format di bawah, ganti placeholder dengan kredensial MySQL lokal Anda):

```env
SIAKAD_ADDR=127.0.0.1:8080
SIAKAD_DSN=siakad_app:<PASSWORD_APP>@tcp(127.0.0.1:3306)/siakad?parseTime=true&charset=utf8mb4&loc=Local
SIAKAD_SEED_DSN=siakad_data:<PASSWORD_SEED>@tcp(127.0.0.1:3306)/siakad?parseTime=true&charset=utf8mb4&loc=Local
SIAKAD_ENCRYPTION_KEY=<BASE64_KEY_32_BYTE>
SIAKAD_DEMO_PASSWORD=<PASSWORD_AKUN_DEMO>
SIAKAD_DB_MAX_OPEN=20
SIAKAD_DB_MAX_IDLE=10
```
3. Jalankan backend Go:

**Windows (PowerShell):**
```powershell
Get-Content .env | Where-Object { $_ -match '^\s*[^#].*=' } | ForEach-Object {
    $k, $v = $_ -split '=', 2
    Set-Item "env:$($k.Trim())" ($v.Trim().Trim("'").Trim('"'))
}
go run ./cmd/server
```

**Linux / macOS (Bash):**
```sh
set -a
. ./.env
set +a
go run ./cmd/server
```

Kemudian buka `http://127.0.0.1:8080` di browser. Hentikan server dengan `Ctrl+C`.

> Nilai rahasia seperti password, DSN, dan encryption key hanya disimpan di `.env` lokal (diabaikan oleh `.gitignore`). Jangan memasukkan `.env` atau kredensial nyata ke Git.

## Repositori

`https://github.com/initirta/tubes-sbd`

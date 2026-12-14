# Tahap 5 — Alur & Bukti Backup dan Recovery (SIAKAD)

Dokumen ini merangkum seluruh alur kerja manual **Tahap 5 (Backup & Recovery)** pada database `siakad` berisi **1.040.000 baris** pada tabel `krs` (MySQL 8.0.30 / InnoDB). Seluruh simulasi bencana, restore, dan Point-in-Time Recovery (PITR) dijalankan pada **instance MySQL uji di port `3307`** (`C:\laragon\data\mysql-dr`, `my-dr.ini`, `log_bin=ON`, `binlog_format=ROW`) agar database utama di port `3306` tetap aman.

---

## 1. Rencana Backup (RPO, RTO, dan Aturan 3-2-1)

- **Target RPO:** **≤ 1 jam** — data KRS diisi pada masa pengisian semester; kehilangan maksimal 1 jam masih dapat ditoleransi dan binary log disalin berkala.
- **Target RTO:** **≤ 30 menit (1.800 detik)** — cukup untuk melakukan restore full backup (~1 juta baris) ditambah replay binary log (PITR).

| Hari / Jam | Jenis Backup | Mode | Lokasi Simpan (3-2-1) |
|---|---|---|---|
| Minggu 01:00 | Full (`mysqldump --single-transaction --routines --triggers`) | Hot | L1 (disk lokal `C:\backup\siakad\full`) → disalin ke L2 & L3 |
| Senin–Sabtu 01:00 | Incremental (`FLUSH BINARY LOGS` + salin binlog) | Hot | L1 (`C:\backup\siakad\binlog`) → L2 |
| Setiap jam (07:00–22:00) | Salin binary log (penunjang RPO ≤ 1 jam) | Hot | L1 |
| Rabu 01:00 | Differential (salin seluruh binlog sejak full Minggu) | Hot | L1 → L3 |
| Minggu ke-1 tiap bulan 03:00 | Cold copy datadir instance uji (MySQL dimatikan) | Cold | L2 |

*Keterangan 3-2-1: L1 = disk lokal (media 1), L2 = HDD/flashdisk eksternal (media 2), L3 = cloud/Google Drive/OneDrive (lokasi berbeda/offsite).*

---

## 2. Alur Pengerjaan & Bukti Screenshot

### Langkah 1 — Menyiapkan & Menyalakan Instance Uji Port 3307
- **`image_1.png`**: Melakukan impor full backup awal `siakad_full_20261214.sql` (1,04 juta baris) ke instance uji MySQL port `3307` dengan `Measure-Command`. Proses impor selesai dalam **39,10 detik**.
  ![Impor awal ke instance uji 3307](image_1.png)

- **`image_2.png`**: Menyalakan instance uji MySQL `8.0.30` pada port `3307` menggunakan konfigurasi `my-dr.ini` (`log-bin=dr-bin`, `binlog_format=ROW`, `server-id=2`) hingga status `ready for connections`.
  ![Instance uji MySQL port 3307 berjalan](image_2.png)

---

### Langkah 2 — Full Backup Acuan PITR
- **`image_3.png`**: Menjalankan full backup menggunakan `mysqldump --single-transaction --routines --triggers --source-data=2` pada database `siakad` (port `3307`).
  - **File hasil:** `C:\backup\siakad\full\dr_full_pitr.sql`
  - **Ukuran file:** **85.618.457 bytes (~81,65 MB)**
  - **Durasi proses:** **1,33 detik**
  ![Full backup acuan PITR](image_3.png)

---

### Langkah 3 — Backup Perubahan (Tambah Data Baru & Binary Log)
- **`image_4.png`**: Menambahkan data transaksi baru setelah full backup berupa 1 baris `pengajuan_krs` dan 1 baris `krs` (`nim = '11032300001'`, `tahun_ajaran = '2026/2027'`, `kode_mk = 'MK000001'`) agar tercatat di binary log.
  ![Tambah data baru setelah full backup](image_4.png)

---

### Langkah 4 — Simulasi Bencana & Penyimpanan Binary Log
- **`image_5.png`**: Melakukan simulasi bencana pada port `3307` dengan mencatat waktu kejadian (`2026-12-14 21:50:00`), mengecek `SHOW MASTER STATUS` (`dr-bin.000004`, posisi **`848`**), lalu menjalankan `DROP TABLE krs;`. Hasil `SHOW TABLES` membuktikan tabel `krs` telah hilang.
  ![Simulasi bencana DROP TABLE krs](image_5.png)

- **`image_6.png`**: Menjalankan `FLUSH BINARY LOGS; SHOW BINARY LOGS;` dan menyalin seluruh file `dr-bin.*` dari datadir instance uji ke folder backup `C:\backup\siakad\binlog\`.
  ![Flush dan salin binary log](image_6.png)

- **`image_7.png`**: Menentukan rentang posisi PITR:
  - Posisi awal dari file dump `dr_full_pitr.sql`: `MASTER_LOG_FILE='dr-bin.000004', MASTER_LOG_POS=157`.
  - Inspeksi `mysqlbinlog -v --base64-output=DECODE-ROWS` pada `dr-bin.000004`: perintah `DROP TABLE krs` tercatat pada `# at 925` (`end_log_pos 1057`), sehingga `--stop-position=848` berhenti tepat sebelum bencana.
  ![Penentuan posisi awal dan akhir PITR](image_7.png)

---

### Langkah 5 — Restore Full Backup, PITR, & Pengukuran RTO Aktual
- **`image_8.png`**: Menjalankan pemulihan penuh (`DROP DATABASE siakad` → restore `dr_full_pitr.sql` → replay binary log `dr-bin.000004` dengan `--start-position=157 --stop-position=848`) sambil mengukur waktu total.
  - **RTO Aktual:** **40,20 detik** (jauh di bawah target RTO ≤ 30 menit — **LULUS**).
  ![Eksekusi restore full backup + PITR dan pengukuran RTO](image_8.png)

---

### Langkah 6 — Verifikasi Integritas (`COUNT(*)` dan `CHECKSUM TABLE`)
- **`image_9.png`**: Memverifikasi jumlah baris dan checksum seluruh tabel utama pasca-PITR. Seluruh angka **100% sama persis** dengan baseline tepat sebelum bencana:
  - `pengajuan_krs`: **160.001 baris** | Checksum: `2883391720`
  - `krs`: **1.040.001 baris** | Checksum: `413382574`
  - `mahasiswa`: Checksum: `2108646499`
  - `mata_kuliah`: Checksum: `2905870234`
  - **RPO Aktual:** **0 baris hilang** (target ≤ 1 jam — **LULUS**).
  ![Verifikasi COUNT dan CHECKSUM TABLE pasca PITR](image_9.png)

---

### Langkah 7 — Otomatisasi & Rotasi Backup (Task Scheduler)
Skrip otomatisasi disimpan di [scripts/backup.ps1](../scripts/backup.ps1) dengan dukungan mode `full` (kompresi `.zip`) dan `binlog`, pencatatan log, serta rotasi otomatis (menghapus arsip backup > 14 hari).

- **`image_10.png`**: Percobaan awal pendaftaran jadwal dengan `schtasks` gagal karena masalah parsing tanda kutip dan spasi pada path `Vs Code`.
  ![Kendala parsing path pada schtasks](image_10.png)

- **`image_11.png`**: Memeriksa isi folder backup `C:\backup\siakad\full` dan mendaftarkan jadwal otomatis mingguan (`SIAKAD_Full_Backup`, setiap hari Minggu pukul 01:00) menggunakan cmdlet PowerShell `Register-ScheduledTask` hingga berstatus **`Ready`**.
  ![Pendaftaran Task Scheduler berhasil Ready](image_11.png)

---

## 3. Ringkasan Target vs Hasil

| Metrik | Target | Hasil Aktual | Keterangan |
|---|---|---|---|
| **RPO** | ≤ 1 jam | **0 baris hilang** | Lulus (data pasca full backup pulih lewat binlog) |
| **RTO** | ≤ 30 menit (1.800 detik) | **40,20 detik** | Lulus (jauh di bawah target) |
| **Ukuran Full Backup** | — | **81,65 MB** (`85.618.457` bytes) | Durasi dump: **1,33 detik** |
| **Integritas Data** | Sama dengan sebelum bencana | **100% identik** | `COUNT(*)` & `CHECKSUM TABLE` cocok di 4 tabel |

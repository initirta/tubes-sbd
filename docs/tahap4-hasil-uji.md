# Tahap 4 — Hasil Stress Test SIAKAD

## Ringkasan

Uji diarahkan ke backend SIAKAD lokal dan MySQL `siakad` berisi lebih dari satu juta baris KRS. JMeter berjalan pada mesin yang sama dengan backend dan MySQL, sehingga hasil menggambarkan konfigurasi lokal ini dan bukan kapasitas server terpisah. JMeter 5.6.3, MySQL 8.4.13, backend Go dengan pool maksimum 20 koneksi dan idle maksimum 10 koneksi.

Setiap virtual user login satu kali, lalu melakukan pencarian KRS berhalaman, membaca laporan agregat, atau mengirim pengajuan KRS. Distribusi pengulangan 70/20/10; think time 1–3 detik. JMeter menerima sesi melalui Cookie Manager. Data request diambil dari CSV 20.000 baris berdasarkan nama/NIM mahasiswa dan kode MK database. Setiap tahap memakai periode tahun ajaran uji baru.

## Hasil terukur

| Profil | Thread | Sampel | Throughput req/s | Rata-rata ms | Median ms | p95 ms | p99 ms | Error | CPU host rata-rata / puncak | RAM tersedia minimum |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| Load | 10 | 141 | 1,26 | 1.214 | 1.410 | 2.354 | 3.121 | 0% | 30,3% / 63,6% | 1.751 MB |
| Stress | 25 | 320 | 2,75 | 1.730 | 1.734 | 3.944 | 4.860 | 0% | 63,0% / 100% | 1.501 MB |
| Stress | 50 | 410 | 3,29 | 5.232 | 5.150 | 10.015 | 10.019 | 28,78% (118) | 77,6% / 100% | 1.650 MB |

Durasi scheduler yang diminta 120 detik per run, ramp-up 30, 45, dan 60 detik. Throughput dihitung dari jumlah sampel dibagi durasi pengamatan pada JTL; angka rinci serta pemantauan CPU/RAM tersedia di `jmeter/results/summary.csv` dan `jmeter/results/monitored-summary.json`.

![Grafik p95 dan error rate](../jmeter/results/latency-vs-users.svg)

## Kriteria dan kesimpulan

Kriteria awal yang dipakai untuk laporan: p95 <2.000 ms dan error rate <1%. Load 10 thread dan stress 25 thread tidak menghasilkan error, tetapi p95 masing-masing 2.354 ms dan 3.944 ms sehingga belum lulus kriteria latensi. Pada 50 thread, p95 mencapai 10.015 ms dan error rate 28,78%; uji dihentikan pada tingkat ini dan tidak dinaikkan ke 100/200 thread. Dengan kriteria tersebut, belum ada tingkat yang lulus penuh; 25 thread adalah tingkat tertinggi tanpa error, tetapi masih melampaui target p95.

Hasil menunjukkan bottleneck muncul saat beban naik: CPU host mencapai 100%, penggunaan CPU proses MySQL rata-rata selama run naik dari sekitar 137% (10 thread), 369% (25), ke 502% (50; psutil menghitung 100% untuk satu logical CPU), dan respons mendekati timeout 10 detik. Karena aplikasi, database, dan JMeter berjalan di mesin yang sama, beban generator ikut memakai CPU. Data ini menunjukkan jenuh pada konfigurasi lokal dan perlu pengujian terpisah/optimasi sebelum menyimpulkan kapasitas server produksi. Belum ada pemisahan CPU backend versus MySQL secara profiled.

## Konsistensi data tulis

Baseline sebelum run adalah 160.000 pengajuan dan 1.040.000 detail KRS. Enam run (dua run awal dan tiga run pemantauan, ditambah satu uji 50 thread awal) menambahkan 146 pengajuan dan 146 detail KRS pada periode uji unik. Pemeriksaan setelah run menemukan 0 pengajuan uji tanpa detail; hitungan per periode sesuai jumlah detail. Semua periode uji terpisah agar unique key mahasiswa/tahun ajaran/semester tidak berbenturan.

Status MySQL setelah pengujian: `Innodb_row_lock_waits=0`, `Max_used_connections=43`, `Threads_connected=9`, dan `Slow_queries=172`. Ini status global kumulatif setelah rangkaian run, bukan delta per run. Tidak ada slow query log per-sampel yang diaktifkan/diarsipkan.

## Mesin pengujian

- CPU: AMD Ryzen 3 7320U, 4 core / 8 logical CPU.
- RAM: sekitar 6,5 GiB; swap 14 GiB. RAM tersedia minimum yang terekam saat run sekitar 1,5 GiB.
- Disk: filesystem proyek sekitar 233 GB, 66 GB tersedia saat diperiksa.
- Server aplikasi, MySQL, dan JMeter berjalan pada mesin lokal yang sama.
- Backend pool: `SIAKAD_DB_MAX_OPEN=20`, `SIAKAD_DB_MAX_IDLE=10` (default kode bila tidak ditimpa env).

## Bukti

- Rencana uji: `jmeter/siakad-load-test.jmx`.
- Perintah non-GUI: `jmeter/results/run-commands.md`.
- CSV: `jmeter/data.csv`.
- JTL dan dashboard: `jmeter/results/monitored-load-10.jtl`, `monitored-load-10-report/`, `monitored-stress-25.jtl`, `monitored-stress-25-report/`, `monitored-stress-50.jtl`, `monitored-stress-50-report/`.
- Tabel metrik: `jmeter/results/summary.csv`.
- Rekaman CPU/RAM: `jmeter/results/monitored-summary.json`.
- Grafik: `jmeter/results/latency-vs-users.svg`.

## Batas bukti

Run awal sebelum perbaikan test plan menghasilkan 100% error akibat password JMeter dan encoding query yang keliru; run itu dipisahkan dan tidak masuk tabel hasil. Pengukuran CPU proses backend belum tersedia; metrik host dan MySQL direkam. Dashboard HTML adalah bukti utama; screenshot dashboard JMeter dapat ditambahkan kelompok untuk presentasi.

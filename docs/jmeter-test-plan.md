# Tahap 4 — Uji beban SIAKAD

## Test plan

`jmeter/siakad-load-test.jmx` menguji backend HTTP SIAKAD, bukan rendering frontend. Tiap virtual user login sekali; Cookie Manager menyimpan sesi. Tiap iterasi memilih pencarian KRS berhalaman (70%), laporan agregat (20%), atau pengajuan KRS (10%) memakai Throughput Controller. Think time 1–3 detik. Assertion memvalidasi respons login, pencarian, dan tulis.

`jmeter/data.csv` memiliki 20.000 baris dari tabel `mahasiswa` dan `mata_kuliah`: username demo `operator`, NIM valid, nama mahasiswa sebagai kata pencarian, semester 1, dan kode MK yang ada. Periode submit uji diberikan lewat properti `TEST_YEAR`, bukan diambil dari data semester lama. Nilai bawaan `2099/2100` dipilih setelah dipastikan belum memiliki pengajuan saat CSV disiapkan.

CSV dibagi bersama oleh thread dan berhenti saat baris habis (`recycle=false`, `stopThread=true`) agar NIM tidak berulang dalam satu run. Setiap run JMeter baru mengulang CSV dari awal, jadi gunakan tahun uji berbeda untuk setiap run (mis. `2099/2100`, lalu `2100/2101`). Pengajuan KRS akan mengubah database.

Password login dibaca dari environment variable `SIAKAD_DEMO_PASSWORD`, bukan ditulis dalam JMX atau CSV. Jangan bagikan `.env`.

## Profil dan kriteria

Load test: 10 thread, ramp-up 30 detik, durasi 120 detik. Stress test: 10, 25, 50, 100, 200 thread; tiap run 120 detik, ramp-up 30–60 detik. Hentikan kenaikan jika error rate >5%, p95 >10 detik, atau layanan tidak responsif. Kriteria lulus kelompok yang diusulkan: p95 <2 detik dan error rate <1%; laporkan jumlah thread tertinggi yang memenuhi keduanya. Batas tersebut adalah kriteria awal, bukan hasil.

## Menjalankan

1. Pastikan aplikasi SIAKAD berjalan, JMeter 5.6.3 terpasang, dan `.env` lokal berisi `SIAKAD_DEMO_PASSWORD` yang sama dengan akun demo database.
2. Dari root proyek, muat variabel lokal dan jalankan satu profil load:

```sh
set -a
. ./.env
set +a
mkdir -p jmeter/results
~/Downloads/apache-jmeter-5.6.3/bin/jmeter -n -t jmeter/siakad-load-test.jmx -JUSERS=10 -JRAMP=30 -JDURATION=120 -JCSV=jmeter/data.csv -JTEST_YEAR=2099/2100 -l jmeter/results/load-10.jtl -e -o jmeter/results/load-10-report
```

Untuk setiap profil stress, jalankan ulang perintah yang sama dengan nilai `USERS` berikutnya dan `TEST_YEAR` yang belum pernah dipakai. Ganti nama file `-l` dan direktori `-o` pada tiap run. Jangan memakai lagi periode uji sebelumnya.

## Bukti dan analisis

Arsipkan JMX, CSV, perintah tiap run, JTL, dashboard HTML, screenshot, versi JMeter/MySQL, spesifikasi CPU/RAM/disk, konfigurasi pool Go (`SIAKAD_DB_MAX_OPEN`, `SIAKAD_DB_MAX_IDLE`), dan penggunaan CPU/RAM. Sebelum/sesudah run, catat jumlah pengajuan/KRS serta metrik MySQL `Threads_connected`, `Max_used_connections`, `Innodb_row_lock_waits`, dan slow query log.

Buat tabel tiap run yang berisi thread, durasi, throughput, rata-rata, median, p95, p99, error rate, metrik MySQL, dan lulus/gagal. Periksa bahwa pengajuan sukses punya detail KRS dan tidak ada pengajuan ganda. Bahas titik jenuh, sumber bottleneck (backend/pool atau MySQL), dan usulan perbaikan.

Uji hanya pada server milik kelompok sendiri. Jangan jalankan beberapa run bersamaan. JMeter harus berjalan dalam mode non-GUI.

# Perintah JMeter yang dijalankan

Semua run memakai JMeter 5.6.3 dalam mode non-GUI (`-n`), rencana `jmeter/siakad-load-test.jmx`, CSV `jmeter/data.csv`, dan durasi 120 detik. Password disediakan melalui berkas properti sementara bermode privat (`-q`), lalu berkas sementara dihapus; password tidak dicatat pada bukti.

Perintah yang dapat dipakai ulang dari root proyek:

```sh
set -a
. ./.env
set +a
umask 077
props="$(mktemp)"
printf 'SIAKAD_DEMO_PASSWORD=%s\n' "$SIAKAD_DEMO_PASSWORD" > "$props"
~/Downloads/apache-jmeter-5.6.3/bin/jmeter -n -q "$props" -t jmeter/siakad-load-test.jmx -JUSERS=10 -JRAMP=30 -JDURATION=120 -JCSV=jmeter/data.csv -JTEST_YEAR=2102/2103 -l jmeter/results/monitored-load-10.jtl -e -o jmeter/results/monitored-load-10-report
rm -f "$props"
```

Profil stress yang juga dijalankan memakai argumen berikut (setiap run memakai tahun uji dan berkas hasil tersendiri):

| Profil | `USERS` | `RAMP` | `TEST_YEAR` | JTL | Dashboard |
|---|---:|---:|---|---|---|
| Load | 10 | 30 | 2102/2103 | `monitored-load-10.jtl` | `monitored-load-10-report/` |
| Stress | 25 | 45 | 2103/2104 | `monitored-stress-25.jtl` | `monitored-stress-25-report/` |
| Stress | 50 | 60 | 2104/2105 | `monitored-stress-50.jtl` | `monitored-stress-50-report/` |

Run awal tambahan (sebelum perekaman CPU/RAM) memakai profil load 10 pada `2099/2100`, lalu stress 25 pada `2100/2101` dan 50 pada `2101/2102`. File JTL dan dashboard-nya juga tersimpan dalam folder hasil. Run diagnostik pertama yang salah konfigurasi tidak dipakai untuk kesimpulan.

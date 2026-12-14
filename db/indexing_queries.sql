-- Lima query dari Group Assignment #1 yang diberikan pengguna.
-- Waktu eksekusi baseline dan setelah indeks dicatat terpisah saat benchmark.
SELECT * FROM mahasiswa
WHERE kota_asal = 'Malang' AND tanggal_lahir < '2004-01-01';

SELECT * FROM krs
WHERE tahun_ajaran = '2024/2025' AND nilai_angka < 60.00;

SELECT k.id_krs, m.nim, m.nama, k.kode_mk, k.nilai_angka
FROM krs k
JOIN mahasiswa m ON k.nim = m.nim
WHERE k.status_kelulusan = 'LULUS' AND k.nilai_angka > 85.00;

SELECT * FROM mahasiswa WHERE nim = '11032300001';

SELECT * FROM mahasiswa WHERE nim LIKE '110323%';

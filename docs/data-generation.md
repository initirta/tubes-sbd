# Rencana data sintetis

Generator Go memakai seed acak tetap agar hasilnya dapat diulang. Rancangan saat ini membuat:

- 20.000 mahasiswa dan 10.000 mata kuliah (memenuhi minimum data master).
- 160.000 pengajuan KRS sepanjang delapan semester.
- 6 atau 7 detail mata kuliah per pengajuan, total 1.040.000 baris pada `krs`.
- Data fiktif: kota, nama, email domain `.test`, nilai, status, periode akademik, dan NIK demo.
- Sebaran tidak seragam: sebagian mata kuliah dipilih lebih sering; status dan nilai bervariasi.
- Foreign key mahasiswa dan mata kuliah divalidasi oleh constraint MySQL.
- NIK demo disimpan sebagai ciphertext AES-GCM dengan key dari environment.

Generator mengukur durasi, mencetak `COUNT(*)` semua tabel, lalu mencetak `data_length` dan `index_length` dari `information_schema.TABLES`. Ia menolak berjalan jika tabel berisi data, agar tidak menimpa database yang telah dipakai.

Asumsi ini masih dapat disesuaikan jika kelompok ingin jumlah mahasiswa/periode berbeda. Satu juta adalah batas minimum baris pada satu tabel, bukan target total seluruh tabel.

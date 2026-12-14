# Matriks hak akses awal

Subject berarti role MySQL; object berarti tabel/view/prosedur; aksi menunjukkan hak langsung pada object. Role aplikasi di `app_user` tetap diperiksa backend dan berbeda dari role koneksi MySQL.

| Subject | Object | Aksi yang direncanakan | Batas penting |
|---|---|---|---|
| `siakad_admin` | `siakad_tb.*` | Semua hak | Memiliki satu `WITH GRANT OPTION` untuk pembuktian |
| `siakad_operator` | `mahasiswa` | SELECT, INSERT kolom non-sensitif, UPDATE kolom profil, DELETE | Tidak membaca ciphertext NIK |
| `siakad_operator` | `mata_kuliah` | SELECT, INSERT, UPDATE, DELETE | Data master akademik |
| `siakad_operator` | `pengajuan_krs`, `krs` | SELECT, INSERT; UPDATE status header | Tidak mengubah nilai |
| `siakad_dosen` | `v_krs_dosen` | SELECT | View membatasi bentuk data yang dibaca |
| `siakad_dosen` | `krs` | UPDATE hanya `nilai_angka`, `status_kelulusan` | Hak kolom, bukan seluruh tabel |
| `siakad_mahasiswa` | `v_ringkasan_krs` | SELECT | Ringkasan menyembunyikan kelompok kecil |
| `siakad_mahasiswa` | `pengajuan_krs`, `krs` | INSERT | Backend membatasi NIM sesuai akun yang login |
| `siakad_app_runtime` | tabel aplikasi yang diperlukan | SELECT/INSERT/UPDATE sesuai API; INSERT audit | Akun backend bukan root; kolom NIK dibatasi dan didekripsi hanya untuk admin |
| `siakad_seed` | `siakad_tb.*` | SELECT, INSERT | Akun sementara untuk generator, bukan akun aplikasi |

`db/security_roles.sql` memuat GRANT awal. Sebelum uji keamanan, hitung dan cocokkan seluruh GRANT terhadap rubrik dosen; uji akses yang diizinkan dan ditolak pada setiap role, demonstrasikan satu `REVOKE`, dan simpan error MySQL sebagai bukti. Ini rancangan awal, belum bukti uji.

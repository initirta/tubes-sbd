CREATE ROLE IF NOT EXISTS
  'siakad_admin', 'siakad_operator', 'siakad_dosen',
  'siakad_mahasiswa', 'siakad_app_runtime', 'siakad_seed';


GRANT ALL PRIVILEGES ON siakad.* TO 'siakad_admin' WITH GRANT OPTION;

GRANT SELECT (nim,nama,kota_asal,tanggal_lahir,angkatan,email)
  ON siakad.mahasiswa TO 'siakad_operator';
GRANT INSERT (nim,nama,kota_asal,tanggal_lahir,angkatan,email)
  ON siakad.mahasiswa TO 'siakad_operator';
GRANT UPDATE (nama, kota_asal, tanggal_lahir, angkatan, email)
  ON siakad.mahasiswa TO 'siakad_operator';
GRANT DELETE ON siakad.mahasiswa TO 'siakad_operator';
GRANT SELECT ON siakad.mata_kuliah TO 'siakad_operator';
GRANT INSERT, UPDATE, DELETE ON siakad.mata_kuliah TO 'siakad_operator';
GRANT SELECT, INSERT, UPDATE ON siakad.pengajuan_krs TO 'siakad_operator';
GRANT SELECT, INSERT ON siakad.krs TO 'siakad_operator';


GRANT SELECT ON siakad.v_krs_dosen TO 'siakad_dosen';
GRANT UPDATE (nilai_angka, status_kelulusan)
  ON siakad.krs TO 'siakad_dosen';


GRANT SELECT ON siakad.v_ringkasan_krs TO 'siakad_mahasiswa';
GRANT INSERT ON siakad.pengajuan_krs TO 'siakad_mahasiswa';
GRANT INSERT ON siakad.krs TO 'siakad_mahasiswa';

GRANT SELECT (nim,nama,kota_asal,tanggal_lahir,angkatan,email,nik_ciphertext)
  ON siakad.mahasiswa TO 'siakad_app_runtime';
GRANT INSERT (nim,nama,kota_asal,tanggal_lahir,angkatan,email)
  ON siakad.mahasiswa TO 'siakad_app_runtime';
GRANT UPDATE (nama,kota_asal,tanggal_lahir,angkatan,email)
  ON siakad.mahasiswa TO 'siakad_app_runtime';
GRANT DELETE ON siakad.mahasiswa TO 'siakad_app_runtime';
GRANT SELECT ON siakad.mata_kuliah TO 'siakad_app_runtime';
GRANT INSERT, UPDATE, DELETE ON siakad.mata_kuliah TO 'siakad_app_runtime';
GRANT SELECT, INSERT, UPDATE ON siakad.pengajuan_krs TO 'siakad_app_runtime';
GRANT SELECT, INSERT, UPDATE ON siakad.krs TO 'siakad_app_runtime';
GRANT SELECT ON siakad.app_user TO 'siakad_app_runtime';
GRANT INSERT ON siakad.audit_log TO 'siakad_app_runtime';

GRANT SELECT, INSERT ON siakad.* TO 'siakad_seed';

-- Ganti placeholder password sebelum menjalankan di MySQL lokal.
-- Jangan pernah menyimpan password asli di repositori Git.
CREATE USER IF NOT EXISTS 'siakad_app'@'127.0.0.1'
  IDENTIFIED BY '<GANTI_PASSWORD_APP>';
GRANT 'siakad_app_runtime' TO 'siakad_app'@'127.0.0.1';
SET DEFAULT ROLE 'siakad_app_runtime' TO 'siakad_app'@'127.0.0.1';

CREATE USER IF NOT EXISTS 'siakad_data'@'127.0.0.1'
  IDENTIFIED BY '<GANTI_PASSWORD_SEED>';
GRANT 'siakad_seed' TO 'siakad_data'@'127.0.0.1';
SET DEFAULT ROLE 'siakad_seed' TO 'siakad_data'@'127.0.0.1';



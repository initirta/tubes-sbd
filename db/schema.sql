-- Skema awal Tugas Besar SBD: SIAKAD
-- MySQL 8.x, InnoDB. Jalankan pada database pengembangan khusus.
CREATE DATABASE IF NOT EXISTS siakad
  CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci;
USE siakad;

CREATE TABLE IF NOT EXISTS mahasiswa (
  nim VARCHAR(15) NOT NULL,
  nama VARCHAR(100) NOT NULL,
  kota_asal VARCHAR(50) NOT NULL,
  tanggal_lahir DATE NOT NULL,
  angkatan INT NOT NULL,
  email VARCHAR(100) NOT NULL,
  nik_ciphertext VARBINARY(512) NULL,
  PRIMARY KEY (nim),
  UNIQUE KEY uq_mahasiswa_email (email),
  KEY idx_mahasiswa_kota_tanggal (kota_asal, tanggal_lahir),
  CONSTRAINT chk_mahasiswa_angkatan CHECK (angkatan BETWEEN 2000 AND 2100)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS mata_kuliah (
  kode_mk VARCHAR(10) NOT NULL,
  nama_mk VARCHAR(100) NOT NULL,
  sks TINYINT UNSIGNED NOT NULL,
  semester TINYINT UNSIGNED NOT NULL,
  PRIMARY KEY (kode_mk),
  CONSTRAINT chk_mk_sks CHECK (sks BETWEEN 1 AND 6),
  CONSTRAINT chk_mk_semester CHECK (semester BETWEEN 1 AND 14)
) ENGINE=InnoDB;

-- Header: satu pengajuan untuk seorang mahasiswa pada satu semester.
CREATE TABLE IF NOT EXISTS pengajuan_krs (
  id_pengajuan BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  nim VARCHAR(15) NOT NULL,
  tahun_ajaran VARCHAR(9) NOT NULL,
  semester TINYINT UNSIGNED NOT NULL,
  status_pengajuan ENUM('DRAFT', 'DIAJUKAN', 'DISETUJUI', 'DITOLAK') NOT NULL DEFAULT 'DRAFT',
  diajukan_pada DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id_pengajuan),
  UNIQUE KEY uq_pengajuan_mahasiswa_periode (nim, tahun_ajaran, semester),
  UNIQUE KEY uq_pengajuan_id_nim (id_pengajuan, nim),
  KEY idx_pengajuan_periode_status (tahun_ajaran, semester, status_pengajuan),
  CONSTRAINT fk_pengajuan_mahasiswa FOREIGN KEY (nim)
    REFERENCES mahasiswa (nim) ON UPDATE CASCADE ON DELETE RESTRICT,
  CONSTRAINT chk_pengajuan_semester CHECK (semester IN (1, 2))
) ENGINE=InnoDB;

-- Detail mata kuliah yang diambil. Kolom GA#1 dipertahankan untuk mendukung
-- query indexing yang sudah disiapkan; id_pengajuan menghubungkan detail ke header.
CREATE TABLE IF NOT EXISTS krs (
  id_krs BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  id_pengajuan BIGINT UNSIGNED NOT NULL,
  nim VARCHAR(15) NOT NULL,
  kode_mk VARCHAR(10) NOT NULL,
  tahun_ajaran VARCHAR(9) NOT NULL,
  nilai_angka DECIMAL(5,2) NULL,
  status_kelulusan ENUM('MENUNGGU', 'LULUS', 'TIDAK LULUS') NOT NULL DEFAULT 'MENUNGGU',
  PRIMARY KEY (id_krs),
  UNIQUE KEY uq_krs_pengajuan_mk (id_pengajuan, kode_mk),
  KEY idx_krs_nim_tahun (nim, tahun_ajaran),
  KEY idx_krs_tahun_nilai (tahun_ajaran, nilai_angka),
  KEY idx_krs_status_nilai (status_kelulusan, nilai_angka),
  CONSTRAINT fk_krs_pengajuan_mahasiswa FOREIGN KEY (id_pengajuan, nim)
    REFERENCES pengajuan_krs (id_pengajuan, nim) ON UPDATE CASCADE ON DELETE CASCADE,
  CONSTRAINT fk_krs_mata_kuliah FOREIGN KEY (kode_mk)
    REFERENCES mata_kuliah (kode_mk) ON UPDATE CASCADE ON DELETE RESTRICT,
  CONSTRAINT chk_krs_nilai CHECK (nilai_angka IS NULL OR nilai_angka BETWEEN 0 AND 100)
) ENGINE=InnoDB;

-- Autentikasi aplikasi; password_hash berisi bcrypt, tidak pernah password asli.
CREATE TABLE IF NOT EXISTS app_user (
  id_user BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  username VARCHAR(60) NOT NULL,
  password_hash VARCHAR(255) NOT NULL,
  role ENUM('admin', 'operator', 'dosen', 'mahasiswa') NOT NULL,
  nim VARCHAR(15) NULL,
  aktif BOOLEAN NOT NULL DEFAULT TRUE,
  dibuat_pada DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id_user),
  UNIQUE KEY uq_app_user_username (username),
  UNIQUE KEY uq_app_user_nim (nim),
  CONSTRAINT fk_app_user_mahasiswa FOREIGN KEY (nim)
    REFERENCES mahasiswa (nim) ON UPDATE CASCADE ON DELETE RESTRICT
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS audit_log (
  id_audit BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  id_user BIGINT UNSIGNED NULL,
  aksi VARCHAR(40) NOT NULL,
  objek VARCHAR(60) NOT NULL,
  id_objek VARCHAR(80) NULL,
  rincian JSON NULL,
  terjadi_pada DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id_audit),
  KEY idx_audit_user_waktu (id_user, terjadi_pada),
  CONSTRAINT fk_audit_user FOREIGN KEY (id_user)
    REFERENCES app_user (id_user) ON DELETE SET NULL
) ENGINE=InnoDB;

CREATE OR REPLACE
  SQL SECURITY DEFINER
VIEW v_krs_dosen AS
SELECT k.id_krs, k.nim, m.nama AS nama_mahasiswa, k.kode_mk,
       mk.nama_mk, k.tahun_ajaran, k.nilai_angka, k.status_kelulusan
FROM krs AS k
JOIN mahasiswa AS m ON m.nim = k.nim
JOIN mata_kuliah AS mk ON mk.kode_mk = k.kode_mk;

CREATE OR REPLACE
  SQL SECURITY DEFINER
VIEW v_ringkasan_krs AS
SELECT tahun_ajaran, status_kelulusan, COUNT(*) AS jumlah_krs,
       ROUND(AVG(nilai_angka), 2) AS rata_rata_nilai
FROM krs
GROUP BY tahun_ajaran, status_kelulusan
HAVING COUNT(*) >= 3;

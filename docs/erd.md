# ERD awal SIAKAD

```mermaid
erDiagram
    MAHASISWA ||--o{ PENGAJUAN_KRS : membuat
    PENGAJUAN_KRS ||--|{ KRS : berisi
    MATA_KULIAH ||--o{ KRS : dipilih
    MAHASISWA o|--o| APP_USER : memiliki_akun
    APP_USER o|--o{ AUDIT_LOG : melakukan

    MAHASISWA {
        varchar nim PK
        varchar nama
        varchar kota_asal
        date tanggal_lahir
        int angkatan
        varchar email
        varbinary nik_ciphertext
    }
    MATA_KULIAH {
        varchar kode_mk PK
        varchar nama_mk
        tinyint sks
        tinyint semester
    }
    PENGAJUAN_KRS {
        bigint id_pengajuan PK
        varchar nim FK
        varchar tahun_ajaran
        tinyint semester
        enum status_pengajuan
        datetime diajukan_pada
    }
    KRS {
        bigint id_krs PK
        bigint id_pengajuan FK
        varchar nim FK
        varchar kode_mk FK
        varchar tahun_ajaran
        decimal nilai_angka
        enum status_kelulusan
    }
    APP_USER {
        bigint id_user PK
        varchar username
        varchar password_hash
        enum role
        varchar nim FK
        boolean aktif
    }
    AUDIT_LOG {
        bigint id_audit PK
        bigint id_user FK
        varchar aksi
        varchar objek
        varchar id_objek
        json rincian
        datetime terjadi_pada
    }
```

Catatan rancangan: `pengajuan_krs` adalah header satu mahasiswa per semester; `krs` adalah baris mata kuliah yang diambil. Kolom `nim` dan `tahun_ajaran` pada `krs` dipertahankan agar query GA#1 tetap dapat dijalankan. Foreign key gabungan antara `(id_pengajuan, nim)` menjaga mahasiswa pada detail sama dengan pemilik header.

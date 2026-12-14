# Arsitektur aplikasi awal

```mermaid
flowchart LR
    B[Browser: HTML, CSS, JavaScript] -->|HTTP/JSON| G[Backend Go: net/http]
    G -->|database/sql + MySQL driver| M[(MySQL 8.x / InnoDB)]
    PMA[phpMyAdmin: administrasi DB] --> M
    M -->|mysqldump + binary log| BK[(Lokasi backup 3-2-1)]
```

phpMyAdmin hanya alat administrasi database. Aplikasi memakai backend Go; rahasia koneksi database disimpan di environment, tidak di JavaScript atau repositori.

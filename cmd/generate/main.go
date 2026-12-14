package main

import (
	"context"
	"database/sql"
	"errors"
	"fmt"
	"log"
	"math/rand"
	"os"
	"time"

	_ "github.com/go-sql-driver/mysql"
	"golang.org/x/crypto/bcrypt"
	"siakad-tb/internal/cryptoutil"
)

const (
	studentCount = 20_000
	courseCount  = 10_000
	termCount    = 8
	batchSize    = 500
)

var cities = []string{"Bandung", "Jakarta", "Surabaya", "Malang", "Yogyakarta", "Semarang", "Bogor", "Bekasi", "Medan", "Makassar", "Denpasar", "Pontianak"}
var givenNames = []string{"Alya", "Bagas", "Citra", "Dimas", "Eka", "Farah", "Galih", "Hana", "Intan", "Jihan", "Kevin", "Laras", "Made", "Nadia", "Raka", "Salsa", "Tegar", "Vina", "Wahyu", "Zahra"}
var familyNames = []string{"Pratama", "Putri", "Wijaya", "Saputra", "Lestari", "Ramadhan", "Permata", "Kusuma", "Nugraha", "Utami", "Hidayat", "Setiawan"}
var courseNames = []string{"Algoritma dan Pemrograman", "Sistem Basis Data", "Matematika Diskrit", "Jaringan Komputer", "Sistem Operasi", "Pemrograman Web", "Struktur Data", "Rekayasa Perangkat Lunak", "Kecerdasan Buatan", "Analisis Algoritma", "Statistika", "Etika Profesi"}

func main() {
	dsn := os.Getenv("SIAKAD_SEED_DSN")
	password := os.Getenv("SIAKAD_DEMO_PASSWORD")
	key, keyErr := cryptoutil.KeyFromEnv(os.Getenv("SIAKAD_ENCRYPTION_KEY"))
	if dsn == "" || password == "" || keyErr != nil {
		log.Fatal("set SIAKAD_SEED_DSN, SIAKAD_DEMO_PASSWORD, dan SIAKAD_ENCRYPTION_KEY base64 32-byte")
	}

	db, err := sql.Open("mysql", dsn)
	if err != nil {
		log.Fatal(err)
	}
	defer db.Close()
	db.SetMaxOpenConns(8)
	db.SetMaxIdleConns(8)

	pingCtx, cancelPing := context.WithTimeout(context.Background(), 30*time.Second)
	if err := db.PingContext(pingCtx); err != nil {
		cancelPing()
		log.Fatalf("koneksi MySQL gagal: %v", err)
	}
	cancelPing()
	// Pembuatan lebih dari satu juta baris bisa memerlukan waktu lebih dari
	// 30 detik; batas waktu hanya berlaku untuk ping awal, bukan seluruh seed.
	ctx := context.Background()
	if err := requireEmpty(ctx, db); err != nil {
		log.Fatal(err)
	}

	started := time.Now()
	rng := rand.New(rand.NewSource(20261212))
	if err := seedStudents(ctx, db, rng, key); err != nil {
		log.Fatal(err)
	}
	if err := seedCourses(ctx, db); err != nil {
		log.Fatal(err)
	}
	if err := seedSubmissionsAndKRS(ctx, db, rng); err != nil {
		log.Fatal(err)
	}
	if err := seedUsers(ctx, db, password); err != nil {
		log.Fatal(err)
	}

	log.Printf("generator selesai dalam %s", time.Since(started).Round(time.Millisecond))
	printCounts(ctx, db)
}

func requireEmpty(ctx context.Context, db *sql.DB) error {
	for _, table := range []string{"mahasiswa", "mata_kuliah", "pengajuan_krs", "krs", "app_user", "audit_log"} {
		var n int64
		if err := db.QueryRowContext(ctx, "SELECT COUNT(*) FROM `"+table+"`").Scan(&n); err != nil {
			return fmt.Errorf("periksa %s: %w", table, err)
		}
		if n != 0 {
			return fmt.Errorf("tabel %s berisi %d baris; generator hanya berjalan pada database proyek kosong", table, n)
		}
	}
	return nil
}

func seedStudents(ctx context.Context, db *sql.DB, rng *rand.Rand, key []byte) error {
	log.Printf("membuat %d mahasiswa fiktif", studentCount)
	for start := 1; start <= studentCount; start += batchSize {
		end := min(start+batchSize, studentCount+1)
		rows := make([][]any, 0, end-start)
		for i := start; i < end; i++ {
			name := givenNames[rng.Intn(len(givenNames))] + " " + familyNames[rng.Intn(len(familyNames))]
			birth := time.Date(2000+rng.Intn(8), time.Month(1+rng.Intn(12)), 1+rng.Intn(28), 0, 0, 0, 0, time.UTC)
			fakeNIK := fmt.Sprintf("DEMO-NIK-%08d", i)
			ciphertext, err := cryptoutil.Encrypt(key, []byte(fakeNIK))
			if err != nil {
				return err
			}
			rows = append(rows, []any{nim(i), name, cities[rng.Intn(len(cities))], birth, 2018 + i%8, fmt.Sprintf("mhs%05d@example.test", i), ciphertext})
		}
		if err := insertBatch(ctx, db, "INSERT INTO mahasiswa (nim,nama,kota_asal,tanggal_lahir,angkatan,email,nik_ciphertext)", 7, rows); err != nil {
			return err
		}
	}
	return nil
}

func seedCourses(ctx context.Context, db *sql.DB) error {
	log.Printf("membuat %d data mata kuliah fiktif", courseCount)
	for start := 1; start <= courseCount; start += batchSize {
		end := min(start+batchSize, courseCount+1)
		rows := make([][]any, 0, end-start)
		for i := start; i < end; i++ {
			name := fmt.Sprintf("%s %04d", courseNames[(i-1)%len(courseNames)], i)
			rows = append(rows, []any{fmt.Sprintf("MK%06d", i), name, 2 + i%3, 1 + i%8})
		}
		if err := insertBatch(ctx, db, "INSERT INTO mata_kuliah (kode_mk,nama_mk,sks,semester)", 4, rows); err != nil {
			return err
		}
	}
	return nil
}

func seedSubmissionsAndKRS(ctx context.Context, db *sql.DB, rng *rand.Rand) error {
	log.Printf("membuat header pengajuan KRS dan sedikitnya satu juta detail")
	var headerCount, detailCount int64
	totalHeaders := studentCount * termCount
	for startID := 1; startID <= totalHeaders; startID += batchSize {
		endID := min(startID+batchSize, totalHeaders+1)
		headers := make([][]any, 0, endID-startID)
		details := make([][]any, 0, (endID-startID)*7)
		for id := startID; id < endID; id++ {
			student := (id-1)/termCount + 1
			term := (id - 1) % termCount
			cohort := 2018 + student%8
			semester := term%2 + 1
			startYear := cohort + term/2
			year := fmt.Sprintf("%d/%d", startYear, startYear+1)
			status := "DISETUJUI"
			if term == termCount-1 && student%10 == 0 {
				status = "DIAJUKAN"
			}
			month := time.Month(1)
			if semester == 2 {
				month = 8
			}
			submitted := time.Date(startYear, month, 1+rng.Intn(20), 9, 0, 0, 0, time.UTC)
			headers = append(headers, []any{int64(id), nim(student), year, semester, status, submitted})

			courseTotal := 6
			if (student+term)%2 == 0 {
				courseTotal = 7
			}
			seen := make(map[int]bool, courseTotal)
			for len(seen) < courseTotal {
				// Sebagian pengambilan terkonsentrasi pada mata kuliah populer.
				course := 1 + rng.Intn(courseCount)
				if rng.Intn(100) < 30 {
					course = 1 + rng.Intn(40)
				}
				seen[course] = true
			}
			for course := range seen {
				gradeValue := float64(4_000+rng.Intn(6_001)) / 100
				var grade any = gradeValue
				gradeStatus := "LULUS"
				if gradeValue < 60 {
					gradeStatus = "TIDAK LULUS"
				}
				if status == "DIAJUKAN" {
					grade = nil
					gradeStatus = "MENUNGGU"
				}
				details = append(details, []any{int64(id), nim(student), fmt.Sprintf("MK%06d", course), year, grade, gradeStatus})
			}
		}
		if err := insertBatch(ctx, db, "INSERT INTO pengajuan_krs (id_pengajuan,nim,tahun_ajaran,semester,status_pengajuan,diajukan_pada)", 6, headers); err != nil {
			return fmt.Errorf("insert batch pengajuan %d-%d: %w", startID, endID-1, err)
		}
		headerCount += int64(len(headers))
		for offset := 0; offset < len(details); offset += batchSize {
			to := min(offset+batchSize, len(details))
			if err := insertBatch(ctx, db, "INSERT INTO krs (id_pengajuan,nim,kode_mk,tahun_ajaran,nilai_angka,status_kelulusan)", 6, details[offset:to]); err != nil {
				return fmt.Errorf("insert batch detail setelah pengajuan %d: %w", startID, err)
			}
			detailCount += int64(to - offset)
		}
		if headerCount%10_000 == 0 {
			log.Printf("progres: %d/%d pengajuan, %d detail", headerCount, totalHeaders, detailCount)
		}
	}
	if detailCount < 1_000_000 {
		return fmt.Errorf("jumlah detail hanya %d, kurang dari 1.000.000", detailCount)
	}
	log.Printf("berhasil membuat %d pengajuan dan %d detail", headerCount, detailCount)
	return nil
}

func seedUsers(ctx context.Context, db *sql.DB, password string) error {
	hash, err := bcrypt.GenerateFromPassword([]byte(password), bcrypt.DefaultCost)
	if err != nil {
		return fmt.Errorf("hash password demo: %w", err)
	}
	users := []struct {
		name, role string
		nim        any
	}{
		{"admin", "admin", nil},
		{"operator", "operator", nil},
		{"dosen", "dosen", nil},
		{"mahasiswa", "mahasiswa", nim(1)},
	}
	for _, u := range users {
		if _, err := db.ExecContext(ctx, `INSERT INTO app_user (username,password_hash,role,nim)
			VALUES (?,?,?,?)`, u.name, string(hash), u.role, u.nim); err != nil {
			return fmt.Errorf("insert user demo %s: %w", u.name, err)
		}
	}
	return nil
}

func insertBatch(ctx context.Context, db *sql.DB, prefix string, columns int, rows [][]any) error {
	if len(rows) == 0 {
		return nil
	}
	query := prefix + " VALUES "
	args := make([]any, 0, len(rows)*columns)
	for i, row := range rows {
		if len(row) != columns {
			return errors.New("jumlah kolom batch tidak cocok")
		}
		if i > 0 {
			query += ","
		}
		query += "(" + placeholders(columns) + ")"
		args = append(args, row...)
	}
	_, err := db.ExecContext(ctx, query, args...)
	return err
}

func placeholders(n int) string {
	result := "?"
	for i := 1; i < n; i++ {
		result += ",?"
	}
	return result
}

func nim(n int) string { return fmt.Sprintf("110323%05d", n) }

func printCounts(ctx context.Context, db *sql.DB) {
	for _, table := range []string{"mahasiswa", "mata_kuliah", "pengajuan_krs", "krs", "app_user"} {
		var count int64
		if err := db.QueryRowContext(ctx, "SELECT COUNT(*) FROM `"+table+"`").Scan(&count); err != nil {
			log.Printf("count %s: %v", table, err)
			continue
		}
		log.Printf("COUNT %s = %d", table, count)
	}
	rows, err := db.QueryContext(ctx, `SELECT TABLE_NAME, COALESCE(DATA_LENGTH,0), COALESCE(INDEX_LENGTH,0)
		FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() ORDER BY TABLE_NAME`)
	if err != nil {
		log.Printf("ukuran tabel: %v", err)
		return
	}
	defer rows.Close()
	for rows.Next() {
		var table string
		var dataBytes, indexBytes uint64
		if err := rows.Scan(&table, &dataBytes, &indexBytes); err != nil {
			log.Printf("baca ukuran tabel: %v", err)
			return
		}
		log.Printf("SIZE %s data_length=%d index_length=%d bytes", table, dataBytes, indexBytes)
	}
}

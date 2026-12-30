package main

import (
	"context"
	"crypto/rand"
	"database/sql"
	"encoding/hex"
	"encoding/json"
	"errors"
	"log"
	"net/http"
	"os"
	"strconv"
	"strings"
	"sync"
	"time"

	"github.com/go-sql-driver/mysql"
	"golang.org/x/crypto/bcrypt"
	"siakad-tb/internal/cryptoutil"
)

type server struct {
	db       *sql.DB
	encKey   []byte
	sessions map[string]session
	mu       sync.RWMutex
}

type session struct {
	userID   int64
	username string
	role     string
	nim      sql.NullString
	expires  time.Time
}

type contextKey string

const sessionKey contextKey = "siakad-session"

func main() {
	dsn := os.Getenv("SIAKAD_DSN")
	if dsn == "" {
		log.Fatal("SIAKAD_DSN wajib diatur; gunakan akun MySQL aplikasi, bukan root")
	}
	encKey, err := cryptoutil.KeyFromEnv(os.Getenv("SIAKAD_ENCRYPTION_KEY"))
	if err != nil {
		log.Fatal("SIAKAD_ENCRYPTION_KEY harus berisi base64 dari key 32 byte")
	}
	db, err := sql.Open("mysql", dsn)
	if err != nil {
		log.Fatal(err)
	}
	defer db.Close()
	db.SetMaxOpenConns(envInt("SIAKAD_DB_MAX_OPEN", 20))
	db.SetMaxIdleConns(envInt("SIAKAD_DB_MAX_IDLE", 10))
	db.SetConnMaxLifetime(5 * time.Minute)

	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()
	if err := db.PingContext(ctx); err != nil {
		log.Fatalf("tidak dapat terhubung ke MySQL: %v", err)
	}

	s := &server{db: db, encKey: encKey, sessions: make(map[string]session)}
	mux := http.NewServeMux()
	mux.HandleFunc("POST /api/login", s.login)
	mux.Handle("POST /api/logout", s.auth(http.HandlerFunc(s.logout)))
	mux.Handle("GET /api/me", s.auth(http.HandlerFunc(s.me)))
	mux.Handle("GET /api/mahasiswa", s.auth(http.HandlerFunc(s.students)))
	mux.Handle("POST /api/mahasiswa", s.auth(http.HandlerFunc(s.students)))
	mux.Handle("PUT /api/mahasiswa/{nim}", s.auth(http.HandlerFunc(s.studentByNIM)))
	mux.Handle("DELETE /api/mahasiswa/{nim}", s.auth(http.HandlerFunc(s.studentByNIM)))
	mux.Handle("GET /api/mahasiswa/{nim}/nik", s.auth(http.HandlerFunc(s.decryptNIK)))
	mux.Handle("GET /api/mata-kuliah", s.auth(http.HandlerFunc(s.courses)))
	mux.Handle("POST /api/mata-kuliah", s.auth(http.HandlerFunc(s.courses)))
	mux.Handle("PUT /api/mata-kuliah/{kode}", s.auth(http.HandlerFunc(s.courseByCode)))
	mux.Handle("DELETE /api/mata-kuliah/{kode}", s.auth(http.HandlerFunc(s.courseByCode)))
	mux.Handle("GET /api/krs", s.auth(http.HandlerFunc(s.krsSearch)))
	mux.Handle("POST /api/krs/submit", s.auth(http.HandlerFunc(s.submitKRS)))
	mux.Handle("GET /api/reports/krs", s.auth(http.HandlerFunc(s.krsReport)))
	mux.Handle("/", http.FileServer(http.Dir("web")))

	addr := os.Getenv("SIAKAD_ADDR")
	if addr == "" {
		addr = "127.0.0.1:8080"
	}
	log.Printf("SIAKAD berjalan di http://%s", addr)
	log.Fatal(http.ListenAndServe(addr, securityHeaders(mux)))
}

func (s *server) login(w http.ResponseWriter, r *http.Request) {
	var input struct {
		Username string `json:"username"`
		Password string `json:"password"`
	}
	if err := decodeJSON(w, r, &input); err != nil || input.Username == "" || input.Password == "" {
		writeError(w, http.StatusBadRequest, "username dan password wajib diisi")
		return
	}
	var u struct {
		ID                   int64
		Username, Hash, Role string
		NIM                  sql.NullString
	}
	err := s.db.QueryRowContext(r.Context(), `SELECT id_user, username, password_hash, role, nim
		FROM app_user WHERE username = ? AND aktif = TRUE`, input.Username).
		Scan(&u.ID, &u.Username, &u.Hash, &u.Role, &u.NIM)
	if err != nil || bcrypt.CompareHashAndPassword([]byte(u.Hash), []byte(input.Password)) != nil {
		writeError(w, http.StatusUnauthorized, "username atau password salah")
		return
	}
	token, err := randomToken()
	if err != nil {
		writeError(w, http.StatusInternalServerError, "gagal membuat sesi")
		return
	}
	expires := time.Now().Add(8 * time.Hour)
	s.mu.Lock()
	s.sessions[token] = session{u.ID, u.Username, u.Role, u.NIM, expires}
	s.mu.Unlock()
	http.SetCookie(w, &http.Cookie{Name: "siakad_session", Value: token, Path: "/", HttpOnly: true, SameSite: http.SameSiteLaxMode, Expires: expires})
	writeJSON(w, http.StatusOK, map[string]any{"username": u.Username, "role": u.Role})
}

func (s *server) auth(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		cookie, err := r.Cookie("siakad_session")
		if err != nil {
			writeError(w, http.StatusUnauthorized, "silakan login")
			return
		}
		s.mu.RLock()
		current, ok := s.sessions[cookie.Value]
		s.mu.RUnlock()
		if !ok || time.Now().After(current.expires) {
			writeError(w, http.StatusUnauthorized, "sesi tidak berlaku; silakan login kembali")
			return
		}
		next.ServeHTTP(w, r.WithContext(context.WithValue(r.Context(), sessionKey, current)))
	})
}

func (s *server) logout(w http.ResponseWriter, r *http.Request) {
	if c, err := r.Cookie("siakad_session"); err == nil {
		s.mu.Lock()
		delete(s.sessions, c.Value)
		s.mu.Unlock()
	}
	http.SetCookie(w, &http.Cookie{Name: "siakad_session", Value: "", Path: "/", HttpOnly: true, MaxAge: -1, SameSite: http.SameSiteLaxMode})
	w.WriteHeader(http.StatusNoContent)
}

func (s *server) me(w http.ResponseWriter, r *http.Request) {
	c := currentSession(r)
	writeJSON(w, http.StatusOK, map[string]any{"username": c.username, "role": c.role, "nim": nullableString(c.nim)})
}

func (s *server) students(w http.ResponseWriter, r *http.Request) {
	if !allowRole(w, r, "admin", "operator") {
		return
	}
	if r.Method == http.MethodPost {
		var v student
		if err := decodeJSON(w, r, &v); err != nil {
			writeError(w, http.StatusBadRequest, "format data mahasiswa tidak valid")
			return
		}
		if !validStudent(v) {
			writeError(w, http.StatusBadRequest, "lengkapi data mahasiswa dengan format yang benar")
			return
		}
		_, err := s.db.ExecContext(r.Context(), `INSERT INTO mahasiswa
			(nim,nama,kota_asal,tanggal_lahir,angkatan,email) VALUES (?,?,?,?,?,?)`, v.NIM, v.Nama, v.Kota, v.TanggalLahir, v.Angkatan, v.Email)
		if err != nil {
			writeDBError(w, err)
			return
		}
		s.audit(r, "INSERT", "mahasiswa", v.NIM, nil)
		writeJSON(w, http.StatusCreated, v)
		return
	}
	page, limit := pageParams(r)
	q := "%" + strings.TrimSpace(r.URL.Query().Get("q")) + "%"
	rows, err := s.db.QueryContext(r.Context(), `SELECT nim,nama,kota_asal,tanggal_lahir,angkatan,email
		FROM mahasiswa WHERE nim LIKE ? OR nama LIKE ? OR kota_asal LIKE ?
		ORDER BY nim LIMIT ? OFFSET ?`, q, q, q, limit, (page-1)*limit)
	if err != nil {
		writeDBError(w, err)
		return
	}
	defer rows.Close()
	items := make([]student, 0)
	for rows.Next() {
		var v student
		if err := rows.Scan(&v.NIM, &v.Nama, &v.Kota, &v.TanggalLahir, &v.Angkatan, &v.Email); err != nil {
			writeDBError(w, err)
			return
		}
		items = append(items, v)
	}
	writeJSON(w, http.StatusOK, map[string]any{"page": page, "limit": limit, "items": items})
}

func (s *server) studentByNIM(w http.ResponseWriter, r *http.Request) {
	if !allowRole(w, r, "admin", "operator") {
		return
	}
	nim := r.PathValue("nim")
	switch r.Method {
	case http.MethodPut:
		var v student
		if err := decodeJSON(w, r, &v); err != nil || !validStudent(v) || v.NIM != nim {
			writeError(w, http.StatusBadRequest, "data mahasiswa tidak valid")
			return
		}
		result, err := s.db.ExecContext(r.Context(), `UPDATE mahasiswa SET nama=?,kota_asal=?,tanggal_lahir=?,angkatan=?,email=? WHERE nim=?`, v.Nama, v.Kota, v.TanggalLahir, v.Angkatan, v.Email, nim)
		if err != nil {
			writeDBError(w, err)
			return
		}
		if n, _ := result.RowsAffected(); n == 0 {
			writeError(w, http.StatusNotFound, "mahasiswa tidak ditemukan")
			return
		}
		s.audit(r, "UPDATE", "mahasiswa", nim, nil)
		writeJSON(w, http.StatusOK, v)
	case http.MethodDelete:
		res, err := s.db.ExecContext(r.Context(), `DELETE FROM mahasiswa WHERE nim=?`, nim)
		if err != nil {
			writeDBError(w, err)
			return
		}
		n, _ := res.RowsAffected()
		if n == 0 {
			writeError(w, http.StatusNotFound, "mahasiswa tidak ditemukan")
			return
		}
		s.audit(r, "DELETE", "mahasiswa", nim, nil)
		w.WriteHeader(http.StatusNoContent)
	default:
		writeError(w, http.StatusMethodNotAllowed, "method tidak diizinkan")
	}
}

func (s *server) decryptNIK(w http.ResponseWriter, r *http.Request) {
	if !allowRole(w, r, "admin") {
		return
	}
	var ciphertext []byte
	if err := s.db.QueryRowContext(r.Context(), `SELECT nik_ciphertext FROM mahasiswa WHERE nim=?`, r.PathValue("nim")).Scan(&ciphertext); err != nil {
		writeDBError(w, err)
		return
	}
	plain, err := cryptoutil.Decrypt(s.encKey, ciphertext)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "data terenkripsi tidak dapat dibuka")
		return
	}
	s.audit(r, "DECRYPT", "mahasiswa.nik", r.PathValue("nim"), nil)
	writeJSON(w, http.StatusOK, map[string]string{"nim": r.PathValue("nim"), "nik_demo": string(plain)})
}

func (s *server) courses(w http.ResponseWriter, r *http.Request) {
	if !allowRole(w, r, "admin", "operator") {
		return
	}
	if r.Method == http.MethodPost {
		var v course
		if err := decodeJSON(w, r, &v); err != nil || !validCourse(v) {
			writeError(w, http.StatusBadRequest, "data mata kuliah tidak valid")
			return
		}
		_, err := s.db.ExecContext(r.Context(), `INSERT INTO mata_kuliah (kode_mk,nama_mk,sks,semester) VALUES (?,?,?,?)`, v.Kode, v.Nama, v.SKS, v.Semester)
		if err != nil {
			writeDBError(w, err)
			return
		}
		s.audit(r, "INSERT", "mata_kuliah", v.Kode, nil)
		writeJSON(w, http.StatusCreated, v)
		return
	}
	page, limit := pageParams(r)
	q := "%" + strings.TrimSpace(r.URL.Query().Get("q")) + "%"
	rows, err := s.db.QueryContext(r.Context(), `SELECT kode_mk,nama_mk,sks,semester FROM mata_kuliah
		WHERE kode_mk LIKE ? OR nama_mk LIKE ? ORDER BY kode_mk LIMIT ? OFFSET ?`, q, q, limit, (page-1)*limit)
	if err != nil {
		writeDBError(w, err)
		return
	}
	defer rows.Close()
	items := make([]course, 0)
	for rows.Next() {
		var v course
		if err := rows.Scan(&v.Kode, &v.Nama, &v.SKS, &v.Semester); err != nil {
			writeDBError(w, err)
			return
		}
		items = append(items, v)
	}
	writeJSON(w, http.StatusOK, map[string]any{"page": page, "limit": limit, "items": items})
}

func (s *server) courseByCode(w http.ResponseWriter, r *http.Request) {
	if !allowRole(w, r, "admin", "operator") {
		return
	}
	kode := r.PathValue("kode")
	switch r.Method {
	case http.MethodPut:
		var v course
		if err := decodeJSON(w, r, &v); err != nil || !validCourse(v) || v.Kode != kode {
			writeError(w, http.StatusBadRequest, "data mata kuliah tidak valid")
			return
		}
		res, err := s.db.ExecContext(r.Context(), `UPDATE mata_kuliah SET nama_mk=?,sks=?,semester=? WHERE kode_mk=?`, v.Nama, v.SKS, v.Semester, kode)
		if err != nil {
			writeDBError(w, err)
			return
		}
		if n, _ := res.RowsAffected(); n == 0 {
			writeError(w, http.StatusNotFound, "mata kuliah tidak ditemukan")
			return
		}
		s.audit(r, "UPDATE", "mata_kuliah", kode, nil)
		writeJSON(w, http.StatusOK, v)
	case http.MethodDelete:
		res, err := s.db.ExecContext(r.Context(), `DELETE FROM mata_kuliah WHERE kode_mk=?`, kode)
		if err != nil {
			writeDBError(w, err)
			return
		}
		if n, _ := res.RowsAffected(); n == 0 {
			writeError(w, http.StatusNotFound, "mata kuliah tidak ditemukan")
			return
		}
		s.audit(r, "DELETE", "mata_kuliah", kode, nil)
		w.WriteHeader(http.StatusNoContent)
	default:
		writeError(w, http.StatusMethodNotAllowed, "method tidak diizinkan")
	}
}

func (s *server) krsSearch(w http.ResponseWriter, r *http.Request) {
	page, limit := pageParams(r)
	filters := []string{"(k.nim LIKE ? OR m.nama LIKE ? OR k.kode_mk LIKE ?)"}
	args := []any{"%" + r.URL.Query().Get("q") + "%", "%" + r.URL.Query().Get("q") + "%", "%" + r.URL.Query().Get("q") + "%"}
	if year := r.URL.Query().Get("tahun_ajaran"); year != "" {
		filters = append(filters, "k.tahun_ajaran = ?")
		args = append(args, year)
	}
	if status := r.URL.Query().Get("status"); status != "" {
		filters = append(filters, "k.status_kelulusan = ?")
		args = append(args, status)
	}
	current := currentSession(r)
	if current.role == "mahasiswa" {
		filters = append(filters, "k.nim = ?")
		args = append(args, current.nim.String)
	} else if !allowRole(w, r, "admin", "operator", "dosen") {
		return
	}
	args = append(args, limit, (page-1)*limit)
	query := `SELECT k.id_krs,k.nim,m.nama,k.kode_mk,mk.nama_mk,k.tahun_ajaran,k.nilai_angka,k.status_kelulusan
		FROM krs k JOIN mahasiswa m ON m.nim=k.nim JOIN mata_kuliah mk ON mk.kode_mk=k.kode_mk WHERE ` + strings.Join(filters, " AND ") +
		` ORDER BY k.id_krs DESC LIMIT ? OFFSET ?`
	rows, err := s.db.QueryContext(r.Context(), query, args...)
	if err != nil {
		writeDBError(w, err)
		return
	}
	defer rows.Close()
	items := make([]map[string]any, 0)
	for rows.Next() {
		var id int64
		var nim, nama, kode, namaMK, year, status string
		var grade sql.NullFloat64
		if err := rows.Scan(&id, &nim, &nama, &kode, &namaMK, &year, &grade, &status); err != nil {
			writeDBError(w, err)
			return
		}
		items = append(items, map[string]any{"id": id, "nim": nim, "nama": nama, "kode_mk": kode, "nama_mk": namaMK, "tahun_ajaran": year, "nilai": nullableFloat(grade), "status": status})
	}
	writeJSON(w, http.StatusOK, map[string]any{"page": page, "limit": limit, "items": items})
}

func (s *server) submitKRS(w http.ResponseWriter, r *http.Request) {
	current := currentSession(r)
	if !allowRole(w, r, "mahasiswa", "operator", "admin") {
		return
	}
	var in struct {
		NIM         string   `json:"nim"`
		TahunAjaran string   `json:"tahun_ajaran"`
		Semester    int      `json:"semester"`
		KodeMK      []string `json:"kode_mk"`
	}
	if err := decodeJSON(w, r, &in); err != nil {
		writeError(w, http.StatusBadRequest, "data pengajuan tidak valid")
		return
	}
	if current.role == "mahasiswa" {
		in.NIM = current.nim.String
	}
	if in.NIM == "" || in.TahunAjaran == "" || in.Semester < 1 || in.Semester > 2 || len(in.KodeMK) < 1 || len(in.KodeMK) > 10 {
		writeError(w, http.StatusBadRequest, "NIM, periode, semester, dan 1–10 mata kuliah harus diisi")
		return
	}
	tx, err := s.db.BeginTx(r.Context(), nil)
	if err != nil {
		writeDBError(w, err)
		return
	}
	defer tx.Rollback()
	result, err := tx.ExecContext(r.Context(), `INSERT INTO pengajuan_krs (nim,tahun_ajaran,semester,status_pengajuan) VALUES (?,?,?,'DIAJUKAN')`, in.NIM, in.TahunAjaran, in.Semester)
	if err != nil {
		var dbErr *mysql.MySQLError
		if errors.As(err, &dbErr) {
			switch dbErr.Number {
			case 1452:
				writeError(w, http.StatusBadRequest, "NIM mahasiswa tidak ditemukan pada database aplikasi")
				return
			case 1062:
				writeError(w, http.StatusConflict, "mahasiswa sudah memiliki pengajuan KRS pada tahun ajaran dan semester tersebut")
				return
			}
		}
		writeDBError(w, err)
		return
	}
	id, err := result.LastInsertId()
	if err != nil {
		writeDBError(w, err)
		return
	}
	seen := make(map[string]bool)
	for _, kode := range in.KodeMK {
		if seen[kode] {
			writeError(w, http.StatusBadRequest, "mata kuliah duplikat pada pengajuan")
			return
		}
		seen[kode] = true
		if _, err := tx.ExecContext(r.Context(), `INSERT INTO krs (id_pengajuan,nim,kode_mk,tahun_ajaran,status_kelulusan)
			VALUES (?,?,?,?, 'MENUNGGU')`, id, in.NIM, kode, in.TahunAjaran); err != nil {
			var dbErr *mysql.MySQLError
			if errors.As(err, &dbErr) && dbErr.Number == 1452 && strings.Contains(dbErr.Message, "fk_krs_mata_kuliah") {
				writeError(w, http.StatusBadRequest, "kode mata kuliah tidak ditemukan pada database aplikasi")
				return
			}
			writeDBError(w, err)
			return
		}
	}
	if err := insertAuditTx(r.Context(), tx, current.userID, "SUBMIT_KRS", "pengajuan_krs", strconv.FormatInt(id, 10)); err != nil {
		writeDBError(w, err)
		return
	}
	if err := tx.Commit(); err != nil {
		writeDBError(w, err)
		return
	}
	writeJSON(w, http.StatusCreated, map[string]any{"id_pengajuan": id, "jumlah_mata_kuliah": len(in.KodeMK), "status": "DIAJUKAN"})
}

func (s *server) krsReport(w http.ResponseWriter, r *http.Request) {
	if !allowRole(w, r, "admin", "operator", "dosen") {
		return
	}
	rows, err := s.db.QueryContext(r.Context(), `SELECT tahun_ajaran,status_kelulusan,COUNT(*),ROUND(AVG(nilai_angka),2)
		FROM krs GROUP BY tahun_ajaran,status_kelulusan HAVING COUNT(*) >= 3
		ORDER BY tahun_ajaran,status_kelulusan`)
	if err != nil {
		writeDBError(w, err)
		return
	}
	defer rows.Close()
	items := make([]map[string]any, 0)
	for rows.Next() {
		var year, status string
		var count int64
		var avg sql.NullFloat64
		if err := rows.Scan(&year, &status, &count, &avg); err != nil {
			writeDBError(w, err)
			return
		}
		items = append(items, map[string]any{"tahun_ajaran": year, "status": status, "jumlah": count, "rata_rata_nilai": nullableFloat(avg)})
	}
	writeJSON(w, http.StatusOK, items)
}

type student struct {
	NIM          string `json:"nim"`
	Nama         string `json:"nama"`
	Kota         string `json:"kota_asal"`
	TanggalLahir string `json:"tanggal_lahir"`
	Angkatan     int    `json:"angkatan"`
	Email        string `json:"email"`
}

type course struct {
	Kode     string `json:"kode_mk"`
	Nama     string `json:"nama_mk"`
	SKS      int    `json:"sks"`
	Semester int    `json:"semester"`
}

func validStudent(v student) bool {
	_, dateErr := time.Parse("2006-01-02", v.TanggalLahir)
	return len(v.NIM) > 0 && len(v.NIM) <= 15 && strings.TrimSpace(v.Nama) != "" && strings.TrimSpace(v.Kota) != "" && dateErr == nil && v.Angkatan >= 2000 && v.Angkatan <= 2100 && strings.Contains(v.Email, "@")
}

func validCourse(v course) bool {
	return len(v.Kode) > 0 && len(v.Kode) <= 10 && strings.TrimSpace(v.Nama) != "" && v.SKS >= 1 && v.SKS <= 6 && v.Semester >= 1 && v.Semester <= 14
}

func (s *server) audit(r *http.Request, action, object, objectID string, detail any) {
	var encoded any
	if detail != nil {
		b, _ := json.Marshal(detail)
		encoded = string(b)
	}
	_, err := s.db.ExecContext(r.Context(), `INSERT INTO audit_log (id_user,aksi,objek,id_objek,rincian) VALUES (?,?,?,?,?)`, currentSession(r).userID, action, object, objectID, encoded)
	if err != nil {
		log.Printf("audit insert gagal: %v", err)
	}
}

func insertAuditTx(ctx context.Context, tx *sql.Tx, userID int64, action, object, objectID string) error {
	_, err := tx.ExecContext(ctx, `INSERT INTO audit_log (id_user,aksi,objek,id_objek) VALUES (?,?,?,?)`, userID, action, object, objectID)
	return err
}

func allowRole(w http.ResponseWriter, r *http.Request, roles ...string) bool {
	current := currentSession(r)
	for _, role := range roles {
		if current.role == role {
			return true
		}
	}
	writeError(w, http.StatusForbidden, "role tidak memiliki izin untuk operasi ini")
	return false
}

func currentSession(r *http.Request) session {
	v, _ := r.Context().Value(sessionKey).(session)
	return v
}

func decodeJSON(w http.ResponseWriter, r *http.Request, dst any) error {
	r.Body = http.MaxBytesReader(w, r.Body, 1<<20)
	decoder := json.NewDecoder(r.Body)
	decoder.DisallowUnknownFields()
	return decoder.Decode(dst)
}

func pageParams(r *http.Request) (int, int) {
	page, _ := strconv.Atoi(r.URL.Query().Get("page"))
	limit, _ := strconv.Atoi(r.URL.Query().Get("limit"))
	if page < 1 {
		page = 1
	}
	if limit < 1 {
		limit = 25
	}
	if limit > 100 {
		limit = 100
	}
	return page, limit
}

func writeJSON(w http.ResponseWriter, status int, value any) {
	w.Header().Set("Content-Type", "application/json; charset=utf-8")
	w.WriteHeader(status)
	_ = json.NewEncoder(w).Encode(value)
}

func writeError(w http.ResponseWriter, status int, message string) {
	writeJSON(w, status, map[string]string{"error": message})
}

func writeDBError(w http.ResponseWriter, err error) {
	log.Printf("database error: %v", err)
	if errors.Is(err, context.DeadlineExceeded) {
		writeError(w, http.StatusGatewayTimeout, "permintaan database melewati batas waktu")
		return
	}
	writeError(w, http.StatusConflict, "operasi database gagal; periksa data atau relasi yang digunakan")
}

func nullableFloat(v sql.NullFloat64) any {
	if !v.Valid {
		return nil
	}
	return v.Float64
}

func nullableString(v sql.NullString) any {
	if !v.Valid {
		return nil
	}
	return v.String
}

func securityHeaders(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("X-Content-Type-Options", "nosniff")
		w.Header().Set("X-Frame-Options", "DENY")
		w.Header().Set("Referrer-Policy", "same-origin")
		next.ServeHTTP(w, r)
	})
}

func randomToken() (string, error) {
	var b [32]byte
	if _, err := rand.Read(b[:]); err != nil {
		return "", err
	}
	return hex.EncodeToString(b[:]), nil
}

func envInt(name string, fallback int) int {
	if value := os.Getenv(name); value != "" {
		if parsed, err := strconv.Atoi(value); err == nil && parsed > 0 {
			return parsed
		}
	}
	return fallback
}

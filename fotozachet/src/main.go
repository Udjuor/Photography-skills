package main

import (
	"archive/zip"
	"bytes"
	_ "embed"
	"encoding/json"
	"encoding/xml"
	"fmt"
	"io"
	"net"
	"net/http"
	"os"
	"os/exec"
	"path/filepath"
	"regexp"
	"runtime"
	"strings"
	"sync"
	"time"
)

//go:embed index.html
var indexHTML []byte

// Каталог аттестаций ПМ.01 по рабочей программе (собирается generator/fotozachet_catalog.js)
//
//go:embed catalog.json
var catalogJSON []byte

const port = "17845"

var (
	dataDir  string
	dataFile string
	mu       sync.Mutex
)

var version = "dev"

func main() {
	base, err := os.UserConfigDir()
	if err != nil {
		base = "."
	}
	dataDir = filepath.Join(base, "Turgutu")
	migrateOldData(filepath.Join(base, "FotoZachet"))
	os.MkdirAll(dataDir, 0o755)
	dataFile = filepath.Join(dataDir, "data.json")

	addr := "127.0.0.1:" + port
	url := "http://" + addr + "/"
	logf("запуск, версия %s", version)
	ln, err := net.Listen("tcp", addr)
	if err != nil {
		// Уже открыто окно «Turgutu:» — показываем его и выходим.
		if activateExisting() {
			logf("найдено открытое окно — показываем его")
			return
		}
		// Порт занят старой (браузерной) или зависшей копией — просим её закрыться.
		logf("порт %s занят, закрываем прежнюю копию", port)
		cl := &http.Client{Timeout: 2 * time.Second}
		if resp, e := cl.Get(url + "api/quit"); e == nil {
			resp.Body.Close()
		}
		for i := 0; i < 25 && err != nil; i++ {
			time.Sleep(200 * time.Millisecond)
			ln, err = net.Listen("tcp", addr)
		}
		if err != nil {
			// Порт занят чем-то другим — берём любой свободный.
			ln, err = net.Listen("tcp", "127.0.0.1:0")
			if err != nil {
				logf("не удалось открыть порт: %v", err)
				alreadyRunning(url)
				return
			}
			addr = ln.Addr().String()
			url = "http://" + addr + "/"
			logf("используем порт %s", addr)
		}
	}

	mux := http.NewServeMux()
	mux.HandleFunc("/", func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "text/html; charset=utf-8")
		w.Header().Set("Cache-Control", "no-store")
		w.Write(indexHTML)
	})
	mux.HandleFunc("/api/state", handleState)
	mux.HandleFunc("/api/catalog", func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "application/json")
		w.Write(catalogJSON)
	})
	mux.HandleFunc("/api/import", handleImport)
	mux.HandleFunc("/api/protocol", handleProtocol)
	mux.HandleFunc("/api/backup", handleBackup)
	mux.HandleFunc("/api/open-folder", func(w http.ResponseWriter, r *http.Request) {
		dir := protocolsDir()
		if r.URL.Query().Get("what") == "backup" {
			dir = backupsDir()
		}
		os.MkdirAll(dir, 0o755)
		openPath(dir)
		w.Write([]byte("ok"))
	})
	mux.HandleFunc("/api/version", func(w http.ResponseWriter, r *http.Request) { w.Write([]byte(version)) })
	mux.HandleFunc("/api/quit", func(w http.ResponseWriter, r *http.Request) {
		w.Write([]byte("ok"))
		go func() { time.Sleep(300 * time.Millisecond); os.Exit(0) }()
	})
	go http.Serve(ln, mux)
	runUI(url)
	logf("окно закрыто, выход")
	os.Exit(0)
}

// logf пишет журнал запуска в %APPDATA%\\Turgutu\\log.txt — для поиска неполадок.
func logf(format string, a ...any) {
	f, err := os.OpenFile(filepath.Join(dataDir, "log.txt"), os.O_CREATE|os.O_APPEND|os.O_WRONLY, 0o644)
	if err != nil {
		return
	}
	defer f.Close()
	fmt.Fprintf(f, "%s  %s\n", time.Now().Format("2006-01-02 15:04:05"), fmt.Sprintf(format, a...))
}

func protocolsDir() string { return filepath.Join(documentsDir(), "Протоколы зачётов") }
func backupsDir() string {
	return filepath.Join(documentsDir(), "Turgutu — резервные копии")
}

// migrateOldData переносит данные прежней версии (ФотоЗачёт, папка FotoZachet) при первом запуске «Turgutu:».
func migrateOldData(old string) {
	if _, err := os.Stat(filepath.Join(dataDir, "data.json")); err == nil {
		return
	}
	entries, err := os.ReadDir(old)
	if err != nil {
		return
	}
	os.MkdirAll(dataDir, 0o755)
	for _, e := range entries {
		if e.IsDir() || !strings.HasSuffix(e.Name(), ".json") {
			continue
		}
		if b, err := os.ReadFile(filepath.Join(old, e.Name())); err == nil {
			os.WriteFile(filepath.Join(dataDir, e.Name()), b, 0o644)
		}
	}
	logf("данные перенесены из %s", old)
}

func openPath(p string) {
	switch runtime.GOOS {
	case "windows":
		exec.Command("explorer", p).Start()
	case "darwin":
		exec.Command("open", p).Start()
	default:
		exec.Command("xdg-open", p).Start()
	}
}

func openBrowser(url string) {
	switch runtime.GOOS {
	case "windows":
		exec.Command("rundll32", "url.dll,FileProtocolHandler", url).Start()
	case "darwin":
		exec.Command("open", url).Start()
	default:
		exec.Command("xdg-open", url).Start()
	}
}

// ---------- хранение ----------
func handleState(w http.ResponseWriter, r *http.Request) {
	mu.Lock()
	defer mu.Unlock()
	if r.Method == http.MethodGet {
		b, err := os.ReadFile(dataFile)
		if err != nil {
			b = []byte("null")
		}
		w.Header().Set("Content-Type", "application/json")
		w.Write(b)
		return
	}
	body, err := io.ReadAll(io.LimitReader(r.Body, 50<<20))
	if err != nil || !json.Valid(body) {
		http.Error(w, "bad json", 400)
		return
	}
	// резервная копия раз в день
	bak := filepath.Join(dataDir, "backup_"+time.Now().Format("2006-01-02")+".json")
	if _, err := os.Stat(bak); os.IsNotExist(err) {
		if old, err := os.ReadFile(dataFile); err == nil {
			os.WriteFile(bak, old, 0o644)
		}
	}
	tmp := dataFile + ".tmp"
	if err := os.WriteFile(tmp, body, 0o644); err != nil {
		http.Error(w, err.Error(), 500)
		return
	}
	os.Rename(tmp, dataFile)
	w.Write([]byte("ok"))
}

func handleBackup(w http.ResponseWriter, r *http.Request) {
	mu.Lock()
	b, _ := os.ReadFile(dataFile)
	mu.Unlock()
	dir := backupsDir()
	os.MkdirAll(dir, 0o755)
	f := filepath.Join(dir, "fotozachet_backup_"+time.Now().Format("2006-01-02_15-04")+".json")
	if err := os.WriteFile(f, b, 0o644); err != nil {
		http.Error(w, err.Error(), 500)
		return
	}
	openPath(dir)
	w.Write([]byte(f))
}

// ---------- импорт билетов ----------
type Ticket struct {
	N int      `json:"n"`
	Q []string `json:"q"`
}

var reTicket = regexp.MustCompile(`(?i)^\s*билет\s*№?\s*(\d+)`)
var reNum = regexp.MustCompile(`^\s*\d+\s*[.)]\s*`)
var reStop = regexp.MustCompile(`(?i)^\s*(критерии|литература|приложение)`)

func handleImport(w http.ResponseWriter, r *http.Request) {
	r.ParseMultipartForm(30 << 20)
	f, hdr, err := r.FormFile("file")
	if err != nil {
		http.Error(w, "нет файла", 400)
		return
	}
	defer f.Close()
	data, _ := io.ReadAll(f)
	var lines []string
	name := strings.ToLower(hdr.Filename)
	if strings.HasSuffix(name, ".docx") {
		lines, err = docxParagraphs(data)
		if err != nil {
			http.Error(w, "не удалось прочитать docx: "+err.Error(), 400)
			return
		}
	} else {
		txt := strings.ReplaceAll(string(data), "\r\n", "\n")
		lines = strings.Split(txt, "\n")
	}
	tickets := parseTickets(lines)
	w.Header().Set("Content-Type", "application/json")
	json.NewEncoder(w).Encode(tickets)
}

func parseTickets(lines []string) []Ticket {
	var out []Ticket
	var cur *Ticket
	for _, ln := range lines {
		s := strings.TrimSpace(ln)
		if s == "" {
			continue
		}
		if m := reTicket.FindStringSubmatch(s); m != nil {
			var n int
			fmt.Sscan(m[1], &n)
			out = append(out, Ticket{N: n})
			cur = &out[len(out)-1]
			// вопрос на той же строке после номера
			rest := strings.TrimSpace(s[len(m[0]):])
			rest = strings.TrimLeft(rest, ".:—- ")
			if rest != "" {
				cur.Q = append(cur.Q, reNum.ReplaceAllString(rest, ""))
			}
			continue
		}
		if cur == nil {
			continue
		}
		if reStop.MatchString(s) && len(s) < 60 {
			cur = nil
			continue
		}
		cur.Q = append(cur.Q, reNum.ReplaceAllString(s, ""))
	}
	res := out[:0]
	for _, t := range out {
		if len(t.Q) > 0 {
			res = append(res, t)
		}
	}
	return res
}

func docxParagraphs(data []byte) ([]string, error) {
	zr, err := zip.NewReader(bytes.NewReader(data), int64(len(data)))
	if err != nil {
		return nil, err
	}
	var doc *zip.File
	for _, f := range zr.File {
		if f.Name == "word/document.xml" {
			doc = f
		}
	}
	if doc == nil {
		return nil, fmt.Errorf("нет word/document.xml")
	}
	rc, err := doc.Open()
	if err != nil {
		return nil, err
	}
	defer rc.Close()
	dec := xml.NewDecoder(rc)
	var lines []string
	var sb strings.Builder
	inT := false
	for {
		tok, err := dec.Token()
		if err == io.EOF {
			break
		}
		if err != nil {
			return nil, err
		}
		switch t := tok.(type) {
		case xml.StartElement:
			if t.Name.Local == "t" {
				inT = true
			} else if t.Name.Local == "tab" {
				sb.WriteString(" ")
			} else if t.Name.Local == "br" {
				lines = append(lines, sb.String())
				sb.Reset()
			}
		case xml.EndElement:
			if t.Name.Local == "t" {
				inT = false
			} else if t.Name.Local == "p" {
				lines = append(lines, sb.String())
				sb.Reset()
			}
		case xml.CharData:
			if inT {
				sb.Write(t)
			}
		}
	}
	return lines, nil
}

// ---------- протокол в Word ----------
type ProtoRow struct {
	N       int    `json:"n"`
	Name    string `json:"name"`
	Ticket  string `json:"ticket"`
	Time    string `json:"time"`
	Grade   string `json:"grade"`
	Comment string `json:"comment"`
}
type Proto struct {
	College    string      `json:"college"`
	Title      string      `json:"title"`
	Discipline string      `json:"discipline"`
	Group      string      `json:"group"`
	Set        string      `json:"set"`
	Date       string      `json:"date"`
	Teacher    string      `json:"teacher"`
	Commission string      `json:"commission"`
	Subject    string      `json:"subject"` // строка «по МДК …» / «по практике …»; если пусто — «по дисциплине «…»»
	Info       string      `json:"info"`    // строка «Группа … семестр …»; если пусто — группа и набор билетов
	Rows       []ProtoRow  `json:"rows"`
	Summary    []string    `json:"summary"`
	FileName   string      `json:"fileName"`
	Practical  *PracTable  `json:"practical"` // прежний формат (одна таблица)
	Tables     []PracTable `json:"tables"`    // дополнительные таблицы под протоколом
}

// PracTable — таблица баллов практической части (оценочный лист по критериям).
type PracTable struct {
	Title string     `json:"title"`
	Head  []string   `json:"head"`
	Rows  [][]string `json:"rows"`
	Note  []string   `json:"note"`
}

func esc(s string) string {
	var b bytes.Buffer
	xml.EscapeText(&b, []byte(s))
	return b.String()
}

func para(text string, bold bool, size int, align string) string {
	ppr := ""
	if align != "" {
		ppr = `<w:pPr><w:jc w:val="` + align + `"/><w:spacing w:after="80"/></w:pPr>`
	} else {
		ppr = `<w:pPr><w:spacing w:after="80"/></w:pPr>`
	}
	b := ""
	if bold {
		b = "<w:b/>"
	}
	return `<w:p>` + ppr + `<w:r><w:rPr><w:rFonts w:ascii="Times New Roman" w:hAnsi="Times New Roman" w:cs="Times New Roman"/>` + b +
		fmt.Sprintf(`<w:sz w:val="%d"/><w:szCs w:val="%d"/>`, size, size) + `</w:rPr><w:t xml:space="preserve">` + esc(text) + `</w:t></w:r></w:p>`
}

func tcell(text string, w int, bold bool, shade bool) string {
	sh := ""
	if shade {
		sh = `<w:shd w:val="clear" w:color="auto" w:fill="E7E6E6"/>`
	}
	return fmt.Sprintf(`<w:tc><w:tcPr><w:tcW w:w="%d" w:type="dxa"/>%s</w:tcPr>`, w, sh) + para(text, bold, 22, "") + `</w:tc>`
}

func handleProtocol(w http.ResponseWriter, r *http.Request) {
	var p Proto
	if err := json.NewDecoder(r.Body).Decode(&p); err != nil {
		http.Error(w, "bad json", 400)
		return
	}
	widths := []int{500, 3300, 1100, 1100, 1500, 2355}
	head := []string{"№", "Фамилия, имя студента", "№ билета", "Время", "Оценка", "Примечание"}
	var body strings.Builder
	body.WriteString(para(p.College, true, 24, "center"))
	body.WriteString(para(p.Title, true, 28, "center"))
	if p.Subject != "" {
		body.WriteString(para(p.Subject, false, 24, "center"))
	} else {
		body.WriteString(para("по дисциплине «"+p.Discipline+"»", false, 24, "center"))
	}
	if p.Info != "" {
		body.WriteString(para(p.Info, false, 24, ""))
	} else {
		body.WriteString(para("Группа: "+p.Group+"    Набор билетов: "+p.Set, false, 24, ""))
	}
	body.WriteString(para("Дата проведения: "+p.Date, false, 24, ""))
	body.WriteString(para("Преподаватель: "+p.Teacher, false, 24, ""))
	if p.Commission != "" {
		body.WriteString(para("Члены комиссии: "+p.Commission, false, 24, ""))
	}
	body.WriteString(`<w:tbl><w:tblPr><w:tblW w:w="9855" w:type="dxa"/><w:tblBorders>`)
	for _, s := range []string{"top", "left", "bottom", "right", "insideH", "insideV"} {
		body.WriteString(`<w:` + s + ` w:val="single" w:sz="4" w:space="0" w:color="000000"/>`)
	}
	body.WriteString(`</w:tblBorders><w:tblCellMar><w:left w:w="80" w:type="dxa"/><w:right w:w="80" w:type="dxa"/></w:tblCellMar></w:tblPr><w:tblGrid>`)
	for _, x := range widths {
		body.WriteString(fmt.Sprintf(`<w:gridCol w:w="%d"/>`, x))
	}
	body.WriteString(`</w:tblGrid><w:tr><w:trPr><w:tblHeader/></w:trPr>`)
	for i, h := range head {
		body.WriteString(tcell(h, widths[i], true, true))
	}
	body.WriteString(`</w:tr>`)
	for _, row := range p.Rows {
		body.WriteString(`<w:tr><w:trPr><w:cantSplit/></w:trPr>`)
		vals := []string{fmt.Sprint(row.N), row.Name, row.Ticket, row.Time, row.Grade, row.Comment}
		for i, v := range vals {
			body.WriteString(tcell(v, widths[i], false, false))
		}
		body.WriteString(`</w:tr>`)
	}
	body.WriteString(`</w:tbl>`)
	body.WriteString(para("", false, 24, ""))
	for _, s := range p.Summary {
		body.WriteString(para(s, false, 24, ""))
	}
	tables := p.Tables
	if p.Practical != nil {
		tables = append(tables, *p.Practical)
	}
	for _, pt := range tables {
		if len(pt.Head) == 0 {
			continue
		}
		body.WriteString(para("", false, 24, ""))
		body.WriteString(para(pt.Title, true, 24, ""))
		// № — узкий, ФИО — широкий, остальные поровну
		pw := make([]int, len(pt.Head))
		rest := 9855
		if len(pw) > 2 {
			pw[0], pw[1] = 400, 2300
			rest -= 2700
			for i := 2; i < len(pw); i++ {
				pw[i] = rest / (len(pw) - 2)
			}
		} else {
			for i := range pw {
				pw[i] = rest / len(pw)
			}
		}
		body.WriteString(`<w:tbl><w:tblPr><w:tblW w:w="9855" w:type="dxa"/><w:tblBorders>`)
		for _, s := range []string{"top", "left", "bottom", "right", "insideH", "insideV"} {
			body.WriteString(`<w:` + s + ` w:val="single" w:sz="4" w:space="0" w:color="000000"/>`)
		}
		body.WriteString(`</w:tblBorders><w:tblCellMar><w:left w:w="60" w:type="dxa"/><w:right w:w="60" w:type="dxa"/></w:tblCellMar></w:tblPr><w:tblGrid>`)
		for _, x := range pw {
			body.WriteString(fmt.Sprintf(`<w:gridCol w:w="%d"/>`, x))
		}
		body.WriteString(`</w:tblGrid><w:tr><w:trPr><w:tblHeader/></w:trPr>`)
		for i, h := range pt.Head {
			body.WriteString(tcell(h, pw[i], true, true))
		}
		body.WriteString(`</w:tr>`)
		for _, row := range pt.Rows {
			body.WriteString(`<w:tr><w:trPr><w:cantSplit/></w:trPr>`)
			for i := range pt.Head {
				v := ""
				if i < len(row) {
					v = row[i]
				}
				body.WriteString(tcell(v, pw[i], i == len(pt.Head)-1, false))
			}
			body.WriteString(`</w:tr>`)
		}
		body.WriteString(`</w:tbl>`)
		for _, n := range pt.Note {
			body.WriteString(para(n, false, 20, ""))
		}
	}
	body.WriteString(para("", false, 24, ""))
	body.WriteString(para("Преподаватель: ____________________ / "+p.Teacher+" /", false, 24, ""))
	if p.Commission != "" {
		body.WriteString(para("Члены комиссии: ____________________", false, 24, ""))
	}

	doc := `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>` + body.String() +
		`<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1134" w:right="850" w:bottom="1134" w:left="1201" w:header="709" w:footer="709" w:gutter="0"/></w:sectPr></w:body></w:document>`

	var buf bytes.Buffer
	zw := zip.NewWriter(&buf)
	add := func(name, content string) {
		f, _ := zw.Create(name)
		f.Write([]byte(content))
	}
	add("[Content_Types].xml", `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>`)
	add("_rels/.rels", `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>`)
	add("word/document.xml", doc)
	zw.Close()

	dir := protocolsDir()
	os.MkdirAll(dir, 0o755)
	out := filepath.Join(dir, safeName(p.FileName))
	if err := os.WriteFile(out, buf.Bytes(), 0o644); err != nil {
		http.Error(w, "Не удалось сохранить протокол: "+err.Error()+". Возможно, он открыт в Word — закройте его и повторите.", 500)
		return
	}
	if r.URL.Query().Get("open") == "1" {
		openFile(out)
	}
	w.Write([]byte(out))
}

func openFile(p string) {
	switch runtime.GOOS {
	case "windows":
		exec.Command("rundll32", "url.dll,FileProtocolHandler", p).Start()
	case "darwin":
		exec.Command("open", p).Start()
	default:
		exec.Command("xdg-open", p).Start()
	}
}

func safeName(s string) string {
	s = regexp.MustCompile(`[\\/:*?"<>|]`).ReplaceAllString(s, "_")
	if s == "" {
		s = "Протокол.docx"
	}
	return s
}

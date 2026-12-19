// «Свой кадр» — интеллектуальная игра по режиссуре, фотографии, операторскому
// и сценарному мастерству: два раунда на табло и капитанский раунд со ставками.
// Окно — WebView2 (Windows), интерфейс — index.html, встроенный в exe.
package main

import (
	_ "embed"
	"encoding/json"
	"fmt"
	"io"
	"net"
	"net/http"
	"os"
	"os/exec"
	"path/filepath"
	"regexp"
	"runtime"
	"sync"
	"time"
)

//go:embed index.html
var indexHTML []byte

// Встроенный пакет вопросов (можно изменить в программе на вкладке «Вопросы»)
//
//go:embed pack.json
var defaultPack []byte

const port = "17846"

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
	dataDir = filepath.Join(base, "SvoyKadr")
	os.MkdirAll(dataDir, 0o755)
	dataFile = filepath.Join(dataDir, "data.json")

	addr := "127.0.0.1:" + port
	url := "http://" + addr + "/"
	logf("запуск, версия %s", version)
	ln, err := net.Listen("tcp", addr)
	if err != nil {
		if activateExisting() {
			return
		}
		cl := &http.Client{Timeout: 2 * time.Second}
		if resp, e := cl.Get(url + "api/quit"); e == nil {
			resp.Body.Close()
		}
		for i := 0; i < 25 && err != nil; i++ {
			time.Sleep(200 * time.Millisecond)
			ln, err = net.Listen("tcp", addr)
		}
		if err != nil {
			ln, err = net.Listen("tcp", "127.0.0.1:0")
			if err != nil {
				logf("не удалось открыть порт: %v", err)
				alreadyRunning(url)
				return
			}
			addr = ln.Addr().String()
			url = "http://" + addr + "/"
		}
	}

	mux := http.NewServeMux()
	mux.HandleFunc("/", func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "text/html; charset=utf-8")
		w.Header().Set("Cache-Control", "no-store")
		w.Write(indexHTML)
	})
	mux.HandleFunc("/api/state", handleState)
	mux.HandleFunc("/api/default-pack", func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "application/json")
		w.Write(defaultPack)
	})
	mux.HandleFunc("/api/save", handleSave)
	mux.HandleFunc("/api/open-folder", func(w http.ResponseWriter, r *http.Request) {
		dir := filepath.Join(gameDir(), safeName(r.URL.Query().Get("sub")))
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
	os.Exit(0)
}

func gameDir() string { return filepath.Join(documentsDir(), "Свой кадр") }

func logf(format string, a ...any) {
	f, err := os.OpenFile(filepath.Join(dataDir, "log.txt"), os.O_CREATE|os.O_APPEND|os.O_WRONLY, 0o644)
	if err != nil {
		return
	}
	defer f.Close()
	fmt.Fprintf(f, "%s  %s\n", time.Now().Format("2006-01-02 15:04:05"), fmt.Sprintf(format, a...))
}

// handleState хранит всё состояние (команды, вопросы, ход игры) в одном JSON.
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

// handleSave сохраняет файл (итоги игры, пакет вопросов) в «Документы\Свой кадр\<папка>» и открывает его.
func handleSave(w http.ResponseWriter, r *http.Request) {
	var req struct {
		Sub     string `json:"sub"`
		Name    string `json:"name"`
		Content string `json:"content"`
		Open    string `json:"open"` // "file" | "folder"
	}
	if err := json.NewDecoder(io.LimitReader(r.Body, 50<<20)).Decode(&req); err != nil {
		http.Error(w, "bad json", 400)
		return
	}
	dir := filepath.Join(gameDir(), safeName(req.Sub))
	os.MkdirAll(dir, 0o755)
	p := filepath.Join(dir, safeName(req.Name))
	content := req.Content
	if filepath.Ext(p) == ".txt" {
		content = "\ufeff" + content // BOM, чтобы Блокнот точно открыл кириллицу
	}
	if err := os.WriteFile(p, []byte(content), 0o644); err != nil {
		http.Error(w, err.Error(), 500)
		return
	}
	if req.Open == "file" {
		openFile(p)
	} else {
		openPath(dir)
	}
	w.Write([]byte(p))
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

func openFile(p string) {
	switch runtime.GOOS {
	case "windows":
		exec.Command("rundll32", "url.dll,FileProtocolHandler", p).Start()
	default:
		openPath(p)
	}
}

func openBrowser(url string) { openFile(url) }

func safeName(s string) string {
	s = regexp.MustCompile(`[\\/:*?"<>|]`).ReplaceAllString(s, "_")
	if s == "" {
		s = "_"
	}
	return s
}

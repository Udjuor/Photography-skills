//go:build windows

package main

import (
	"os"
	"path/filepath"
	"syscall"
	"unsafe"

	webview2 "github.com/jchv/go-webview2"
)

var (
	user32      = syscall.NewLazyDLL("user32.dll")
	shell32     = syscall.NewLazyDLL("shell32.dll")
	ole32       = syscall.NewLazyDLL("ole32.dll")
	procMsgBox  = user32.NewProc("MessageBoxW")
	procKnown   = shell32.NewProc("SHGetKnownFolderPath")
	procMemFree = ole32.NewProc("CoTaskMemFree")
	procFindWin = user32.NewProc("FindWindowW")
	procShowWin = user32.NewProc("ShowWindow")
	procSetFg   = user32.NewProc("SetForegroundWindow")
)

// activateExisting находит открытое окно ФотоЗачёта, разворачивает его и выводит на передний план.
func activateExisting() bool {
	cls, _ := syscall.UTF16PtrFromString("webview")
	title, _ := syscall.UTF16PtrFromString("ФотоЗачёт")
	h, _, _ := procFindWin.Call(uintptr(unsafe.Pointer(cls)), uintptr(unsafe.Pointer(title)))
	if h == 0 {
		return false
	}
	procShowWin.Call(h, 9) // SW_RESTORE
	procSetFg.Call(h)
	return true
}

func messageBox(title, text string) {
	t, _ := syscall.UTF16PtrFromString(text)
	c, _ := syscall.UTF16PtrFromString(title)
	procMsgBox.Call(0, uintptr(unsafe.Pointer(t)), uintptr(unsafe.Pointer(c)), 0x40) // MB_ICONINFORMATION
}

func alreadyRunning(url string) {
	messageBox("ФотоЗачёт", "Не удалось запустить программу: нет свободного сетевого порта на этом компьютере.\n"+
		"Перезагрузите компьютер и попробуйте снова.")
}

type guid struct {
	Data1 uint32
	Data2 uint16
	Data3 uint16
	Data4 [8]byte
}

// FOLDERID_Documents {FDD39AD0-238F-46AF-ADB4-6C85480369C7}
var folderDocuments = guid{0xFDD39AD0, 0x238F, 0x46AF, [8]byte{0xAD, 0xB4, 0x6C, 0x85, 0x48, 0x03, 0x69, 0xC7}}

// documentsDir возвращает настоящую папку «Документы» (в том числе перенесённую в OneDrive).
func documentsDir() string {
	var p *uint16
	r, _, _ := procKnown.Call(uintptr(unsafe.Pointer(&folderDocuments)), 0, 0, uintptr(unsafe.Pointer(&p)))
	if r == 0 && p != nil {
		defer procMemFree.Call(uintptr(unsafe.Pointer(p)))
		var buf []uint16
		for ptr := unsafe.Pointer(p); ; ptr = unsafe.Add(ptr, 2) {
			ch := *(*uint16)(ptr)
			if ch == 0 {
				break
			}
			buf = append(buf, ch)
		}
		return syscall.UTF16ToString(buf)
	}
	home, _ := os.UserHomeDir()
	return filepath.Join(home, "Documents")
}

func runUI(url string) {
	local := os.Getenv("LOCALAPPDATA")
	if local == "" {
		local = dataDir
	}
	w := webview2.NewWithOptions(webview2.WebViewOptions{
		Debug:     false,
		AutoFocus: true,
		DataPath:  filepath.Join(local, "FotoZachet", "WebView2"),
		WindowOptions: webview2.WindowOptions{
			Title:  "ФотоЗачёт",
			Width:  1360,
			Height: 860,
			IconId: 1,
			Center: true,
		},
	})
	if w == nil {
		logf("WebView2 не создан — открываем в браузере")
		messageBox("ФотоЗачёт", "Не найден компонент Windows «Microsoft Edge WebView2 Runtime».\n\n"+
			"Программа откроется в браузере. Чтобы работать в отдельном окне, установите компонент с сайта Microsoft:\n"+
			"https://go.microsoft.com/fwlink/p/?LinkId=2124703")
		openBrowser(url)
		select {}
	}
	logf("окно создано")
	defer w.Destroy()
	w.SetSize(1024, 680, webview2.HintMin)
	w.SetSize(1360, 860, webview2.HintNone)
	w.Navigate(url)
	w.Run()
}

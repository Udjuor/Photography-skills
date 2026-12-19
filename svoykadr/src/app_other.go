//go:build !windows

package main

import (
	"os"
	"path/filepath"
)

// На Linux и macOS программа работает в браузере — это нужно только для разработки и проверки.

func alreadyRunning(url string) { openBrowser(url) }

func activateExisting() bool { return false }

func documentsDir() string {
	home, _ := os.UserHomeDir()
	return filepath.Join(home, "Documents")
}

func runUI(url string) {
	openBrowser(url)
	select {}
}

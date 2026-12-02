# ФотоЗачёт

Программа для Windows 10/11 для проведения зачётов и экзаменов по билетам. Устанавливается установщиком и работает в своём окне без интернета.

- Группы и студенты: список можно вставить из Excel или Word.
- Наборы билетов: загрузка из `.docx` или `.txt`. Каждый билет начинается со строки «Билет № N», вопросы идут с новой строки.
- Случайное вытягивание билета с анимацией. Можно запретить повторы, пока не закончится колода, и разрешить перетягивание (оно отмечается в протоколе).
- Таймер подготовки у каждого студента свой: пауза, +5 мин, сигнал по окончании.
- Оценки: «Зачтено / Не зачтено» или 5/4/3/2, «Не явился», примечания.
- Протокол сохраняется в `Документы\Протоколы зачётов` и сразу открывается в Word. Итоги: успеваемость, средний балл, качество знаний.
- Данные хранятся в `%APPDATA%\FotoZachet`, резервная копия делается раз в день.

Скачать: [Releases](https://github.com/Udjuor/Photography-skills/releases/latest). Инструкция для преподавателя: [`Инструкция.txt`](Инструкция.txt).

## Как устроена

| Файл | Назначение |
|---|---|
| `src/main.go` | Хранение данных, импорт билетов из Word, протокол в Word |
| `src/app_windows.go` | Окно программы (WebView2), системные диалоги, папка «Документы» |
| `src/app_other.go` | Запуск в браузере на Linux/macOS — только для разработки |
| `src/index.html` | Интерфейс, встроен в exe |
| `assets/` | Иконка и сведения о версии для exe |
| `installer/fotozachet.iss` | Скрипт установщика Inno Setup |

Окно рисуется компонентом Windows WebView2 (библиотека [jchv/go-webview2](https://github.com/jchv/go-webview2), без cgo), интерфейс обслуживается внутри программы на `127.0.0.1:17845`.

## Сборка

Сборку выполняет GitHub Actions на Windows (`.github/workflows/release.yml`): exe с иконкой → установщик Inno Setup → портативный архив → релиз.

Новая версия: **Actions → Release → Run workflow → указать версию** (например, `v1.2.0`).

Локально на Windows (нужны Go 1.24+ и Inno Setup 6):

```bash
cd src
go get github.com/jchv/go-webview2@v0.0.0-20260205173254-56598839c808 && go mod tidy
go install github.com/tc-hib/go-winres@latest
go-winres make --in ../assets/winres.json --arch amd64
go build -ldflags "-s -w -H windowsgui -X main.version=1.2.0" -o ../../build/FotoZachet.exe .
cd ../.. && set APP_VERSION=1.2.0 && "C:\Program Files (x86)\Inno Setup 6\ISCC.exe" fotozachet\installer\fotozachet.iss
```

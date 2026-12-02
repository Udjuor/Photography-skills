#!/bin/sh
# Сборка папки ПМ.01 (набор 2028): программа модуля, практики, экзамен, комплекты МДК, дорожные карты.
set -e
cd "$(dirname "$0")"
OUT=${1:-../uchebnye-dokumenty/ПМ.01_набор_2028}
rm -rf "$OUT" && mkdir -p "$OUT"
node pm01.js "$OUT"
node gen.js photo     "$OUT/МДК.01.01.01_Мастерство_фотосъемки"
node gen.js graphics  "$OUT/МДК.01.01.02_Основы_работы_с_графическим_редактором"
node gen.js art       "$OUT/МДК.01.01.03_Изобразительное_искусство"
node gen.js operator  "$OUT/МДК.01.02.01_Операторское_мастерство"
node gen.js directing "$OUT/МДК.01.02.02_Режиссура_видеофильма"
node gen.js montage   "$OUT/МДК.01.02.06_Монтаж_и_цветокоррекция"
node gen.js script    "$OUT/МДК.01.02.05_Сценарное_мастерство"
node gen.js speech    "$OUT/МДК.01.03.02_Культура_речи_в_СМИ"
node gen.js smm       "$OUT/МДК.01.03.03_СММ-маркетинг"
node gen.js adpr      "$OUT/МДК.01.03.04_Основы_рекламы_и_PR"
node roadmaps.js      "$OUT/Курсовая_работа_и_ВКР"
find "$OUT" -name "*.docx" -exec sh -c 'zip -qd "$1" "*/" >/dev/null 2>&1 || true' _ {} \;
echo "ПМ.01 собран: $OUT"

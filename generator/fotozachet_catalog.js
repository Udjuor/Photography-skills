// Каталог аттестаций ПМ.01 (набор 2028) для программы «ФотоЗачёт»:
// все контрольные уроки, зачёты, дифференцированные зачёты и экзамены по МДК, практики и экзамен по модулю — с билетами.
const fs = require("fs");
const path = require("path");
const PM = require("./data/pm01");
const { EXTRA, PRACT, FULL } = require("./pm01");

const TYPE = { "Зачёт": "zach", "Дифференцированный зачёт": "dz", "Экзамен": "exam", "Контрольный урок": "kontr" };
const course = (n) => Math.ceil(n / 2);
const items = [];
const push = (o) => items.push({ id: `${o.code}_${o.sem}_${o.type}`, ...o });

// МДК с полными комплектами: каждый семестр — контрольный урок или форма по учебному плану, 20 билетов
for (const d of FULL) {
  for (const s of d.sems) {
    const form = s.form || "Контрольный урок";
    push({ group: "МДК", code: d.index, name: d.name, sem: s.n, course: course(s.n), form, type: TYPE[form],
      tickets: (s.tickets || []).map((q, i) => ({ n: i + 1, q })) });
  }
}
// МДК без комплектов: аттестация показом / защитой работы (без билетов)
for (const E of EXTRA) {
  for (const [n, s] of Object.entries(E.sems)) {
    const ku = s.group.find(([t]) => /Контрольный урок|зачёт|Экзамен|экзамен/.test(t));
    if (!s.form && !ku) continue;
    const form = s.form || "Контрольный урок";
    push({ group: "МДК", code: E.index, name: E.name, sem: +n, course: course(+n), form, type: TYPE[form], tickets: [],
      note: ku ? ku[0] : "Показ / защита практической работы" });
  }
}
// Практики: дифференцированный зачёт по защите отчёта
for (const P of PRACT) {
  const m = P.form.match(/\((\d) семестр\)/) || P.sems.match(/^(\d)/);
  const sem = m ? +m[1] : 8;
  push({ group: "Практики", code: P.index, name: P.name.replace(/, без отрыва от учёбы/, ""), sem, course: course(sem), form: "Дифференцированный зачёт", type: "dz", tickets: [],
    note: "Защита отчёта по практике: дневник, отчёт, отзыв руководителя, портфолио работ" });
}
// Экзамен по модулю: билет — тема комплексного практического задания
const TOPICS = ["Портрет мастера народного творчества (фотосерия или видеосюжет).", "Репортаж о событии колледжа.", "Видеоанонс концерта творческого коллектива.", "Фотосерия «Зимний город».", "Видеоэтюд по мотивам якутской легенды.", "Сюжет для социальной сети учреждения культуры (вертикальный формат).", "Интервью с преподавателем о профессии.", "Предметная фотосъёмка изделий народных промыслов для каталога."];
push({ group: "Экзамен по модулю", code: "ПМ.01.01(К)", name: `Экзамен по модулю «${PM.name}»`, sem: 8, course: 4, form: "Экзамен по модулю", type: "pm", minutes: 180,
  note: "1) защита портфолио (до 10 мин); 2) комплексное практическое задание по билету (180 мин); 3) собеседование (до 10 мин). Шкала: 27–30 баллов — «5», 22–26 — «4», 16–21 — «3», менее 16 — «2» (вид деятельности не освоен).",
  tickets: TOPICS.map((t, i) => ({ n: i + 1, q: [`Комплексное практическое задание: ${t} Спланировать в группе, снять, смонтировать (обработать) и представить результат.`, "Собеседование: организация работы любительской студии, использование народного творчества в работе, выбор технических решений."] })) });

items.sort((a, b) => a.sem - b.sem || ["МДК", "Практики", "Экзамен по модулю"].indexOf(a.group) - ["МДК", "Практики", "Экзамен по модулю"].indexOf(b.group) || a.code.localeCompare(b.code));
const out = { module: `${PM.code} «${PM.name}»`, set: PM.set, college: PM.college, items };
const file = process.argv[2] || path.join(__dirname, "..", "fotozachet", "src", "catalog.json");
fs.writeFileSync(file, JSON.stringify(out));
console.log(`каталог: ${items.length} аттестаций, билетов ${items.reduce((a, x) => a + x.tickets.length, 0)} → ${file}`);
for (const x of items) console.log(x.sem, x.code, x.form, x.tickets.length, x.note ? "· " + x.note.slice(0, 50) : "");

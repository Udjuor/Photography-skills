const fs = require("fs");
const path = require("path");
const {
  Document, Packer, Paragraph, TextRun, Table, TableRow, TableCell, WidthType,
  AlignmentType, HeadingLevel, PageBreak, PageOrientation, ShadingType, BorderStyle,
  LevelFormat, Footer, PageNumber,
} = require("docx");

// Использование: node gen.js photo | operator | script   (по умолчанию photo)
const DISC = process.argv[2] || "photo";
const D = path.join(__dirname, "data", DISC);
const C = require(path.join(D, "common"));
const PM = require(path.join(__dirname, "data", "pm01"));
if (PM.mdk[DISC]) { C.index = PM.mdk[DISC][0]; C.discipline = PM.mdk[DISC][1]; }
C.college = PM.college;
C.ok = PM.ok;
const SEMS = require(path.join(D, "plan")).apply(require(path.join(D, "sems")));
const OUT = process.argv[3] || path.join(__dirname, "out", DISC);
const FONT = "Times New Roman";
const TYPE = { "Т": "Теоретическое", "П": "Практическое", "К": "Комбинированное", "С": "Семинар", "З": "Промежуточная аттестация" };

// ---------- helpers ----------
const FIX = [["условие допуска к зачёту", "условие допуска к промежуточной аттестации"], ["Условие допуска —", "Условие допуска к промежуточной аттестации —"], ["Подготовка к зачёту по билетам", "Подготовка к промежуточной аттестации по билетам"], ["Подготовка к итоговому зачёту", "Подготовка к промежуточной аттестации"], ["последнее СРС семестра — к зачёту", "последнее СРС семестра — к контрольному уроку или экзамену"], ["Сданные нормативы и СРС — условие допуска к зачёту", "Сданные нормативы и СРС — условие допуска к промежуточной аттестации"], ["Обработать серию к зачёту", "Обработать серию к экзамену"]];
const fixT = (t) => (typeof t === "string" ? FIX.reduce((a, [f, r]) => a.split(f).join(r), t) : t);
const run = (text, o = {}) => new TextRun({ text: fixT(text), font: FONT, size: o.size || 24, bold: o.bold, italics: o.italics });
const P = (text, o = {}) => new Paragraph({
  alignment: o.align || AlignmentType.JUSTIFIED,
  spacing: { after: o.after ?? 120, before: o.before ?? 0, line: o.line || 276 },
  indent: o.indent ? { firstLine: 567 } : undefined,
  keepNext: o.keepNext,
  children: Array.isArray(text) ? text : [run(text, o)],
});
const H1 = (t) => new Paragraph({ heading: HeadingLevel.HEADING_1, alignment: AlignmentType.CENTER, children: [run(t, { bold: true, size: 28 })] });
const H2 = (t) => new Paragraph({ heading: HeadingLevel.HEADING_2, children: [run(t, { bold: true, size: 24 })] });
const bullet = (t, o = {}) => new Paragraph({ numbering: { reference: "bul", level: 0 }, spacing: { after: 60 }, children: [run(t, o)] });
const num = (t, ref) => new Paragraph({ numbering: { reference: ref, level: 0 }, spacing: { after: 60 }, alignment: AlignmentType.JUSTIFIED, children: [run(t)] });
const pb = () => new Paragraph({ children: [new PageBreak()] });
const center = (t, o = {}) => P(t, { ...o, align: AlignmentType.CENTER });

const border = { style: BorderStyle.SINGLE, size: 4, color: "000000" };
const borders = { top: border, bottom: border, left: border, right: border };
function cell(content, width, o = {}) {
  const paras = (Array.isArray(content) ? content : [content]).map((c) =>
    c instanceof Paragraph ? c : new Paragraph({
      alignment: o.align || AlignmentType.LEFT, spacing: { after: 0 },
      children: [run(String(c), { size: o.size || 20, bold: o.bold })],
    }));
  return new TableCell({
    width: { size: width, type: WidthType.DXA }, borders,
    margins: { top: 60, bottom: 60, left: 90, right: 90 },
    shading: o.fill ? { fill: o.fill, type: ShadingType.CLEAR, color: "auto" } : undefined,
    columnSpan: o.span, children: paras,
  });
}
function table(widths, header, rows, o = {}) {
  const total = widths.reduce((a, b) => a + b, 0);
  const trs = [];
  if (header) trs.push(new TableRow({ tableHeader: true, cantSplit: true,
    children: header.map((h, i) => cell(h, widths[i], { bold: true, fill: "E7E6E6", align: AlignmentType.CENTER, size: o.size })) }));
  rows.forEach((r) => {
    if (r.span) { trs.push(new TableRow({ cantSplit: true, children: [cell(r.text, total, { span: widths.length, bold: true, fill: "F2F2F2", size: o.size })] })); return; }
    trs.push(new TableRow({ cantSplit: true, children: r.map((c, i) => cell(c, widths[i], { size: o.size, align: (o.centerCols || []).includes(i) ? AlignmentType.CENTER : AlignmentType.LEFT })) }));
  });
  return new Table({ width: { size: total, type: WidthType.DXA }, columnWidths: widths, rows: trs });
}

const numberingConfig = (refs) => ({
  config: [
    { reference: "bul", levels: [{ level: 0, format: LevelFormat.BULLET, text: "–", alignment: AlignmentType.LEFT, style: { paragraph: { indent: { left: 567, hanging: 283 } } } }] },
    ...refs.map((r) => ({ reference: r, levels: [{ level: 0, format: LevelFormat.DECIMAL, text: "%1.", alignment: AlignmentType.LEFT, style: { paragraph: { indent: { left: 567, hanging: 360 } } } }] })),
  ],
});

function makeDoc(children, o = {}) {
  const refs = o.refs || [];
  const page = o.landscape
    ? { size: { width: 11906, height: 16838, orientation: PageOrientation.LANDSCAPE }, margin: { top: 1134, bottom: 1134, left: 1134, right: 1134 } }
    : { size: { width: 11906, height: 16838 }, margin: { top: 1134, bottom: 1134, left: 1701, right: 850 } };
  return new Document({
    styles: {
      default: { document: { run: { font: FONT, size: 24 } } },
      paragraphStyles: [
        { id: "Heading1", name: "Heading 1", basedOn: "Normal", next: "Normal", quickFormat: true, run: { font: FONT, size: 28, bold: true }, paragraph: { spacing: { before: 240, after: 160 }, keepNext: true, outlineLevel: 0 } },
        { id: "Heading2", name: "Heading 2", basedOn: "Normal", next: "Normal", quickFormat: true, run: { font: FONT, size: 24, bold: true }, paragraph: { spacing: { before: 200, after: 100 }, keepNext: true, outlineLevel: 1 } },
      ],
    },
    numbering: numberingConfig(refs),
    sections: [{
      properties: { page },
      footers: { default: new Footer({ children: [new Paragraph({ alignment: AlignmentType.CENTER, children: [new TextRun({ children: [PageNumber.CURRENT], font: FONT, size: 20 })] })] }) },
      children,
    }],
  });
}
async function save(doc, rel) {
  const f = path.join(OUT, rel);
  fs.mkdirSync(path.dirname(f), { recursive: true });
  fs.writeFileSync(f, await Packer.toBuffer(doc));
}

// ---------- derived data ----------
const H = C.hoursPerLesson;
const FORM_LC = { "Экзамен": "экзамен", "Дифференцированный зачёт": "дифференцированный зачёт", "Зачёт": "зачёт" };
const FORM_DAT = { "Экзамен": "экзамену", "Дифференцированный зачёт": "дифференцированному зачёту", "Зачёт": "зачёту" };
const formName = (s) => s.form || "Контрольный урок";
const formFull = (s) => formName(s) + (s.hours.krp ? "; защита курсовой работы" : "");
const ticketsFor = (s) => (s.form ? FORM_DAT[s.form] : "контрольному уроку");
function attestSummary() {
  const by = {};
  SEMS.forEach((s) => { if (s.form) (by[s.form] = by[s.form] || []).push(s.n); });
  const parts = Object.entries(by).map(([f, a]) => `${FORM_LC[f]} — ${a.join(" и ")} семестр${a.length > 1 ? "ы" : ""}`);
  const rest = SEMS.filter((s) => !s.form).map((s) => s.n);
  if (rest.length) parts.push(`в ${rest.join(", ")} семестр${rest.length > 1 ? "ах" : "е"} — контрольный урок по билетам`);
  return `Промежуточная аттестация по учебному плану: ${parts.join("; ")}`;
}
if (C.controlText) C.controlText = C.controlText.replace(/Промежуточная аттестация — [^:]*?по билетам/, attestSummary() + "; билеты");
if (C.fosAttest) C.fosAttest = C.fosAttest.replace(/^[^:]*:/, attestSummary() + ". Билет:");
function lessonsFull(s) {
  if (s.hours.att) return [...s.lessons, ["З", s.form, "Промежуточная аттестация по билетам: теоретические вопросы и практическое задание", "Ответ по билету, выполнение практического задания", "—", s.hours.att]];
  const L = s.lessons.slice();
  const last = L[L.length - 1];
  L[L.length - 1] = [last[0], `${last[1]}. ${formName(s)} (по билетам)`, ...last.slice(2)];
  return L;
}
function hours(s) {
  let th = 0, pr = 0, att = 0;
  lessonsFull(s).forEach(([t, , , , , h]) => {
    if (t === "Т") th += h; else if (t === "П" || t === "С") pr += h; else if (t === "К") { const a = Math.ceil(h / 2); th += a; pr += h - a; } else att += h;
  });
  const krp = s.hours.krp || 0;
  return { th, pr, att, ind: s.hours.ind, krp, total: th + pr + att + s.hours.ind + krp };
}
const litRef = (n) => { const [m, a] = C.litBySem[n]; return `Осн.: ${m.join(", ")}; доп.: ${a.join(", ")}`; };

function titlePage(kind, sub) {
  return [
    center(C.college, { bold: true, after: 2400 }),
    P([run("«УТВЕРЖДАЮ»", { bold: true })], { align: AlignmentType.RIGHT, after: 60 }),
    P("Заместитель директора по УР", { align: AlignmentType.RIGHT, after: 60 }),
    P("____________ / ____________ /", { align: AlignmentType.RIGHT, after: 60 }),
    P("«___» ____________ 20___ г.", { align: AlignmentType.RIGHT, after: 1800 }),
    center(kind, { bold: true, size: 32, after: 200 }),
    center(C.index ? `${C.index} ${C.discipline}` : `по дисциплине «${C.discipline}»`, { bold: true, size: 28, after: 120 }),
    ...(C.index ? [center(`${PM.code} ${PM.name}`, { size: 24, after: 200 })] : []),
    ...(sub ? [center(sub, { size: 26, after: 200 })] : []),
    center(`Специальность ${C.specialty}`, { after: 120 }),
    center(`для обучающихся набора ${PM.set} года`, { italics: true, after: 2200 }),
    P("Преподаватель: ______________________", { align: AlignmentType.RIGHT, after: 60 }),
    P("Рассмотрено на заседании ПЦК, протокол № ___ от «___» ________ 20___ г.", { align: AlignmentType.RIGHT, after: 1600 }),
    center("Якутск, 20___"),
    pb(),
  ];
}

// ---------- 1. Рабочая программа ----------
async function program() {
  const ch = [...titlePage("РАБОЧАЯ ПРОГРАММА", C.programSub)];
  ch.push(H1("1. Паспорт рабочей программы"));
  ch.push(H2("1.1. Область применения"));
  ch.push(P(`Рабочая программа дисциплины «${C.discipline}» является частью программы подготовки специалистов среднего звена по специальности ${C.specialty} и разработана в соответствии с ${C.fgos}.`, { indent: true }));
  ch.push(H2("1.2. Место дисциплины в структуре программы"));
  ch.push(P(C.placeText, { indent: true }));
  ch.push(H2("1.3. Цели и задачи дисциплины"));
  ch.push(P(C.goal, { indent: true }));
  ch.push(P("Задачи:", { keepNext: true, after: 60 }));
  C.tasks.forEach((t) => ch.push(bullet(t)));
  ch.push(H2("1.4. Требования к результатам освоения"));
  ch.push(P("В результате освоения дисциплины обучающийся должен уметь:", { keepNext: true, after: 60 }));
  C.skills.forEach((t) => ch.push(bullet(t)));
  ch.push(P("знать:", { keepNext: true, after: 60 }));
  C.knowledge.forEach((t) => ch.push(bullet(t)));
  ch.push(P("Формируемые общие компетенции:", { keepNext: true, after: 60, before: 120 }));
  ch.push(table([1400, 7955], ["Код", "Наименование"], C.ok, { size: 20 }));
  ch.push(P("Формируемые профессиональные компетенции (ВД 1 «Организация художественно-творческой деятельности»):", { keepNext: true, after: 60, before: 120 }));
  ch.push(table([1400, 7955], ["Код", "Наименование"], PM.pk, { size: 20 }));

  ch.push(pb(), H1("2. Структура и содержание дисциплины"));
  ch.push(H2("2.1. Объём дисциплины по семестрам"));
  let tot = { th: 0, pr: 0, ind: 0, krp: 0, att: 0, total: 0 };
  const hasK = SEMS.some((s) => s.hours.krp);
  const form = formFull;
  const rows = SEMS.map((s) => { const h = hours(s); Object.keys(tot).forEach((k) => (tot[k] += h[k])); return hasK ? [s.course, s.n, h.total, h.th, h.pr, h.ind || "—", h.krp || "—", h.att || "—", form(s)] : [s.course, s.n, h.total, h.th, h.pr, h.ind || "—", h.att || "—", form(s)]; });
  rows.push(hasK ? ["Итого", "", tot.total, tot.th, tot.pr, tot.ind || "—", tot.krp || "—", tot.att || "—", ""] : ["Итого", "", tot.total, tot.th, tot.pr, tot.ind || "—", tot.att || "—", ""]);
  if (hasK) ch.push(table([800, 1000, 800, 950, 1250, 1100, 1000, 1000, 1455], ["Курс", "Семестр", "Всего, ч", "Теория, ч", "Практика (вкл. семинары), ч", "Индивид. занятия, ч", "Курс. работа, ч", "Аттест., ч", "Форма контроля"], rows, { size: 20, centerCols: [0,1,2,3,4,5,6,7] }));
  else ch.push(table([700, 1000, 1000, 1100, 1500, 1400, 1300, 1355], ["Курс", "Семестр", "Всего, ч", "Теория, ч", "Практика (вкл. семинары), ч", "Индивид. занятия, ч", "Аттестация, ч", "Форма контроля"], rows, { size: 20, centerCols: [0,1,2,3,4,5,6] }));
  ch.push(P(`Всего ${tot.total} ч, в том числе ${tot.ind ? `индивидуальные занятия — ${tot.ind} ч, ` : ""}${tot.krp ? `курсовая работа — ${tot.krp} ч, ` : ""}${tot.att ? `промежуточная аттестация — ${tot.att} ч` : "промежуточная аттестация проводится в часы последнего занятия семестра"}. Групповые занятия проводятся по 2 академических часа; при нечётном числе часов последнее занятие семестра — 1 ч.`, { italics: true, before: 120 }));
  if (C.hoursNote) ch.push(P(C.hoursNote, { italics: true }));

  ch.push(H2("2.2. Тематический план и содержание"));
  for (const s of SEMS) {
    const h = hours(s);
    const r = [{ span: true, text: `${s.course} курс, ${s.n} семестр — ${s.focus} (${h.total} ч)` }];
    lessonsFull(s).forEach((l, i) => r.push([i + 1, l[1], l[2], TYPE[l[0]], l[5]]));
    if (h.ind) r.push(["—", "Индивидуальные занятия", s.indivText.replace(/^Индивидуальные занятия: /, ""), "Индивидуальное", h.ind]);
    if (h.krp) r.push(["—", "Курсовой проект", s.krpText, "Курсовая работа", h.krp]);
    ch.push(table([600, 2600, 3800, 1700, 655], ["№", "Тема", "Содержание", "Вид занятия", "Часы"], r, { size: 18, centerCols: [0, 4] }));
    ch.push(P("", { after: 120 }));
  }

  ch.push(pb(), H1("3. Условия реализации программы"));
  ch.push(H2("3.1. Материально-техническое обеспечение"));
  C.equipment.forEach((t) => ch.push(bullet(t)));
  ch.push(H2("3.2. Программное обеспечение"));
  ch.push(P(C.softwareText, { indent: true }));
  ch.push(H2("3.3. Информационное обеспечение"));
  ch.push(P("Список литературы — в отдельном документе «Список литературы».", { indent: true }));

  ch.push(H1("4. Контроль и оценка результатов"));
  ch.push(P(C.controlText, { indent: true }));
  ch.push(table([2300, 7055], ["Результат", "Условия"], C.passCriteria || [
    ["Зачтено", "Теория изложена верно, с терминами и примерами; на технический вопрос — правильные параметры и объяснение; практическое задание выполнено, результат технически корректен (резкость, экспозиция, баланс белого)."],
    ["Не зачтено", "Не раскрыт любой из трёх вопросов, или практическое задание не выполнено, или студент не может объяснить свои настройки камеры и света."],
  ], { size: 20 }));
  await save(makeDoc(ch), `01_Программа/${C.files.program}`);
}

// ---------- 2. Литература ----------
async function literature() {
  const ch = [H1("Список литературы"), center(`по дисциплине «${C.discipline}»`, { after: 240 })];
  ch.push(H2("Нормативные документы"));
  C.laws.forEach((t) => ch.push(num(t, "n1")));
  ch.push(H2("Основная литература"));
  C.litMain.forEach((t) => ch.push(num(t, "n2")));
  ch.push(H2("Дополнительная литература"));
  C.litAdd.forEach((t) => ch.push(num(t, "n3")));
  ch.push(H2("Интернет-ресурсы и ЭБС"));
  C.web.forEach((t) => ch.push(num(t, "n4")));
  ch.push(P("Перед утверждением программы проверьте наличие изданий в библиотеке и ЭБС, к которым подключён колледж; для основной литературы рекомендуется использовать издания последних 5 лет.", { italics: true, before: 200 }));
  await save(makeDoc(ch, { refs: ["n1", "n2", "n3", "n4"] }), "01_Программа/Список_литературы.docx");
}

// ---------- 3. КТП ----------
async function ktp(s) {
  const h = hours(s);
  const ch = [
    center(C.college, { bold: true }),
    center("КАЛЕНДАРНО-ТЕМАТИЧЕСКИЙ ПЛАН", { bold: true, size: 28, before: 200 }),
    center(`по дисциплине «${C.discipline}»`, { bold: true }),
    center(`${s.course} курс, ${s.n} семестр, 20___ / 20___ учебный год`),
    center(`Специальность ${C.specialty}`),
    center(`Всего: ${h.total} ч (теория — ${h.th} ч, практика — ${h.pr} ч, ${h.ind ? `индивидуальные занятия — ${h.ind} ч, ` : ""}${h.krp ? `курсовая работа — ${h.krp} ч, ` : ""}${h.att ? `промежуточная аттестация — ${h.att} ч` : "аттестация — на последнем занятии"}). Форма контроля — ${formFull(s).toLowerCase()}.`, { after: 240 }),
  ];
  const eq = C.ktpEquip;
  const rows = lessonsFull(s).map((l, i) => [i + 1, "", l[1], l[5], TYPE[l[0]], eq[l[0]], l[4], l[0] === "З" ? "—" : litRef(s.n)]);
  if (h.ind) rows.push(["—", "", s.indivText, h.ind, "Индивидуальное", "По теме консультации", "По индивидуальному плану", litRef(s.n)]);
  if (h.krp) rows.push(["—", "", s.krpText, h.krp, "Курсовая работа", "По теме курсовой работы", "По дорожной карте курсовой работы", litRef(s.n)]);
  ch.push(table([600, 1100, 3800, 700, 1800, 2200, 2800, 1568], ["№", "Дата", "Тема занятия", "Часы", "Вид занятия", "Оснащение", "Самостоятельная работа", "Литература"], rows, { size: 18, centerCols: [0, 3] }));
  ch.push(P("Номера литературы — по документу «Список литературы».", { italics: true, before: 160, size: 20 }));
  ch.push(P("Преподаватель: ____________________", { before: 240 }));
  await save(makeDoc(ch, { landscape: true }), `02_КТП/КТП_${s.n}_семестр_${s.course}_курс.docx`);
}

// ---------- 4. Технологические карты ----------
const DEV = C.devAims || ["развивать наблюдательность и визуальное мышление","развивать аналитическое мышление при разборе снимков","развивать умение планировать съёмку","развивать творческое воображение","развивать точность технических решений","развивать умение аргументировать свою позицию","развивать навыки самостоятельной работы с информацией"];
const EDU = C.eduAims;
const OKS = { "Т": "ОК 01, ОК 06", "К": "ОК 01, ОК 04", "П": "ОК 01, ОК 04, ОК 08", "С": "ОК 01, ОК 04, ОК 06", "З": "ОК 01" };
const PKS = { "Т": "ПК 1.2, ПК 1.3", "К": "ПК 1.3, ПК 1.5", "П": "ПК 1.1, ПК 1.4, ПК 1.5", "С": "ПК 1.2", "З": "ПК 1.1–1.5" };
const METH = { "Т": "Лекция с презентацией, беседа, анализ иллюстраций", "К": "Объяснение, демонстрация, практическая работа", "П": "Инструктаж, демонстрация, практическая работа, просмотр и разбор", "С": "Доклады, дискуссия, анализ", "З": "Устный ответ, практическое задание" };
const EQ = C.cardEquip;

function stages(l) {
  const lc = (x) => (x.length > 1 && x[1] === x[1].toLowerCase() && x[1] !== x[1].toUpperCase()) ? x.charAt(0).toLowerCase() + x.slice(1) : x;
  let [t, title, content, practice, hw] = l; content = lc(content); practice = lc(practice); hw = lc(hw);
  const S = {
    "Т": [["Организационный момент", 5, "Приветствие, проверка присутствия, сообщение темы и цели", "Готовятся к занятию"],
          ["Актуализация знаний", 10, "Опрос по предыдущей теме, проверка самостоятельной работы", "Отвечают на вопросы, показывают выполненные задания"],
          ["Изложение нового материала", 45, `Объясняет: ${content}`, "Слушают, конспектируют, задают вопросы"],
          ["Закрепление", 20, `Организует работу: ${practice}`, "Выполняют задание, обсуждают"],
          ["Итоги, задание на дом", 10, `Подводит итоги, оценивает работу; задаёт: ${hw}`, "Записывают задание, задают вопросы"]],
    "К": [["Организационный момент", 5, "Приветствие, проверка присутствия, сообщение темы и цели", "Готовятся к занятию"],
          ["Актуализация знаний", 10, "Опрос по предыдущей теме, просмотр самостоятельных работ", "Отвечают, показывают снимки"],
          ["Изложение нового материала", 30, `Объясняет и демонстрирует: ${content}`, "Слушают, конспектируют, наблюдают демонстрацию"],
          ["Практическая работа", 35, `Инструктирует, консультирует: ${practice}`, "Выполняют практическое задание"],
          ["Итоги, задание на дом", 10, `Разбирает результаты, оценивает; задаёт: ${hw}`, "Показывают результаты, записывают задание"]],
    "П": [["Организационный момент", 5, "Приветствие, проверка присутствия, сообщение темы и цели", "Готовятся к занятию"],
          ["Вводный инструктаж", 15, `Напоминает теорию и технику безопасности, объясняет задание: ${content}`, "Слушают, уточняют задание, готовят оборудование"],
          ["Практическая работа", 55, `Консультирует, контролирует технику безопасности: ${practice}`, "Выполняют задание индивидуально или в группах"],
          ["Просмотр и разбор работ", 10, "Организует просмотр, разбирает ошибки и удачи", "Представляют и обсуждают работы"],
          ["Итоги, задание на дом", 5, `Оценивает работу; задаёт: ${hw}`, "Записывают задание, убирают оборудование"]],
    "С": [["Организационный момент", 5, "Приветствие, проверка присутствия, порядок семинара", "Готовятся к выступлениям"],
          ["Вступительное слово", 10, "Обозначает проблему семинара и критерии оценки", "Слушают"],
          ["Выступления с докладами", 45, "Ведёт семинар, задаёт уточняющие вопросы", "Выступают с докладами, задают вопросы докладчикам"],
          ["Обсуждение вопросов семинара", 20, "Организует дискуссию по вопросам плана", "Участвуют в дискуссии, аргументируют позицию"],
          ["Итоги", 10, "Подводит итоги, выставляет оценки, задание к следующему занятию", "Записывают задание"]],
    "З": [["Организационный момент", 5, "Проверка присутствия, порядок проведения промежуточной аттестации", "Готовятся"],
          ["Инструктаж", 5, "Объясняет правила, технику безопасности при практическом задании", "Слушают"],
          ["Подготовка по билету", 25, "Контролирует самостоятельность подготовки", "Готовят ответы, выполняют практическое задание"],
          ["Ответы студентов", 50, "Принимает ответы, задаёт дополнительные вопросы, оценивает практическое задание", "Отвечают на вопросы билета, демонстрируют результат"],
          ["Итоги", 5, "Объявляет результаты", "Слушают"]],
  };
  let st = S[t];
  if (C.stageReplace) st = st.map((r) => r.map((x) => typeof x === "string" ? C.stageReplace.reduce((a, [f, to]) => a.split(f).join(to), x) : x));
  const hh = l[5] || 2;
  if (hh === 2) return st;
  const k = hh / 2;
  const out = st.map((r) => [r[0], Math.max(2, Math.round(r[1] * k)), r[2], r[3]]);
  const diff = hh * 45 - out.reduce((a, r) => a + r[1], 0);
  let mi = 0; out.forEach((r, i) => { if (r[1] > out[mi][1]) mi = i; });
  out[mi][1] += diff;
  return out;
}

async function techcards(s) {
  const ch = [...titlePage("ТЕХНОЛОГИЧЕСКИЕ КАРТЫ ЗАНЯТИЙ", `${s.course} курс, ${s.n} семестр`)];
  lessonsFull(s).forEach((l, i) => {
    const [t, title, content, practice, hw] = l;
    const k = (s.n * 3 + i) % 7;
    const seminar = t === "С" ? s.seminars.find((x) => x.lesson === i + 1) : null;
    ch.push(center(`Технологическая карта занятия № ${i + 1}`, { bold: true, size: 26, after: 160 }));
    const info = [
      ["Дисциплина", C.discipline], ["Курс, семестр", `${s.course} курс, ${s.n} семестр`],
      ["Тема", title], ["Вид занятия", TYPE[t]], ["Продолжительность", `${l[5]} ч (${l[5] * 45} мин)`],
      ["Образовательная цель", t === "З" ? "Проверить уровень освоения материала семестра" : `Сформировать знания и умения по теме: ${content.charAt(0).toLowerCase() + content.slice(1)}`],
      ["Развивающая цель", DEV[k].charAt(0).toUpperCase() + DEV[k].slice(1)],
      ["Воспитательная цель", EDU[k].charAt(0).toUpperCase() + EDU[k].slice(1)],
      ["Формируемые компетенции", `${OKS[t]}; ${PKS[t]}`],
      ["Методы и приёмы", METH[t]], ["Оснащение", EQ[t]],
      ["Литература", t === "З" ? "—" : litRef(s.n)],
    ];
    if (seminar) info.splice(5, 0, ["Материалы", "План семинара — в документе «Семинары» этого семестра"]);
    ch.push(table([2600, 6755], null, info, { size: 20 }));
    ch.push(P("Ход занятия", { bold: true, before: 160, after: 80, keepNext: true }));
    ch.push(table([2000, 1000, 3277, 3078], ["Этап", "Мин.", "Деятельность преподавателя", "Деятельность студентов"], stages(l).map((r) => [r[0], r[1], r[2], r[3]]), { size: 20, centerCols: [1] }));
    if (i < lessonsFull(s).length - 1) ch.push(pb());
  });
  await save(makeDoc(ch), `03_Технологические_карты/Техкарты_${s.n}_семестр_${s.course}_курс.docx`);
}

// ---------- 5. Семинары ----------
async function seminars(s) {
  const ch = [...titlePage("ПЛАНЫ СЕМИНАРСКИХ ЗАНЯТИЙ", `${s.course} курс, ${s.n} семестр`)];
  s.seminars.forEach((sem, i) => {
    const ref = `q${i}`, ref2 = `r${i}`;
    ch.push(H1(`Семинар ${i + 1}. ${sem.title}`));
    ch.push(P(`Занятие № ${sem.lesson} по КТП. Продолжительность — ${s.lessons[sem.lesson - 1][5]} ч.`, { italics: true }));
    ch.push(H2("Цель"));
    ch.push(P(`Углубить и систематизировать знания по теме «${sem.title}», развить навыки публичного выступления, ${C.analysisOf} и аргументированной дискуссии.`, { indent: true }));
    ch.push(H2("Вопросы для обсуждения"));
    sem.questions.forEach((q) => ch.push(num(q, ref)));
    ch.push(H2("Темы докладов (7–10 минут, с презентацией)"));
    sem.reports.forEach((q) => ch.push(num(q, ref2)));
    ch.push(H2("Подготовка студентов"));
    ["изучить литературу по теме (" + litRef(s.n) + ");","подготовить ответы на все вопросы плана;","докладчикам — подготовить презентацию: 10–15 слайдов, не менее 8 иллюстраций с подписями (автор, название, год);",C.seminarPrep].forEach((t) => ch.push(bullet(t)));
    ch.push(H2("Критерии оценки"));
    ch.push(table([1800, 7555], ["Оценка", "Критерии"], [
      ["«5»", "Доклад раскрывает тему, опирается на источники и примеры; уверенные ответы на вопросы; активное участие в дискуссии"],
      ["«4»", "Тема раскрыта, есть отдельные неточности; участие в обсуждении"],
      ["«3»", "Тема раскрыта поверхностно, доклад читается с листа; пассивное участие"],
      ["«2»", "Доклад не подготовлен, нет участия в обсуждении"],
    ], { size: 20 }));
    if (i < s.seminars.length - 1) ch.push(pb());
  });
  await save(makeDoc(ch, { refs: ["q0", "r0", "q1", "r1"] }), `04_Семинары/Семинары_${s.n}_семестр_${s.course}_курс.docx`);
}

// ---------- 6. Проекты ----------
async function projects() {
  for (const pr of C.projects) {
    const s = SEMS.find((x) => x.n === pr.sem);
    const ch = [...titlePage(pr.docTitle, `${s.course} курс, ${s.n} семестр`)];
    ch.push(H1(pr.heading));
    const iT = s.lessons.findIndex((l) => l[1].startsWith(pr.startPrefix)) + 1;
    const iD = s.lessons.findIndex((l) => l[1].startsWith(pr.defensePrefix)) + 1;
    ch.push(P(pr.intro(iT, iD), { indent: true }));
    ch.push(H2(pr.topicsTitle));
    pr.topics.forEach((t) => ch.push(num(t, "t")));
    ch.push(P("Студент может предложить свою тему по согласованию с преподавателем.", { italics: true }));
    ch.push(H2("Требования"));
    pr.requirements.forEach((t) => ch.push(bullet(t)));
    ch.push(H2("Этапы"));
    ch.push(table([600, 4800, 3955], ["№", "Этап", "Срок"], pr.stages(iT, iD).map((r, k) => [k + 1, r[0], r[1]]), { size: 20, centerCols: [0] }));
    ch.push(H2("Критерии оценки"));
    ch.push(table([3600, 1400, 4355], ["Критерий", "Баллы", "Что оценивается"], pr.criteria, { size: 20, centerCols: [1] }));
    ch.push(P(pr.passText, { before: 120, bold: true }));
    await save(makeDoc(ch, { refs: ["t"] }), `05_${C.files.projectsFolder}/${pr.file}`);
  }
}

// ---------- 6а. Билеты ----------
async function tickets(s) {
  if (!s.tickets) return;
  const ch = [
    center(C.college, { bold: true }),
    center(`Билеты к ${ticketsFor(s)} · ${C.index ? C.index + " " : ""}«${C.discipline}»`, { bold: true, size: 28, before: 120 }),
    center(`${s.course} курс, ${s.n} семестр`, { after: 240 }),
    P(C.ticketsNote || "В каждом билете три вопроса: 1 — теория, 2 — технология съёмки, 3 — практическое задание.", { italics: true, after: 240 }),
  ];
  s.tickets.forEach((q, i) => {
    ch.push(new Paragraph({ keepNext: true, spacing: { before: 240, after: 80 }, children: [run(`Билет № ${i + 1}`, { bold: true, size: 26 })] }));
    q.forEach((x, k) => ch.push(P(`${k + 1}. ${x}`, { after: 60, keepNext: k < q.length - 1 })));
  });
  await save(makeDoc(ch), `06_Зачеты_и_экзамены/Билеты_${s.n}_семестр_${s.course}_курс.docx`);
}

// ---------- 6б. Нормативы и СРС (по темам) ----------
function topicRanges(s, list) {
  const starts = list.map((t) => { const i = s.lessons.findIndex((l) => l[1].startsWith(t[0])); if (i < 0) throw new Error(`Тема не найдена: ${t[0]} (сем. ${s.n})`); return i + 1; });
  return list.map((t, k) => ({ t, from: starts[k], to: k + 1 < starts.length ? starts[k + 1] - 1 : s.lessons.length }));
}
const NORM_SCALE = [["«5»", "Задание выполнено в отведённое время, критерий выполнен полностью"], ["«4»", "Выполнено в отведённое время, есть 1 несущественная ошибка"], ["«3»", "Выполнено с превышением времени не более чем на 50 % или с 2 ошибками"], ["«2»", "Не выполнено или критерий не достигнут — норматив пересдаётся"]];
async function normsDoc(s) {
  if (!C.norms || !C.norms[s.n]) return;
  const R = topicRanges(s, C.norms[s.n]);
  const ch = [
    center(C.college, { bold: true }),
    center("НОРМАТИВЫ И САМОСТОЯТЕЛЬНАЯ РАБОТА СТУДЕНТОВ (СРС)", { bold: true, size: 28, before: 120 }),
    center(`по дисциплине «${C.discipline}» · ${s.course} курс, ${s.n} семестр`, { after: 200 }),
    P("Порядок. Семестр разбит на темы. На последнем занятии темы студент сдаёт норматив — практическое задание на время по пройденному материалу. После темы выдаётся задание СРС; оно сдаётся к первому занятию следующей темы (последнее СРС семестра — к зачёту). Сданные нормативы и СРС — условие допуска к зачёту.", { indent: true }),
    P("Оценка норматива", { bold: true, keepNext: true, after: 60 }),
    table([1500, 13070], null, NORM_SCALE, { size: 20 }),
    P("", { after: 120 }),
  ];
  ch.push(table([500, 2400, 4300, 900, 2300, 3170, 1000], ["№", "Тема (занятия)", "Норматив", "Время, мин", "Критерий выполнения", "СРС: задание и форма сдачи", "Отметка"],
    R.map((r, k) => [k + 1, `${r.t[1]}\n(занятия № ${r.from}–${r.to})`, r.t[2], r.t[3], r.t[4], `${r.t[5]}.\nСдаётся: ${r.t[6]}.`, ""]), { size: 19, centerCols: [0, 3] }));
  ch.push(P("Ведомость сдачи нормативов и СРС", { bold: true, before: 300, after: 80, keepNext: true }));
  const cw = Math.floor((14570 - 500 - 3300) / R.length);
  const widths = [500, 3300, ...R.map(() => cw)];
  ch.push(table(widths, ["№", "Фамилия, имя", ...R.map((_, k) => `Тема ${k + 1}\nН / СРС`)], Array.from({ length: 20 }, (_, i) => [i + 1, "", ...R.map(() => "")]), { size: 18, centerCols: [0] }));
  await save(makeDoc(ch, { landscape: true }), `07_Нормативы_и_СРС/Нормативы_и_СРС_${s.n}_семестр_${s.course}_курс.docx`);
}

// ---------- 6в. Еженедельные задания (операторское мастерство) ----------
const WC = C.weeklyCfg || {};
const VA_SCHEME = WC.scheme || [
  "Выходные данные: название, год, режиссёр, оператор-постановщик; таймкод фрагмента (1–3 минуты).",
  "Раскадровка фрагмента: 6–10 стоп-кадров с подписями — крупность и ракурс каждого плана.",
  "Композиция: построение кадра, линии, пустое пространство, глубина.",
  "Свет: источники, направление, контраст; схема света для одного плана.",
  "Цвет: палитра, температура, цветовые акценты.",
  "Движение камеры и движение в кадре: виды, мотивация.",
  "Оптика: фокусное расстояние, глубина резкости, перевод фокуса.",
  "Как изобразительное решение работает на смысл сцены.",
  "Что из увиденного вы возьмёте в свою работу.",
];
const VA_SCALE = WC.vaScale || [["«5»", "Все пункты схемы раскрыты, есть раскадровка и схема света, выводы самостоятельные"], ["«4»", "Раскрыто не менее 7 пунктов, выводы есть"], ["«3»", "Раскрыто 5–6 пунктов, анализ описательный"], ["«2»", "Анализ не сдан или раскрыто меньше 5 пунктов"]];
const WORK_SCALE = WC.workScale || [["«5»", "Задача недели решена, требования выполнены, работа выразительна"], ["«4»", "Задача решена, есть 1–2 технические ошибки"], ["«3»", "Задача решена частично или есть заметные технические ошибки"], ["«2»", "Работа не сдана или не соответствует заданию"]];
async function weeklyDoc(s) {
  if (!C.weekly || !C.weekly[s.n]) return;
  const W = C.weekly[s.n];
  const ch = [
    center(C.college, { bold: true }),
    center("ЕЖЕНЕДЕЛЬНЫЕ ЗАДАНИЯ", { bold: true, size: 28, before: 120 }),
    center(`по дисциплине «${C.discipline}» · ${s.course} курс, ${s.n} семестр`, { after: 200 }),
  ];
  const intro = W.work
    ? WC.introTwo ? WC.introTwo(W) : `Каждую неделю студент сдаёт два задания: визуальный анализ фрагмента фильма и ${W.work.kind.toLowerCase()} хронометражем ${W.work.length} на тему недели. Задания выдаются в начале недели и сдаются к первому занятию следующей недели. Сданные задания — условие допуска к зачёту (не менее 80 % по каждому виду).`
    : WC.introOne || "Каждую неделю студент сдаёт визуальный анализ фрагмента фильма. Задание выдаётся в начале недели и сдаётся к первому занятию следующей недели. Сданные задания — условие допуска к зачёту (не менее 80 %).";
  ch.push(P(intro, { indent: true }));
  ch.push(H2(WC.schemeTitle || "Визуальный анализ: схема"));
  VA_SCHEME.forEach((t) => ch.push(num(t, "va")));
  ch.push(P(WC.form || "Форма сдачи: 1–2 страницы текста со стоп-кадрами или 8–12 слайдов. Фрагмент выбирает студент (если преподаватель не указал другой).", { italics: true, before: 80 }));
  ch.push(table([1500, 13070], null, VA_SCALE, { size: 20 }));
  if (W.work) {
    ch.push(H2(`${W.work.kind} (${W.work.length}): требования`));
    W.work.req.forEach((t) => ch.push(bullet(t)));
    ch.push(table([1500, 13070], null, WORK_SCALE, { size: 20 }));
  }
  ch.push(H2("План по неделям"));
  if (W.work) {
    ch.push(table([800, 3800, 3200, 2300, 3170, 1300], ["Нед.", WC.colA || "Визуальный анализ: фильм", WC.colB || "На что смотреть", `${W.work.kind}: тема`, WC.colTask || "Операторская задача", "Срок сдачи"],
      W.weeks.map((w, i) => [i + 1, w[0], w[1], w[2], w[3], ""]), { size: 19, centerCols: [0] }));
  } else {
    ch.push(table([800, 6000, 6470, 1300], ["Нед.", WC.colA || "Визуальный анализ: фильм", WC.colB || "На что смотреть", "Срок сдачи"],
      W.weeks.map((w, i) => [i + 1, w[0], w[1], ""]), { size: 19, centerCols: [0] }));
  }
  ch.push(P(WC.note || "Фильмы указаны как рекомендованные; преподаватель может заменить фильм с той же операторской задачей.", { italics: true, before: 80, size: 20 }));
  ch.push(P("Ведомость сдачи", { bold: true, before: 300, after: 80, keepNext: true }));
  const n = W.weeks.length, cw = Math.floor((14570 - 400 - 2600) / n);
  ch.push(table([400, 2600, ...Array(n).fill(cw)], ["№", "Фамилия, имя", ...W.weeks.map((_, i) => String(i + 1))], Array.from({ length: 20 }, (_, i) => [i + 1, "", ...Array(n).fill("")]), { size: 18, centerCols: [0] }));
  ch.push(P(W.work ? "В клетке недели: «А» — анализ сдан, «Р» — работа сдана, или оценки через дробь." : "В клетке недели — оценка за анализ.", { italics: true, size: 20, before: 80 }));
  await save(makeDoc(ch, { landscape: true, refs: ["va"] }), `07_Еженедельные_задания/Еженедельные_задания_${s.n}_семестр_${s.course}_курс.docx`);
}

// ---------- 6г. Фонд оценочных средств ----------
async function fos() {
  const sems = SEMS;
  const range = sems.length > 1 ? `${sems[0].n}–${sems[sems.length - 1].n}` : `${sems[0].n}`;
  const total = sems.reduce((a, s) => a + hours(s).total, 0);
  const ch = [...titlePage("ФОНД ОЦЕНОЧНЫХ СРЕДСТВ", C.programSub)];
  ch.push(H1("1. Паспорт фонда оценочных средств"));
  ch.push(table([3200, 6155], null, [
    ["Дисциплина", C.discipline], ["Специальность", C.specialty], ["Основание", C.fgos],
    ["Семестры", range], ["Объём", `${total} ч`],
    ["Текущий контроль", C.fosCurrent], ["Промежуточная аттестация", C.fosAttest || "Зачёт в каждом семестре: билет из трёх вопросов (теория, технология съёмки, практическое задание)"],
  ], { size: 20 }));

  ch.push(H1("2. Результаты освоения и оценочные средства"));
  const rows = [
    ...C.skills.map((t) => [`Уметь: ${t.replace(/;$/, "")}`, "Выполняет задание по технологии, обосновывает выбор параметров и решений", C.fosSkillTools]),
    ...C.knowledge.map((t) => [`Знать: ${t.replace(/;$/, "")}`, "Даёт верные определения, приводит примеры, анализирует работы мастеров", "Устный ответ по билету, доклад на семинаре, тест"]),
    ...C.ok.map(([k, v]) => [`${k}. ${v}`, "Проявляет в учебной и творческой деятельности", "Наблюдение, семинар, проект, просмотр"]),
  ];
  ch.push(table([3800, 2900, 2655], ["Результат", "Показатель оценки", "Оценочное средство"], rows, { size: 19 }));

  ch.push(H1("3. Перечень оценочных средств"));
  ch.push(table([2600, 4555, 2200], ["Оценочное средство", "Краткая характеристика", "Где представлено"], C.fosTools, { size: 19 }));

  ch.push(H1("4. Текущий контроль по семестрам"));
  ch.push(table([1100, 8255], ["Семестр", "Оценочные средства текущего контроля"], sems.map((s) => [`${s.n} (${s.course} курс)`, C.fosBySem(s)]), { size: 19, centerCols: [0] }));

  ch.push(H1("5. Критерии оценки"));
  C.fosCriteria.forEach(([title, scale]) => {
    ch.push(P(title, { bold: true, keepNext: true, after: 60, before: 120 }));
    ch.push(table([1500, 7855], null, scale, { size: 20 }));
  });

  ch.push(H1("6. Промежуточная аттестация"));
  ch.push(P(attestSummary() + ".", { indent: true }));
  ch.push(H2("Условия допуска"));
  C.fosAdmission.forEach((t) => ch.push(bullet(t)));
  ch.push(H2("Порядок проведения"));
  (C.fosOrder || ["студент тянет билет (в том числе в программе «ФотоЗачёт»);", "подготовка — 20 минут; ответ — до 10 минут;", "практическое задание выполняется на оборудовании аудитории или студии;", "преподаватель может задать дополнительные вопросы по темам семестра."]).forEach((t) => ch.push(bullet(t)));
  ch.push(H2("Критерии"));
  ch.push(table([1500, 7855], null, C.fosPass || [
    ["Зачтено", "Теоретические вопросы раскрыты верно, с терминами и примерами; на технологический вопрос даны правильные параметры и объяснение; практическое задание выполнено, результат технически корректен."],
    ["Не зачтено", "Не раскрыт любой из трёх вопросов, или практическое задание не выполнено, или студент не может объяснить свои технические решения."],
  ], { size: 20 }));
  ch.push(H2("Перечень вопросов и практических заданий по семестрам"));
  sems.forEach((s) => {
    ch.push(P(`${s.n} семестр (${s.course} курс) — ${formName(s).toLowerCase()}`, { bold: true, keepNext: true, before: 160, after: 60 }));
    const { theory, practice } = C.fosQuestions(s);
    ch.push(P("Теоретические и технологические вопросы:", { italics: true, keepNext: true, after: 40 }));
    theory.forEach((q) => ch.push(num(q, `fq${s.n}`)));
    ch.push(P("Практические задания:", { italics: true, keepNext: true, after: 40, before: 80 }));
    practice.forEach((q) => ch.push(num(q, `fp${s.n}`)));
  });
  ch.push(P("Билеты по 20 на каждый семестр составлены из этих вопросов и заданий и лежат в папке «06_Зачеты_и_экзамены». Все билеты, формы аттестации по семестрам и экзамен по модулю уже встроены в программу «ФотоЗачёт» (вкладка «Программа»): загружать их вручную не нужно.", { italics: true, before: 160 }));
  const refs = ["fq", "fp"].flatMap((r) => sems.map((s) => r + s.n));
  await save(makeDoc(ch, { refs }), `08_Оценочные_средства/ФОС_${C.files.fosName}.docx`);
}

// ---------- 7. ПО для зачётов ----------
async function software() {
  const ch = [H1("Программное обеспечение для зачётов"), center(`по дисциплине «${C.discipline}», ${SEMS.length > 1 ? `${SEMS[0].n}–${SEMS[SEMS.length - 1].n} семестры` : `${SEMS[0].n} семестр`}`, { after: 240 })];
  ch.push(P("Для практического вопроса билета на компьютерах аудитории должно быть установлено ПО соответствующего семестра. Студент вправе выполнять задание в бесплатной альтернативе.", { indent: true }));
  ch.push(table([1100, 4200, 4500, 4768], ["Семестр", "Задачи практической части зачёта", "Основное ПО", "Бесплатная альтернатива"], C.software, { size: 20, centerCols: [0] }));
  if (C.softwareNote) ch.push(P(C.softwareNote, { italics: true, before: 160, size: 22 }));
  ch.push(H2("Оборудование для практической части зачёта"));
  C.examEquipment.forEach((t) => ch.push(bullet(t)));
  await save(makeDoc(ch, { landscape: true }), "06_Зачеты_и_экзамены/ПО_для_зачетов.docx");
}

(async () => {
  await program();
  await literature();
  for (const s of SEMS) { await ktp(s); await techcards(s); await seminars(s); await tickets(s); await normsDoc(s); await weeklyDoc(s); }
  await fos();
  await projects();
  await software();
  console.log("done");
})().catch((e) => { console.error(e); process.exit(1); });

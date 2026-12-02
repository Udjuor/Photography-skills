const {
  Document, Packer, Paragraph, TextRun, Table, TableRow, TableCell, WidthType,
  AlignmentType, HeadingLevel, PageBreak, PageOrientation, ShadingType, BorderStyle,
  LevelFormat, Footer, PageNumber,
} = require("docx");
const FONT = "Times New Roman";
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

module.exports = { run, P, H1, H2, bullet, num, pb, center, cell, table, makeDoc, Packer, Paragraph, TextRun, AlignmentType };

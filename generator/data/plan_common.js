// Общая сборка часов семестра по учебному плану.
// HOURS[n] = [всего, индивидуальные, ПАтт (часы промежуточной аттестации), КРП]; FORMS[n] — форма контроля или null.
function fit(s, n, remove = []) {
  let L = s.lessons.filter((l) => !remove.some((r) => l[1].startsWith(r)));
  const done = new Set();
  while (L.length < n) {
    let idx = -1;
    for (let i = L.length - 1; i >= 0; i--) if (L[i][0] === "К" && !done.has(L[i][1])) { idx = i; break; }
    if (idx < 0) for (let i = L.length - 1; i >= 0; i--) if (L[i][0] === "Т" && !done.has(L[i][1])) { idx = i; break; }
    if (idx < 0) throw new Error(`Семестр ${s.n}: нечего расширить`);
    const [, t, c, p, h] = L[idx];
    done.add(t);
    L.splice(idx + 1, 0, ["П", `Практикум по теме «${t}»`, `Закрепление и отработка: ${c.charAt(0).toLowerCase() + c.slice(1)}`, p, h]);
  }
  if (L.length > n) throw new Error(`Семестр ${s.n}: занятий ${L.length}, нужно ${n}`);
  s.lessons = L;
}
function finalize(sems, { HOURS, INDIV, KRP = {}, FORMS = {}, REMOVE = {} }) {
  for (const s of sems) {
    const [tot, ind, att, krp = 0] = HOURS[s.n];
    const group = tot - ind - att - krp;
    fit(s, Math.ceil(group / 2), REMOVE[s.n]);
    const n = s.lessons.length, odd = group - 2 * n;
    s.lessons = s.lessons.map((l, i) => [...l.slice(0, 5), odd === -1 && i === n - 1 ? 1 : 2]);
    s.hours = { tot, ind, att, krp, group };
    s.form = FORMS[s.n] || null;
    s.indivText = INDIV[s.n];
    s.krpText = KRP[s.n];
    let k = 0;
    s.lessons.forEach((l, i) => { if (l[0] === "С" && s.seminars[k]) s.seminars[k++].lesson = i + 1; });
    s.seminars = s.seminars.filter((x) => x.lesson);
    if (s.tickets && s.tickets.length !== 20) throw new Error(`Семестр ${s.n}: билетов ${s.tickets.length}`);
  }
  return sems;
}
module.exports = { fit, finalize };

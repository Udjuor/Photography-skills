// Часы по учебному плану: [всего, индивидуальные, аттестация]
const HOURS = { 3: [32, 5, 1], 4: [66, 5, 1], 5: [30, 6, 1], 6: [36, 6, 1] };
const INDIV = {
  3: "Индивидуальные занятия: освоение камеры и экспозиции в видео, разбор самостоятельных съёмок",
  4: "Индивидуальные занятия: движение камеры и свет, разбор самостоятельных съёмок",
  5: "Индивидуальные занятия: работа с кинокамерой, раскадровка и экспликация",
  6: "Индивидуальные занятия: цветокоррекция, консультации по итоговому видеопроекту",
};

function apply(sems) {
  for (const s of sems) {
    const [tot, ind, att] = HOURS[s.n];
    const group = tot - ind - att;
    const n = s.lessons.length;
    const odd = group - 2 * n; // 0 или -1
    if (odd !== 0 && odd !== -1) throw new Error(`Семестр ${s.n}: ${n} занятий не дают ${group} ч`);
    s.lessons = s.lessons.map((l, i) => [...l.slice(0, 5), odd === -1 && i === n - 1 ? 1 : 2]);
    s.hours = { tot, ind, att, group };
    s.indivText = INDIV[s.n];
    let k = 0;
    s.lessons.forEach((l, i) => { if (l[0] === "С") s.seminars[k++].lesson = i + 1; });
    if (s.tickets && s.tickets.length !== 20) throw new Error(`Семестр ${s.n}: билетов ${s.tickets.length}`);
  }
  return sems;
}
module.exports = { apply };

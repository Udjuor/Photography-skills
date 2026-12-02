// Часы по учебному плану: [всего, индивидуальные, аттестация]
const HOURS = { 3: [32, 4, 1], 4: [53, 4, 1], 5: [40, 4, 1], 6: [20, 4, 1], 7: [18, 4, 2] };
const INDIV = {
  3: "Индивидуальные занятия: разбор этюдов, работа над замыслом и логлайном",
  4: "Индивидуальные занятия: разбор сцен и диалогов, оформление сценария по формату",
  5: "Индивидуальные занятия: структура и жанр, консультации по экранизации и прикладным сценариям",
  6: "Индивидуальные занятия: редактура сценариев, подготовка заявки и питча",
  7: "Индивидуальные занятия: консультации по итоговому сценарию",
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

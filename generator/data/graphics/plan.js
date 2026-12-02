// Часы по учебному плану (ПланСвод): [всего, индивидуальные, ПАтт, КРП]
const { finalize } = require("../plan_common");
const HOURS = { 3: [28, 0, 0], 4: [44, 0, 0], 5: [16, 0, 0], 6: [18, 0, 0] };
const FORMS = { 6: "Дифференцированный зачёт" };
const INDIV = { 3: "", 4: "", 5: "", 6: "" };
module.exports = { apply: (sems) => finalize(sems, { HOURS, INDIV, FORMS }) };

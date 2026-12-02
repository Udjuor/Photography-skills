// Часы по учебному плану (ПланСвод): [всего, индивидуальные, ПАтт, КРП]
const { finalize } = require("../plan_common");
const HOURS = { 6: [36, 0, 0] };
const FORMS = { 6: "Дифференцированный зачёт" };
const REMOVE = {};
const KRP = {};
const INDIV = { 6: "" };
module.exports = { apply: (sems) => finalize(sems, { HOURS, INDIV, KRP, FORMS, REMOVE }) };

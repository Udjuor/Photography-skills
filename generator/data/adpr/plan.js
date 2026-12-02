// Часы по учебному плану (ПланСвод): [всего, индивидуальные, ПАтт, КРП]
const { finalize } = require("../plan_common");
const HOURS = { 5: [32, 0, 0] };
const FORMS = { 5: "Зачёт" };
const REMOVE = {};
const KRP = {};
const INDIV = { 5: "" };
module.exports = { apply: (sems) => finalize(sems, { HOURS, INDIV, KRP, FORMS, REMOVE }) };

/* Автоматична перевірка ядра «ВЕКТОР-ІТ Лаб».
 *
 * Запуск з теки лабораторії:  node tests/check_core.js
 *
 * Три рівні перевірки:
 *  1) контрольні значення, надруковані в тексті КРМ (табл. 2.5, 2.8, 2.9, 2.10, підрозділ 2.3), допуск 0,0001;
 *  2) відповідність еталонній Python-реалізації vektor_it (tests/golden_python.json), допуск 1e-6;
 *  3) відомі аналітичні випадки (узгоджена матриця МАІ, W = 1 і W = 0, домінуюча альтернатива).
 */
"use strict";
var path = require("path"), fs = require("fs");
var VK = require(path.join(__dirname, "..", "js", "core.js"));
var D = require(path.join(__dirname, "..", "js", "data.js"));
var G = JSON.parse(fs.readFileSync(path.join(__dirname, "golden_python.json"), "utf8"));

var passed = 0, failed = 0;
function ok(cond, name, detail) {
  if (cond) { passed++; } else { failed++; console.log("  ✗ " + name + (detail ? "  → " + detail : "")); }
}
function near(a, b, tol, name) { ok(Math.abs(a - b) <= tol, name, "отримано " + a + ", очікувалося " + b); }
function nearArr(a, b, tol, name) { a.forEach(function (x, i) { near(x, b[i], tol, name + "[" + i + "]"); }); }
function section(t) { console.log("\n▸ " + t); }

var P = VK.problemFromJSON(D.KRM_BASELINE);
var cc = VK.critCodes(P), ac = VK.altCodes(P), ref = P.reference;
var EXP = D.DEMO_EXPERTS.experts;

// ---------------------------------------------------------------- 1. числа КРМ
section("1. Відтворення чисел КРМ (допуск 0,0001)");
var rA = VK.run(P, { mode: "A", mcN: 500 });
Object.keys(ref.t25_weights).forEach(function (c) {
  var j = cc.indexOf(c);
  near(VK.util.round(rA.weights[j], 4), ref.t25_weights[c].global_w, 1e-4, "табл. 2.5 глобальна вага " + c);
  near(VK.util.round(rA.local_w[j], 4), ref.t25_weights[c].local_w, 1e-4, "табл. 2.5 локальна вага " + c);
});
Object.keys(ref.t25_group_w).forEach(function (g) { near(VK.util.round(rA.group_w[g], 4), ref.t25_group_w[g], 1e-4, "табл. 2.5 вага групи " + g); });
Object.keys(ref.t28_integral).forEach(function (a) {
  var i = ac.indexOf(a);
  near(VK.util.round(rA.evaluation.saw[i], 4), ref.t28_integral[a], 1e-4, "табл. 2.8 інтегральний бал " + a);
  ok(rA.evaluation.admitted[i] === ref.t28_filter[a], "табл. 2.8 бар'єрний фільтр " + a);
  var gs = Object.keys(rA.group_scores).map(function (g) { return rA.group_scores[g][i]; });
  nearArr(gs.map(function (x) { return VK.util.round(x, 3); }), ref.t28_groups[a], 1e-3 + 1e-9, "табл. 2.8 групові бали " + a);
});
ok(rA.evaluation.leader === "A6", "лідер за SAW – A6", rA.evaluation.leader);
ok(rA.evaluation.table.filter(function (r) { return r.admitted; }).map(function (r) { return r.code; }).join(">") === "A6>A1>A4>A3", "порядок допущених A6 > A1 > A4 > A3");
// табл. 2.9: схеми ваг
["rs", "ew"].forEach(function (sch) {
  var r = VK.run(P, { mode: "A", scheme: sch.toUpperCase(), sensitivity: false, checks: false });
  Object.keys(ref.t29).forEach(function (a) { near(VK.util.round(r.evaluation.saw[ac.indexOf(a)], 4), ref.t29[a][sch], 1e-4, "табл. 2.9 " + sch.toUpperCase() + " " + a); });
});
// TOPSIS, VIKOR (контрольні значення підрозділу 2.3)
var kTOP = { A6: 0.6398, A4: 0.5491, A1: 0.5152, A3: 0.3106 }, kVIK = { A6: 0, A4: 0.3641, A1: 0.5345, A3: 0.6925 };
rA.evaluation.rows.filter(function (r) { return r.admitted; }).forEach(function (r) {
  near(VK.util.round(r.topsis, 4), kTOP[r.code], 1e-4, "TOPSIS C " + r.code);
  near(VK.util.round(r.vikor, 4), kVIK[r.code], 1e-4, "VIKOR Q " + r.code);
});

// ---------------------------------------------------------------- 2. Python-еталон
section("2. Відповідність Python-реалізації vektor_it (допуск 1e-6)");
["A", "B"].forEach(function (mode) {
  var g = G[mode], r = VK.run(P, { mode: mode, mcN: 500 }, EXP), ev = r.evaluation;
  nearArr(r.weights, g.weights, 1e-6, mode + ": ваги");
  nearArr(r.local_w, g.local_w, 1e-6, mode + ": локальні ваги");
  nearArr(ev.saw, g.saw, 1e-6, mode + ": SAW");
  nearArr(ev.topsis.C, g.topsis_C, 1e-6, mode + ": TOPSIS C");
  nearArr(ev.vikor.Q, g.vikor_Q, 1e-6, mode + ": VIKOR Q");
  nearArr(ev.vikor.S, g.vikor_S, 1e-6, mode + ": VIKOR S");
  nearArr(ev.vikor.R, g.vikor_R, 1e-6, mode + ": VIKOR R");
  ok(ev.vikor.C1 === g.vikor_C1 && ev.vikor.C2 === g.vikor_C2, mode + ": умови VIKOR C1, C2");
  ok(JSON.stringify(ev.vikor.compromise) === JSON.stringify(g.compromise), mode + ": компромісна множина VIKOR");
  ok(ev.table.map(function (x) { return x.code; }).join() === g.order.join(), mode + ": порядок", ev.table.map(function (x) { return x.code; }).join());
  ok(ev.leader === g.leader, mode + ": лідер");
  Object.keys(g.spearman).forEach(function (k) { near(ev.spearman[k].rho, g.spearman[k], 1e-9, mode + ": ρ Спірмена " + k); });
  Object.keys(g.bounds).forEach(function (m) {
    g.bounds[m].forEach(function (row, k) {
      var b = r.bounds[m].rows[k];
      near(b.lo, row[2], 1e-6, mode + ": межа ↓ " + m + " " + row[0]);
      near(b.hi, row[3], 1e-6, mode + ": межа ↑ " + m + " " + row[0]);
      ok(b.rival_lo === row[4] && b.rival_hi === row[5], mode + ": новий лідер " + m + " " + row[0], b.rival_lo + "/" + b.rival_hi);
    });
  });
  if (mode === "A") {
    g.swaps.forEach(function (row, k) { ok(r.swaps.rows[k].order === row[2] && r.swaps.rows[k].changed === row[3], "A: перестановка рангів " + row[0]); });
    ok(r.onestep.length === g.onestep.length, "A: кількість варіантів зміни оцінок-припущень", r.onestep.length + " ≠ " + g.onestep.length);
    g.onestep.forEach(function (row, k) {
      var o = r.onestep[k]; ok(o && o.crit === row[0] && o.alt === row[1] && o.now === row[3] && o.order === row[4], "A: оцінка-припущення " + row[0] + "|" + row[1] + " → " + row[3]);
    });
  } else {
    var gk = r.group_ahp.kendall;
    near(gk.W, g.kendall.W, 1e-9, "B: W Кендалла"); near(gk.chi2, g.kendall.chi2, 1e-6, "B: χ²");
    near(gk.p, g.kendall.p, 1e-9, "B: p-значення χ²"); near(gk.ties_T, g.kendall.ties_T, 0, "B: поправка на зв'язки T");
    near(r.group_ahp.kendall_groups.W, g.kendall_groups.W, 1e-9, "B: W Кендалла (групи)");
    nearArr(r.group_ahp.weights_aip, g.weights_aip, 1e-6, "B: ваги AIP");
    g.indiv.forEach(function (e, k) {
      var d = r.group_ahp.individual[k].result;
      near(d.groups.CR, e.CR_groups, 1e-6, "B: CR груп " + e.id);
      near(d.groups.lambda_max, e.lmax_groups, 1e-6, "B: λmax груп " + e.id);
      Object.keys(e.CR_within).forEach(function (gr) { near(d.within[gr].CR, e.CR_within[gr], 1e-6, "B: CR " + gr + " " + e.id); });
      nearArr(d.global, e.global_w, 1e-6, "B: глобальні ваги " + e.id);
    });
    ok(JSON.stringify(r.group_ahp.excluded) === JSON.stringify(g.excluded), "B: виключені з агрегування матриці");
    ok(r.group_ahp.hints.length === g.hints.length, "B: кількість підказок щодо неузгоджених суджень");
    // Для матриці 3×3 відхилення |ln(a_ij·w_j/w_i)| усіх трьох суджень однакові (нічия), тому
    // порівнюється величина найбільшого відхилення, а не індекси обраного судження.
    g.hints.forEach(function (h, k) {
      var x = r.group_ahp.hints[k], dx = Math.abs(Math.log(x.a_ij / x.suggested)), dh = Math.abs(Math.log(h.a_ij / h.suggested));
      ok(x.expert === h.expert && x.block === h.block && Math.abs(dx - dh) < 1e-9, "B: підказка " + h.expert + "/" + h.block, dx + " / " + dh);
    });
    Object.keys(g.agg_CR).forEach(function (bl) {
      var c = bl === "groups" ? r.group_ahp.aggregated.groups.CR : r.group_ahp.aggregated.within[bl].CR;
      near(c, g.agg_CR[bl], 1e-6, "B: CR агрегованої матриці " + bl);
    });
  }
});

// ---------------------------------------------------------------- 3. аналітичні випадки
section("3. Відомі аналітичні випадки");
var ex = G.ahp_example, c = VK.ahp.consistency(ex.A);
nearArr(c.weights, ex.w, 1e-9, "МАІ: класична матриця 3×3, ваги"); near(c.CR, ex.CR, 1e-9, "МАІ: CR класичної матриці");
var w0 = [0.5, 0.3, 0.2], Ac = w0.map(function (a) { return w0.map(function (b) { return a / b; }); }), cc0 = VK.ahp.consistency(Ac);
nearArr(cc0.weights, w0, 1e-12, "МАІ: узгоджена матриця відтворює ваги"); near(cc0.CR, 0, 1e-12, "МАІ: CR узгодженої матриці = 0");
near(VK.experts.kendallW([[1, 2, 3, 4], [1, 2, 3, 4], [1, 2, 3, 4]]).W, 1, 1e-12, "Кендалл: повна згода W = 1");
near(VK.experts.kendallW([[1, 2, 3, 4], [4, 3, 2, 1]]).W, 0, 1e-12, "Кендалл: протилежні ранжування W = 0");
var Xd = [[5, 5, 5], [3, 3, 3], [1, 2, 1]], wd = [0.4, 0.4, 0.2], tb = ["benefit", "benefit", "benefit"];
near(VK.mcda.topsis(Xd, wd, tb).C[0], 1, 1e-12, "TOPSIS: домінуюча альтернатива C = 1");
near(VK.mcda.vikor(Xd, wd, tb).Q[0], 0, 1e-12, "VIKOR: домінуюча альтернатива Q = 0");
near(VK.util.sum(VK.weights.roc(14)), 1, 1e-12, "ROC: сума ваг = 1");
near(VK.util.chi2sf(3.841458820694124, 1), 0.05, 1e-9, "χ²: p(3,8415; df = 1) = 0,05");
var sp = VK.mcda.spearman([1, 2, 3, 4, 5], [2, 1, 3, 4, 5]); near(sp.rho, 0.9, 1e-12, "Спірмен: ρ = 0,9");
// Монте-Карло: ймовірність лідерства близька до Python (інший ГПВЧ, тому допуск статистичний)
var mc = VK.run(P, { mode: "A", mcN: 4000, checks: false }).mc.SAW;
ok(mc.p_leader[3] > 0.5, "Монте-Карло: A6 лідирує в більшості збурень", mc.p_leader.join(" "));
near(VK.util.sum(mc.acceptability.map(function (r) { return r[0]; })), 1, 1e-9, "Монте-Карло: сума ймовірностей лідерства = 1");

console.log("\nРезультат: пройдено " + passed + ", не пройдено " + failed + ".");
process.exit(failed ? 1 : 0);

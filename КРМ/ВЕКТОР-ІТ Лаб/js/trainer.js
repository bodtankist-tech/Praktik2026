/* «ВЕКТОР-ІТ Лаб» — тренажер: 8 рівнів, кожен відпрацьовує один крок методики КРМ.
 * Завдання генеруються випадково; правильні відповіді рахує те саме ядро VK, що й лабораторія. */
(function () {
  "use strict";
  var $ = function (s) { return document.querySelector(s); };
  var f = VK.util.fmt, STORE = "vektor-it-trainer-v1";
  var rnd = Math.random;
  var ri = function (a, b) { return a + Math.floor(rnd() * (b - a + 1)); };
  var pick = function (a) { return a[Math.floor(rnd() * a.length)]; };
  var shuffle = function (a) { a = a.slice(); for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(rnd() * (i + 1)), t = a[i]; a[i] = a[j]; a[j] = t; } return a; };
  var range = function (n) { var r = []; for (var i = 0; i < n; i++) r.push(i); return r; };
  function table(head, rows) { return "<table style=\"width:auto\"><tr>" + head.map(function (x) { return "<th class=\"c\">" + x + "</th>"; }).join("") + "</tr>" + rows.map(function (r) { return "<tr>" + r.map(function (x, i) { return "<td class=\"" + (i ? "c" : "") + "\">" + x + "</td>"; }).join("") + "</tr>"; }).join("") + "</table>"; }
  var CR = ["К1", "К2", "К3", "К4", "К5"], AL = ["A1", "A2", "A3", "A4"];
  var lbl = function (v) { return v >= 1 ? String(Math.round(v)) : "1/" + Math.round(1 / v); };

  var LEVELS = [
    { title: "Ваги ROC", skill: "ранговий центроїд за порядком важливості", gen: function () {
      var n = ri(4, 5), ranks = shuffle(range(n).map(function (i) { return i + 1; })), w = VK.weights.fromRanks(ranks, "ROC");
      return { q: "Експерт упорядкував " + n + " критеріїв за важливістю (ранг 1 – найважливіший). Обчисліть ваги методом рангового центроїда (ROC).",
        body: table(["Критерій"].concat(CR.slice(0, n)), [["Ранг"].concat(ranks)]),
        fields: CR.slice(0, n).map(function (c, j) { return { label: "w(" + c + ")", ans: w[j] }; }),
        explain: "w(r) = (1/n)·Σ_{k=r..n} 1/k, n = " + n + ". Наприклад, w(ранг 1) = (1/" + n + ")·(" + range(n).map(function (k) { return "1/" + (k + 1); }).join(" + ") + ") = " + f(VK.weights.roc(n)[0]) + ". Сума ваг дорівнює 1." };
    } },
    { title: "Групові й локальні ваги", skill: "розкладання глобальних ваг на групи (табл. 2.5)", gen: function () {
      var w = VK.weights.fromRanks(shuffle([1, 2, 3, 4, 5]), "ROC"), grp = ["Т", "Т", "Оп", "Оп", "Оп"];
      var gi = { "Т": [0, 1], "Оп": [2, 3, 4] }, lg = VK.weights.localAndGroup(w, gi), k = ri(0, 1), m = ri(2, 4);
      return { q: "Відомі глобальні ваги п'яти критеріїв двох груп. Знайдіть вагу групи «Оп» і локальні (внутрішньогрупові) ваги двох критеріїв.",
        body: table(["Критерій"].concat(CR), [["Група"].concat(grp), ["Глобальна вага"].concat(w.map(function (x) { return f(x); }))]),
        fields: [{ label: "вага групи Оп", ans: lg.group["Оп"] }, { label: "локальна вага " + CR[k], ans: lg.local[k] }, { label: "локальна вага " + CR[m], ans: lg.local[m] }],
        explain: "Вага групи – сума глобальних ваг її критеріїв: W(Оп) = " + [2, 3, 4].map(function (j) { return f(w[j]); }).join(" + ") + " = " + f(lg.group["Оп"]) + ". Локальна вага – частка в групі: w_лок = w_глоб / W(групи), напр. " + CR[m] + ": " + f(w[m]) + " / " + f(lg.group["Оп"]) + " = " + f(lg.local[m]) + "." };
    } },
    { title: "Бар'єрний фільтр", skill: "некомпенсаторний відсів за порогами", gen: function () {
      var X = AL.map(function () { return range(4).map(function () { return ri(1, 5); }); }), thr = { 0: 3, 2: 3 };
      var adm = VK.mcda.barrierFilter(X, thr, ["benefit", "benefit", "benefit", "benefit"]);
      return { q: "Пороговими є К1 і К3 (мінімальний допустимий бал – 3). Які альтернативи допускаються до ранжування?",
        body: table(["Альтернатива", "К1 (≥ 3)", "К2", "К3 (≥ 3)", "К4", "Сума балів"], X.map(function (r, i) { return [AL[i]].concat(r).concat([VK.util.sum(r)]); })),
        fields: AL.map(function (a, i) { return { label: a + " допущено?", ans: adm[i] ? 1 : 0, choice: [["1", "так"], ["0", "ні"]] }; }),
        explain: "Допускаються лише альтернативи, у яких К1 ≥ 3 і К3 ≥ 3 одночасно. Висока сума балів не компенсує невиконання порогу – у цьому суть некомпенсаторного фільтра. Допущено: " + (AL.filter(function (_, i) { return adm[i]; }).join(", ") || "жодної") + "." };
    } },
    { title: "Зважена сума (SAW)", skill: "інтегральна оцінка з нормуванням x/5", gen: function () {
      var w = VK.weights.fromRanks(shuffle([1, 2, 3]), "ROC"), t = ["benefit", "benefit", "cost"];
      var X = AL.slice(0, 3).map(function () { return range(3).map(function () { return ri(1, 5); }); }), U = VK.mcda.saw(X, w, t, 1, 5);
      return { q: "Обчисліть інтегральну оцінку SAW для кожної альтернативи. К3 – критерій витрат (більший бал – більші витрати). Нормування за верхньою межею шкали 1–5, як у КРМ.",
        body: table(["", "К1 (вигода)", "К2 (вигода)", "К3 (витрати)"], [["вага"].concat(w.map(function (x) { return f(x); }))].concat(X.map(function (r, i) { return [AL[i]].concat(r); }))),
        fields: AL.slice(0, 3).map(function (a, i) { return { label: "U(" + a + ")", ans: U[i] }; }),
        explain: "U = Σ w_j·y_j; для вигоди y = x/5, для витрат y = (5 + 1 − x)/5. Напр., U(A1) = " + f(w[0]) + "·" + X[0][0] + "/5 + " + f(w[1]) + "·" + X[0][1] + "/5 + " + f(w[2]) + "·(6 − " + X[0][2] + ")/5 = " + f(U[0]) + "." };
    } },
    { title: "TOPSIS", skill: "відстані до ідеального й антиідеального рішень", gen: function () {
      var w = VK.weights.fromRanks(shuffle([1, 2, 3]), "ROC"), X, tp;
      do { X = AL.slice(0, 3).map(function () { return range(3).map(function () { return ri(1, 5); }); }); tp = VK.mcda.topsis(X, w, ["benefit", "benefit", "benefit"]); }
      while (new Set(tp.C.map(function (c) { return c.toFixed(3); })).size < 3);
      var lead = VK.util.round(tp.C.indexOf(Math.max.apply(null, tp.C)), 0);
      return { q: "Усі критерії – вигода. Виконайте TOPSIS для альтернативи A1 і визначте лідера.",
        body: table(["", "К1", "К2", "К3"], [["вага"].concat(w.map(function (x) { return f(x); }))].concat(X.map(function (r, i) { return [AL[i]].concat(r); }))),
        fields: [{ label: "r₁₁ = x₁₁/√Σx²", ans: tp.R[0][0] }, { label: "D⁺(A1)", ans: tp.D_plus[0] }, { label: "D⁻(A1)", ans: tp.D_minus[0] }, { label: "C(A1)", ans: tp.C[0] },
                 { label: "лідер", ans: lead, choice: AL.slice(0, 3).map(function (a, i) { return [String(i), a]; }) }],
        explain: "1) r_ij = x_ij/√(Σ_i x_ij²); 2) v_ij = w_j·r_ij; 3) A⁺ = max v_ij, A⁻ = min v_ij за кожним критерієм; 4) D⁺, D⁻ – евклідові відстані; 5) C = D⁻/(D⁺ + D⁻). Для A1: D⁺ = " + f(tp.D_plus[0]) + ", D⁻ = " + f(tp.D_minus[0]) + ", C = " + f(tp.C[0]) + ". C усіх: " + tp.C.map(function (c, i) { return AL[i] + " " + f(c); }).join(", ") + "." };
    } },
    { title: "МАІ і узгодженість", skill: "пріоритети, λmax, CR матриці 3×3", gen: function () {
      var vals = [2, 3, 4, 5, 1 / 2, 1 / 3], A = VK.ahp.fromUpper([pick(vals), pick([3, 5, 7, 2]), pick(vals)], 3), c = VK.ahp.consistency(A);
      return { q: "Експерт порівняв три критерії попарно за шкалою Сааті. Знайдіть вектор пріоритетів, λmax, CR і зробіть висновок про узгодженість (RI(3) = 0,58).",
        body: table(["", "К1", "К2", "К3"], A.map(function (r, i) { return [CR[i]].concat(r.map(lbl)); })),
        fields: [{ label: "w(К1)", ans: c.weights[0], tol: 0.005 }, { label: "w(К2)", ans: c.weights[1], tol: 0.005 }, { label: "w(К3)", ans: c.weights[2], tol: 0.005 },
                 { label: "λmax", ans: c.lambda_max, tol: 0.01 }, { label: "CR", ans: c.CR, tol: 0.008 }, { label: "узгоджена?", ans: c.consistent ? 1 : 0, choice: [["1", "так (CR < 0,10)"], ["0", "ні"]] }],
        explain: "Для матриці 3×3 вектор пріоритетів точно дорівнює нормованим середнім геометричним рядків: g_i = (a_i1·a_i2·a_i3)^(1/3), w_i = g_i/Σg. λmax = Σ_i (A·w)_i (бо Σw = 1). CI = (λmax − 3)/2 = " + f(c.CI) + "; CR = CI/0,58 = " + f(c.CR) + " → " + (c.consistent ? "узгоджена" : "неузгоджена, судження треба переглянути") + "." };
    } },
    { title: "Конкордація Кендалла", skill: "узгодженість ранжувань групи експертів", gen: function () {
      var R = range(3).map(function () { return shuffle([1, 2, 3, 4]); }), kw = VK.experts.kendallW(R);
      var Rj = range(4).map(function (j) { return VK.util.sum(R.map(function (r) { return r[j]; })); });
      return { q: "Три експерти проранжували чотири технології (1 – найкраща). Обчисліть суму квадратів відхилень S і коефіцієнт конкордації W.",
        body: table(["Експерт", "ІТ-1", "ІТ-2", "ІТ-3", "ІТ-4"], R.map(function (r, e) { return ["Е" + (e + 1)].concat(r); })),
        fields: [{ label: "S", ans: kw.S, tol: 0.01 }, { label: "W", ans: kw.W, tol: 0.002 }],
        explain: "R_j – сума рангів об'єкта: " + Rj.join(", ") + "; середнє R̄ = " + (VK.util.sum(Rj) / 4) + ". S = Σ(R_j − R̄)² = " + f(kw.S, 1) + ". W = 12S / (E²(n³ − n)) = 12·" + f(kw.S, 1) + " / (9·60) = " + f(kw.W) + ". W = 1 – повна згода, W = 0 – повна незгода." };
    } },
    { title: "Межа стійкості лідера", skill: "вага, за якої лідер змінюється (SAW)", gen: function () {
      for (;;) {
        var w = VK.weights.fromRanks(shuffle([1, 2, 3]), "ROC"), X = [range(3).map(function () { return ri(1, 5); }), range(3).map(function () { return ri(1, 5); })];
        var U = VK.mcda.saw(X, w, ["benefit", "benefit", "benefit"]), Y = X.map(function (r) { return r.map(function (x) { return x / 5; }); });
        if (Math.abs(U[0] - U[1]) < 0.02) continue;
        var L = U[0] > U[1] ? 0 : 1, O = 1 - L, k = ri(0, 2);
        var rest = function (i) { return (U[i] - w[k] * Y[i][k]) / (1 - w[k]); };
        var a = rest(L) - rest(O), b = Y[L][k] - Y[O][k], slope = b - a;
        if (Math.abs(slope) < 1e-9) continue;
        var t0 = -a / slope;
        if (!(t0 > 0.02 && t0 < 0.98) || Math.abs(t0 - w[k]) < 0.02) continue;
        return { q: "Вага критерію К" + (k + 1) + " змінюється, решта ваг перераховуються пропорційно. За якої ваги К" + (k + 1) + " альтернативи A1 і A2 зрівняються (лідер зміниться)? Нормування x/5.",
          body: table(["", "К1", "К2", "К3"], [["базова вага"].concat(w.map(function (x) { return f(x); }))].concat(X.map(function (r, i) { return [AL[i]].concat(r); }))),
          fields: [{ label: "лідер за базових ваг", ans: L, choice: [["0", "A1"], ["1", "A2"]] }, { label: "w(К" + (k + 1) + ") рівноваги", ans: t0, tol: 0.003 }],
          explain: "U_i(t) = t·y_ik + (1 − t)·Ū_i, де Ū_i = (U_i − w_k·y_ik)/(1 − w_k) – внесок решти критеріїв. Прирівнявши U_A1(t) = U_A2(t), отримуємо t* = " + f(t0) + ". Базова вага " + f(w[k]) + "; запас стійкості |t* − w_k| = " + f(Math.abs(t0 - w[k])) + " (" + f(100 * Math.abs(t0 - w[k]) / w[k], 0) + " % від базової ваги). У лабораторії (вкладка 6) так само обчислюються межі для кожного критерію." };
      }
    } }
  ];

  var prog = { done: {}, tries: {} };
  try { prog = JSON.parse(localStorage.getItem(STORE) || "null") || prog; } catch (e) { /* без збереження */ }
  function save() { try { localStorage.setItem(STORE, JSON.stringify(prog)); } catch (e) { /* ігноруємо */ } }
  var cur = 0, task = null;

  function num(s) { return parseFloat(String(s).replace(",", ".").replace(/\s/g, "")); }
  function renderLevels() {
    $("#levels").innerHTML = LEVELS.map(function (L, i) { return '<button data-l="' + i + '" class="' + (i === cur ? "on " : "") + (prog.done[i] ? "done" : "") + '" title="' + L.skill + '">' + (i + 1) + ". " + L.title + "</button>"; }).join("");
  }
  function newTask() { task = LEVELS[cur].gen(); renderTask(); }
  function renderTask() {
    var L = LEVELS[cur];
    var html = '<h2>Рівень ' + (cur + 1) + ". " + L.title + '</h2><p class="muted">Навичка: ' + L.skill + '</p><p class="task-q">' + task.q + "</p>" + task.body + '<div class="answer">';
    task.fields.forEach(function (fd, k) {
      html += "<label for=\"fd" + k + "\">" + fd.label + "</label>" + (fd.choice ? '<select id="fd' + k + '"><option value="">—</option>' + fd.choice.map(function (c) { return '<option value="' + c[0] + '">' + c[1] + "</option>"; }).join("") + "</select>"
        : '<input type="text" id="fd' + k + '" inputmode="decimal" autocomplete="off">') + '<span class="fb" id="fb' + k + '"></span>';
    });
    html += '</div><div class="row"><button class="btn acc" id="t-check">Перевірити</button><button class="btn alt" id="t-new">Нове завдання</button>' + (cur < LEVELS.length - 1 ? '<button class="btn alt" id="t-next">Наступний рівень →</button>' : "") + '</div><div id="t-explain"></div>';
    $("#level-body").innerHTML = html;
    $("#t-check").onclick = check; $("#t-new").onclick = newTask;
    var nx = $("#t-next"); if (nx) nx.onclick = function () { cur++; renderLevels(); newTask(); };
    renderLevels(); renderSummary();
  }
  function check() {
    var allOk = true;
    task.fields.forEach(function (fd, k) {
      var el = $("#fd" + k), v = fd.choice ? (el.value === "" ? NaN : +el.value) : num(el.value), tol = fd.choice ? 0 : (fd.tol || 0.0015);
      var good = !isNaN(v) && Math.abs(v - fd.ans) <= tol + 1e-12;
      allOk = allOk && good;
      el.classList.toggle("w-ok", good); el.classList.toggle("w-bad", !good);
      var shown = fd.choice ? fd.choice.filter(function (c) { return +c[0] === fd.ans; })[0][1] : f(fd.ans);
      $("#fb" + k).className = "fb " + (good ? "ok" : "bad");
      $("#fb" + k).textContent = good ? "✓ правильно" : "✗ правильна відповідь: " + shown;
    });
    prog.tries[cur] = (prog.tries[cur] || 0) + 1;
    if (allOk) prog.done[cur] = true;
    save();
    $("#t-explain").innerHTML = '<div class="note ' + (allOk ? "ok" : "warn") + '"><b>' + (allOk ? "Рівень пройдено." : "Є помилки – розберіть пояснення і спробуйте нове завдання.") + "</b><br>" + task.explain + "</div>";
    renderLevels(); renderSummary();
  }
  function renderSummary() {
    var n = Object.keys(prog.done).length;
    $("#level-summary").innerHTML = "<h3 style=\"margin-top:0\">Прогрес: " + n + " з " + LEVELS.length + " рівнів</h3><table style=\"width:auto\"><tr><th>Рівень</th><th>Навичка</th><th class=\"c\">Спроб</th><th class=\"c\">Статус</th></tr>" +
      LEVELS.map(function (L, i) { return "<tr><td>" + (i + 1) + ". " + L.title + "</td><td>" + L.skill + '</td><td class="c">' + (prog.tries[i] || 0) + '</td><td class="c">' + (prog.done[i] ? '<span class="tag ok">пройдено</span>' : '<span class="tag">—</span>') + "</td></tr>"; }).join("") +
      '</table><div class="row"><button class="btn alt" id="t-reset">Скинути прогрес</button>' + (n === LEVELS.length ? '<span class="tag ok">Усі рівні пройдено – методику КРМ опановано.</span>' : "") + "</div>";
    $("#t-reset").onclick = function () { if (confirm("Скинути прогрес тренажера?")) { prog = { done: {}, tries: {} }; save(); renderLevels(); renderSummary(); } };
  }
  $("#levels").onclick = function (e) { var l = e.target.getAttribute("data-l"); if (l === null) return; cur = +l; newTask(); };
  window.VKTrainer = { levels: LEVELS };
  newTask();
})();

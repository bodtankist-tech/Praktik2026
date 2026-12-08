/* «ВЕКТОР-ІТ Лаб» — інтерфейс лабораторії. Обчислення — js/core.js (VK), діаграми — js/charts.js (VKCharts). */
(function () {
  "use strict";
  var $ = function (s) { return document.querySelector(s); };
  var f = VK.util.fmt, CH = VKCharts;
  function h(s) { return String(s === null || s === undefined ? "" : s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); }
  function deep(o) { return JSON.parse(JSON.stringify(o)); }
  var STORE = "vektor-it-lab-v1";
  var GROUP_COL = {};

  // ---------------------------------------------------------------- стан
  var S = {
    problem: VK.problemFromJSON(KRM_BASELINE),
    experts: deep(DEMO_EXPERTS.experts),
    set: { mode: "A", scheme: "ROC", manual: null, main: "SAW", control: "TOPSIS", v: 0.5, excludeInconsistent: true, mcN: 3000, mcConcentration: 200 },
    tab: "data", res: null, error: null,
    ui: { expert: 0, block: "groups", sensMethod: null, sensCrit: 0, sensT: null }
  };
  try {
    var saved = JSON.parse(localStorage.getItem(STORE) || "null");
    if (saved && saved.problem) { S.problem = VK.problemFromJSON(saved.problem); S.experts = saved.experts || S.experts; Object.assign(S.set, saved.set || {}); }
  } catch (e) { /* сховище недоступне – працюємо без збереження */ }
  function persist() { try { localStorage.setItem(STORE, JSON.stringify({ problem: VK.problemToJSON(S.problem), experts: S.experts, set: S.set })); } catch (e) { /* ігноруємо */ } }

  function groupNames() { var m = {}; S.problem.groups.forEach(function (g) { m[g.code] = g.name; }); return m; }
  function colorGroups() { VK.groupIndex(S.problem).order.forEach(function (g, k) { GROUP_COL[g] = CH.SERIES[k % CH.SERIES.length]; }); }

  // ---------------------------------------------------------------- обчислення
  function compute() {
    S.error = null; colorGroups();
    var p = S.problem, msgs = VK.validate(p);
    if (S.set.mode === "A" && S.set.scheme !== "MANUAL" && msgs.some(function (m) { return /Ранги|ранг/.test(m); })) {
      S.res = null; S.error = msgs.join("; "); return;
    }
    if (S.set.mode === "B") {
      var gi = VK.groupIndex(p), bad = S.experts.length === 0 || S.experts.some(function (e) {
        return e.groups.length !== gi.order.length || gi.order.some(function (g) { return !e.within[g] || e.within[g].length !== gi.index[g].length; });
      });
      if (bad) { S.res = null; S.error = "Структура матриць експертів не відповідає поточній ієрархії критеріїв (змінено групи або кількість критеріїв). Натисніть «Скинути судження експертів» на вкладці 3 або поверніть вихідні дані КРМ."; return; }
    }
    if (S.set.scheme === "MANUAL" && (!S.set.manual || S.set.manual.length !== p.criteria.length)) S.set.manual = VK.weights.fromRanks(p.criteria.map(function (c, j) { return j + 1; }), "EW");
    try {
      S.res = VK.run(p, { mode: S.set.mode, scheme: S.set.scheme, manual: S.set.manual, main: S.set.main, control: S.set.control, v: S.set.v,
                          excludeInconsistent: S.set.excludeInconsistent, mcN: S.set.mcN, mcConcentration: S.set.mcConcentration, nGrid: 1001 }, S.experts);
    } catch (e) { S.res = null; S.error = e.message; }
    persist();
  }
  function refresh() { compute(); renderAll(); }

  // ---------------------------------------------------------------- глобальна панель
  function renderBar() {
    var s = S.set, methods = ["SAW", "TOPSIS", "VIKOR"];
    var html = '<span>Режим зважування:</span><span class="seg" id="seg-mode">' +
      '<button data-v="A" class="' + (s.mode === "A" ? "on" : "") + '">A – рангові ваги (методика КРМ)</button>' +
      '<button data-v="B" class="' + (s.mode === "B" ? "on" : "") + '">B – МАІ, група експертів</button></span>';
    html += '<label class="opt">Основний метод <select id="sel-main">' + methods.map(function (m) { return "<option" + (m === s.main ? " selected" : "") + ">" + m + "</option>"; }).join("") + "</select></label>";
    html += '<label class="opt">Контрольний <select id="sel-ctrl">' + methods.filter(function (m) { return m !== s.main; }).map(function (m) { return "<option" + (m === s.control ? " selected" : "") + ">" + m + "</option>"; }).join("") + "</select></label>";
    html += '<label class="opt">VIKOR v <input type="number" id="inp-v" min="0" max="1" step="0.05" value="' + s.v + '"></label>';
    html += '<span style="margin-left:auto"></span><button class="btn alt" id="b-reset">Дані КРМ</button>' +
      '<button class="btn alt" id="b-load">Відкрити JSON</button><button class="btn alt" id="b-save">Зберегти JSON</button>' +
      '<button class="btn alt" id="b-csv">Таблиця CSV</button><input type="file" id="file" accept=".json" class="hidden">';
    $("#global-bar").innerHTML = html;
    $("#seg-mode").onclick = function (e) {
      var v = e.target.getAttribute("data-v"); if (!v) return;
      S.set.mode = v; S.set.main = v === "A" ? "SAW" : "TOPSIS"; S.set.control = v === "A" ? "TOPSIS" : "SAW"; refresh();
    };
    $("#sel-main").onchange = function () { S.set.main = this.value; if (S.set.control === S.set.main) S.set.control = ["SAW", "TOPSIS", "VIKOR"].filter(function (m) { return m !== S.set.main; })[0]; refresh(); };
    $("#sel-ctrl").onchange = function () { S.set.control = this.value; refresh(); };
    $("#inp-v").onchange = function () { var v = parseFloat(this.value); if (v >= 0 && v <= 1) { S.set.v = v; refresh(); } };
    $("#b-reset").onclick = function () {
      if (!confirm("Повернути вихідні дані КРМ і демонстраційні судження експертів? Ваші зміни буде втрачено.")) return;
      S.problem = VK.problemFromJSON(KRM_BASELINE); S.experts = deep(DEMO_EXPERTS.experts); S.set.scheme = "ROC"; S.set.manual = null; refresh();
    };
    $("#b-save").onclick = function () {
      download("vektor_it_zadacha.json", JSON.stringify({ problem: VK.problemToJSON(S.problem), experts: S.experts, settings: S.set }, null, 1), "application/json");
    };
    $("#b-load").onclick = function () { $("#file").click(); };
    $("#file").onchange = function () {
      var file = this.files[0]; if (!file) return;
      var rd = new FileReader();
      rd.onload = function () {
        try {
          var d = JSON.parse(rd.result), pj = d.problem || d;
          S.problem = VK.problemFromJSON(pj);
          if (d.experts) S.experts = d.experts;
          if (d.settings) Object.assign(S.set, d.settings);
          refresh();
        } catch (e) { alert("Не вдалося прочитати файл: " + e.message); }
      };
      rd.readAsText(file, "utf-8");
    };
    $("#b-csv").onclick = exportCSV;
  }
  function download(name, text, type) {
    var blob = new Blob(["﻿" + text], { type: type + ";charset=utf-8" }), a = document.createElement("a");
    a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 500);
  }
  function exportCSV() {
    if (!S.res) return;
    var p = S.problem, r = S.res, L = [];
    var c = function (x, d) { return x === null || x === undefined || isNaN(x) ? "" : (+x).toFixed(d === undefined ? 4 : d).replace(".", ","); };
    L.push("Ваги критеріїв;;;;"); L.push("Критерій;Група;Назва;Глобальна вага;Локальна вага");
    p.criteria.forEach(function (cr, j) { L.push([cr.code, cr.group, '"' + cr.name + '"', c(r.weights[j]), c(r.local_w[j])].join(";")); });
    L.push(""); L.push("Результати ранжування (режим " + r.settings.mode + ", основний метод " + r.main + ");;;;;;;;");
    L.push("Альтернатива;Допущено;Невиконані пороги;SAW;Ранг SAW;TOPSIS C;Ранг TOPSIS;VIKOR Q;Ранг VIKOR");
    r.evaluation.table.forEach(function (x) {
      L.push([x.code + " " + x.name, x.admitted ? "так" : "ні", x.fails.join(", ") || "–", c(x.saw), x.rank_saw || "", c(x.topsis), x.rank_topsis || "", c(x.vikor), x.rank_vikor || ""].join(";"));
    });
    Object.keys(r.bounds).forEach(function (m) {
      L.push(""); L.push("Межі стійкості лідера " + r.bounds[m].leader + " (" + m + ");;;;;;");
      L.push("Критерій;Вага;Нижня межа;Верхня межа;Відносний запас, %;Новий лідер ↓;Новий лідер ↑");
      r.bounds[m].rows.forEach(function (b) { L.push([b.crit, c(b.w), c(b.lo), c(b.hi), c(b.rel_margin, 1), b.rival_lo, b.rival_hi].join(";")); });
    });
    download("vektor_it_rezultaty.csv", L.join("\r\n"), "text/csv");
  }

  function renderWarnings() {
    var w = [];
    if (S.error) w.push('<div class="note bad"><b>Розрахунок неможливий:</b> ' + h(S.error) + "</div>");
    if (S.res) S.res.warnings.forEach(function (m) { w.push('<div class="note warn">' + h(m) + "</div>"); });
    if (S.set.mode === "B") w.push('<div class="note warn"><span class="tag demo">ПРИКЛАД</span> Режим B використовує судження умовних експертів, згенеровані алгоритмом. Для реального висновку замініть їх анкетами експертів на вкладці 3.</div>');
    $("#warnings").innerHTML = w.join("");
  }

  // ---------------------------------------------------------------- 1. вихідні дані
  function renderData() {
    var p = S.problem, gn = groupNames(), sc = [];
    for (var v = p.scale_min; v <= p.scale_max; v++) sc.push(v);
    var html = '<div class="panel"><h2>Критерії оцінювання</h2><p class="muted small">Ранг 1 – найважливіший критерій (визначає ваги ROC у режимі A). Поріг – мінімальний допустимий бал бар\'єрного фільтра (для критеріїв витрат – максимальний). Наведіть курсор на назву, щоб побачити показник і шкалу.</p><div class="scroll"><table><tr><th>Шифр</th><th>Група</th><th>Назва</th><th>Тип</th><th class="c">Ранг</th><th class="c">Поріг</th><th>Обґрунтування рангу</th></tr>';
    p.criteria.forEach(function (c, j) {
      html += "<tr><td><b>" + h(c.code) + "</b></td><td>" + h(gn[c.group] || c.group) + '</td><td title="' + h(c.indicator) + '">' + h(c.name) + "</td>" +
        '<td><select data-crit="' + j + '" data-f="type"><option value="benefit"' + (c.type === "benefit" ? " selected" : "") + '>вигода</option><option value="cost"' + (c.type === "cost" ? " selected" : "") + ">витрати</option></select></td>" +
        '<td class="c"><input type="number" min="1" max="' + p.criteria.length + '" data-crit="' + j + '" data-f="rank" value="' + h(c.rank) + '" style="width:56px"></td>' +
        '<td class="c"><select data-crit="' + j + '" data-f="threshold"><option value="">–</option>' + sc.map(function (v) { return "<option" + (+c.threshold === v ? " selected" : "") + ">" + v + "</option>"; }).join("") + "</select></td>" +
        '<td class="small muted">' + h(c.rank_basis) + "</td></tr>";
    });
    html += "</table></div></div>";

    html += '<div class="panel"><h2>Альтернативи і матриця оцінок (шкала ' + p.scale_min + "–" + p.scale_max + ')</h2><p class="muted small">Рядки – критерії, стовпці – альтернативи. <span class="tag">підкреслення пунктиром</span> – оцінка-припущення (П), без підкреслення – оцінка за джерелом (Д); підставу видно у підказці. Порогові критерії обведено.</p><div class="scroll"><table><tr><th>Критерій</th>';
    p.alternatives.forEach(function (a, i) {
      html += '<th class="c"><input type="text" data-alt="' + i + '" value="' + h(a.name) + '" style="width:140px" title="' + h(a.code + " · " + a.kind) + '"><div class="small muted">' + h(a.code) + " · " + h(a.kind) + (p.alternatives.length > 2 ? ' <a href="#" data-del="' + i + '" title="Видалити альтернативу">✕</a>' : "") + "</div></th>";
    });
    html += "</tr>";
    var thr = VK.thresholds(p);
    p.criteria.forEach(function (c, j) {
      html += "<tr><td><b>" + h(c.code) + "</b> <span class=\"small muted\">" + h(c.name) + "</span></td>";
      p.alternatives.forEach(function (a, i) {
        var b = p.basis[c.code + "|" + a.code], cls = (b && b.type === "П" ? "assume " : "") + (thr[j] !== undefined ? "thr" : "");
        html += '<td class="c ' + cls + '" title="' + h(b ? b.ref + ": " + b.text : "підстава не вказана") + '"><select data-cell="' + i + "," + j + '">' + sc.map(function (v) { return "<option" + (p.scores[i][j] === v ? " selected" : "") + ">" + v + "</option>"; }).join("") + "</select></td>";
      });
      html += "</tr>";
    });
    html += '</table></div><div class="row"><button class="btn alt" id="b-add-alt">+ Додати альтернативу</button><span class="muted small">' + h(p.meta.note || "") + "</span></div></div>";
    $("#tab-data").innerHTML = html;

    $("#tab-data").onchange = function (e) {
      var t = e.target, d;
      if ((d = t.getAttribute("data-crit")) !== null) {
        var c = p.criteria[+d], fld = t.getAttribute("data-f");
        if (fld === "type") c.type = t.value;
        if (fld === "rank") c.rank = t.value === "" ? null : parseInt(t.value, 10);
        if (fld === "threshold") c.threshold = t.value === "" ? null : +t.value;
      } else if ((d = t.getAttribute("data-cell")) !== null) {
        var ij = d.split(","); p.scores[+ij[0]][+ij[1]] = +t.value;
      } else if ((d = t.getAttribute("data-alt")) !== null) {
        p.alternatives[+d].name = t.value;
      }
      refresh();
    };
    $("#tab-data").onclick = function (e) {
      var d = e.target.getAttribute("data-del");
      if (d !== null) {
        e.preventDefault(); var i = +d;
        if (!confirm("Видалити альтернативу " + p.alternatives[i].code + "?")) return;
        p.alternatives.splice(i, 1); p.scores.splice(i, 1); refresh();
      }
    };
    $("#b-add-alt").onclick = function () {
      var n = 1, codes = VK.altCodes(p); while (codes.indexOf("A" + n) >= 0) n++;
      p.alternatives.push({ code: "A" + n, name: "Нова альтернатива", kind: "користувацька" });
      p.scores.push(p.criteria.map(function () { return 3; })); refresh();
    };
  }

  // ---------------------------------------------------------------- 2. ваги
  function renderWeights() {
    var el = $("#tab-weights"), p = S.problem, gn = groupNames();
    if (!S.res && S.set.scheme !== "MANUAL") { el.innerHTML = '<div class="panel">Ваги не обчислено – див. повідомлення вище.</div>'; return; }
    var html = '<div class="panel">';
    if (S.set.mode === "A") {
      html += '<h2>Режим A: рангові ваги</h2><div class="row"><span>Схема:</span><span class="seg" id="seg-scheme">' +
        [["ROC", "ранговий центроїд"], ["RS", "рангова сума"], ["EW", "рівні ваги"], ["MANUAL", "вручну"]].map(function (x) {
          return '<button data-v="' + x[0] + '" class="' + (S.set.scheme === x[0] ? "on" : "") + '">' + x[0] + " – " + x[1] + "</button>";
        }).join("") + "</span></div>";
      html += '<div class="formula">' + {
        ROC: "ROC:  w(r) = (1/n) · Σ_{k=r..n} 1/k      (Barron, Barrett, 1996);  n = " + p.criteria.length,
        RS: "Рангова сума:  w(r) = 2(n + 1 − r) / (n(n + 1))",
        EW: "Рівні ваги:  w = 1/n",
        MANUAL: "Ваги задаються вручну і нормуються до суми 1"
      }[S.set.scheme] + "</div>";
    } else {
      html += '<h2>Режим B: ваги МАІ (група експертів)</h2><div class="formula">Агрегування суджень AIJ: ã_ij = (Π_e a_ij^(e))^(1/E);  глобальна вага = вага групи × локальна вага;  контроль – AIP</div>';
    }
    html += "</div>";
    if (S.res) {
      var r = S.res, gi = VK.groupIndex(p);
      var items = p.criteria.map(function (c, j) { return { label: c.code + " " + c.name.slice(0, 18) + (c.name.length > 18 ? "…" : ""), value: r.weights[j], color: GROUP_COL[c.group] }; })
        .sort(function (a, b) { return b.value - a.value; });
      html += '<div class="grid2"><div class="panel">' + CH.hbar(items, { title: "Глобальні ваги критеріїв (колір – група)", padL: 190 }) + '<div class="row small">' +
        gi.order.map(function (g) { return '<span><span style="display:inline-block;width:10px;height:10px;background:' + GROUP_COL[g] + '"></span> ' + h(gn[g] || g) + " – " + f(r.group_w[g]) + "</span>"; }).join(" ") + "</div></div>";
      html += '<div class="panel"><h3 style="margin-top:0">Ваги за групами (табл. 2.5 КРМ)</h3><table><tr><th>Група</th><th>Критерій</th><th class="num">Ранг</th><th class="num">Глобальна</th><th class="num">Локальна</th>' + (S.set.scheme === "MANUAL" && S.set.mode === "A" ? '<th class="num">Вручну</th>' : "") + "</tr>";
      gi.order.forEach(function (g) {
        gi.index[g].slice().sort(function (a, b) { return r.weights[b] - r.weights[a]; }).forEach(function (j, k) {
          html += "<tr>" + (k === 0 ? '<td rowspan="' + gi.index[g].length + '">' + h(gn[g] || g) + "<br><b>" + f(r.group_w[g]) + "</b></td>" : "") + "<td>" + h(p.criteria[j].code) + '</td><td class="num">' + h(p.criteria[j].rank) + '</td><td class="num">' + f(r.weights[j]) + '</td><td class="num">' + f(r.local_w[j]) + "</td>" +
            (S.set.scheme === "MANUAL" && S.set.mode === "A" ? '<td class="num"><input type="number" step="0.01" min="0" data-mw="' + j + '" value="' + (+S.set.manual[j]).toFixed(3) + '"></td>' : "") + "</tr>";
        });
      });
      html += "</table></div></div>";
      // порівняння схем
      var ranks = p.criteria.map(function (c) { return +c.rank; }), rankOk = VK.validate(p).every(function (m) { return !/ранг|Ранги/.test(m); });
      if (rankOk) {
        var sch = { ROC: VK.weights.fromRanks(ranks, "ROC"), RS: VK.weights.fromRanks(ranks, "RS"), EW: VK.weights.fromRanks(ranks, "EW") }, ahpW = null;
        try { var gi2 = VK.groupIndex(p); ahpW = VK.experts.groupAHP(S.experts, gi2.order, gi2.index, p.criteria.length, S.set.excludeInconsistent).weights_aij; } catch (e) { ahpW = null; }
        html += '<div class="panel"><h3 style="margin-top:0">Порівняння схем зважування</h3><p class="muted small">Як зміниться лідер за різних схем ваг (основний метод – SAW, лише допущені альтернативи). Це перевірка, наскільки висновок КРМ залежить від вибору схеми (табл. 2.9).</p><table><tr><th>Схема</th><th>Порядок допущених альтернатив за SAW</th><th>Лідер</th></tr>';
        var add = function (name, w) {
          var ev = VK.evaluate(p, w, "SAW", S.set.v), ord = ev.table.filter(function (x) { return x.admitted; });
          html += "<tr><td>" + name + "</td><td>" + ord.map(function (x) { return x.code + " (" + f(x.saw) + ")"; }).join(" > ") + "</td><td><b>" + (ev.leader || "–") + "</b></td></tr>";
        };
        add("ROC", sch.ROC); add("RS", sch.RS); add("EW", sch.EW); if (ahpW) add("МАІ (експерти, ПРИКЛАД)", ahpW);
        html += "</table></div>";
      }
    }
    el.innerHTML = html;
    var seg = $("#seg-scheme");
    if (seg) seg.onclick = function (e) { var v = e.target.getAttribute("data-v"); if (!v) return; if (v === "MANUAL" && S.res) S.set.manual = S.res.weights.slice(); S.set.scheme = v; refresh(); };
    el.onchange = function (e) { var j = e.target.getAttribute("data-mw"); if (j === null) return; var v = parseFloat(String(e.target.value).replace(",", ".")); if (v >= 0) { S.set.manual[+j] = v; refresh(); } };
  }

  // ---------------------------------------------------------------- 3. експерти (МАІ)
  function blockLabels() {
    var gi = VK.groupIndex(S.problem), gn = groupNames(), out = [["groups", "Групи критеріїв", gi.order.map(function (g) { return g; })]];
    gi.order.forEach(function (g) { if (gi.index[g].length > 1) out.push([g, "Група " + (gn[g] || g), gi.index[g].map(function (j) { return S.problem.criteria[j].code; })]); });
    return out;
  }
  function renderExperts() {
    var el = $("#tab-experts"), p = S.problem, gi = VK.groupIndex(p);
    if (!S.experts.length) S.experts.push(emptyExpert("Е1"));
    var structOk = S.experts.every(function (e) { return e.groups.length === gi.order.length && gi.order.every(function (g) { return e.within[g] && e.within[g].length === gi.index[g].length; }); });
    var html = '<div class="panel"><h2>Групова експертиза методом аналізу ієрархій</h2><p>Кожен експерт порівнює попарно групи критеріїв і критерії всередині груп за шкалою Сааті 1–9. Для кожної матриці обчислюються λmax, CI = (λmax − n)/(n − 1) і CR = CI/RI; матриця узгоджена, якщо CR &lt; 0,10. Узгодженість ранжувань експертів – коефіцієнт конкордації Кендалла W.</p>' +
      '<p><span class="tag demo">ПРИКЛАД</span> Початкові судження 5 умовних експертів згенеровано алгоритмом, це не результат опитування. Відредагуйте матриці або додайте експертів.</p>' +
      '<div class="row"><label class="opt"><input type="checkbox" id="chk-excl"' + (S.set.excludeInconsistent ? " checked" : "") + "> Не враховувати неузгоджені матриці (CR ≥ 0,10) при агрегуванні</label>" +
      '<button class="btn alt" id="b-ex-add">+ Експерт (копія обраного)</button><button class="btn alt" id="b-ex-empty">+ Експерт (порожні матриці)</button><button class="btn alt" id="b-ex-del">Видалити обраного</button><button class="btn alt" id="b-ex-reset">Скинути судження експертів</button></div></div>';
    if (!structOk) { el.innerHTML = html + '<div class="note bad">Матриці експертів не відповідають поточним групам критеріїв. Натисніть «Скинути судження експертів».</div>'; bindExpertButtons(); return; }

    var full = VK.experts.groupAHP(S.experts, gi.order, gi.index, p.criteria.length, S.set.excludeInconsistent), kw = full.kendall;
    html += '<div class="kpis"><div class="kpi"><b>' + S.experts.length + '</b><span>експертів</span></div><div class="kpi accent"><b>' + f(kw.W, 3) + "</b><span>W Кендалла (14 критеріїв)<br>" + VK.experts.interpretW(kw.W, kw.p) + '</span></div><div class="kpi"><b>' + f(kw.chi2, 2) + "</b><span>χ², df = " + kw.df + ", p = " + (kw.p < 0.001 ? kw.p.toExponential(1).replace(".", ",") : f(kw.p, 3)) + '</span></div><div class="kpi"><b>' + f(full.kendall_groups.W, 3) + "</b><span>W Кендалла щодо ваг груп</span></div></div>";

    html += '<div class="panel"><h3 style="margin-top:0">Узгодженість матриць (CR)</h3><div class="scroll"><table><tr><th>Експерт</th><th class="num">Вага експерта</th>' + blockLabels().map(function (b) { return '<th class="c">' + h(b[1]) + "</th>"; }).join("") + "</tr>";
    full.individual.forEach(function (d, k) {
      html += '<tr class="' + (k === S.ui.expert ? "lead" : "") + '"><td><a href="#" data-pick="' + k + '">' + h(d.id) + '</a></td><td class="num"><input type="number" step="0.5" min="0" data-ew="' + k + '" value="' + (S.experts[k].weight === undefined ? 1 : S.experts[k].weight) + '"></td>';
      blockLabels().forEach(function (b) {
        var c = b[0] === "groups" ? d.result.groups : d.result.within[b[0]];
        html += '<td class="c"><a href="#" data-pick="' + k + '" data-block="' + b[0] + '" class="tag ' + (c.consistent ? "ok" : "bad") + '">' + f(c.CR, 3) + "</a></td>";
      });
      html += "</tr>";
    });
    var ag = full.aggregated;
    html += '<tr><td><b>Агреговано (AIJ)</b></td><td></td>' + blockLabels().map(function (b) { var c = b[0] === "groups" ? ag.groups : ag.within[b[0]]; return '<td class="c"><span class="tag ' + (c.consistent ? "ok" : "bad") + '">' + f(c.CR, 3) + "</span></td>"; }).join("") + "</tr></table></div>";
    var exc = Object.keys(full.excluded).filter(function (k) { return full.excluded[k].length; });
    if (exc.length && S.set.excludeInconsistent) html += '<p class="small muted">Виключено з агрегування: ' + exc.map(function (k) { return (k === "groups" ? "групи" : k) + " – " + full.excluded[k].join(", "); }).join("; ") + ".</p>";
    html += "</div>";

    // редактор матриці
    var ex = S.experts[S.ui.expert] || S.experts[0], bl = blockLabels().filter(function (b) { return b[0] === S.ui.block; })[0] || blockLabels()[0];
    S.ui.block = bl[0];
    var A = bl[0] === "groups" ? ex.groups : ex.within[bl[0]], c = VK.ahp.consistency(A), hint = c.consistent ? null : VK.ahp.worstJudgment(A);
    var opts = VK.ahp.SAATY.slice().reverse();
    var lbl = function (v) { return v >= 1 ? String(Math.round(v)) : "1/" + Math.round(1 / v); };
    html += '<div class="grid2"><div class="panel"><h3 style="margin-top:0">Матриця попарних порівнянь: ' + h(ex.id) + " · " + h(bl[1]) + '</h3><div class="row">Блок: ' +
      blockLabels().map(function (b) { return '<button class="btn ' + (b[0] === bl[0] ? "" : "alt") + '" data-blk="' + b[0] + '">' + h(b[1]) + "</button>"; }).join("") +
      '</div><p class="small muted">Задайте елементи над діагоналлю: «наскільки рядок важливіший за стовпець» (9 – абсолютно, 1 – однаково, 1/9 – абсолютно менш важливий). Нижній трикутник заповнюється оберненими значеннями.</p><table class="pcm"><tr><th></th>' + bl[2].map(function (x) { return "<th>" + h(x) + "</th>"; }).join("") + '<th class="num">Пріоритет</th></tr>';
    A.forEach(function (row, i) {
      html += "<tr><th>" + h(bl[2][i]) + "</th>";
      row.forEach(function (a, j) {
        if (i === j) html += '<td class="diag">1</td>';
        else if (j > i) {
          var isHint = hint && hint.i === i && hint.j === j, cur = VK.ahp.roundToSaaty(a);
          html += '<td class="' + (isHint ? "hint" : "") + '"' + (isHint ? ' title="Найбільше відхилення від узгодженого значення; рекомендовано ≈ ' + f(hint.suggested, 2) + '"' : "") + '><select data-a="' + i + "," + j + '">' + opts.map(function (v) { return '<option value="' + v + '"' + (Math.abs(v - cur) < 1e-9 ? " selected" : "") + ">" + lbl(v) + "</option>"; }).join("") + "</select></td>";
        } else html += '<td class="low">' + lbl(VK.ahp.roundToSaaty(a)) + "</td>";
      });
      html += '<td class="num"><b>' + f(c.weights[i]) + "</b></td></tr>";
    });
    html += '</table><div class="formula">λmax = ' + f(c.lambda_max) + ";   CI = (λmax − n)/(n − 1) = " + f(c.CI) + ";   RI(" + c.n + ") = " + f(c.RI, 2) + ";   CR = CI/RI = " + f(c.CR) + "</div>" +
      (c.consistent ? '<div class="note ok">Матриця узгоджена (CR &lt; 0,10).</div>' : '<div class="note warn">Матриця неузгоджена. Перегляньте судження, обведене червоним: «' + h(bl[2][hint.i]) + " над " + h(bl[2][hint.j]) + "» = " + lbl(hint.a_ij) + ", узгоджене значення ≈ " + f(hint.suggested, 2) + ".</div>") + "</div>";
    // ранги експертів
    html += '<div class="panel"><h3 style="margin-top:0">Ранги критеріїв за експертами (для W Кендалла)</h3><div class="scroll"><table><tr><th>Критерій</th>' + full.individual.map(function (d) { return '<th class="num">' + h(d.id) + "</th>"; }).join("") + '<th class="num">Σ рангів</th><th class="num">Вага AIJ</th></tr>';
    p.criteria.forEach(function (cr, j) {
      var sr = VK.util.sum(full.rank_matrix.map(function (r) { return r[j]; }));
      html += "<tr><td>" + h(cr.code) + "</td>" + full.rank_matrix.map(function (r) { return '<td class="num">' + String(r[j]).replace(".", ",") + "</td>"; }).join("") + '<td class="num">' + String(sr).replace(".", ",") + '</td><td class="num">' + f(full.weights_aij[j]) + "</td></tr>";
    });
    html += '</table></div><div class="formula">W = 12S / (E²(n³ − n) − E·ΣT) = ' + f(kw.W) + ",  S = " + f(kw.S, 1) + ",  E = " + kw.E + ",  n = " + kw.n + "</div></div></div>";
    el.innerHTML = html;
    bindExpertButtons();
    el.onclick = function (e) {
      var t = e.target, k = t.getAttribute("data-pick"), b = t.getAttribute("data-blk") || t.getAttribute("data-block");
      if (k !== null) { e.preventDefault(); S.ui.expert = +k; }
      if (b) S.ui.block = b;
      if (k !== null || b) renderExperts();
    };
    el.onchange = function (e) {
      var t = e.target, a = t.getAttribute("data-a"), w = t.getAttribute("data-ew");
      if (t.id === "chk-excl") { S.set.excludeInconsistent = t.checked; refresh(); return; }
      if (w !== null) { S.experts[+w].weight = Math.max(0, parseFloat(t.value) || 0); refresh(); return; }
      if (a !== null) {
        var ij = a.split(","), i = +ij[0], j = +ij[1], v = +t.value, M = S.ui.block === "groups" ? ex.groups : ex.within[S.ui.block];
        M[i][j] = v; M[j][i] = 1 / v; refresh();
      }
    };
  }
  function emptyExpert(id) {
    var gi = VK.groupIndex(S.problem), I = function (n) { var M = []; for (var i = 0; i < n; i++) { M.push([]); for (var j = 0; j < n; j++) M[i].push(1); } return M; };
    var e = { id: id, weight: 1, groups: I(gi.order.length), within: {} };
    gi.order.forEach(function (g) { e.within[g] = I(gi.index[g].length); });
    return e;
  }
  function nextId() { var n = 1, ids = S.experts.map(function (e) { return e.id; }); while (ids.indexOf("Е" + n) >= 0) n++; return "Е" + n; }
  function bindExpertButtons() {
    $("#b-ex-add").onclick = function () { var c = deep(S.experts[S.ui.expert] || emptyExpert("Е1")); c.id = nextId(); S.experts.push(c); S.ui.expert = S.experts.length - 1; refresh(); };
    $("#b-ex-empty").onclick = function () { S.experts.push(emptyExpert(nextId())); S.ui.expert = S.experts.length - 1; refresh(); };
    $("#b-ex-del").onclick = function () { if (S.experts.length <= 1) { alert("Потрібен хоча б один експерт."); return; } S.experts.splice(S.ui.expert, 1); S.ui.expert = 0; refresh(); };
    $("#b-ex-reset").onclick = function () {
      var gi = VK.groupIndex(S.problem), demoFits = DEMO_EXPERTS.group_order.join() === gi.order.join() && DEMO_EXPERTS.experts[0].groups.length === gi.order.length &&
        gi.order.every(function (g) { return DEMO_EXPERTS.experts[0].within[g] && DEMO_EXPERTS.experts[0].within[g].length === gi.index[g].length; });
      S.experts = demoFits ? deep(DEMO_EXPERTS.experts) : [emptyExpert("Е1")]; S.ui.expert = 0; refresh();
    };
  }

  // ---------------------------------------------------------------- 4. фільтр
  function renderFilter() {
    var el = $("#tab-filter"), p = S.problem, thr = VK.thresholds(p), t = VK.types(p), keys = Object.keys(thr).map(Number);
    if (!keys.length) { el.innerHTML = '<div class="panel"><h2>Бар\'єрний фільтр</h2><p>Порогових критеріїв не задано – усі альтернативи допускаються до ранжування. Пороги встановлюються на вкладці 1.</p></div>'; return; }
    var adm = VK.mcda.barrierFilter(p.scores, thr, t);
    var html = '<div class="panel"><h2>Бар\'єрний (некомпенсаторний) фільтр прийнятності</h2><p>Альтернатива допускається до ранжування, лише якщо за кожним пороговим критерієм її оцінка не нижча за поріг. Високі бали за іншими критеріями не компенсують невиконання порогу – так технологію з неприйнятним рівнем захисту чи бойової стійкості не можна «витягнути» зручністю інтерфейсу.</p>' +
      '<div class="formula">допущено(i) ⇔ x_ij ≥ t_j для всіх порогових j  (для критеріїв витрат x_ij ≤ t_j)</div><div class="scroll"><table><tr><th>Пороговий критерій</th><th class="c">Поріг</th>' +
      p.alternatives.map(function (a) { return '<th class="c">' + h(a.code) + "<br><span class=\"small muted\">" + h(a.name) + "</span></th>"; }).join("") + "</tr>";
    keys.forEach(function (j) {
      var c = p.criteria[j];
      html += "<tr><td><b>" + h(c.code) + "</b> " + h(c.name) + '</td><td class="c">' + (t[j] === "benefit" ? "≥ " : "≤ ") + thr[j] + "</td>";
      p.alternatives.forEach(function (a, i) { var x = p.scores[i][j], pass = t[j] === "benefit" ? x >= thr[j] : x <= thr[j]; html += '<td class="c ' + (pass ? "pass" : "fail") + '">' + x + "</td>"; });
      html += "</tr>";
    });
    html += '<tr><th colspan="2">Рішення</th>' + adm.map(function (a) { return '<th class="c">' + (a ? '<span class="tag ok">допущено</span>' : '<span class="tag bad">відсіяно</span>') + "</th>"; }).join("") + "</tr></table></div>";
    var rep = VK.mcda.filterReport(p.scores, thr, t, VK.critCodes(p));
    var out = p.alternatives.filter(function (a, i) { return !adm[i]; }).map(function (a) { var i = p.alternatives.indexOf(a); return "<b>" + h(a.code + " " + a.name) + "</b> – не виконано: " + h(rep[i].join(", ")); });
    html += '<p>Допущено ' + adm.filter(Boolean).length + " з " + adm.length + " альтернатив." + (out.length ? "</p><ul><li>" + out.join("</li><li>") + "</li></ul>" : "</p>") + "</div>";
    el.innerHTML = html;
  }

  // ---------------------------------------------------------------- 5. ранжування
  function renderRank() {
    var el = $("#tab-rank");
    if (!S.res) { el.innerHTML = '<div class="panel">Ранжування не виконано – див. повідомлення вище.</div>'; return; }
    var r = S.res, ev = r.evaluation, p = S.problem, gn = groupNames();
    var lead = ev.table[0], second = ev.table.filter(function (x) { return x.admitted; })[1];
    var key = { SAW: "saw", TOPSIS: "topsis", VIKOR: "vikor" };
    var sp = ev.spearman[[r.main, r.control].sort(function (a, b) { return ["SAW", "TOPSIS", "VIKOR"].indexOf(a) - ["SAW", "TOPSIS", "VIKOR"].indexOf(b); }).join("–")];
    var html = '<div class="kpis"><div class="kpi accent"><b>' + h(ev.leader || "–") + '</b><span>лідер за ' + r.main + "<br>" + h(lead && lead.admitted ? lead.name : "") + '</span></div>' +
      '<div class="kpi"><b>' + (lead && second ? f(Math.abs(lead[key[r.main]] - second[key[r.main]])) : "–") + "</b><span>відрив від 2-го місця (" + h(second ? second.code : "–") + ")</span></div>" +
      '<div class="kpi"><b>' + ev.admitted.filter(Boolean).length + " / " + ev.admitted.length + "</b><span>допущено фільтром</span></div>" +
      '<div class="kpi"><b>' + (sp ? f(sp.rho, 2) : "–") + "</b><span>ρ Спірмена " + r.main + "–" + r.control + "</span></div></div>";
    html += '<div class="grid2"><div class="panel"><h2>Результати ранжування</h2><div class="scroll"><table><tr><th>Альтернатива</th><th class="num">SAW</th><th class="c">ранг</th><th class="num">TOPSIS C</th><th class="c">ранг</th><th class="num">VIKOR Q</th><th class="c">ранг</th></tr>';
    ev.table.forEach(function (x) {
      html += '<tr class="' + (x.code === ev.leader ? "lead" : x.admitted ? "" : "out") + '"><td><b>' + h(x.code) + "</b> " + h(x.name) + (x.admitted ? "" : '<br><span class="small">відсіяно: ' + h(x.fails.join(", ")) + "</span>") + '</td><td class="num">' + f(x.saw) + '</td><td class="c">' + (x.rank_saw || "–") + '</td><td class="num">' + f(x.topsis) + '</td><td class="c">' + (x.rank_topsis || "–") + '</td><td class="num">' + f(x.vikor) + '</td><td class="c">' + (x.rank_vikor || "–") + "</td></tr>";
    });
    html += "</table></div>";
    if (ev.vikor) {
      var ac = r.admitted_codes, vk = ev.vikor;
      html += '<p class="small">VIKOR (v = ' + f(vk.v, 2) + "): умова прийнятної переваги C1 – " + (vk.C1 ? "виконано" : "не виконано") + " (поріг DQ = " + f(vk.DQ, 3) + "); стабільності C2 – " + (vk.C2 ? "виконано" : "не виконано") + ". Компромісна множина: <b>" + vk.compromise.map(function (k) { return ac[k]; }).join(", ") + "</b>.</p>";
    }
    html += '<p class="small">Узгодженість методів (ρ Спірмена на допущених): ' + Object.keys(ev.spearman).map(function (k) { return k + " " + f(ev.spearman[k].rho, 2); }).join("; ") + ".</p></div>";
    var adm = ev.table.filter(function (x) { return x.admitted; });
    var items = adm.map(function (x) { return { label: x.code + " " + x.name, value: r.main === "VIKOR" ? 1 - x.vikor : x[key[r.main]], color: x.code === ev.leader ? CH.COLORS.accent : CH.COLORS.main }; });
    html += '<div class="panel">' + CH.hbar(items, { title: r.main === "VIKOR" ? "VIKOR: 1 − Q (більше – краще)" : r.main + ": інтегральна оцінка допущених альтернатив", padL: 200, max: 1, dec: 4 }) + "</div></div>";
    // групові бали
    var gi = VK.groupIndex(p);
    html += '<div class="panel"><h3 style="margin-top:0">Групові бали SAW з локальними вагами (табл. 2.8 КРМ)</h3><table><tr><th>Альтернатива</th>' + gi.order.map(function (g) { return '<th class="num">' + h(gn[g] || g) + "</th>"; }).join("") + '<th class="num">Інтегральна</th></tr>';
    p.alternatives.forEach(function (a, i) {
      html += '<tr class="' + (ev.admitted[i] ? "" : "out") + '"><td>' + h(a.code + " " + a.name) + "</td>" + gi.order.map(function (g) { return '<td class="num">' + f(r.group_scores[g][i], 3) + "</td>"; }).join("") + '<td class="num"><b>' + f(ev.saw[i]) + "</b></td></tr>";
    });
    html += "</table>";
    if (ev.topsis) {
      html += '<details><summary>Проміжні величини TOPSIS</summary><table><tr><th>Альтернатива</th><th class="num">D⁺</th><th class="num">D⁻</th><th class="num">C = D⁻/(D⁺ + D⁻)</th></tr>' +
        r.admitted_codes.map(function (c, k) { return "<tr><td>" + c + '</td><td class="num">' + f(ev.topsis.D_plus[k]) + '</td><td class="num">' + f(ev.topsis.D_minus[k]) + '</td><td class="num">' + f(ev.topsis.C[k]) + "</td></tr>"; }).join("") + "</table></details>";
    }
    el.innerHTML = html + "</div>";
  }

  // ---------------------------------------------------------------- 6. чутливість
  function renderSens() {
    var el = $("#tab-sens");
    if (!S.res || !Object.keys(S.res.bounds).length) { el.innerHTML = '<div class="panel">Аналіз чутливості потребує щонайменше двох допущених альтернатив' + (S.res && S.res.main === "VIKOR" && S.res.control === "VIKOR" ? "" : "") + ".</div>"; return; }
    var r = S.res, p = S.problem, ms = Object.keys(r.bounds);
    if (ms.indexOf(S.ui.sensMethod) < 0) S.ui.sensMethod = ms[0];
    var m = S.ui.sensMethod, B = r.bounds[m];
    var rows = B.rows.slice().sort(function (a, b) { return (isNaN(a.rel_margin) ? 1e9 : a.rel_margin) - (isNaN(b.rel_margin) ? 1e9 : b.rel_margin); });
    var html = '<div class="panel"><h2>Межі стійкості лідера</h2><div class="row">Метод: <span class="seg" id="seg-sm">' + ms.map(function (x) { return '<button data-v="' + x + '" class="' + (x === m ? "on" : "") + '">' + x + "</button>"; }).join("") + "</span>" +
      (r.main === "VIKOR" ? '<span class="small muted">Для VIKOR межі не обчислюються (метод використовується як контрольний).</span>' : "") + "</div>" +
      '<p>Вага кожного критерію змінюється від 0 до 1, решта ваг перераховуються пропорційно: w′_j = w_j(1 − w′_k)/(1 − w_k). Межі показують, у якому діапазоні ваги лідер <b>' + h(B.leader) + "</b> не змінюється. Помаранчевим позначено критерії, для яких відносний запас менший за 50 %.</p>" +
      '<div class="grid2"><div>' + CH.tornado(rows, { title: "Діапазон стійкості ваги (точка – базова вага)" }) + '</div><div class="scroll"><table><tr><th>Критерій</th><th class="num">Вага</th><th class="num">Нижня межа</th><th class="num">Верхня межа</th><th class="num">Запас, %</th><th>Новий лідер</th></tr>';
    rows.forEach(function (b) {
      html += '<tr class="' + (b.rel_margin < 50 ? "lead" : "") + '"><td>' + h(b.crit) + '</td><td class="num">' + f(b.w) + '</td><td class="num">' + f(b.lo) + '</td><td class="num">' + f(b.hi) + '</td><td class="num">' + f(b.rel_margin, 1) + "</td><td>" +
        [b.rival_lo !== "–" ? "↓ " + b.rival_lo : "", b.rival_hi !== "–" ? "↑ " + b.rival_hi : ""].filter(Boolean).join(", ") + "</td></tr>";
    });
    html += "</table></div></div></div>";
    // інтерактивний експеримент
    var k = S.ui.sensCrit, w0 = r.weights[k], tv = S.ui.sensT === null ? w0 : S.ui.sensT;
    html += '<div class="panel"><h2>Експеримент «що, якщо»: змініть вагу одного критерію</h2><div class="row"><label class="opt">Критерій <select id="sens-crit">' +
      p.criteria.map(function (c, j) { return '<option value="' + j + '"' + (j === k ? " selected" : "") + ">" + h(c.code + " " + c.name) + "</option>"; }).join("") + '</select></label>' +
      '<label class="opt">Вага <input type="range" id="sens-t" min="0" max="0.99" step="0.005" value="' + tv + '"> <b id="sens-tv">' + f(tv, 3) + "</b> (базова " + f(w0, 3) + ')</label><button class="btn alt" id="sens-base">Повернути базову</button></div><div class="grid2"><div id="sens-chart"></div><div id="sens-live"></div></div></div>';
    // Монте-Карло
    var mc = r.mc[m];
    if (mc) {
      html += '<div class="panel"><h2>Стохастичне збурення ваг (індекси рангової прийнятності)</h2><p>' + mc.n + " випадкових векторів ваг з розподілу Діріхле з центром у базових вагах (концентрація c = " + mc.concentration + '; менше c – сильніше збурення). Клітинка – частка випадків, у яких альтернатива посіла цей ранг.</p><div class="row"><label class="opt">Концентрація c <select id="mc-c">' +
        [50, 100, 200, 500].map(function (c) { return "<option" + (c === S.set.mcConcentration ? " selected" : "") + ">" + c + "</option>"; }).join("") + "</select></label></div>" +
        CH.heat(r.admitted_codes.map(function (c) { return c + " " + p.alternatives.filter(function (a) { return a.code === c; })[0].name; }), r.admitted_codes.map(function (_, i) { return "ранг " + (i + 1); }), mc.acceptability, { title: m + ": ймовірності рангів" });
      if (r.mc.uniform) html += '<p class="small">Контроль: за рівномірно випадкових ваг (без будь-якої інформації про важливість критеріїв) лідерство розподіляється так: ' + r.admitted_codes.map(function (c, i) { return c + " " + f(100 * r.mc.uniform.p_leader[i], 1) + " %"; }).join(", ") + ".</p>";
      html += "</div>";
    }
    if (r.swaps) {
      html += '<div class="grid2"><div class="panel"><h3 style="margin-top:0">Перестановка сусідніх рангів критеріїв</h3><p class="small">Базовий порядок: <b>' + h(r.swaps.base) + '</b>. Змінено ' + r.swaps.rows.filter(function (x) { return x.changed; }).length + " з " + r.swaps.rows.length + ' перестановок.</p><table><tr><th>Ранги</th><th>Критерії</th><th>Порядок за SAW</th></tr>' +
        r.swaps.rows.map(function (x) { return '<tr class="' + (x.changed ? "lead" : "") + '"><td>' + x.pair + "</td><td>" + h(x.crits) + "</td><td>" + h(x.order) + "</td></tr>"; }).join("") + "</table></div>";
      var os = r.onestep || [], firstBase = r.swaps.base.split(" > ").slice(0, 2).join(" > ");
      var changed = os.filter(function (x) { return x.first !== firstBase; });
      html += '<div class="panel"><h3 style="margin-top:0">Зміна оцінок-припущень (П) на ±1 рівень</h3><p class="small">Перевірено ' + os.length + " варіантів. Перша пара «" + h(firstBase) + "» змінюється у " + changed.length + ' з них.</p><div class="scroll" style="max-height:360px"><table><tr><th>Оцінка</th><th class="c">Було → стало</th><th>Порядок допущених</th></tr>' +
        os.map(function (x) { return '<tr class="' + (x.first !== firstBase ? "lead" : "") + '"><td>' + h(x.crit + "|" + x.alt) + '</td><td class="c">' + x.was + " → " + x.now + "</td><td>" + h(x.order) + "</td></tr>"; }).join("") + "</table></div></div></div>";
    }
    el.innerHTML = html;
    $("#seg-sm").onclick = function (e) { var v = e.target.getAttribute("data-v"); if (v) { S.ui.sensMethod = v; renderSens(); } };
    $("#sens-crit").onchange = function () { S.ui.sensCrit = +this.value; S.ui.sensT = null; renderSens(); };
    $("#sens-t").oninput = function () { S.ui.sensT = +this.value; $("#sens-tv").textContent = f(S.ui.sensT, 3); drawWhatIf(); };
    $("#sens-base").onclick = function () { S.ui.sensT = null; renderSens(); };
    var mcSel = $("#mc-c"); if (mcSel) mcSel.onchange = function () { S.set.mcConcentration = +this.value; refresh(); };
    drawWhatIf();
  }
  function drawWhatIf() {
    var r = S.res, p = S.problem, m = S.ui.sensMethod, k = S.ui.sensCrit, w = r.weights, tv = S.ui.sensT === null ? w[k] : S.ui.sensT;
    var Xa = r.evaluation.admitted_idx.map(function (i) { return p.scores[i]; }), t = VK.types(p);
    var path = VK.sensitivity.weightPath(Xa, w, k, m, t, { smin: p.scale_min, smax: p.scale_max, v: S.set.v, points: 101 });
    var others = CH.SERIES.filter(function (c) { return c !== CH.COLORS.accent; }), oi = 0;
    var series = r.admitted_codes.map(function (c, i) {
      var isL = c === r.bounds[m].leader;   // лідер – «Золото», решта – «Мундир» і кольори родів військ
      return { name: c, values: path.scores.map(function (s) { return s[i]; }), bold: isL, color: isL ? CH.COLORS.accent : others[oi++ % others.length] };
    });
    var row = r.bounds[m].rows[k];
    $("#sens-chart").innerHTML = CH.lines(path.grid, series, { title: m + ": оцінки при зміні ваги " + p.criteria[k].code, xlabel: "вага критерію " + p.criteria[k].code, marker: tv, base: w[k], band: [row.lo, row.hi] });
    var wn = VK.sensitivity.reweight(w, k, Math.min(tv, 1 - 1e-9)), ev = VK.evaluate(p, wn, m, S.set.v);
    var key = { SAW: "saw", TOPSIS: "topsis", VIKOR: "vikor" }[m];
    var adm = ev.table.filter(function (x) { return x.admitted; });
    var html = "<h3 style=\"margin-top:0\">Ранжування за ваги " + p.criteria[k].code + " = " + f(tv, 3) + "</h3><table><tr><th>Місце</th><th>Альтернатива</th><th class=\"num\">" + m + "</th></tr>" +
      adm.map(function (x, i) { return '<tr class="' + (i === 0 ? "lead" : "") + '"><td>' + (i + 1) + "</td><td>" + h(x.code + " " + x.name) + '</td><td class="num">' + f(x[key]) + "</td></tr>"; }).join("") + "</table>";
    var leaderNow = adm[0] ? adm[0].code : "–";
    html += leaderNow === r.bounds[m].leader ? '<div class="note ok">Лідер не змінився: ' + h(leaderNow) + ". Межі стійкості для " + p.criteria[k].code + ": [" + f(row.lo, 3) + "; " + f(row.hi, 3) + "].</div>"
      : '<div class="note warn">Лідер змінився: ' + h(r.bounds[m].leader) + " → <b>" + h(leaderNow) + "</b>. Межу стійкості перетнуто.</div>";
    $("#sens-live").innerHTML = html;
  }

  // ---------------------------------------------------------------- 7. висновки
  function conclusions() {
    var r = S.res, p = S.problem, ev = r.evaluation, out = [], gn = groupNames();
    var adm = ev.table.filter(function (x) { return x.admitted; }), outAlt = ev.table.filter(function (x) { return !x.admitted; });
    var name = function (c) { var a = p.alternatives.filter(function (x) { return x.code === c; })[0]; return a ? a.code + " «" + a.name.replace(/[“”"]/g, "") + "»" : c; };
    var key = { SAW: "saw", TOPSIS: "topsis", VIKOR: "vikor" };
    out.push("1. Вихідні дані: " + p.criteria.length + " критеріїв у " + p.groups.length + " групах (" + p.groups.map(function (g) { return g.name.toLowerCase(); }).join(", ") + "), " + p.alternatives.length + " альтернатив, шкала " + p.scale_min + "–" + p.scale_max + ".");
    if (r.settings.mode === "A") {
      var top = p.criteria.map(function (c, j) { return [c.code, r.weights[j]]; }).sort(function (a, b) { return b[1] - a[1]; }).slice(0, 3);
      out.push("2. Ваги визначено за схемою " + r.settings.scheme + " за порядком важливості критеріїв. Найбільші ваги мають " + top.map(function (x) { return x[0] + " (" + f(x[1]) + ")"; }).join(", ") + "; найвагоміша група – " + Object.keys(r.group_w).sort(function (a, b) { return r.group_w[b] - r.group_w[a]; }).map(function (g) { return (gn[g] || g).toLowerCase() + " (" + f(r.group_w[g]) + ")"; })[0] + ".");
    } else {
      var kw = r.group_ahp.kendall;
      out.push("2. Ваги визначено методом аналізу ієрархій за судженнями " + S.experts.length + " експертів (ПРИКЛАД, умовні експерти) з агрегуванням AIJ. Коефіцієнт конкордації W = " + f(kw.W, 3) + " (χ² = " + f(kw.chi2, 2) + ", df = " + kw.df + "): " + VK.experts.interpretW(kw.W, kw.p) + ". Неузгоджених матриць (CR ≥ 0,10): " + r.group_ahp.hints.length + ".");
    }
    out.push("3. Бар'єрний фільтр пройшли " + adm.length + " з " + ev.table.length + " альтернатив" + (outAlt.length ? "; відсіяно " + outAlt.map(function (x) { return name(x.code) + " (" + x.fails.join(", ") + ")"; }).join(", ") : "") + ".");
    if (adm.length >= 2) {
      var l = adm[0], s2 = adm[1], d = Math.abs(l[key[r.main]] - s2[key[r.main]]);
      out.push("4. За основним методом " + r.main + " лідирує " + name(l.code) + " (" + f(l[key[r.main]]) + "), друге місце – " + name(s2.code) + " (" + f(s2[key[r.main]]) + "), відрив " + f(d) + ". Повний порядок: " + adm.map(function (x) { return x.code; }).join(" > ") + ".");
      var ctrlLeader = adm.slice().sort(function (a, b) { return a["rank_" + r.control.toLowerCase()] - b["rank_" + r.control.toLowerCase()]; })[0].code;
      var spk = Object.keys(ev.spearman).filter(function (k) { return k.indexOf(r.main) >= 0 && k.indexOf(r.control) >= 0; })[0];
      out.push("5. Контрольний метод " + r.control + (ctrlLeader === l.code ? " підтверджує лідера" : " дає іншого лідера – " + name(ctrlLeader)) + "; ρ Спірмена " + r.main + "–" + r.control + " = " + f(ev.spearman[spk].rho, 2) + ".");
      var B = r.bounds[r.main] || r.bounds[r.control];
      if (B) {
        var tight = B.rows.filter(function (b) { return b.rel_margin < 50; }).sort(function (a, b) { return a.rel_margin - b.rel_margin; });
        out.push("6. Аналіз чутливості (" + B.method + "): лідер " + B.leader + " зберігає першість " + (tight.length ? "у широкому діапазоні ваг, крім критеріїв " + tight.map(function (b) { return b.crit + " (запас " + f(b.rel_margin, 0) + " %, конкурент " + (b.rival_lo !== "–" ? b.rival_lo : b.rival_hi) + ")"; }).join(", ") : "у всьому діапазоні зміни ваги будь-якого окремого критерію з відносним запасом понад 50 %") + ".");
        var mc = r.mc[B.method];
        if (mc) { var i0 = r.admitted_codes.indexOf(B.leader); out.push("7. За стохастичного збурення ваг (" + mc.n + " реалізацій, c = " + mc.concentration + ") " + B.leader + " лідирує у " + f(100 * mc.p_leader[i0], 1) + " % випадків" + (mc.p_leader[i0] < 0.7 ? "; перевага не є однозначною, рішення слід підкріпити уточненням оцінок-припущень" : "") + "."); }
      }
      if (r.swaps) out.push("8. Перестановка сусідніх рангів критеріїв змінює порядок альтернатив у " + r.swaps.rows.filter(function (x) { return x.changed; }).length + " з " + r.swaps.rows.length + " випадків; зміна оцінок-припущень на ±1 рівень змінює першу пару у " + (r.onestep || []).filter(function (x) { return x.first !== r.swaps.base.split(" > ").slice(0, 2).join(" > "); }).length + " з " + (r.onestep || []).length + " варіантів.");
    }
    return out;
  }
  function renderReport() {
    var el = $("#tab-report");
    if (!S.res) { el.innerHTML = '<div class="panel">Висновки не сформовано – див. повідомлення вище.</div>'; return; }
    var lines = conclusions();
    el.innerHTML = '<div class="panel"><h2>Висновки за результатами моделювання</h2><p class="muted small">Текст формується автоматично з поточних даних і налаштувань. Його можна скопіювати до розділу КРМ або доповіді; оцінки класів рішень A3–A6 мають ілюстративний характер' + (S.set.mode === "B" ? ", судження експертів – демонстраційні (ПРИКЛАД)" : "") + '.</p><div id="concl">' + lines.map(function (l) { return "<p>" + h(l) + "</p>"; }).join("") + '</div><div class="row noprint"><button class="btn" id="b-copy">Скопіювати текст</button><button class="btn alt" id="b-print">Друк / PDF</button></div></div>' +
      '<div class="panel"><h3 style="margin-top:0">Що показувати комісії</h3><ul><li>Вкладка 5 – таблиця ранжування й діаграма: хто лідер і з яким відривом.</li><li>Вкладка 6 – «торнадо» і експеримент «що, якщо»: висновок не залежить від дрібних змін ваг.</li><li>Вкладка 3 – як працює МАІ: CR кожної матриці й W Кендалла.</li><li>Перемикач «Тренажер» – методика відтворювана вручну, кожне число можна перевірити.</li></ul></div>';
    $("#b-copy").onclick = function () {
      var txt = lines.join("\n");
      if (navigator.clipboard) navigator.clipboard.writeText(txt).then(function () { $("#b-copy").textContent = "Скопійовано"; }, function () { prompt("Скопіюйте текст:", txt); });
      else prompt("Скопіюйте текст:", txt);
    };
    $("#b-print").onclick = function () { window.print(); };
  }

  // ---------------------------------------------------------------- каркас
  function renderAll() {
    renderBar(); renderWarnings(); renderData(); renderWeights(); renderExperts(); renderFilter(); renderRank(); renderSens(); renderReport();
  }
  $("#tabs").onclick = function (e) {
    var t = e.target.getAttribute("data-tab"); if (!t) return;
    S.tab = t;
    Array.prototype.forEach.call(document.querySelectorAll("#tabs button"), function (b) { b.classList.toggle("on", b.getAttribute("data-tab") === t); });
    Array.prototype.forEach.call(document.querySelectorAll("section.tab"), function (s) { s.classList.toggle("hidden", s.id !== "tab-" + t); });
  };
  function setMode(lab) {
    $("#lab").classList.toggle("hidden", !lab); $("#trainer").classList.toggle("hidden", lab);
    $("#sw-lab").classList.toggle("on", lab); $("#sw-trainer").classList.toggle("on", !lab);
  }
  $("#sw-lab").onclick = function () { setMode(true); };
  $("#sw-trainer").onclick = function () { setMode(false); };
  $("#ver").textContent = VK.version;
  window.VKApp = { state: S, refresh: refresh, setMode: setMode };
  refresh();
})();

/* «ВЕКТОР-ІТ Лаб» — прості SVG-діаграми без зовнішніх бібліотек (робота офлайн). */
(function (root) {
  "use strict";
  var NS = "http://www.w3.org/2000/svg";
  // Кольори за Керівництвом ЗСУ (с. 10): «Мундир» – основні елементи, «Золото» – акцент (лідер, перевищення порогу),
  // «Мундир» 60 % – другорядні. Для кількох рядів даних – кольори видів і родів військ з того ж Керівництва.
  var C = { ink: "#1B1B1F", muted: "#6E6A5E", line: "#E2E0DA", main: "#4D4634", accent: "#F39200", bad: "#E52421", soft: "rgba(77,70,52,.6)" };
  var SERIES = ["#4D4634", "#F39200", "#293757", "#035C6B", "#671318", "#6A653A", "#707276", "#444A38"];
  var fmt = function (x, d) { return (+x).toFixed(d === undefined ? 3 : d).replace(".", ","); };
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); }

  /** Горизонтальна стовпчикова діаграма. items: [{label, value, color?, note?}] */
  function hbar(items, opt) {
    opt = opt || {};
    var W = opt.width || 640, rowH = opt.rowH || 24, padL = opt.padL || 150, padR = 70, padT = opt.title ? 26 : 6;
    var H = padT + items.length * rowH + 22, max = opt.max || Math.max.apply(null, items.map(function (d) { return d.value; })) || 1;
    var x = function (v) { return padL + (W - padL - padR) * v / max; };
    var s = '<svg class="chart" viewBox="0 0 ' + W + " " + H + '" role="img" aria-label="' + esc(opt.title || "діаграма") + '">';
    if (opt.title) s += '<text x="0" y="16" class="ch-title">' + esc(opt.title) + "</text>";
    for (var g = 0; g <= 4; g++) {
      var gv = max * g / 4, gx = x(gv);
      s += '<line x1="' + gx + '" x2="' + gx + '" y1="' + padT + '" y2="' + (H - 20) + '" stroke="' + C.line + '"/>';
      s += '<text x="' + gx + '" y="' + (H - 6) + '" class="ch-tick" text-anchor="middle">' + fmt(gv, opt.dec === undefined ? 2 : opt.dec) + "</text>";
    }
    items.forEach(function (d, i) {
      var y = padT + i * rowH;
      s += '<text x="' + (padL - 8) + '" y="' + (y + rowH * 0.66) + '" class="ch-label" text-anchor="end">' + esc(d.label) + "</text>";
      s += '<rect x="' + padL + '" y="' + (y + 4) + '" width="' + Math.max(0, x(d.value) - padL) + '" height="' + (rowH - 8) + '" fill="' + (d.color || C.main) + '"><title>' + esc(d.label + ": " + fmt(d.value, 4)) + "</title></rect>";
      s += '<text x="' + (x(d.value) + 5) + '" y="' + (y + rowH * 0.66) + '" class="ch-val">' + fmt(d.value, opt.dec === undefined ? 4 : opt.dec) + (d.note ? " " + esc(d.note) : "") + "</text>";
    });
    return s + "</svg>";
  }

  /** Лінійна діаграма. series: [{name, values}], xs – значення осі X; marker – вертикальна лінія. */
  function lines(xs, series, opt) {
    opt = opt || {};
    var W = opt.width || 640, H = opt.height || 300, pl = 48, pr = 110, pt = opt.title ? 28 : 10, pb = 36;
    var all = []; series.forEach(function (s) { all = all.concat(s.values); });
    var ymin = opt.ymin !== undefined ? opt.ymin : Math.min.apply(null, all), ymax = opt.ymax !== undefined ? opt.ymax : Math.max.apply(null, all);
    if (ymax - ymin < 1e-9) { ymax += 0.5; ymin -= 0.5; }
    var x = function (v) { return pl + (W - pl - pr) * (v - xs[0]) / (xs[xs.length - 1] - xs[0]); };
    var y = function (v) { return pt + (H - pt - pb) * (1 - (v - ymin) / (ymax - ymin)); };
    var s = '<svg class="chart" viewBox="0 0 ' + W + " " + H + '" role="img" aria-label="' + esc(opt.title || "графік") + '">';
    if (opt.title) s += '<text x="0" y="16" class="ch-title">' + esc(opt.title) + "</text>";
    for (var g = 0; g <= 4; g++) {
      var gv = ymin + (ymax - ymin) * g / 4;
      s += '<line x1="' + pl + '" x2="' + (W - pr) + '" y1="' + y(gv) + '" y2="' + y(gv) + '" stroke="' + C.line + '"/>';
      s += '<text x="' + (pl - 6) + '" y="' + (y(gv) + 4) + '" class="ch-tick" text-anchor="end">' + fmt(gv, 2) + "</text>";
      var xv = xs[0] + (xs[xs.length - 1] - xs[0]) * g / 4;
      s += '<text x="' + x(xv) + '" y="' + (H - pb + 16) + '" class="ch-tick" text-anchor="middle">' + fmt(xv, 2) + "</text>";
    }
    if (opt.xlabel) s += '<text x="' + ((W - pr + pl) / 2) + '" y="' + (H - 4) + '" class="ch-tick" text-anchor="middle">' + esc(opt.xlabel) + "</text>";
    if (opt.band) s += '<rect x="' + x(opt.band[0]) + '" y="' + pt + '" width="' + Math.max(0, x(opt.band[1]) - x(opt.band[0])) + '" height="' + (H - pt - pb) + '" fill="' + C.accent + '" opacity=".10"/>';
    series.forEach(function (sr, k) {
      var col = sr.color || SERIES[k % SERIES.length];
      var d = sr.values.map(function (v, i) { return (i ? "L" : "M") + x(xs[i]).toFixed(1) + " " + y(v).toFixed(1); }).join("");
      s += '<path d="' + d + '" fill="none" stroke="' + col + '" stroke-width="' + (sr.bold ? 3 : 1.8) + '"/>';
      var lv = sr.values[sr.values.length - 1];
      s += '<text x="' + (W - pr + 6) + '" y="' + (y(lv) + 4) + '" class="ch-label" fill="' + col + '">' + esc(sr.name) + "</text>";
    });
    if (opt.marker !== undefined) s += '<line x1="' + x(opt.marker) + '" x2="' + x(opt.marker) + '" y1="' + pt + '" y2="' + (H - pb) + '" stroke="' + C.main + '" stroke-dasharray="5 3" stroke-width="1.5"/>';
    if (opt.base !== undefined) s += '<line x1="' + x(opt.base) + '" x2="' + x(opt.base) + '" y1="' + pt + '" y2="' + (H - pb) + '" stroke="' + C.muted + '" stroke-dasharray="2 3"/>';
    return s + "</svg>";
  }

  /** Теплова карта ймовірностей рангів: rows – альтернативи, cols – ранги. */
  function heat(rowLabels, colLabels, M, opt) {
    opt = opt || {};
    var cw = 74, rh = 30, pl = 220, pt = opt.title ? 46 : 24, W = pl + cw * colLabels.length + 4, H = pt + rh * rowLabels.length + 4;
    var s = '<svg class="chart" viewBox="0 0 ' + W + " " + H + '" style="max-width:' + W + 'px" role="img" aria-label="' + esc(opt.title || "") + '">';
    if (opt.title) s += '<text x="0" y="16" class="ch-title">' + esc(opt.title) + "</text>";
    colLabels.forEach(function (c, j) { s += '<text x="' + (pl + cw * j + cw / 2) + '" y="' + (pt - 8) + '" class="ch-tick" text-anchor="middle">' + esc(c) + "</text>"; });
    rowLabels.forEach(function (r, i) {
      s += '<text x="' + (pl - 8) + '" y="' + (pt + rh * i + rh * 0.65) + '" class="ch-label" text-anchor="end">' + esc(r) + "</text>";
      M[i].forEach(function (v, j) {
        var a = Math.min(1, v);
        s += '<rect x="' + (pl + cw * j) + '" y="' + (pt + rh * i) + '" width="' + (cw - 2) + '" height="' + (rh - 2) + '" fill="rgba(77,70,52,' + (0.06 + 0.9 * a).toFixed(3) + ')"/>';
        s += '<text x="' + (pl + cw * j + cw / 2) + '" y="' + (pt + rh * i + rh * 0.65) + '" text-anchor="middle" class="ch-val" fill="' + (a > 0.45 ? "#fff" : C.ink) + '">' + (100 * v).toFixed(1).replace(".", ",") + " %</text>";
      });
    });
    return s + "</svg>";
  }

  /** «Торнадо»: діапазон стійкості ваги [lo; hi] для кожного критерію, точка – базова вага. */
  function tornado(rows, opt) {
    opt = opt || {};
    var W = opt.width || 640, rh = 24, pl = 60, pr = 150, pt = opt.title ? 28 : 8, H = pt + rh * rows.length + 26;
    var x = function (v) { return pl + (W - pl - pr) * v; };
    var s = '<svg class="chart" viewBox="0 0 ' + W + " " + H + '" role="img" aria-label="' + esc(opt.title || "") + '">';
    if (opt.title) s += '<text x="0" y="16" class="ch-title">' + esc(opt.title) + "</text>";
    for (var g = 0; g <= 4; g++) {
      s += '<line x1="' + x(g / 4) + '" x2="' + x(g / 4) + '" y1="' + pt + '" y2="' + (H - 20) + '" stroke="' + C.line + '"/>';
      s += '<text x="' + x(g / 4) + '" y="' + (H - 6) + '" class="ch-tick" text-anchor="middle">' + fmt(g / 4, 2) + "</text>";
    }
    rows.forEach(function (r, i) {
      var y = pt + rh * i, tight = r.rel_margin < 50;
      s += '<text x="' + (pl - 8) + '" y="' + (y + rh * 0.65) + '" class="ch-label" text-anchor="end">' + esc(r.crit) + "</text>";
      s += '<rect x="' + x(r.lo) + '" y="' + (y + 6) + '" width="' + Math.max(1, x(r.hi) - x(r.lo)) + '" height="' + (rh - 12) + '" fill="' + (tight ? C.accent : C.soft) + '"><title>' + esc(r.crit + ": стійкість при вазі від " + fmt(r.lo) + " до " + fmt(r.hi)) + "</title></rect>";
      s += '<circle cx="' + x(r.w) + '" cy="' + (y + rh / 2) + '" r="4" fill="' + C.main + '"/>';
      var note = "[" + fmt(r.lo) + "; " + fmt(r.hi) + "]";
      s += '<text x="' + (W - pr + 8) + '" y="' + (y + rh * 0.65) + '" class="ch-val">' + note + "</text>";
    });
    return s + "</svg>";
  }

  root.VKCharts = { hbar: hbar, lines: lines, heat: heat, tornado: tornado, SERIES: SERIES, COLORS: C };
})(this);

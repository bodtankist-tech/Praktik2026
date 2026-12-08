/* «ВЕКТОР-ІТ Лаб» — математичне ядро.
 *
 * Порт Python-пакета vektor_it (model, weights, ahp, experts, mcda, sensitivity, pipeline)
 * на чистий JavaScript без залежностей. Працює в браузері (window.VK) і в Node (require).
 * Відповідність Python-версії перевіряє tests/check_core.js (допуск 1e-6).
 *
 * Джерела методів: ROC – Barron, Barrett (1996); МАІ – Saaty (1977, 1990);
 * AIJ – Aczél, Saaty (1983), Forman, Peniwati (1998); W Кендалла – Kendall, Babington Smith (1939);
 * TOPSIS – Hwang, Yoon (1981); VIKOR – Opricovic, Tzeng (2004); ρ Спірмена – Spearman (1904);
 * межі стійкості – Triantaphyllou, Sánchez (1997); рангова прийнятність – Lahdelma et al. (1998).
 */
(function (root) {
  "use strict";

  // ------------------------------------------------------------------ утиліти
  var sum = function (a) { var s = 0; for (var i = 0; i < a.length; i++) s += a[i]; return s; };
  var round = function (x, d) { var p = Math.pow(10, d); return Math.round(x * p) / p; };
  var range = function (n) { var r = []; for (var i = 0; i < n; i++) r.push(i); return r; };
  var colMax = function (X, j) { var m = -Infinity; X.forEach(function (r) { if (r[j] > m) m = r[j]; }); return m; };
  var colMin = function (X, j) { var m = Infinity; X.forEach(function (r) { if (r[j] < m) m = r[j]; }); return m; };
  function argmax(a) { var k = 0; for (var i = 1; i < a.length; i++) if (a[i] > a[k]) k = i; return k; }

  // Python round(x, 4) і numpy.round – «банківське» округлення; для рангів досить звичайного
  function rankDesc(s, nd) {
    nd = nd === undefined ? 4 : nd;
    var r = s.map(function (x) { return round(x, nd); });
    return r.map(function (x) { return 1 + r.filter(function (y) { return y > x; }).length; });
  }
  function rankAsc(s, nd) {
    nd = nd === undefined ? 4 : nd;
    var r = s.map(function (x) { return round(x, nd); });
    return r.map(function (x) { return 1 + r.filter(function (y) { return y < x; }).length; });
  }
  /** Ранги з середніми значеннями для зв'язаних (1 – найбільше). */
  function rankAverageDesc(w) {
    var v = w.map(function (x) { return -round(x, 10); });
    var idx = range(v.length).sort(function (a, b) { return v[a] - v[b]; });
    var r = new Array(v.length), i = 0;
    while (i < idx.length) {
      var j = i;
      while (j + 1 < idx.length && v[idx[j + 1]] === v[idx[i]]) j++;
      var avg = (i + j) / 2 + 1;
      for (var k = i; k <= j; k++) r[idx[k]] = avg;
      i = j + 1;
    }
    return r;
  }

  // ------------------------------------------------------------------ спецфункції (p-значення)
  function gammaln(x) {
    var c = [76.18009172947146, -86.50532032941677, 24.01409824083091, -1.231739572450155, 0.1208650973866179e-2, -0.5395239384953e-5];
    var y = x, t = x + 5.5; t -= (x + 0.5) * Math.log(t);
    var s = 1.000000000190015;
    for (var j = 0; j < 6; j++) s += c[j] / ++y;
    return -t + Math.log(2.5066282746310005 * s / x);
  }
  /** Регуляризована верхня неповна гамма Q(a, x). */
  function gammaQ(a, x) {
    if (x <= 0) return 1;
    var gln = gammaln(a);
    if (x < a + 1) {
      var ap = a, s = 1 / a, d = s;
      for (var n = 0; n < 1000; n++) { ap++; d *= x / ap; s += d; if (Math.abs(d) < Math.abs(s) * 1e-15) break; }
      return 1 - s * Math.exp(-x + a * Math.log(x) - gln);
    }
    var b = x + 1 - a, c = 1e300, dd = 1 / b, h = dd;
    for (var i = 1; i < 1000; i++) {
      var an = -i * (i - a); b += 2;
      dd = an * dd + b; if (Math.abs(dd) < 1e-300) dd = 1e-300;
      c = b + an / c; if (Math.abs(c) < 1e-300) c = 1e-300;
      dd = 1 / dd; var del = dd * c; h *= del;
      if (Math.abs(del - 1) < 1e-15) break;
    }
    return Math.exp(-x + a * Math.log(x) - gln) * h;
  }
  var chi2sf = function (x, df) { return gammaQ(df / 2, x / 2); };
  function betacf(a, b, x) {
    var qab = a + b, qap = a + 1, qam = a - 1, c = 1, d = 1 - qab * x / qap;
    if (Math.abs(d) < 1e-300) d = 1e-300; d = 1 / d; var h = d;
    for (var m = 1; m <= 300; m++) {
      var m2 = 2 * m, aa = m * (b - m) * x / ((qam + m2) * (a + m2));
      d = 1 + aa * d; if (Math.abs(d) < 1e-300) d = 1e-300; c = 1 + aa / c; if (Math.abs(c) < 1e-300) c = 1e-300;
      d = 1 / d; h *= d * c;
      aa = -(a + m) * (qab + m) * x / ((a + m2) * (qap + m2));
      d = 1 + aa * d; if (Math.abs(d) < 1e-300) d = 1e-300; c = 1 + aa / c; if (Math.abs(c) < 1e-300) c = 1e-300;
      d = 1 / d; var del = d * c; h *= del; if (Math.abs(del - 1) < 1e-15) break;
    }
    return h;
  }
  function betai(a, b, x) {
    if (x <= 0) return 0; if (x >= 1) return 1;
    var bt = Math.exp(gammaln(a + b) - gammaln(a) - gammaln(b) + a * Math.log(x) + b * Math.log(1 - x));
    return x < (a + 1) / (a + b + 2) ? bt * betacf(a, b, x) / a : 1 - bt * betacf(b, a, 1 - x) / b;
  }
  /** Двобічне p для t-статистики з df ступенями свободи. */
  var tTwoSided = function (t, df) { return betai(df / 2, 0.5, df / (df + t * t)); };

  // ------------------------------------------------------------------ ГПВЧ (відтворюваний)
  function mulberry32(seed) {
    var a = seed >>> 0;
    return function () {
      a = (a + 0x6D2B79F5) >>> 0; var t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function normal(rnd) { var u = 1 - rnd(), v = rnd(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); }
  function gammaRand(alpha, rnd) {          // Marsaglia, Tsang (2000)
    if (alpha < 1) return gammaRand(alpha + 1, rnd) * Math.pow(rnd(), 1 / alpha);
    var d = alpha - 1 / 3, c = 1 / Math.sqrt(9 * d);
    for (;;) {
      var x, v;
      do { x = normal(rnd); v = 1 + c * x; } while (v <= 0);
      v = v * v * v; var u = rnd();
      if (u < 1 - 0.0331 * x * x * x * x) return d * v;
      if (Math.log(u) < 0.5 * x * x + d * (1 - v + Math.log(v))) return d * v;
    }
  }
  function dirichlet(alpha, rnd) {
    var g = alpha.map(function (a) { return gammaRand(a, rnd); }), s = sum(g);
    return g.map(function (x) { return x / s; });
  }

  // ------------------------------------------------------------------ модель задачі
  /** Перетворює JSON-формат КРМ (krm_baseline.json) у робочу модель. */
  function problemFromJSON(d) {
    var crit = d.criteria.map(function (c) {
      return { code: c.code, group: c.group, name: c.name, indicator: c.indicator || "", type: c.type || "benefit",
               rank: c.rank, threshold: c.threshold === undefined ? null : c.threshold, rank_basis: c.rank_basis || "" };
    });
    var alts = d.alternatives.map(function (a) { return { code: a.code, name: a.name, kind: a.kind || "" }; });
    var X = alts.map(function (a) { return crit.map(function (c) { return +d.scores[c.code][a.code]; }); });
    var meta = d.meta || {};
    return { criteria: crit, alternatives: alts, scores: X,
             groups: (d.groups || []).map(function (g) { return { code: g.code, name: g.name }; }),
             scale_min: meta.scale_min || 1, scale_max: meta.scale_max || 5,
             basis: d.basis || {}, meta: meta, reference: d.reference || {} };
  }
  function problemToJSON(p) {
    var scores = {};
    p.criteria.forEach(function (c, j) { scores[c.code] = {}; p.alternatives.forEach(function (a, i) { scores[c.code][a.code] = p.scores[i][j]; }); });
    return { meta: Object.assign({}, p.meta, { scale_min: p.scale_min, scale_max: p.scale_max }), groups: p.groups,
             criteria: p.criteria, alternatives: p.alternatives, scores: scores, basis: p.basis, reference: p.reference };
  }
  function clone(p) { return problemFromJSON(JSON.parse(JSON.stringify(problemToJSON(p)))); }
  var types = function (p) { return p.criteria.map(function (c) { return c.type; }); };
  var critCodes = function (p) { return p.criteria.map(function (c) { return c.code; }); };
  var altCodes = function (p) { return p.alternatives.map(function (a) { return a.code; }); };
  function thresholds(p) { var t = {}; p.criteria.forEach(function (c, j) { if (c.threshold !== null && c.threshold !== undefined && c.threshold !== "") t[j] = +c.threshold; }); return t; }
  function groupIndex(p) {
    var gi = {}, order = [];
    p.criteria.forEach(function (c, j) { if (!gi[c.group]) { gi[c.group] = []; order.push(c.group); } gi[c.group].push(j); });
    return { index: gi, order: order };
  }
  function validate(p) {
    var msg = [], n = p.criteria.length;
    var ranks = p.criteria.map(function (c) { return c.rank; });
    var sorted = ranks.slice().map(Number).sort(function (a, b) { return a - b; });
    if (ranks.some(function (r) { return r === null || r === undefined || r === ""; })) msg.push("Не всім критеріям призначено ранг важливості");
    else if (sorted.some(function (r, i) { return r !== i + 1; })) msg.push("Ранги критеріїв мають бути перестановкою 1…" + n + " без повторів");
    p.scores.forEach(function (row, i) {
      row.forEach(function (x, j) {
        if (!(x >= p.scale_min && x <= p.scale_max)) msg.push("Оцінка " + p.criteria[j].code + "|" + p.alternatives[i].code + " поза шкалою " + p.scale_min + "–" + p.scale_max);
      });
    });
    var codes = critCodes(p); if (new Set(codes).size !== codes.length) msg.push("Шифри критеріїв повторюються");
    return msg;
  }

  // ------------------------------------------------------------------ ваги
  var weights = {
    roc: function (n) { return range(n).map(function (i) { var s = 0; for (var k = i + 1; k <= n; k++) s += 1 / k; return s / n; }); },
    rs: function (n) { return range(n).map(function (i) { return 2 * (n - i) / (n * (n + 1)); }); },
    ew: function (n) { return range(n).map(function () { return 1 / n; }); },
    fromRanks: function (ranks, scheme) {
      var n = ranks.length, base = weights[(scheme || "ROC").toLowerCase()](n);
      return ranks.map(function (r) { return base[r - 1]; });
    },
    localAndGroup: function (w, gi) {
      var gw = {}, loc = w.map(function () { return 0; });
      Object.keys(gi).forEach(function (g) {
        gw[g] = sum(gi[g].map(function (j) { return w[j]; }));
        gi[g].forEach(function (j) { loc[j] = gw[g] > 0 ? w[j] / gw[g] : 0; });
      });
      return { group: gw, local: loc };
    }
  };

  // ------------------------------------------------------------------ МАІ
  var RI = { 1: 0, 2: 0, 3: 0.58, 4: 0.90, 5: 1.12, 6: 1.24, 7: 1.32, 8: 1.41, 9: 1.45, 10: 1.49 };
  var SAATY = [1 / 9, 1 / 8, 1 / 7, 1 / 6, 1 / 5, 1 / 4, 1 / 3, 1 / 2, 1, 2, 3, 4, 5, 6, 7, 8, 9];
  var ahp = {
    RI: RI, CR_LIMIT: 0.10, SAATY: SAATY,
    /** Головний власний вектор і λmax (степеневий метод; для додатної матриці збігається за теоремою Перрона). */
    priority: function (A) {
      var n = A.length;
      if (n === 1) return { w: [1], lmax: 1 };
      var w = range(n).map(function () { return 1 / n; });
      for (var it = 0; it < 10000; it++) {
        var y = A.map(function (row) { var s = 0; for (var j = 0; j < n; j++) s += row[j] * w[j]; return s; });
        var s = sum(y), nw = y.map(function (x) { return x / s; });
        var diff = 0; for (var k = 0; k < n; k++) diff = Math.max(diff, Math.abs(nw[k] - w[k]));
        w = nw; if (diff < 1e-15) break;
      }
      var Aw = A.map(function (row) { var s = 0; for (var j = 0; j < n; j++) s += row[j] * w[j]; return s; });
      var lmax = sum(Aw) / sum(w);            // Σ(Aw)/Σw = λ для власного вектора
      return { w: w, lmax: lmax };
    },
    consistency: function (A) {
      var n = A.length, pr = ahp.priority(A);
      var ci = n > 2 ? (pr.lmax - n) / (n - 1) : 0, ri = RI[n] !== undefined ? RI[n] : 1.49;
      var cr = ri > 0 ? ci / ri : 0;
      return { n: n, weights: pr.w, lambda_max: pr.lmax, CI: ci, RI: ri, CR: cr, consistent: cr < ahp.CR_LIMIT };
    },
    fromUpper: function (vals, n) {
      var A = range(n).map(function () { return range(n).map(function () { return 1; }); }), k = 0;
      for (var i = 0; i < n; i++) for (var j = i + 1; j < n; j++) { A[i][j] = +vals[k]; A[j][i] = 1 / +vals[k]; k++; }
      return A;
    },
    worstJudgment: function (A) {
      var w = ahp.priority(A).w, n = A.length, best = [0, 1, -1];
      for (var i = 0; i < n; i++) for (var j = i + 1; j < n; j++) {
        var dev = Math.abs(Math.log(A[i][j] * w[j] / w[i]));
        if (dev > best[2]) best = [i, j, dev];
      }
      return { i: best[0], j: best[1], a_ij: A[best[0]][best[1]], suggested: w[best[0]] / w[best[1]] };
    },
    roundToSaaty: function (x) {
      var best = SAATY[0];
      SAATY.forEach(function (v) { if (Math.abs(Math.log(v) - Math.log(x)) < Math.abs(Math.log(best) - Math.log(x))) best = v; });
      return best;
    },
    hierarchical: function (G, within, order, gi, n) {
      var gc = ahp.consistency(G), w = range(n).map(function () { return 0; }), loc = w.slice(), det = { groups: gc, within: {} };
      order.forEach(function (g, k) {
        var idx = gi[g];
        var c = idx.length > 1 ? ahp.consistency(within[g]) : { n: 1, weights: [1], lambda_max: 1, CI: 0, RI: 0, CR: 0, consistent: true };
        det.within[g] = c;
        idx.forEach(function (j, t) { loc[j] = c.weights[t]; w[j] = gc.weights[k] * c.weights[t]; });
      });
      det.global = w; det.local = loc; det.group_w = {};
      order.forEach(function (g, k) { det.group_w[g] = gc.weights[k]; });
      det.all_consistent = gc.consistent && Object.keys(det.within).every(function (g) { return det.within[g].consistent; });
      return det;
    }
  };

  // ------------------------------------------------------------------ групова експертиза
  var experts = {
    aggregateAIJ: function (mats, ew) {
      var e = ew || mats.map(function () { return 1; }), se = sum(e), n = mats[0].length;
      return range(n).map(function (i) { return range(n).map(function (j) {
        var s = 0; mats.forEach(function (M, k) { s += e[k] / se * Math.log(M[i][j]); }); return Math.exp(s);
      }); });
    },
    aggregateAIP: function (P, ew) {
      var e = ew || P.map(function () { return 1; }), se = sum(e);
      var g = P[0].map(function (_, j) { var s = 0; P.forEach(function (p, k) { s += e[k] / se * Math.log(p[j]); }); return Math.exp(s); });
      var t = sum(g); return g.map(function (x) { return x / t; });
    },
    kendallW: function (R) {
      var E = R.length, n = R[0].length;
      var Rj = range(n).map(function (j) { return sum(R.map(function (r) { return r[j]; })); });
      var mean = sum(Rj) / n, S = sum(Rj.map(function (x) { return (x - mean) * (x - mean); }));
      var T = 0;
      R.forEach(function (row) {
        var cnt = {}; row.forEach(function (x) { cnt[x] = (cnt[x] || 0) + 1; });
        Object.keys(cnt).forEach(function (k) { var t = cnt[k]; T += t * t * t - t; });
      });
      var W = 12 * S / (E * E * (n * n * n - n) - E * T), chi2 = E * (n - 1) * W;
      return { W: W, S: S, chi2: chi2, df: n - 1, p: chi2sf(chi2, n - 1), E: E, n: n, ties_T: T };
    },
    interpretW: function (W, p) {
      if (p >= 0.05) return "узгодженість статистично незначуща (p ≥ 0,05)";
      return "узгодженість " + (W >= 0.7 ? "висока" : W >= 0.5 ? "задовільна" : "низька") + ", значуща (p < 0,05)";
    },
    groupAHP: function (list, order, gi, n, excludeInconsistent) {
      if (excludeInconsistent === undefined) excludeInconsistent = true;
      var indiv = list.map(function (ex) { return { id: ex.id, result: ahp.hierarchical(ex.groups, ex.within, order, gi, n) }; });
      var ew = list.map(function (e) { return e.weight === undefined ? 1 : e.weight; });
      function agg(mats, crs) {
        var keep = excludeInconsistent ? range(mats.length).filter(function (k) { return crs[k] < ahp.CR_LIMIT; }) : range(mats.length);
        if (!keep.length) keep = range(mats.length);
        return { M: experts.aggregateAIJ(keep.map(function (k) { return mats[k]; }), keep.map(function (k) { return ew[k]; })),
                 excluded: range(mats.length).filter(function (k) { return keep.indexOf(k) < 0; }).map(function (k) { return list[k].id; }) };
      }
      var excluded = {};
      var ag = agg(list.map(function (e) { return e.groups; }), indiv.map(function (d) { return d.result.groups.CR; }));
      excluded.groups = ag.excluded;
      var aw = {};
      order.forEach(function (g) {
        var r = agg(list.map(function (e) { return e.within[g]; }), indiv.map(function (d) { return d.result.within[g].CR; }));
        aw[g] = r.M; excluded[g] = r.excluded;
      });
      var aggregated = ahp.hierarchical(ag.M, aw, order, gi, n);
      var wAIP = experts.aggregateAIP(indiv.map(function (d) { return d.result.global; }), ew);
      var R = indiv.map(function (d) { return rankAverageDesc(d.result.global); });
      var Rg = indiv.map(function (d) { return rankAverageDesc(order.map(function (g) { return d.result.group_w[g]; })); });
      var hints = [];
      indiv.forEach(function (d, k) {
        var ex = list[k];
        var blocks = [["groups", ex.groups, d.result.groups]].concat(order.map(function (g) { return [g, ex.within[g], d.result.within[g]]; }));
        blocks.forEach(function (b) {
          if (!b[2].consistent) { var wj = ahp.worstJudgment(b[1]); hints.push({ expert: ex.id, block: b[0], CR: b[2].CR, i: wj.i, j: wj.j, a_ij: wj.a_ij, suggested: wj.suggested }); }
        });
      });
      return { individual: indiv, agg_matrices: { groups: ag.M, within: aw }, aggregated: aggregated, excluded: excluded, hints: hints,
               weights_aij: aggregated.global, weights_aip: wAIP, rank_matrix: R, kendall: experts.kendallW(R), kendall_groups: experts.kendallW(Rg) };
    }
  };

  // ------------------------------------------------------------------ фільтр і методи ранжування
  var mcda = {
    barrierFilter: function (X, thr, t) {
      return X.map(function (row) {
        return Object.keys(thr).every(function (j) { return t[j] === "benefit" ? row[j] >= thr[j] : row[j] <= thr[j]; });
      });
    },
    filterReport: function (X, thr, t, codes) {
      return X.map(function (row) {
        return Object.keys(thr).filter(function (j) { return t[j] === "benefit" ? row[j] < thr[j] : row[j] > thr[j]; })
          .map(function (j) { return codes[j] + " = " + row[j]; });
      });
    },
    normalizeScale: function (X, t, smin, smax) {
      smin = smin === undefined ? 1 : smin; smax = smax === undefined ? 5 : smax;
      return X.map(function (row) { return row.map(function (x, j) { return t[j] === "cost" ? (smax + smin - x) / smax : x / smax; }); });
    },
    saw: function (X, w, t, smin, smax) {
      return mcda.normalizeScale(X, t, smin, smax).map(function (row) { var s = 0; row.forEach(function (y, j) { s += y * w[j]; }); return s; });
    },
    groupScores: function (X, loc, gi, t, smin, smax) {
      var Y = mcda.normalizeScale(X, t, smin, smax), out = {};
      Object.keys(gi).forEach(function (g) { out[g] = Y.map(function (row) { var s = 0; gi[g].forEach(function (j) { s += row[j] * loc[j]; }); return s; }); });
      return out;
    },
    topsis: function (X, w, t) {
      var n = X[0].length;
      var norm = range(n).map(function (j) { var s = Math.sqrt(sum(X.map(function (r) { return r[j] * r[j]; }))); return s === 0 ? 1 : s; });
      var R = X.map(function (row) { return row.map(function (x, j) { return x / norm[j]; }); });
      var V = R.map(function (row) { return row.map(function (r, j) { return r * w[j]; }); });
      var ideal = range(n).map(function (j) { return t[j] === "benefit" ? colMax(V, j) : colMin(V, j); });
      var anti = range(n).map(function (j) { return t[j] === "benefit" ? colMin(V, j) : colMax(V, j); });
      var dp = V.map(function (r) { var s = 0; r.forEach(function (v, j) { s += (v - ideal[j]) * (v - ideal[j]); }); return Math.sqrt(s); });
      var dm = V.map(function (r) { var s = 0; r.forEach(function (v, j) { s += (v - anti[j]) * (v - anti[j]); }); return Math.sqrt(s); });
      var C = dp.map(function (d, i) { return d + dm[i] > 0 ? dm[i] / (d + dm[i]) : 0; });
      return { C: C, D_plus: dp, D_minus: dm, R: R, V: V, ideal: ideal, anti_ideal: anti, norm: norm };
    },
    vikor: function (X, w, t, v) {
      v = v === undefined ? 0.5 : v;
      var m = X.length, n = X[0].length;
      var fb = range(n).map(function (j) { return t[j] === "benefit" ? colMax(X, j) : colMin(X, j); });
      var fw = range(n).map(function (j) { return t[j] === "benefit" ? colMin(X, j) : colMax(X, j); });
      var den = fb.map(function (b, j) { var d = b - fw[j]; return d === 0 ? 1 : d; });
      var D = X.map(function (row) { return row.map(function (x, j) { return w[j] * (fb[j] - x) / den[j]; }); });
      var S = D.map(sum), R = D.map(function (r) { return Math.max.apply(null, r); });
      var Smin = Math.min.apply(null, S), Smax = Math.max.apply(null, S), Rmin = Math.min.apply(null, R), Rmax = Math.max.apply(null, R);
      var sS = (Smax - Smin) || 1, sR = (Rmax - Rmin) || 1;
      var Q = S.map(function (s, i) { return v * (s - Smin) / sS + (1 - v) * (R[i] - Rmin) / sR; });
      var order = range(m).sort(function (a, b) { return Q[a] - Q[b] || a - b; });
      var DQ = m > 1 ? 1 / (m - 1) : 0, a1 = order[0], a2 = m > 1 ? order[1] : order[0];
      var C1 = Q[a2] - Q[a1] >= DQ - 1e-12, C2 = S[a1] === Smin || R[a1] === Rmin, comp;
      if (C1 && C2) comp = [a1]; else if (C1) comp = [a1, a2];
      else comp = order.filter(function (k) { return Q[k] - Q[a1] < DQ; });
      return { S: S, R: R, Q: Q, v: v, DQ: DQ, C1: C1, C2: C2, compromise: comp, rank: rankAsc(Q) };
    },
    spearman: function (r1, r2) {
      var n = r1.length;
      var sd = function (a) { var mu = sum(a) / n; return Math.sqrt(sum(a.map(function (x) { return (x - mu) * (x - mu); })) / n); };
      if (n < 3 || sd(r1) === 0 || sd(r2) === 0) return { rho: NaN, p: NaN, n: n };
      // ρ = кореляція Пірсона на рангах (коректно і за зв'язаних рангів)
      var a = rankAverageDesc(r1.map(function (x) { return -x; })), b = rankAverageDesc(r2.map(function (x) { return -x; }));
      var ma = sum(a) / n, mb = sum(b) / n, num = 0, da = 0, db = 0;
      for (var i = 0; i < n; i++) { num += (a[i] - ma) * (b[i] - mb); da += (a[i] - ma) * (a[i] - ma); db += (b[i] - mb) * (b[i] - mb); }
      var rho = num / Math.sqrt(da * db), p = NaN;
      if (n >= 5) { var tt = rho * Math.sqrt((n - 2) / Math.max(1e-300, 1 - rho * rho)); p = Math.abs(rho) >= 1 ? 0 : tTwoSided(tt, n - 2); }
      return { rho: rho, p: p, n: n };
    },
    rankDesc: rankDesc, rankAsc: rankAsc
  };

  // ------------------------------------------------------------------ чутливість
  function scorer(Xa, method, t, smin, smax, v) {
    if (method === "SAW") { var Y = mcda.normalizeScale(Xa, t, smin, smax); return function (w) { return Y.map(function (r) { var s = 0; r.forEach(function (y, j) { s += y * w[j]; }); return s; }); }; }
    if (method === "TOPSIS") return function (w) { return mcda.topsis(Xa, w, t).C; };
    if (method === "VIKOR") return function (w) { return mcda.vikor(Xa, w, t, v).Q.map(function (q) { return -q; }); };
    throw new Error(method);
  }
  function reweight(w, k, tv) { var r = w.map(function (x) { return x * (1 - tv) / (1 - w[k]); }); r[k] = tv; return r; }
  function leaderOf(f, w) { return argmax(f(w).map(function (x) { return round(x, 12); })); }

  var sensitivity = {
    scorer: scorer, reweight: reweight,
    weightPath: function (Xa, w, k, method, t, opt) {
      opt = opt || {}; var f = scorer(Xa, method, t, opt.smin, opt.smax, opt.v), N = opt.points || 101, grid = [], S = [];
      for (var g = 0; g < N; g++) { var tv = g / (N - 1); grid.push(tv); S.push(f(reweight(w, k, Math.min(tv, 1 - 1e-9)))); }
      return { grid: grid, scores: S };
    },
    /** Межі ваги кожного критерію, у яких лідер не змінюється (сітка + бісекція, як у Python-версії). */
    leaderBounds: function (Xa, w, aCodes, cCodes, method, t, opt) {
      opt = opt || {};
      var f = scorer(Xa, method, t, opt.smin, opt.smax, opt.v), L = leaderOf(f, w), nG = opt.nGrid || 2001;
      var grid = range(nG).map(function (g) { return g * (1 - 1e-9) / (nG - 1); });
      var rows = w.map(function (wk, k) {
        var lead = grid.map(function (gv) { return leaderOf(f, reweight(w, k, gv)); });
        var k0 = 0; while (k0 < nG && grid[k0] < wk) k0++;
        var bounds = {};
        [["lo", -1], ["hi", 1]].forEach(function (sd) {
          var side = sd[0], b = side === "lo" ? 0 : 1, rival = null, prev = wk;
          var g = side === "lo" ? k0 - 1 : k0;
          for (; side === "lo" ? g >= 0 : g < nG; g += sd[1]) {
            if (lead[g] !== L) {
              var aok = prev, bbad = grid[g];
              for (var it = 0; it < 50; it++) { var mid = (aok + bbad) / 2; if (leaderOf(f, reweight(w, k, mid)) === L) aok = mid; else bbad = mid; }
              b = (aok + bbad) / 2; rival = aCodes[lead[g]]; break;
            }
            prev = grid[g];
          }
          bounds[side] = [b, rival];
        });
        var lo = bounds.lo[0], hi = bounds.hi[0], cl = bounds.lo[1] !== null, ch = bounds.hi[1] !== null;
        var margins = []; if (cl) margins.push(wk - lo); if (ch) margins.push(hi - wk);
        var mn = margins.length ? Math.min.apply(null, margins) : NaN;
        return { crit: cCodes[k], w: wk, lo: lo, hi: hi, d_lo: cl ? wk - lo : NaN, d_hi: ch ? hi - wk : NaN,
                 min_margin: mn, rel_margin: margins.length ? 100 * mn / wk : NaN, rival_lo: bounds.lo[1] || "–", rival_hi: bounds.hi[1] || "–" };
      });
      return { leader: aCodes[L], method: method, rows: rows };
    },
    /** Стохастичне збурення ваг: Діріхле(α = c·w) або рівномірно на симплексі. */
    monteCarlo: function (Xa, w, method, t, opt) {
      opt = opt || {};
      var n = opt.n || 5000, c = opt.concentration || 200, mode = opt.mode || "around", rnd = mulberry32(opt.seed || 2026);
      var f = scorer(Xa, method, t, opt.smin, opt.smax, opt.v), m = Xa.length;
      var alpha = mode === "around" ? w.map(function (x) { return c * x + 1e-9; }) : w.map(function () { return 1; });
      var acc = range(m).map(function () { return range(m).map(function () { return 0; }); });
      for (var s = 0; s < n; s++) {
        var sc = f(dirichlet(alpha, rnd)), ord = range(m).sort(function (a, b) { return sc[b] - sc[a] || a - b; });
        ord.forEach(function (alt, r) { acc[alt][r] += 1 / n; });
      }
      return { acceptability: acc, p_leader: acc.map(function (r) { return r[0]; }), n: n, concentration: c, mode: mode };
    },
    adjacentRankSwaps: function (p, scheme) {
      var ranks = p.criteria.map(function (c) { return +c.rank; }), X = p.scores, t = types(p), codes = critCodes(p), ac = altCodes(p);
      var adm = mcda.barrierFilter(X, thresholds(p), t), idx = range(X.length).filter(function (i) { return adm[i]; });
      var orderFor = function (w) {
        var U = mcda.saw(idx.map(function (i) { return X[i]; }), w, t, p.scale_min, p.scale_max);
        return range(idx.length).sort(function (a, b) { return U[b] - U[a] || a - b; }).map(function (k) { return ac[idx[k]]; });
      };
      var base = orderFor(weights.fromRanks(ranks, scheme)).join(" > "), rows = [];
      for (var r = 1; r < ranks.length; r++) {
        var a = ranks.indexOf(r), b = ranks.indexOf(r + 1), rk = ranks.slice(); rk[a] = r + 1; rk[b] = r;
        var o = orderFor(weights.fromRanks(rk, scheme)).join(" > ");
        rows.push({ pair: r + "↔" + (r + 1), crits: codes[a] + " ↔ " + codes[b], order: o, changed: o !== base });
      }
      return { base: base, rows: rows };
    },
    oneStepAssumptions: function (p, w, basisType) {
      basisType = basisType || "П";
      var X0 = p.scores, t = types(p), cc = critCodes(p), ac = altCodes(p), rows = [];
      Object.keys(p.basis).forEach(function (key) {
        var b = p.basis[key]; if (String(b.type || "").trim() !== basisType) return;
        var parts = key.split("|"), j = cc.indexOf(parts[0]), i = ac.indexOf(parts[1]);
        if (i < 0 || j < 0) return;
        [1, -1].forEach(function (d) {
          var nv = X0[i][j] + d; if (nv < p.scale_min || nv > p.scale_max) return;
          var X = X0.map(function (r) { return r.slice(); }); X[i][j] = nv;
          var adm = mcda.barrierFilter(X, thresholds(p), t), U = mcda.saw(X, w, t, p.scale_min, p.scale_max);
          var idx = range(X.length).filter(function (k) { return adm[k]; });
          var order = idx.slice().sort(function (a, b2) { return round(U[b2], 12) - round(U[a], 12) || a - b2; }).map(function (k) { return ac[k]; });
          rows.push({ crit: parts[0], alt: parts[1], was: X0[i][j], now: nv, order: order.join(" > "), first: order.slice(0, 2).join(" > ") });
        });
      });
      return rows;
    }
  };

  // ------------------------------------------------------------------ повний конвеєр
  /**
   * settings: { mode: "A"|"B", scheme: "ROC"|"RS"|"EW"|"MANUAL", manual: [...], main, control,
   *             v, excludeInconsistent, mcN, mcConcentration, seed, checks, sensitivity }
   */
  function evaluate(p, w, main, v) {
    var X = p.scores, t = types(p), ac = altCodes(p), thr = thresholds(p);
    var adm = mcda.barrierFilter(X, thr, t), fails = mcda.filterReport(X, thr, t, critCodes(p));
    var U = mcda.saw(X, w, t, p.scale_min, p.scale_max), idx = range(X.length).filter(function (i) { return adm[i]; });
    var Xa = idx.map(function (i) { return X[i]; });
    var tp = idx.length >= 2 ? mcda.topsis(Xa, w, t) : null, vk = idx.length >= 2 ? mcda.vikor(Xa, w, t, v) : null;
    var rS = rankDesc(idx.map(function (i) { return U[i]; })), rT = tp ? rankDesc(tp.C) : null;
    var rows = p.alternatives.map(function (a, i) {
      var k = idx.indexOf(i);
      return { code: a.code, name: a.name, kind: a.kind, admitted: adm[i], fails: fails[i], saw: U[i],
               rank_saw: k >= 0 ? rS[k] : null, topsis: tp && k >= 0 ? tp.C[k] : null, rank_topsis: tp && k >= 0 ? rT[k] : null,
               vikor: vk && k >= 0 ? vk.Q[k] : null, rank_vikor: vk && k >= 0 ? vk.rank[k] : null };
    });
    var key = { SAW: "rank_saw", TOPSIS: "rank_topsis", VIKOR: "rank_vikor" }[main];
    var sorted = rows.slice().sort(function (a, b) {
      var ra = a[key] === null ? Infinity : a[key], rb = b[key] === null ? Infinity : b[key];
      return ra - rb || b.saw - a.saw;
    });
    var sp = {};
    if (tp) {
      var sub = sorted.filter(function (r) { return r.admitted; });
      [["SAW", "TOPSIS"], ["SAW", "VIKOR"], ["TOPSIS", "VIKOR"]].forEach(function (pr) {
        sp[pr[0] + "–" + pr[1]] = mcda.spearman(sub.map(function (r) { return r["rank_" + pr[0].toLowerCase()]; }), sub.map(function (r) { return r["rank_" + pr[1].toLowerCase()]; }));
      });
    }
    return { rows: rows, table: sorted, admitted: adm, admitted_idx: idx, saw: U, topsis: tp, vikor: vk, spearman: sp,
             main: main, leader: adm.some(Boolean) ? sorted[0].code : null };
  }

  function run(p, s, expertList) {
    s = Object.assign({ mode: "A", scheme: "ROC", v: 0.5, excludeInconsistent: true, mcN: 5000, mcConcentration: 200, seed: 2026, checks: true, sensitivity: true }, s || {});
    var main = s.main || (s.mode === "A" ? "SAW" : "TOPSIS"), control = s.control || (main === "SAW" ? "TOPSIS" : "SAW");
    var warn = validate(p), gi = groupIndex(p), gahp = null, w;
    if (s.mode === "A") {
      if (s.scheme === "MANUAL") { var tot = sum(s.manual); w = s.manual.map(function (x) { return x / tot; }); }
      else w = weights.fromRanks(p.criteria.map(function (c) { return +c.rank; }), s.scheme);
    } else {
      if (!expertList || !expertList.length) throw new Error("Режим B потребує суджень експертів");
      gahp = experts.groupAHP(expertList, gi.order, gi.index, p.criteria.length, s.excludeInconsistent);
      w = gahp.weights_aij;
      gahp.hints.forEach(function (h) {
        warn.push("Експерт " + h.expert + ": матриця «" + (h.block === "groups" ? "групи" : h.block) + "» неузгоджена (CR = " + h.CR.toFixed(3).replace(".", ",") + ")" + (s.excludeInconsistent ? " – виключено з агрегування блоку" : ""));
      });
    }
    var lg = weights.localAndGroup(w, gi.index), ev = evaluate(p, w, main, s.v);
    var acodes = altCodes(p).filter(function (_, i) { return ev.admitted[i]; });
    var res = { settings: s, main: main, control: control, weights: w, group_w: lg.group, local_w: lg.local, group_ahp: gahp,
                evaluation: ev, admitted_codes: acodes, bounds: {}, mc: {}, swaps: null, onestep: null, warnings: warn,
                group_scores: mcda.groupScores(p.scores, lg.local, gi.index, types(p), p.scale_min, p.scale_max) };
    if (acodes.length >= 2 && s.sensitivity) {
      var Xa = ev.admitted_idx.map(function (i) { return p.scores[i]; }), t = types(p);
      var opt = { smin: p.scale_min, smax: p.scale_max, v: s.v };
      [main, control].filter(function (m, i, a) { return a.indexOf(m) === i && m !== "VIKOR"; }).forEach(function (m) {
        res.bounds[m] = sensitivity.leaderBounds(Xa, w, acodes, critCodes(p), m, t, Object.assign({ nGrid: s.nGrid || 2001 }, opt));
        res.mc[m] = sensitivity.monteCarlo(Xa, w, m, t, Object.assign({ n: s.mcN, concentration: s.mcConcentration, seed: s.seed }, opt));
      });
      res.mc.uniform = sensitivity.monteCarlo(Xa, w, main === "VIKOR" ? "SAW" : main, t, Object.assign({ n: s.mcN, mode: "uniform", seed: s.seed }, opt));
    } else if (acodes.length < 2) warn.push("Бар'єрний фільтр пройшло менше двох альтернатив – ранжування й аналіз чутливості не виконуються");
    if (s.checks && s.mode === "A" && ["ROC", "RS", "EW"].indexOf(s.scheme) >= 0 && acodes.length >= 2 && !warn.some(function (m) { return /Ранги/.test(m); })) {
      res.swaps = sensitivity.adjacentRankSwaps(p, s.scheme);
      res.onestep = sensitivity.oneStepAssumptions(p, w);
    }
    return res;
  }

  /** Формат числа за ДСТУ: кома як десятковий роздільник. */
  function fmt(x, d) {
    if (x === null || x === undefined || (typeof x === "number" && isNaN(x))) return "–";
    return (+x).toFixed(d === undefined ? 4 : d).replace(".", ",").replace("-", "−");
  }

  var VK = { version: "1.0.0", problemFromJSON: problemFromJSON, problemToJSON: problemToJSON, clone: clone, validate: validate,
             types: types, critCodes: critCodes, altCodes: altCodes, thresholds: thresholds, groupIndex: groupIndex,
             weights: weights, ahp: ahp, experts: experts, mcda: mcda, sensitivity: sensitivity, evaluate: evaluate, run: run,
             util: { rankAverageDesc: rankAverageDesc, chi2sf: chi2sf, mulberry32: mulberry32, fmt: fmt, round: round, sum: sum } };
  if (typeof module !== "undefined" && module.exports) module.exports = VK; else root.VK = VK;
})(this);

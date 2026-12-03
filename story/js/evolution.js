/* Evolution: one idea splits into 24 versions, the best 5 go on sale, buyers stream in,
   sellers glow lime, losers dissolve, winners divide into the next round. Driven by progress 0..1. */
(function () {
  function hexToRgb(h) {
    h = h.replace('#', '');
    if (h.length === 3) h = h.split('').map(function (c) { return c + c; }).join('');
    var n = parseInt(h, 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }
  function rgba(c, a) { return 'rgba(' + c[0] + ',' + c[1] + ',' + c[2] + ',' + Math.max(0, Math.min(1, a)).toFixed(3) + ')'; }
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function seg(p, a, b) { return clamp((p - a) / (b - a), 0, 1); }
  function ease(x) { return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2; }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function hash(i) { var x = Math.sin(i * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); }

  var PRICES = [5, 7, 9, 12, 15, 19, 24, 29, 39, 49, 59, 79];
  var BUYERS = ['SOLO', 'TEAM', 'STUDENT', 'AGENCY', 'FOUNDER', 'MAKER'];
  var FORMATS = ['PDF', 'NOTION', 'SHEET', 'KIT', 'COURSE', 'DATA'];

  function createEvolution(canvas, opts) {
    var o = Object.assign({ versions: 24, finalists: 5, buyers: 80, ink: '#0E0E0C', lime: '#C6FF3D', paper: '#F3F1EA' }, opts || {});
    var ctx = canvas.getContext('2d');
    var INK = hexToRgb(o.ink), LIME = hexToRgb(o.lime), PAPER = hexToRgb(o.paper);
    var N = Math.max(6, Math.min(48, o.versions | 0)), F = Math.max(2, Math.min(8, o.finalists | 0, N));
    var W = 1, H = 1, dpr = 1, t = 0, progress = 0, raf = 0, last = 0, alive = true;
    var reduce = o.reduce != null ? o.reduce : window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    var L = {};

    // pick finalists spread through the grid, and two winners among them
    var fin = [];
    for (var k = 0; k < F; k++) fin.push(Math.min(N - 1, Math.floor((k + 0.5) * N / F + (hash(k) - 0.5) * (N / F) * 0.6)));
    for (k = 0; k < F; k++) fin[k] = Math.min(N - F + k, Math.max(fin[k], k ? fin[k - 1] + 1 : 0));
    var winners = [fin[Math.floor(F / 4)], fin[Math.floor(F * 3 / 4) - (F > 3 ? 0 : 0)]];
    if (winners[0] === winners[1]) winners[1] = fin[F - 1];
    var V = [];
    for (var i = 0; i < N; i++) V.push({ price: PRICES[Math.floor(hash(i + 9) * PRICES.length)], buyer: BUYERS[Math.floor(hash(i + 31) * BUYERS.length)], format: FORMATS[Math.floor(hash(i + 57) * FORMATS.length)] });
    var buyers = [];
    for (i = 0; i < o.buyers; i++) {
      var tk = Math.floor(hash(i + 101) * F), win = winners.indexOf(fin[tk]) >= 0;
      if (!win && hash(i + 7) < 0.45) tk = fin.indexOf(winners[hash(i + 3) < 0.5 ? 0 : 1]);
      win = winners.indexOf(fin[tk]) >= 0;
      buyers.push({ k: tk, s: 0.33 + 0.2 * (i / o.buyers) + (hash(i + 13) - 0.5) * 0.02, x0: hash(i + 17), buy: win ? hash(i + 19) < 0.72 : hash(i + 23) < 0.08 });
    }
    var twin = [];
    for (i = 0; i < 200; i++) twin.push({ a: 0.25 + hash(i + 401) * 0.7, b: 0.6 + hash(i + 433) * 3.2, cut: hash(i + 467) < 0.12 ? 2 : 0.34 + hash(i + 499) * 0.42 });

    function layout() {
      var small = W < 760;
      var top = small ? 96 : 110, bottom = H - (small ? 210 : 230);
      var fieldH = Math.max(160, bottom - top);
      var cols = small ? 4 : Math.min(8, Math.ceil(N / 3)), rows = Math.ceil(N / cols);
      var market = top + fieldH * 0.14;
      var gy0 = top + fieldH * 0.42, gy1 = bottom;
      var gw = Math.min(W * (small ? 0.88 : 0.72), 1100), sx = gw / cols, sy = (gy1 - gy0) / Math.max(1, rows);
      var r = Math.max(7, Math.min(sx, sy * 1.2) * 0.3);
      var pos = [];
      for (var i = 0; i < N; i++) {
        var c = i % cols, row = Math.floor(i / cols);
        pos.push({ x: W / 2 - gw / 2 + sx * (c + 0.5), y: gy0 + sy * (row + 0.5) });
      }
      var fx = [];
      var spread = Math.min(W * 0.84, 900);
      for (var k = 0; k < F; k++) fx.push({ x: W / 2 + (k - (F - 1) / 2) * spread / F, y: market + r * 2.1 });
      L = { small: small, top: top, bottom: bottom, market: market, r: r, pos: pos, fx: fx, mid: top + fieldH * 0.55 };
    }

    function groupPos(level, i) {
      // level 0: 1 cell, 1: 2, 2: 4, 3: 8, 4: N
      if (level >= 4) return L.pos[i];
      var g = Math.pow(2, level), gi = Math.floor(i * g / N);
      var x = 0, y = 0, n = 0;
      for (var j = 0; j < N; j++) if (Math.floor(j * g / N) === gi) { x += L.pos[j].x; y += L.pos[j].y; n++; }
      var cx = x / n, cy = y / n;
      if (level === 0) cy = L.mid;
      return { x: cx, y: lerp(L.mid, cy, level / 4) };
    }

    function resize() {
      var rect = canvas.getBoundingClientRect();
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      W = Math.max(1, rect.width); H = Math.max(1, rect.height);
      canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      layout(); draw();
    }

    function blob(x, y, r, seed, wob) {
      var n = 18; ctx.beginPath();
      for (var i = 0; i <= n; i++) {
        var a = (i / n) * Math.PI * 2;
        var w = 1 + wob * (0.06 * Math.sin(a * 3 + t * 1.4 + seed) + 0.04 * Math.sin(a * 5 - t + seed * 2));
        var px = x + Math.cos(a) * r * w, py = y + Math.sin(a) * r * w;
        if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
      }
      ctx.closePath();
    }
    function cell(x, y, r, s) {
      // s: {fill: 0..1 lime, alpha, dash, glow}
      var a = s.alpha == null ? 1 : s.alpha;
      if (a <= 0.01 || r <= 0.3) return;
      if (s.glow > 0) {
        var g = ctx.createRadialGradient(x, y, 0, x, y, r * 3);
        g.addColorStop(0, rgba(LIME, 0.7 * s.glow * a)); g.addColorStop(1, rgba(LIME, 0));
        ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r * 3, 0, Math.PI * 2); ctx.fill();
      }
      blob(x, y, r, s.seed || 0, reduce ? 0 : 1);
      var lf = s.fill || 0;
      ctx.fillStyle = lf > 0 ? rgba(LIME, (0.15 + 0.8 * lf) * a) : rgba(INK, 0.05 * a);
      ctx.strokeStyle = rgba(INK, (0.55 + 0.35 * lf) * a);
      ctx.lineWidth = s.lw || 1.2;
      if (s.dash) ctx.setLineDash([3, 4]);
      ctx.fill(); ctx.stroke(); ctx.setLineDash([]);
      ctx.beginPath(); ctx.arc(x + r * 0.18, y - r * 0.12, Math.max(1.5, r * 0.2), 0, Math.PI * 2);
      ctx.fillStyle = rgba(INK, 0.7 * a); ctx.fill();
    }
    function label(text, x, y, a, size, align) {
      if (a <= 0.01) return;
      ctx.font = '500 ' + (size || 10) + 'px "JetBrains Mono", ui-monospace, monospace';
      ctx.textAlign = align || 'center'; ctx.textBaseline = 'middle';
      ctx.fillStyle = rgba(INK, a); ctx.fillText(text, x, y);
    }

    function draw() {
      var p = progress, r = L.r, i, k;
      ctx.clearRect(0, 0, W, H);
      // market line
      var mA = ease(seg(p, 0.24, 0.3)) * (1 - ease(seg(p, 0.76, 0.82)));
      if (mA > 0) {
        ctx.strokeStyle = rgba(INK, 0.8 * mA); ctx.lineWidth = 1; ctx.setLineDash([6, 6]);
        ctx.beginPath(); ctx.moveTo(W * 0.04, L.market); ctx.lineTo(W * 0.96, L.market); ctx.stroke(); ctx.setLineDash([]);
        label('MARKET', W * 0.04, L.market - 12, mA, 10, 'left');
        label('CREEM CHECKOUT · TEST MODE', W * 0.96, L.market - 12, mA * (L.small ? 0 : 1), 10, 'right');
      }
      // market twin panel
      var tw = seg(p, 0.3, 0.36) * (1 - seg(p, 0.92, 0.98));
      if (tw > 0 && !L.small) {
        var bw = Math.min(260, W * 0.2), bh = bw * 0.55, bx = W - bw - W * 0.04, by = L.bottom - bh;
        ctx.strokeStyle = rgba(INK, 0.35 * tw); ctx.lineWidth = 1; ctx.strokeRect(bx, by, bw, bh);
        var aliveN = 0;
        for (i = 0; i < twin.length; i++) {
          var c = twin[i], dead = p > c.cut, keep = c.cut > 1;
          if (!dead) aliveN++;
          var fa = dead ? Math.max(0, 1 - (p - c.cut) * 30) * 0.12 : (keep && p > 0.7 ? 0.9 : 0.16);
          if (fa <= 0.01) continue;
          ctx.strokeStyle = keep && p > 0.7 ? rgba(INK, fa * tw) : rgba(INK, fa * tw);
          ctx.lineWidth = keep && p > 0.7 ? 1.4 : 0.8;
          ctx.beginPath();
          for (var s = 0; s <= 16; s++) {
            var xx = s / 16, yy = c.a * Math.exp(-c.b * xx);
            var px = bx + 6 + xx * (bw - 12), py = by + bh - 6 - yy * (bh - 12);
            if (s === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
          }
          ctx.stroke();
        }
        label('MARKET TWIN · ' + aliveN + ' / 200 MARKETS', bx, by - 12, tw * 0.9, 10, 'left');
      }
      // imagine: divide 1 -> 2 -> 4 -> 8 -> N
      var lv = [seg(p, 0.03, 0.08), seg(p, 0.08, 0.13), seg(p, 0.13, 0.18), seg(p, 0.18, 0.23)];
      var level = 0; for (k = 0; k < 4; k++) if (lv[k] >= 1) level = k + 1;
      var e = level < 4 ? ease(lv[level]) : 1;
      var radii = [r * 3.4, r * 2.5, r * 1.9, r * 1.4, r];
      var floatE = ease(seg(p, 0.25, 0.33));
      var dissolveE = seg(p, 0.5, 0.66);
      var benchE = seg(p, 0.27, 0.4);
      var loseE = seg(p, 0.55, 0.68);
      var winE = ease(seg(p, 0.5, 0.58));
      var moveE = ease(seg(p, 0.74, 0.81));
      var splitE = [ease(seg(p, 0.81, 0.87)), ease(seg(p, 0.87, 0.93))];
      var sales = [];
      for (k = 0; k < F; k++) sales.push(0);
      // buyer dots
      if (p > 0.32 && p < 0.78) {
        for (i = 0; i < buyers.length; i++) {
          var b = buyers[i], q = (p - b.s) / 0.06;
          if (q < 0) continue;
          var tgt = L.fx[b.k];
          if (q >= 1) {
            if (b.buy) { sales[b.k]++; if (q < 1.6) { ctx.strokeStyle = rgba(LIME, 1 - (q - 1) / 0.6); ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(tgt.x, tgt.y, r * 1.5 + (q - 1) * 30, 0, Math.PI * 2); ctx.stroke(); } }
            else if (q < 2) { var bq = q - 1; ctx.fillStyle = rgba(INK, 0.4 * (1 - bq)); ctx.beginPath(); ctx.arc(tgt.x + (b.x0 - 0.5) * 120 * bq, L.market - 30 - bq * 60, 2.2, 0, Math.PI * 2); ctx.fill(); }
            continue;
          }
          var x0 = W * (0.05 + b.x0 * 0.9), y0 = L.top - 30;
          var qe = ease(q), bx2 = lerp(x0, tgt.x, qe), by2 = lerp(y0, tgt.y - r * 1.4, qe) - Math.sin(q * Math.PI) * 20;
          ctx.fillStyle = b.buy ? rgba(INK, 0.9) : rgba(INK, 0.45);
          ctx.beginPath(); ctx.arc(bx2, by2, b.buy ? 2.8 : 2.2, 0, Math.PI * 2); ctx.fill();
        }
      }
      // cells
      for (i = 0; i < N; i++) {
        var from = groupPos(Math.max(0, level), i), to = groupPos(Math.min(4, level + 1), i);
        var x = level < 4 ? lerp(from.x, to.x, e) : L.pos[i].x, y = level < 4 ? lerp(from.y, to.y, e) : L.pos[i].y;
        var rr = level < 4 ? lerp(radii[level], radii[level + 1], e) : r;
        if (p < 0.03) { x = W / 2; y = L.mid; rr = radii[0]; }
        // division bridge
        if (level < 4 && e > 0 && e < 0.9 && i % Math.max(1, N / Math.pow(2, level + 1)) === 0) {
          ctx.strokeStyle = rgba(INK, 0.18 * (1 - e)); ctx.lineWidth = rr * 0.8 * (1 - e); ctx.lineCap = 'round';
          ctx.beginPath(); ctx.moveTo(from.x, from.y); ctx.lineTo(x, y); ctx.stroke();
        }
        var fk = fin.indexOf(i), isWin = winners.indexOf(i) >= 0;
        var st = { seed: i * 1.7, alpha: 1, fill: 0 };
        if (fk >= 0) {
          var fp = L.fx[fk];
          x = lerp(x, fp.x, floatE); y = lerp(y, fp.y, floatE); rr = lerp(rr, r * 1.35, floatE);
          if (isWin) {
            st.fill = Math.min(1, winE + Math.min(1, sales[fk] / 6) * 0.5); st.glow = winE; st.lw = 1.6;
            if (moveE > 0) { var wi = winners.indexOf(i), mx = W / 2 + (wi === 0 ? -1 : 1) * Math.min(W * 0.2, 260); x = lerp(x, mx, moveE); y = lerp(y, L.mid - r, moveE); }
          } else {
            st.alpha = 1 - loseE; st.dash = loseE > 0; rr *= 1 + loseE * 0.5;
            if (loseE > 0 && loseE < 1) for (var f = 0; f < 6; f++) { var fa2 = f / 6 * Math.PI * 2 + i; ctx.fillStyle = rgba(INK, 0.5 * (1 - loseE)); ctx.beginPath(); ctx.arc(x + Math.cos(fa2) * rr * (1 + loseE), y + Math.sin(fa2) * rr * (1 + loseE), 1.6, 0, Math.PI * 2); ctx.fill(); }
          }
          if (p > 0.33 && p < 0.74) label('SALES ' + (sales[fk] < 10 ? '0' : '') + sales[fk], x, y - rr - 14, (1 - (isWin ? 0 : loseE)) * seg(p, 0.33, 0.36), 10);
        } else {
          st.alpha = 1 - benchE * 0.7 - dissolveE * 0.3; st.dash = dissolveE > 0;
          y += benchE * 10; rr *= 1 - dissolveE * 0.4;
        }
        var labA = seg(p, 0.2, 0.24) * (fk >= 0 && isWin ? 1 - seg(p, 0.79, 0.81) : 1);
        if (!(isWin && splitE[0] > 0)) {
          cell(x, y, rr, st);
          if (labA > 0 && st.alpha > 0.05) {
            var v = V[i];
            label('EUR ' + v.price, x, y + rr + 12, labA * st.alpha * 0.9, L.small ? 9 : 10);
            if (!L.small) label(v.buyer + ' · ' + v.format, x, y + rr + 25, labA * st.alpha * 0.5, 9);
          }
        }
        if (isWin && splitE[0] > 0) {
          // winner divides into 4 for the next round
          var base = V[i].price, kids = [base, Math.max(5, base - 4), base + 5, base];
          for (var c2 = 0; c2 < 4; c2++) {
            var ang = -Math.PI / 2 + (c2 - 1.5) * 0.9, d1 = splitE[0] * rr * 1.2, d2 = splitE[1] * rr * 3.2;
            var half = c2 < 2 ? -1 : 1;
            var kx = x + half * d1 + Math.cos(ang) * d2 * 0.9, ky = y + Math.sin(ang) * d2 * 0.25 + splitE[1] * rr * 1.6;
            var kr = lerp(rr, rr * 0.72, splitE[0]) * lerp(1, 0.8, splitE[1]);
            cell(kx, ky, kr, { seed: i + c2 * 3, fill: 0.55 + 0.45 * (1 - splitE[1]), glow: 0.5 });
            label('EUR ' + kids[c2], kx, ky + kr + 12, splitE[1] * 0.85, 10);
          }
          if (splitE[0] < 0.5) { ctx.strokeStyle = rgba(LIME, 1 - splitE[0] * 2); ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(x, y, rr * (1 + splitE[0]), 0, Math.PI * 2); ctx.stroke(); }
        }
      }
      if (p < 0.05) label('ONE IDEA', W / 2, L.mid + radii[0] + 18, 1 - seg(p, 0.03, 0.05), 11);
      if (p > 0.93) {
        var ra = seg(p, 0.93, 0.98);
        ctx.strokeStyle = rgba(INK, 0.4 * ra); ctx.setLineDash([2, 6]); ctx.lineWidth = 1;
        ctx.beginPath(); ctx.moveTo(W * 0.1, L.top + 20); ctx.lineTo(W * 0.9, L.top + 20); ctx.stroke(); ctx.setLineDash([]);
        label('NEXT ROUND → MARKET', W / 2, L.top + 6, ra, 10);
      }
    }

    function phase(p) { return p < 0.25 ? 0 : p < 0.5 ? 1 : p < 0.75 ? 2 : 3; }
    function hud(p) {
      var lv = p < 0.08 ? 1 : p < 0.13 ? 2 : p < 0.18 ? 4 : p < 0.23 ? 8 : N;
      if (p < 0.25) return { round: 'ROUND 01', count: 'VERSIONS ' + (lv < 10 ? '0' : '') + lv };
      if (p < 0.5) return { round: 'ROUND 01', count: 'ON SALE ' + (F < 10 ? '0' : '') + F };
      if (p < 0.75) return { round: 'ROUND 01', count: 'SURVIVORS 02' };
      return { round: p > 0.82 ? 'ROUND 02' : 'ROUND 01', count: p > 0.82 ? 'VERSIONS 08' : 'SURVIVORS 02' };
    }

    function frame(now) {
      raf = 0; if (!alive) return;
      var dt = Math.min(0.05, (now - (last || now)) / 1000); last = now; t += dt;
      draw(); raf = requestAnimationFrame(frame);
    }
    var ro = 'ResizeObserver' in window ? new ResizeObserver(resize) : null;
    if (ro) ro.observe(canvas); else window.addEventListener('resize', resize);
    resize();
    if (!reduce) raf = requestAnimationFrame(frame);
    return {
      set: function (p) { progress = clamp(p, 0, 1); if (reduce) draw(); },
      phase: phase, hud: hud,
      destroy: function () { alive = false; if (raf) cancelAnimationFrame(raf); if (ro) ro.disconnect(); window.removeEventListener('resize', resize); }
    };
  }
  window.createEvolution = createEvolution;
})();

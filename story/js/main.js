/* Page wiring: word reveals, scroll-driven type, evolution scroll, count-ups, reveals, cursor, progress. */
(function () {
  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }

  // split words, keeping <em> wrappers
  function split(el, cls) {
    var out = [];
    (function walk(node) {
      Array.prototype.slice.call(node.childNodes).forEach(function (n) {
        if (n.nodeType === 3) {
          var frag = document.createDocumentFragment();
          n.textContent.split(/(\s+)/).forEach(function (part) {
            if (!part) return;
            if (/^\s+$/.test(part)) { frag.appendChild(document.createTextNode(' ')); return; }
            var w = document.createElement('span'); w.className = 'w';
            if (cls) { var inner = document.createElement('span'); inner.textContent = part; w.appendChild(inner); }
            else w.textContent = part;
            frag.appendChild(w); out.push(w);
          });
          node.replaceChild(frag, n);
        } else if (n.nodeType === 1) walk(n);
      });
    })(el);
    return out;
  }


  document.body.classList.add('loaded');
  // card art
  var NS = 'http://www.w3.org/2000/svg';
  var ART = {
    scan: function () {
      var h = '<rect class="beam" x="0" y="0" width="320" height="2"/>';
      for (var i = 0; i < 9; i++) {
        var y = 20 + i * 18, w = 120 + ((i * 53) % 150);
        h += '<rect class="line" x="20" y="' + y + '" width="' + w + '" height="6" rx="3"/>';
        if (i % 3 === 1) h += '<rect class="hit" style="--dl:' + (i * 0.35) + 's" x="' + (24 + w * 0.4) + '" y="' + (y - 2) + '" width="' + (w * 0.35) + '" height="10" rx="5"/>';
      }
      return h;
    },
    split: function () {
      var h = '';
      for (var i = 0; i < 24; i++) {
        var c = i % 8, r = Math.floor(i / 8), x = 34 + c * 36, y = 52 + r * 40;
        h += '<circle class="dot' + (i === 5 || i === 18 ? ' hl' : '') + '" style="--tx:' + (160 - x) + 'px;--ty:' + (95 - y) + 'px;--dl:' + (i * 0.02) + 's" cx="' + x + '" cy="' + y + '" r="9"/>';
      }
      return h + '<circle class="seed" cx="160" cy="95" r="26"/>';
    },
    sell: function () {
      var h = '<line class="shelf" x1="10" y1="120" x2="310" y2="120"/>';
      for (var k = 0; k < 5; k++) {
        var x = 40 + k * 60;
        h += '<circle class="cell' + (k === 1 || k === 3 ? ' win' : '') + '" cx="' + x + '" cy="140" r="16"/><text class="tag" x="' + x + '" y="176" text-anchor="middle">EUR ' + [9, 19, 12, 29, 7][k] + '</text>';
      }
      for (var b = 0; b < 10; b++) {
        var bx = 40 + [1, 3, 1, 3, 0, 1, 3, 2, 1, 4][b] * 60 + ((b * 7) % 9) - 4;
        h += '<circle class="buyer" style="--dl:' + (b * 0.28) + 's;--dy:' + (98 + (b % 3) * 4) + 'px" cx="' + bx + '" cy="20" r="3"/>';
      }
      return h;
    },
    twin: function () {
      var h = '';
      for (var i = 0; i < 40; i++) {
        var a = 30 + ((i * 37) % 120), b = 0.6 + ((i * 13) % 30) / 10, d = 'M10 ' + (180 - a);
        for (var s = 1; s <= 12; s++) { var x = s / 12; d += ' L' + (10 + x * 300).toFixed(1) + ' ' + (180 - a * Math.exp(-b * x)).toFixed(1); }
        h += '<path class="' + (i % 9 === 4 ? 'keep' : 'drop') + '" style="--dl:' + ((i % 10) * 0.15) + 's" d="' + d + '"/>';
      }
      return h;
    }
  };
  $$('[data-art]').forEach(function (el) {
    var kind = el.getAttribute('data-art');
    if (!ART[kind]) return;
    el.innerHTML = '<svg class="art-' + kind + '" viewBox="0 0 320 190" preserveAspectRatio="xMidYMid meet" xmlns="' + NS + '">' + ART[kind]() + '</svg>';
  });

  // 1. hero
  var head = $('#headline');
  if (head) {
    split(head, true).forEach(function (w, i) { w.firstChild.style.setProperty('--d', (0.25 + i * 0.11) + 's'); });
    requestAnimationFrame(function () { requestAnimationFrame(function () { head.classList.add('in'); }); });
  }
  var stats = $('#soupStats');
  if (window.createSoup && $('#soup')) {
    window.createSoup($('#soup'), { onStats: function (n, d) { if (stats) stats.textContent = 'CELLS ' + String(n).padStart(3, '0') + ' · DIVISIONS ' + String(d).padStart(4, '0'); } });
  }
  if (window.createSoup && $('#soupDark')) window.createSoup($('#soupDark'), { dark: true, count: 120, mobileCount: 60, limeRatio: 0.3, repel: 140 });

  // 2. problem: words light up with scroll
  var problem = $('#problem');
  var pWords = $$('[data-words]', problem || document).map(function (el) { return split(el, false); });
  var allWords = [].concat.apply([], pWords);

  // 3. evolution
  var evoSec = $('#evolution'), evo = null, steps = $$('#evoSteps li'), bar = $('#evoBar'), rnd = $('#evoRound'), cnt = $('#evoCount');
  if (window.createEvolution && $('#evoCanvas')) evo = window.createEvolution($('#evoCanvas'), {});
  var lastPhase = -1;

  function sectionProgress(el) {
    var r = el.getBoundingClientRect(), span = r.height - window.innerHeight;
    return span <= 0 ? 0 : clamp(-r.top / span, 0, 1);
  }
  var prog = $('.progress');
  function onScroll() {
    var doc = document.documentElement;
    if (prog) prog.style.setProperty('--p', (doc.scrollTop / Math.max(1, doc.scrollHeight - innerHeight)).toFixed(4));
    if (problem) {
      var pp = sectionProgress(problem), lit = Math.round(clamp(pp / 0.8, 0, 1) * allWords.length);
      if (reduce) lit = allWords.length;
      for (var i = 0; i < allWords.length; i++) allWords[i].classList.toggle('on', i < lit);
    }
    if (evo && evoSec) {
      var p = sectionProgress(evoSec);
      evo.set(p);
      var ph = evo.phase(p);
      if (ph !== lastPhase) {
        lastPhase = ph;
        steps.forEach(function (li, i) { li.classList.toggle('on', i === ph); li.classList.toggle('done', i < ph); });
      }
      var h = evo.hud(p);
      if (rnd) rnd.textContent = h.round; if (cnt) cnt.textContent = h.count;
      if (bar) bar.style.transform = 'scaleX(' + p.toFixed(4) + ')';
    }
  }
  var ticking = false;
  window.addEventListener('scroll', function () { if (!ticking) { ticking = true; requestAnimationFrame(function () { ticking = false; onScroll(); }); } }, { passive: true });
  window.addEventListener('resize', onScroll);
  onScroll();

  // count-ups
  function countUp(el) {
    var to = +el.getAttribute('data-count'), dur = 1800, t0 = 0;
    function fmt(v) { return Math.round(v).toLocaleString('en-US'); }
    if (reduce) { el.textContent = fmt(to); return; }
    function tick(now) { if (!t0) t0 = now; var k = clamp((now - t0) / dur, 0, 1), e = 1 - Math.pow(1 - k, 4); el.textContent = fmt(to * e); if (k < 1) requestAnimationFrame(tick); }
    el.textContent = '0'; requestAnimationFrame(tick);
  }

  // reveals
  var revealEls = $$('[data-reveal], .card, .stat');
  if ('IntersectionObserver' in window && !reduce) {
    $$('[data-count]').forEach(function (el) { el.textContent = '0'; });
    var io = new IntersectionObserver(function (es) {
      es.forEach(function (e) {
        if (!e.isIntersecting) return;
        e.target.classList.add('in'); io.unobserve(e.target);
        $$('[data-count]', e.target).forEach(countUp);
      });
    }, { threshold: 0.2 });
    revealEls.forEach(function (el) { io.observe(el); });
  } else revealEls.forEach(function (el) { el.classList.add('in'); });

  // card tilt
  if (!reduce) $$('[data-tilt]').forEach(function (c) {
    c.addEventListener('pointermove', function (e) {
      var r = c.getBoundingClientRect(), x = (e.clientX - r.left) / r.width - 0.5, y = (e.clientY - r.top) / r.height - 0.5;
      c.style.transform = 'perspective(900px) rotateX(' + (-y * 6).toFixed(2) + 'deg) rotateY(' + (x * 8).toFixed(2) + 'deg) translateY(-6px)';
    });
    c.addEventListener('pointerleave', function () { c.style.transform = ''; });
  });

  // cursor
  var cur = $('.cursor');
  if (cur && !reduce && window.matchMedia('(pointer:fine)').matches) {
    var dot = $('.cursor-dot'), ring = $('.cursor-ring'), mx = -100, my = -100, rx = -100, ry = -100;
    window.addEventListener('pointermove', function (e) {
      mx = e.clientX; my = e.clientY;
      var el = e.target.closest ? e.target : null;
      cur.classList.toggle('hot', !!(el && el.closest('a,[data-tilt]')));
      cur.classList.toggle('dark', !!(el && el.closest('.ambition')));
    }, { passive: true });
    (function loop() {
      rx += (mx - rx) * 0.18; ry += (my - ry) * 0.18;
      dot.style.transform = 'translate(' + mx + 'px,' + my + 'px) translate(-50%,-50%)';
      ring.style.transform = 'translate(' + rx + 'px,' + ry + 'px) translate(-50%,-50%)';
      requestAnimationFrame(loop);
    })();
  }
})();

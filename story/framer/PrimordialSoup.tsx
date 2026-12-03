// @ts-nocheck
// PrimordialSoup: hundreds of soft cells that drift, divide and dissolve, pushed away by the pointer.
import * as React from "react"
import { useEffect, useRef } from "react"
import { addPropertyControls, ControlType, RenderTarget } from "framer"

  function hexToRgb(h) {
    h = h.replace('#', '');
    if (h.length === 3) h = h.split('').map(function (c) { return c + c; }).join('');
    var n = parseInt(h, 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }
  function rgba(c, a) { return 'rgba(' + c[0] + ',' + c[1] + ',' + c[2] + ',' + a.toFixed(3) + ')'; }

  function createSoup(canvas, opts) {
    var o = Object.assign({
      count: 240, mobileCount: 110, ink: '#0E0E0C', lime: '#C6FF3D', dark: false,
      limeRatio: 0.12, minR: 5, maxR: 30, repel: 170, speed: 1, onStats: null
    }, opts || {});
    var ctx = canvas.getContext('2d');
    var INK = hexToRgb(o.ink), LIME = hexToRgb(o.lime);
    var reduce = o.reduce != null ? o.reduce : window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    var W = 0, H = 0, dpr = 1, cells = [], bits = [], divisions = 0, t = 0, last = 0, raf = 0;
    var visible = true, target = o.count;
    var mouse = { x: -1e4, y: -1e4, vx: 0, vy: 0, on: false };

    var glow = document.createElement('canvas');
    (function makeGlow() {
      var s = 128; glow.width = glow.height = s;
      var g = glow.getContext('2d');
      var grd = g.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
      grd.addColorStop(0, rgba(LIME, o.dark ? 0.55 : 0.75));
      grd.addColorStop(1, rgba(LIME, 0));
      g.fillStyle = grd; g.fillRect(0, 0, s, s);
    })();

    function rand(a, b) { return a + Math.random() * (b - a); }

    function makeCell(x, y, r, lime) {
      return {
        x: x, y: y, vx: rand(-0.2, 0.2), vy: rand(-0.2, 0.2),
        r: r, gr: r, maxR: rand(o.maxR * 0.55, o.maxR),
        lime: lime, alpha: 0, life: 0, dying: 0, seed: Math.random() * 1000,
        nx: rand(-0.35, 0.35), ny: rand(-0.35, 0.35), link: null, linkT: 0
      };
    }

    function spawn(fadeIn) {
      var c = makeCell(rand(0, W), rand(0, H), rand(o.minR, o.maxR * 0.8), Math.random() < o.limeRatio);
      if (!fadeIn) { c.alpha = 1; c.life = rand(0, 60); }
      cells.push(c);
    }

    function resize() {
      var rect = canvas.getBoundingClientRect();
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      W = Math.max(1, rect.width); H = Math.max(1, rect.height);
      canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      var small = W < 760;
      var area = (W * H) / (1440 * 900);
      target = Math.round((small ? o.mobileCount : o.count) * Math.min(1.25, Math.max(0.55, area)));
      while (cells.length < target) spawn(false);
      if (reduce) draw();
    }

    function divide(c) {
      var a = Math.random() * Math.PI * 2, nr = c.r / Math.SQRT2;
      var dx = Math.cos(a), dy = Math.sin(a);
      var b = makeCell(c.x + dx * nr * 0.5, c.y + dy * nr * 0.5, nr, c.lime || Math.random() < 0.05);
      b.alpha = 1; b.vx = c.vx + dx * 0.9; b.vy = c.vy + dy * 0.9;
      c.x -= dx * nr * 0.5; c.y -= dy * nr * 0.5; c.vx -= dx * 0.9; c.vy -= dy * 0.9;
      c.r = c.gr = nr; c.maxR = rand(o.maxR * 0.55, o.maxR); c.life = 0;
      c.link = b; c.linkT = 1; b.link = null;
      cells.push(b); divisions++;
    }

    function dissolve(c) {
      if (c.dying) return;
      c.dying = 0.0001;
      var n = 5 + Math.floor(c.r / 4);
      for (var i = 0; i < n; i++) {
        var a = Math.random() * Math.PI * 2, s = rand(0.2, 0.9);
        bits.push({ x: c.x + Math.cos(a) * c.r * 0.6, y: c.y + Math.sin(a) * c.r * 0.6, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: 1, lime: c.lime, r: rand(0.8, 2.2) });
      }
    }

    function step(dt) {
      t += dt;
      var k = dt * 60 * o.speed;
      var alive = 0;
      for (var i = 0; i < cells.length; i++) if (!cells[i].dying) alive++;
      if (alive < target && Math.random() < 0.15 * k) spawn(true);
      if (alive > target * 1.08) {
        var oldest = null;
        for (i = 0; i < cells.length; i++) { var cc = cells[i]; if (!cc.dying && (!oldest || cc.life > oldest.life)) oldest = cc; }
        if (oldest) dissolve(oldest);
      }
      var R = o.repel;
      for (i = 0; i < cells.length; i++) {
        var c = cells[i];
        c.life += dt;
        if (c.alpha < 1 && !c.dying) c.alpha = Math.min(1, c.alpha + dt * 0.8);
        // flow field + brownian
        var ang = Math.sin(c.x * 0.0021 + t * 0.07) * 2.1 + Math.cos(c.y * 0.0018 - t * 0.05) * 2.1;
        c.vx += (Math.cos(ang) * 0.012 + (Math.random() - 0.5) * 0.02) * k;
        c.vy += (Math.sin(ang) * 0.012 + (Math.random() - 0.5) * 0.02) * k;
        // pointer
        if (mouse.on) {
          var mx = c.x - mouse.x, my = c.y - mouse.y, d2 = mx * mx + my * my;
          if (d2 < R * R && d2 > 0.01) {
            var d = Math.sqrt(d2), f = Math.pow(1 - d / R, 2) * 1.4;
            c.vx += (mx / d) * f * k + mouse.vx * 0.02 * f;
            c.vy += (my / d) * f * k + mouse.vy * 0.02 * f;
          }
        }
        // gentle separation
        for (var j = i + 1; j < cells.length; j++) {
          var e = cells[j];
          var sx = e.x - c.x, sy = e.y - c.y, min = (c.r + e.r) * 0.92;
          if (sx > min || sx < -min || sy > min || sy < -min) continue;
          var sd2 = sx * sx + sy * sy;
          if (sd2 < min * min && sd2 > 0.001) {
            var sd = Math.sqrt(sd2), push = (min - sd) / min * 0.06 * k;
            sx /= sd; sy /= sd;
            c.vx -= sx * push; c.vy -= sy * push; e.vx += sx * push; e.vy += sy * push;
          }
        }
        var damp = Math.pow(0.955, k);
        c.vx *= damp; c.vy *= damp;
        var vmax = 6; if (c.vx > vmax) c.vx = vmax; if (c.vx < -vmax) c.vx = -vmax; if (c.vy > vmax) c.vy = vmax; if (c.vy < -vmax) c.vy = -vmax;
        c.x += c.vx * k; c.y += c.vy * k;
        var m = c.r + 10;
        if (c.x < -m) c.x = W + m; else if (c.x > W + m) c.x = -m;
        if (c.y < -m) c.y = H + m; else if (c.y > H + m) c.y = -m;
        // grow, divide, die
        if (!c.dying) {
          c.r += (c.maxR - c.r) * 0.0016 * k;
          if (c.r > c.maxR * 0.93 && Math.random() < 0.004 * k) divide(c);
          else if (c.life > 14 && Math.random() < 0.0009 * k) dissolve(c);
        } else {
          c.dying += dt * 0.7;
          c.alpha = Math.max(0, 1 - c.dying);
        }
        if (c.linkT > 0) c.linkT = Math.max(0, c.linkT - dt * 1.6);
      }
      cells = cells.filter(function (c) { return !(c.dying && c.alpha <= 0); });
      for (i = 0; i < bits.length; i++) {
        var b = bits[i]; b.x += b.vx * k; b.y += b.vy * k; b.vx *= 0.97; b.vy *= 0.97; b.life -= dt * 0.6;
      }
      bits = bits.filter(function (b) { return b.life > 0; });
      mouse.vx *= 0.85; mouse.vy *= 0.85;
    }

    function membrane(c, r) {
      var n = 14, s = c.seed, tt = reduce ? 0 : t;
      ctx.beginPath();
      for (var i = 0; i <= n; i++) {
        var a = (i / n) * Math.PI * 2;
        var w = 1 + 0.06 * Math.sin(a * 3 + tt * 1.3 + s) + 0.04 * Math.sin(a * 5 - tt * 0.9 + s * 2);
        var x = c.x + Math.cos(a) * r * w, y = c.y + Math.sin(a) * r * w;
        if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      }
      ctx.closePath();
    }

    function draw() {
      ctx.clearRect(0, 0, W, H);
      var i, c;
      // glows first
      ctx.globalCompositeOperation = o.dark ? 'lighter' : 'source-over';
      for (i = 0; i < cells.length; i++) {
        c = cells[i];
        if (!c.lime) continue;
        var gs = c.r * 4.2;
        ctx.globalAlpha = c.alpha * (o.dark ? 0.55 : 0.6);
        ctx.drawImage(glow, c.x - gs / 2, c.y - gs / 2, gs, gs);
      }
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = 'source-over';
      // division bridges
      ctx.lineCap = 'round';
      for (i = 0; i < cells.length; i++) {
        c = cells[i];
        if (c.linkT > 0 && c.link) {
          ctx.strokeStyle = c.lime ? rgba(LIME, 0.9 * c.linkT) : (o.dark ? rgba(LIME, 0.35 * c.linkT) : rgba(INK, 0.22 * c.linkT));
          ctx.lineWidth = c.r * 1.1 * c.linkT;
          ctx.beginPath(); ctx.moveTo(c.x, c.y); ctx.lineTo(c.link.x, c.link.y); ctx.stroke();
        }
      }
      for (i = 0; i < cells.length; i++) {
        c = cells[i];
        var a = c.alpha, r = c.r * (c.dying ? 1 + c.dying * 0.6 : 1);
        if (a <= 0.01) continue;
        if (r > 9) membrane(c, r); else { ctx.beginPath(); ctx.arc(c.x, c.y, r, 0, Math.PI * 2); }
        if (o.dark) {
          ctx.fillStyle = c.lime ? rgba(LIME, 0.85 * a) : rgba(LIME, 0.04 * a);
          ctx.strokeStyle = c.lime ? rgba(LIME, a) : 'rgba(243,241,234,' + (0.32 * a).toFixed(3) + ')';
        } else {
          ctx.fillStyle = c.lime ? rgba(LIME, 0.92 * a) : rgba(INK, 0.045 * a);
          ctx.strokeStyle = rgba(INK, (c.lime ? 0.85 : 0.5) * a);
        }
        ctx.lineWidth = c.dying ? 0.8 : 1;
        if (c.dying) ctx.setLineDash([2, 3]);
        ctx.fill(); ctx.stroke();
        if (c.dying) ctx.setLineDash([]);
        // nucleus
        if (r > 6) {
          var nr = Math.max(1.4, r * 0.2);
          ctx.beginPath();
          ctx.arc(c.x + c.nx * r, c.y + c.ny * r, nr, 0, Math.PI * 2);
          ctx.fillStyle = o.dark ? (c.lime ? rgba(INK, 0.9 * a) : 'rgba(243,241,234,' + (0.5 * a).toFixed(3) + ')') : rgba(INK, (c.lime ? 0.9 : 0.55) * a);
          ctx.fill();
        }
      }
      for (i = 0; i < bits.length; i++) {
        var b = bits[i];
        ctx.beginPath(); ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2);
        ctx.fillStyle = b.lime || o.dark ? rgba(LIME, 0.8 * b.life) : rgba(INK, 0.45 * b.life);
        ctx.fill();
      }
    }

    var statT = 0;
    function frame(now) {
      raf = 0;
      if (!visible || document.hidden) return;
      var dt = Math.min(0.05, (now - (last || now)) / 1000); last = now;
      step(dt); draw();
      statT += dt;
      if (o.onStats && statT > 0.25) { statT = 0; o.onStats(cells.length, divisions); }
      raf = requestAnimationFrame(frame);
    }
    function start() { if (reduce || raf) return; last = 0; raf = requestAnimationFrame(frame); }

    function pointer(e) {
      var rect = canvas.getBoundingClientRect();
      var x = e.clientX - rect.left, y = e.clientY - rect.top;
      if (mouse.on) { mouse.vx = x - mouse.x; mouse.vy = y - mouse.y; }
      mouse.x = x; mouse.y = y; mouse.on = x >= 0 && y >= 0 && x <= W && y <= H;
    }
    function leave() { mouse.on = false; }
    window.addEventListener('pointermove', pointer, { passive: true });
    window.addEventListener('pointerdown', pointer, { passive: true });
    document.addEventListener('pointerleave', leave);
    document.addEventListener('visibilitychange', start);
    var ro = null, io = null;
    if ('ResizeObserver' in window) { ro = new ResizeObserver(resize); ro.observe(canvas); } else window.addEventListener('resize', resize);
    if ('IntersectionObserver' in window) {
      io = new IntersectionObserver(function (es) { visible = es[0].isIntersecting; if (visible) start(); }, { rootMargin: '100px' });
      io.observe(canvas);
    }
    resize();
    if (reduce) { for (var s = 0; s < 40; s++) step(1 / 30); draw(); if (o.onStats) o.onStats(cells.length, divisions); }
    start();
    return {
      destroy: function () {
        visible = false; if (raf) cancelAnimationFrame(raf); raf = 0;
        window.removeEventListener('pointermove', pointer); window.removeEventListener('pointerdown', pointer);
        document.removeEventListener('pointerleave', leave); document.removeEventListener('visibilitychange', start);
        window.removeEventListener('resize', resize);
        if (ro) ro.disconnect(); if (io) io.disconnect();
      }
    };
  }
  
/**
 * @framerSupportedLayoutWidth any
 * @framerSupportedLayoutHeight any
 * @framerIntrinsicWidth 1200
 * @framerIntrinsicHeight 800
 */
export default function PrimordialSoup(props) {
    const ref = useRef(null)
    const { count, mobileCount, ink, lime, dark, limeRatio, minSize, maxSize, repel, speed, background } = props
    useEffect(() => {
        if (!ref.current) return
        const still = RenderTarget.current() === RenderTarget.canvas
        const soup = createSoup(ref.current, { count, mobileCount, ink, lime, dark, limeRatio, minR: minSize, maxR: maxSize, repel, speed, reduce: still ? true : null })
        return () => soup.destroy()
    }, [count, mobileCount, ink, lime, dark, limeRatio, minSize, maxSize, repel, speed])
    return (
        <div style={{ ...props.style, position: "relative", width: "100%", height: "100%", overflow: "hidden", background }}>
            <canvas ref={ref} aria-hidden="true" style={{ position: "absolute", inset: 0, width: "100%", height: "100%", display: "block", touchAction: "pan-y" }} />
        </div>
    )
}

PrimordialSoup.defaultProps = {
    count: 240, mobileCount: 110, ink: "#0E0E0C", lime: "#C6FF3D", background: "rgba(0,0,0,0)",
    dark: false, limeRatio: 0.12, minSize: 5, maxSize: 30, repel: 170, speed: 1,
}

addPropertyControls(PrimordialSoup, {
    count: { type: ControlType.Number, title: "Cells", min: 20, max: 600, step: 10 },
    mobileCount: { type: ControlType.Number, title: "Cells (mobile)", min: 10, max: 300, step: 10 },
    limeRatio: { type: ControlType.Number, title: "Lime share", min: 0, max: 1, step: 0.01 },
    minSize: { type: ControlType.Number, title: "Min size", min: 1, max: 40 },
    maxSize: { type: ControlType.Number, title: "Max size", min: 4, max: 80 },
    repel: { type: ControlType.Number, title: "Mouse push", min: 0, max: 400, step: 10 },
    speed: { type: ControlType.Number, title: "Speed", min: 0.1, max: 3, step: 0.1 },
    dark: { type: ControlType.Boolean, title: "Dark mode" },
    ink: { type: ControlType.Color, title: "Ink" },
    lime: { type: ControlType.Color, title: "Lime" },
    background: { type: ControlType.Color, title: "Background" },
})

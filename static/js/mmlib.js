// Small numerical and drawing helpers for the interactive figures (no dependencies).
(function () {
  "use strict";
  const MM = {};

  // ---------- random numbers (seeded, so every visitor sees the same figures) ----------
  MM.rng = function (seed) {
    let a = seed >>> 0;
    return function () {
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  };
  MM.randn = function (r) {
    let u = 0;
    while (u === 0) u = r();
    return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * r());
  };
  MM.shuffle = function (n, r) {
    const p = Array.from({ length: n }, (_, i) => i);
    for (let i = n - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [p[i], p[j]] = [p[j], p[i]]; }
    return p;
  };

  // ---------- exact assignment (Hungarian algorithm with potentials, O(n^3)) ----------
  // C: Float64Array, n*n, row-major. Returns Int32Array col[i] assigned to row i.
  MM.hungarian = function (C, n) {
    const INF = 1e300;
    const u = new Float64Array(n + 1), v = new Float64Array(n + 1), minv = new Float64Array(n + 1);
    const p = new Int32Array(n + 1), way = new Int32Array(n + 1), used = new Uint8Array(n + 1);
    for (let i = 1; i <= n; i++) {
      p[0] = i;
      let j0 = 0;
      minv.fill(INF);
      used.fill(0);
      do {
        used[j0] = 1;
        const i0 = p[j0], row = (i0 - 1) * n, ui0 = u[i0];
        let delta = INF, j1 = 0;
        for (let j = 1; j <= n; j++) {
          if (used[j]) continue;
          const cur = C[row + j - 1] - ui0 - v[j];
          if (cur < minv[j]) { minv[j] = cur; way[j] = j0; }
          if (minv[j] < delta) { delta = minv[j]; j1 = j; }
        }
        for (let j = 0; j <= n; j++) {
          if (used[j]) { u[p[j]] += delta; v[j] -= delta; } else minv[j] -= delta;
        }
        j0 = j1;
      } while (p[j0] !== 0);
      do { const j1 = way[j0]; p[j0] = p[j1]; j0 = j1; } while (j0);
    }
    const col = new Int32Array(n);
    for (let j = 1; j <= n; j++) col[p[j] - 1] = j - 1;
    return col;
  };
  // Squared-distance cost between point sets a (n x 2) and b (n x 2), flat Float64Arrays.
  MM.sqCost = function (a, b, n) {
    const C = new Float64Array(n * n);
    for (let i = 0; i < n; i++) {
      const ax = a[2 * i], ay = a[2 * i + 1];
      for (let j = 0; j < n; j++) { const dx = ax - b[2 * j], dy = ay - b[2 * j + 1]; C[i * n + j] = dx * dx + dy * dy; }
    }
    return C;
  };

  // ---------- dense linear algebra ----------
  // Inverse of a symmetric positive definite matrix (Cholesky), A: Float64Array p*p.
  MM.spdInverse = function (A, p) {
    const L = new Float64Array(p * p);
    for (let i = 0; i < p; i++) {
      for (let j = 0; j <= i; j++) {
        let s = A[i * p + j];
        for (let k = 0; k < j; k++) s -= L[i * p + k] * L[j * p + k];
        if (i === j) L[i * p + i] = Math.sqrt(Math.max(s, 1e-300));
        else L[i * p + j] = s / L[j * p + j];
      }
    }
    const Linv = new Float64Array(p * p);
    for (let i = 0; i < p; i++) {
      Linv[i * p + i] = 1 / L[i * p + i];
      for (let j = 0; j < i; j++) {
        let s = 0;
        for (let k = j; k < i; k++) s -= L[i * p + k] * Linv[k * p + j];
        Linv[i * p + j] = s / L[i * p + i];
      }
    }
    const Inv = new Float64Array(p * p); // Linv^T Linv
    for (let i = 0; i < p; i++) for (let j = 0; j <= i; j++) {
      let s = 0;
      for (let k = i; k < p; k++) s += Linv[k * p + i] * Linv[k * p + j];
      Inv[i * p + j] = s; Inv[j * p + i] = s;
    }
    return Inv;
  };

  // ---------- canvas ----------
  // World square [-L, L]^2 mapped to a square canvas, at the device pixel ratio.
  MM.view = function (canvas, L) {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = canvas.clientWidth || 360, h = canvas.clientHeight || w;
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    const ctx = canvas.getContext("2d");
    const s = canvas.width / (2 * L);
    return { ctx, dpr, W: canvas.width, H: canvas.height, s, L,
      X: (x) => (x + L) * s, Y: (y) => (L - y) * s * (canvas.height / canvas.width) };
  };
  MM.toWorld = function (canvas, ev, L) {
    const r = canvas.getBoundingClientRect();
    return [((ev.clientX - r.left) / r.width) * 2 * L - L, L - ((ev.clientY - r.top) / r.height) * 2 * L];
  };
  MM.arrow = function (ctx, x0, y0, x1, y1, head) {
    const dx = x1 - x0, dy = y1 - y0, len = Math.hypot(dx, dy);
    ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke();
    if (len < 1e-9) return;
    const a = Math.atan2(dy, dx), hh = Math.min(head, 0.6 * len);
    ctx.beginPath();
    ctx.moveTo(x1, y1); ctx.lineTo(x1 - hh * Math.cos(a - 0.45), y1 - hh * Math.sin(a - 0.45));
    ctx.lineTo(x1 - hh * Math.cos(a + 0.45), y1 - hh * Math.sin(a + 0.45)); ctx.closePath(); ctx.fill();
  };
  MM.diamond = function (ctx, x, y, r) {
    ctx.beginPath(); ctx.moveTo(x, y - r); ctx.lineTo(x + r, y); ctx.lineTo(x, y + r); ctx.lineTo(x - r, y); ctx.closePath();
  };

  // ---------- colours ----------
  MM.hex = (h) => { const s = h.replace("#", ""); return [0, 2, 4].map((i) => parseInt(s.slice(i, i + 2), 16)); };
  MM.rgba = (h, a) => { const c = MM.hex(h); return `rgba(${c[0]},${c[1]},${c[2]},${a})`; };
  // Cyclic palette through the paper's figure colours, for colouring by angle.
  const CYC = ["#003865", "#3454d1", "#4e87a0", "#00a09e", "#7fb069", "#eeb902", "#f18f01", "#ee4848", "#a23b72"].map(MM.hex);
  MM.cyclic = function (t) {
    const n = CYC.length, x = ((t % 1) + 1) % 1 * n, i = Math.floor(x), f = x - i;
    const a = CYC[i % n], b = CYC[(i + 1) % n];
    return `rgb(${Math.round(a[0] + (b[0] - a[0]) * f)},${Math.round(a[1] + (b[1] - a[1]) * f)},${Math.round(a[2] + (b[2] - a[2]) * f)})`;
  };
  MM.C = {
    ink: "#1d2733", navy: "#003865", teal: "#00a09e", tealdark: "#005151", steel: "#4e87a0", slate: "#333f48",
    gold: "#eeb902", orange: "#f18f01", red: "#ee4848", blue: "#3454d1", frame: "#a9b6c1", panel: "#f5f7f9",
    hair: "#cdd5db", muted: "#5d6b78",
  };
  MM.reducedMotion = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  window.MM = MM;
})();

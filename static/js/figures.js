// Interactive figures of the project page. Everything runs in the browser from seeded random draws,
// except the curves of the debiasing figure (static/data/debias_curves.js, tools/build_debias_curves.py).
(function () {
  "use strict";
  const MM = window.MM, C = MM.C;
  const $ = (id) => document.getElementById(id);
  const FONT = '"Computer Modern Sans", "Latin Modern Sans", "Helvetica Neue", Arial, sans-serif';

  function onVisible(el, fn) {
    if (!("IntersectionObserver" in window)) { fn(); return; }
    const io = new IntersectionObserver((es) => { if (es.some((e) => e.isIntersecting)) { io.disconnect(); fn(); } }, { threshold: 0.25 });
    io.observe(el);
  }
  function segGroup(el, onChange, multi) {
    const btns = Array.from(el.querySelectorAll("button"));
    btns.forEach((b) => b.addEventListener("click", () => {
      if (multi) b.setAttribute("aria-pressed", b.getAttribute("aria-pressed") === "true" ? "false" : "true");
      else btns.forEach((o) => o.setAttribute("aria-pressed", o === b ? "true" : "false"));
      onChange(b.dataset.v, b);
    }));
    return () => btns.filter((b) => b.getAttribute("aria-pressed") === "true").map((b) => b.dataset.v);
  }

  // ---------- small canvas line chart ----------
  function drawChart(canvas, spec) {
    const dpr = Math.min(window.devicePixelRatio || 1, 2), w = canvas.clientWidth || 360, h = canvas.clientHeight || 260;
    canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
    const ctx = canvas.getContext("2d"); ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const m = { l: 46, r: 12, t: 14, b: 38 }, pw = w - m.l - m.r, ph = h - m.t - m.b;
    const ty = (y) => (spec.logY ? Math.log10(y) : y);
    const y0 = ty(spec.ymin), y1 = ty(spec.ymax);
    const X = (x) => m.l + ((x - spec.xmin) / (spec.xmax - spec.xmin)) * pw;
    const Y = (y) => m.t + (1 - (ty(Math.max(y, spec.logY ? 1e-9 : -1e9)) - y0) / (y1 - y0)) * ph;
    ctx.clearRect(0, 0, w, h);
    ctx.font = `11px ${FONT}`; ctx.fillStyle = C.slate; ctx.strokeStyle = "#e7ecf0"; ctx.lineWidth = 1;
    (spec.yticks || []).forEach((t) => {
      const yy = Y(t); if (yy < m.t - 1 || yy > m.t + ph + 1) return;
      ctx.beginPath(); ctx.moveTo(m.l, yy); ctx.lineTo(m.l + pw, yy); ctx.stroke();
      ctx.textAlign = "right"; ctx.textBaseline = "middle"; ctx.fillText(spec.yfmt ? spec.yfmt(t) : String(t), m.l - 6, yy);
    });
    (spec.xticks || []).forEach((t) => {
      const xx = X(t); ctx.textAlign = "center"; ctx.textBaseline = "top"; ctx.fillText(spec.xfmt ? spec.xfmt(t) : String(t), xx, m.t + ph + 6);
    });
    ctx.strokeStyle = C.frame; ctx.beginPath(); ctx.moveTo(m.l, m.t); ctx.lineTo(m.l, m.t + ph); ctx.lineTo(m.l + pw, m.t + ph); ctx.stroke();
    if (spec.hline !== undefined) {
      ctx.strokeStyle = C.slate; ctx.setLineDash([3, 3]); ctx.beginPath(); ctx.moveTo(m.l, Y(spec.hline)); ctx.lineTo(m.l + pw, Y(spec.hline)); ctx.stroke(); ctx.setLineDash([]);
    }
    (spec.vlines || []).forEach((vl) => {
      ctx.strokeStyle = vl.color || C.frame; ctx.lineWidth = vl.width || 1; ctx.setLineDash(vl.dash || []);
      ctx.beginPath(); ctx.moveTo(X(vl.x), m.t); ctx.lineTo(X(vl.x), m.t + ph); ctx.stroke(); ctx.setLineDash([]);
    });
    ctx.save(); ctx.beginPath(); ctx.rect(m.l, m.t - 2, pw + 2, ph + 4); ctx.clip();
    spec.series.forEach((s) => {
      if (!s.pts.length) return;
      ctx.strokeStyle = s.color; ctx.lineWidth = s.width || 2; ctx.setLineDash(s.dash || []); ctx.globalAlpha = s.alpha || 1;
      ctx.beginPath(); s.pts.forEach((p, i) => (i ? ctx.lineTo(X(p[0]), Y(p[1])) : ctx.moveTo(X(p[0]), Y(p[1])))); ctx.stroke();
      ctx.setLineDash([]);
      if (s.dots) { ctx.fillStyle = s.color; s.pts.forEach((p) => { ctx.beginPath(); ctx.arc(X(p[0]), Y(p[1]), s.dots, 0, 2 * Math.PI); ctx.fill(); }); }
      ctx.globalAlpha = 1;
    });
    (spec.marks || []).forEach((mk) => {
      ctx.fillStyle = mk.color; ctx.strokeStyle = "#fff"; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.arc(X(mk.x), Y(mk.y), mk.r || 4.5, 0, 2 * Math.PI); ctx.fill(); ctx.stroke();
      if (mk.label) { ctx.fillStyle = mk.color; ctx.font = `bold 11px ${FONT}`; ctx.textAlign = mk.align || "left"; ctx.textBaseline = "bottom"; ctx.fillText(mk.label, X(mk.x) + (mk.dx || 6), Y(mk.y) - (mk.dy || 6)); }
    });
    ctx.restore();
    ctx.fillStyle = C.slate; ctx.font = `12px ${FONT}`; ctx.textAlign = "center"; ctx.textBaseline = "bottom";
    if (spec.xlabel) ctx.fillText(spec.xlabel, m.l + pw / 2, h - 2);
    if (spec.ylabel) { ctx.save(); ctx.translate(12, m.t + ph / 2); ctx.rotate(-Math.PI / 2); ctx.textBaseline = "middle"; ctx.fillText(spec.ylabel, 0, 0); ctx.restore(); }
  }

  // =====================================================================================
  // Figure: learnability of a coupling (entropic OT between mu_0 and mu_1, from independent to exact)
  // =====================================================================================
  function figLearn() {
    const cv = $("learn-canvas"); if (!cv) return;
    const L = 3.0, n = 200, r = MM.rng(11);
    const z = new Float64Array(2 * n), x = new Float64Array(2 * n);
    for (let i = 0; i < n; i++) {
      z[2 * i] = 0.8 * MM.randn(r); z[2 * i + 1] = 0.8 * MM.randn(r);
      const k = i % 8, a = (2 * Math.PI * k) / 8;
      x[2 * i] = 2 * Math.cos(a) + 0.13 * MM.randn(r); x[2 * i + 1] = 2 * Math.sin(a) + 0.13 * MM.randn(r);
    }
    const Cost = MM.sqCost(z, x, n);
    let varX = 0; { let mx = 0, my = 0; for (let j = 0; j < n; j++) { mx += x[2 * j] / n; my += x[2 * j + 1] / n; } for (let j = 0; j < n; j++) varX += ((x[2 * j] - mx) ** 2 + (x[2 * j + 1] - my) ** 2) / n; }
    const f = new Float64Array(n), g = new Float64Array(n), P = new Float64Array(n * n), m = new Float64Array(2 * n);
    let floor = 0, curEps = null;
    const ln = Math.log(1 / n);
    function sinkhorn(eps) {
      const iters = curEps === null ? 600 : 250;
      const t = new Float64Array(n);
      for (let it = 0; it < iters; it++) {
        for (let i = 0; i < n; i++) {
          let mx = -Infinity; const row = i * n;
          for (let j = 0; j < n; j++) { const v = (g[j] - Cost[row + j]) / eps; t[j] = v; if (v > mx) mx = v; }
          let s = 0; for (let j = 0; j < n; j++) s += Math.exp(t[j] - mx);
          f[i] = eps * ln - eps * (mx + Math.log(s));
        }
        let err = 0;
        for (let j = 0; j < n; j++) {
          let mx = -Infinity;
          for (let i = 0; i < n; i++) { const v = (f[i] - Cost[i * n + j]) / eps; t[i] = v; if (v > mx) mx = v; }
          let s = 0; for (let i = 0; i < n; i++) s += Math.exp(t[i] - mx);
          const gj = eps * ln - eps * (mx + Math.log(s));
          err = Math.max(err, Math.abs(gj - g[j])); g[j] = gj;
        }
        if (err < 1e-4 * eps && it > 5) break;
      }
      for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) P[i * n + j] = Math.exp((f[i] + g[j] - Cost[i * n + j]) / eps);
      curEps = eps;
    }
    function exact() {
      const col = MM.hungarian(Cost, n);
      P.fill(0); for (let i = 0; i < n; i++) P[i * n + col[i]] = 1 / n;
    }
    function moments() {
      floor = 0;
      for (let i = 0; i < n; i++) {
        let w = 0, mx = 0, my = 0; const row = i * n;
        for (let j = 0; j < n; j++) { const p = P[row + j]; w += p; mx += p * x[2 * j]; my += p * x[2 * j + 1]; }
        mx /= w; my /= w; m[2 * i] = mx; m[2 * i + 1] = my;
        let v = 0; for (let j = 0; j < n; j++) v += P[row + j] * ((x[2 * j] - mx) ** 2 + (x[2 * j + 1] - my) ** 2);
        floor += v; // sum_i sum_j P_ij |x_j - m_i|^2 = E Var(x | z)
      }
    }
    const nearest = (p) => { let b = 0, bd = Infinity; for (let i = 0; i < n; i++) { const d = (z[2 * i] - p[0]) ** 2 + (z[2 * i + 1] - p[1]) ** 2; if (d < bd) { bd = d; b = i; } } return b; };
    const PIN_COL = [C.orange, C.red, C.blue];
    let pins = [nearest([0.55, 0.25]), nearest([-0.15, -0.1]), nearest([-0.35, 0.75])];
    let hover = null;
    const slider = $("learn-eps"), lab = $("learn-eps-label"), out = $("learn-readout");
    const epsOf = (v) => (v >= 100 ? 0 : Math.pow(10, 2.3 - (3.9 * v) / 99));
    function compute() {
      const eps = epsOf(+slider.value);
      if (eps === 0) exact(); else sinkhorn(eps);
      moments();
      lab.textContent = "Entropic regularization " + (eps === 0 ? "ε = 0 (exact optimal transport)" : `ε = ${eps >= 10 ? eps.toFixed(0) : eps >= 1 ? eps.toFixed(1) : eps.toFixed(3)}`);
      const ratio = floor / varX;
      out.innerHTML = `Learnability floor E<sub>μ₀</sub>[Var<sub>π</sub>(x | z)] = <span class="big">${floor.toFixed(2)}</span> &nbsp;(${(100 * ratio).toFixed(0)}% of Var(μ₁), the value for the independent coupling)`;
    }
    let v;
    function draw() {
      v = MM.view(cv, L); const ctx = v.ctx, d = v.dpr;
      ctx.clearRect(0, 0, v.W, v.H);
      ctx.fillStyle = MM.rgba(C.frame, 0.75);
      for (let j = 0; j < n; j++) { ctx.beginPath(); ctx.arc(v.X(x[2 * j]), v.Y(x[2 * j + 1]), 2.2 * d, 0, 2 * Math.PI); ctx.fill(); }
      ctx.fillStyle = MM.rgba(C.teal, 0.28);
      for (let i = 0; i < n; i++) { ctx.beginPath(); ctx.arc(v.X(z[2 * i]), v.Y(z[2 * i + 1]), 2.2 * d, 0, 2 * Math.PI); ctx.fill(); }
      ctx.fillStyle = MM.rgba(C.navy, 0.8);
      for (let i = 0; i < n; i++) { ctx.beginPath(); ctx.arc(v.X(m[2 * i]), v.Y(m[2 * i + 1]), 1.9 * d, 0, 2 * Math.PI); ctx.fill(); }
      const shown = hover === null ? pins : pins.slice(0, 2).concat([hover]);
      shown.forEach((i, q) => {
        const col = PIN_COL[q % 3], row = i * n; let pm = 0;
        for (let j = 0; j < n; j++) pm = Math.max(pm, P[row + j]);
        for (let j = 0; j < n; j++) {
          const w = P[row + j] / pm; if (w < 0.02) continue;
          ctx.strokeStyle = MM.rgba(col, 0.5 * w); ctx.lineWidth = 1 * d;
          ctx.beginPath(); ctx.moveTo(v.X(z[2 * i]), v.Y(z[2 * i + 1])); ctx.lineTo(v.X(x[2 * j]), v.Y(x[2 * j + 1])); ctx.stroke();
          ctx.fillStyle = MM.rgba(col, Math.min(1, 0.25 + 0.75 * w));
          ctx.beginPath(); ctx.arc(v.X(x[2 * j]), v.Y(x[2 * j + 1]), 2.6 * d, 0, 2 * Math.PI); ctx.fill();
        }
        ctx.setLineDash([4 * d, 3 * d]); ctx.strokeStyle = col; ctx.lineWidth = 1.4 * d;
        ctx.beginPath(); ctx.moveTo(v.X(z[2 * i]), v.Y(z[2 * i + 1])); ctx.lineTo(v.X(m[2 * i]), v.Y(m[2 * i + 1])); ctx.stroke(); ctx.setLineDash([]);
        ctx.fillStyle = col; ctx.strokeStyle = "#fff"; ctx.lineWidth = 1.5 * d;
        MM.diamond(ctx, v.X(z[2 * i]), v.Y(z[2 * i + 1]), 6 * d); ctx.fill(); ctx.stroke();
        ctx.beginPath(); ctx.arc(v.X(m[2 * i]), v.Y(m[2 * i + 1]), 6 * d, 0, 2 * Math.PI); ctx.fill(); ctx.stroke();
      });
    }
    let pending = false;
    function update() { if (pending) return; pending = true; requestAnimationFrame(() => { pending = false; compute(); draw(); }); }
    slider.addEventListener("input", update);
    cv.addEventListener("pointermove", (ev) => { hover = nearest(MM.toWorld(cv, ev, L)); draw(); });
    cv.addEventListener("pointerleave", () => { hover = null; draw(); });
    cv.addEventListener("click", (ev) => { const i = nearest(MM.toWorld(cv, ev, L)); pins = pins.slice(1).concat([i]); hover = null; draw(); });
    window.addEventListener("resize", draw);
    compute(); draw();
  }

  // =====================================================================================
  // Figure: Majorize-Minimize iterations in 2D, for three choices of G
  // =====================================================================================
  function figMM() {
    const cv = $("mm-canvas"), ch = $("mm-chart"); if (!cv) return;
    const L = 3.1, N = 256, G = 15, ELL = 0.35, LAM = 1e-2, K = 25, TAU = 0.5, H = 0.5, EPS = 0.2;
    const P = G * G + 3;
    const METHODS = { wflow: { name: "W-Flow", color: C.steel }, drift: { name: "Drifting", color: C.orange }, mmc: { name: "MMC", color: C.navy } };
    const rz = MM.rng(3);
    const z = new Float64Array(2 * N);
    for (let i = 0; i < 2 * N; i++) z[i] = MM.randn(rz);
    const zcol = Array.from({ length: N }, (_, i) => MM.cyclic(Math.atan2(z[2 * i + 1], z[2 * i]) / (2 * Math.PI) + 0.5));
    // Features: Gaussian bumps on a GxG grid of the noise space, plus z and a constant.
    const Phi = new Float64Array(N * P);
    for (let i = 0; i < N; i++) {
      let c = 0;
      for (let a = 0; a < G; a++) for (let b = 0; b < G; b++) {
        const cx = -3 + (6 * b) / (G - 1), cy = -3 + (6 * a) / (G - 1);
        Phi[i * P + c++] = Math.exp(-((z[2 * i] - cx) ** 2 + (z[2 * i + 1] - cy) ** 2) / (2 * ELL * ELL));
      }
      Phi[i * P + c++] = z[2 * i]; Phi[i * P + c++] = z[2 * i + 1]; Phi[i * P + c] = 1;
    }
    const A = new Float64Array(P * P);
    for (let p = 0; p < P; p++) for (let q = 0; q <= p; q++) {
      let s = 0; for (let i = 0; i < N; i++) s += Phi[i * P + p] * Phi[i * P + q];
      if (p === q) s += LAM; A[p * P + q] = s; A[q * P + p] = s;
    }
    const Ainv = MM.spdInverse(A, P);
    const M = new Float64Array(P * N); // Ainv Phi^T
    for (let p = 0; p < P; p++) for (let i = 0; i < N; i++) { let s = 0; for (let q = 0; q < P; q++) s += Ainv[p * P + q] * Phi[i * P + q]; M[p * N + i] = s; }
    function makeData(kind) {
      const r = MM.rng(kind === "checker" ? 22 : 23), x = new Float64Array(2 * N);
      for (let i = 0; i < N; i++) {
        if (kind === "checker") {
          const c = i % 8, row = Math.floor(c / 2), colx = 2 * (c % 2) + (row % 2);
          x[2 * i] = -2 + colx + r(); x[2 * i + 1] = -2 + row + r();
        } else {
          const up = i % 2 === 0, t = Math.PI * r();
          const px = up ? Math.cos(t) : 1 - Math.cos(t), py = up ? Math.sin(t) : 0.5 - Math.sin(t);
          x[2 * i] = 1.6 * (px - 0.5) + 0.08 * MM.randn(r); x[2 * i + 1] = 1.6 * (py - 0.25) + 0.08 * MM.randn(r);
        }
      }
      return x;
    }
    let data = makeData("checker"), dataKind = "checker", S = {}, k = 0;
    function fit(st, Y) {
      const R = new Float64Array(2 * N);
      for (let i = 0; i < 2 * N; i++) R[i] = Y[i] - st.out[i];
      for (let p = 0; p < P; p++) { let s0 = 0, s1 = 0; const row = p * N; for (let i = 0; i < N; i++) { s0 += M[row + i] * R[2 * i]; s1 += M[row + i] * R[2 * i + 1]; } st.W[2 * p] += s0; st.W[2 * p + 1] += s1; }
      const out = new Float64Array(2 * N);
      for (let i = 0; i < N; i++) { let s0 = 0, s1 = 0; const row = i * P; for (let p = 0; p < P; p++) { s0 += Phi[row + p] * st.W[2 * p]; s1 += Phi[row + p] * st.W[2 * p + 1]; } out[2 * i] = s0; out[2 * i + 1] = s1; }
      st.prev = st.out; st.out = out;
    }
    function w2(out) { const Cst = MM.sqCost(out, data, N), col = MM.hungarian(Cst, N); let s = 0; for (let i = 0; i < N; i++) s += Cst[i * N + col[i]]; return { w2: s / N, col }; }
    function meanShift(src, pts, i) {
      let sw = 0, sx = 0, sy = 0; const xi = src[2 * i], yi = src[2 * i + 1];
      for (let j = 0; j < N; j++) { const dx = pts[2 * j] - xi, dy = pts[2 * j + 1] - yi, w = Math.exp(-(dx * dx + dy * dy) / (2 * H * H)); sw += w; sx += w * dx; sy += w * dy; }
      return [sx / sw, sy / sw];
    }
    // Entropic barycentric projections (Sinkhorn, kernel domain, uniform weights): of the outputs a onto the data b
    // (warm-started column scaling st.v), and of the outputs onto themselves (symmetric Sinkhorn).
    const KER = new Float64Array(N * N), acc = new Float64Array(N);
    function kernel(a, b) { for (let i = 0; i < N; i++) { const ax = a[2 * i], ay = a[2 * i + 1]; for (let j = 0; j < N; j++) { const dx = ax - b[2 * j], dy = ay - b[2 * j + 1]; KER[i * N + j] = Math.exp(-(dx * dx + dy * dy) / EPS); } } }
    function project(b, w) { // T_i = sum_j K_ij w_j b_j / sum_j K_ij w_j
      const T = new Float64Array(2 * N);
      for (let i = 0; i < N; i++) { let s = 0, sx = 0, sy = 0; const row = i * N; for (let j = 0; j < N; j++) { const q = KER[row + j] * w[j]; s += q; sx += q * b[2 * j]; sy += q * b[2 * j + 1]; } T[2 * i] = sx / s; T[2 * i + 1] = sy / s; }
      return T;
    }
    function sinkData(st) {
      kernel(st.out, data);
      const u = new Float64Array(N), v = st.v || new Float64Array(N).fill(1);
      for (let it = 0; it < 400; it++) {
        for (let i = 0; i < N; i++) { let s = 0; const row = i * N; for (let j = 0; j < N; j++) s += KER[row + j] * v[j]; u[i] = 1 / (N * s); }
        acc.fill(0);
        for (let i = 0; i < N; i++) { const ui = u[i], row = i * N; for (let j = 0; j < N; j++) acc[j] += KER[row + j] * ui; }
        let err = 0, vmax = 0;
        for (let j = 0; j < N; j++) { const vn = 1 / (N * acc[j]); err = Math.max(err, Math.abs(vn - v[j])); vmax = Math.max(vmax, vn); v[j] = vn; }
        if (err < 1e-5 * vmax) break;
      }
      st.v = v;
      return project(data, v);
    }
    function sinkSelf(a) {
      kernel(a, a);
      const u = new Float64Array(N).fill(1);
      for (let it = 0; it < 200; it++) {
        let err = 0, umax = 0;
        for (let i = 0; i < N; i++) { let s = 0; const row = i * N; for (let j = 0; j < N; j++) s += KER[row + j] * u[j]; acc[i] = s; }
        for (let i = 0; i < N; i++) { const un = Math.sqrt(u[i] / (N * acc[i])); err = Math.max(err, Math.abs(un - u[i])); umax = Math.max(umax, un); u[i] = un; }
        if (err < 1e-5 * umax) break;
      }
      return project(a, u);
    }
    function reset() {
      const base = { W: new Float64Array(2 * P), out: new Float64Array(2 * N) };
      fit(base, z); // initial model: the identity map T(z) = z (data sets are centred)
      S = {};
      const w0 = w2(base.out);
      for (const key of Object.keys(METHODS)) S[key] = { W: base.W.slice(), out: base.out.slice(), prev: base.out.slice(), Y: null, hist: [[0, w0.w2]], col: w0.col, v: null };
      k = 0;
    }
    function iterate() {
      for (const key of Object.keys(METHODS)) {
        const st = S[key], Y = new Float64Array(2 * N);
        if (key === "wflow") { const a = sinkData(st), b = sinkSelf(st.out); for (let i = 0; i < 2 * N; i++) Y[i] = st.out[i] + TAU * (a[i] - b[i]); }
        else if (key === "drift") for (let i = 0; i < N; i++) { const a = meanShift(st.out, data, i), b = meanShift(st.out, st.out, i); Y[2 * i] = st.out[2 * i] + TAU * (a[0] - b[0]); Y[2 * i + 1] = st.out[2 * i + 1] + TAU * (a[1] - b[1]); }
        else for (let i = 0; i < N; i++) { Y[2 * i] = data[2 * st.col[i]]; Y[2 * i + 1] = data[2 * st.col[i] + 1]; }
        st.Y = Y; fit(st, Y);
        const w = w2(st.out); st.col = w.col; st.hist.push([k + 1, w.w2]);
      }
      k++;
    }
    let method = "mmc", playing = false, anim = null, raf = null;
    const phase = $("mm-phase"), readout = $("mm-readout"), playBtn = $("mm-play");
    // Every phase text sits in the same grid cell and only the current one is visible, so the box keeps the height
    // of the longest text and the layout below does not jump while the animation alternates.
    const PHASES = {
      start: "k = 0: all three runs start from the same model, the identity map T(z) = z.",
      min_mmc: "<b>Minimize</b> (assign each output to a data point), model frozen",
      min_drift: "<b>Minimize</b> (move each output along the kernel field), model frozen",
      min_wflow: "<b>Minimize</b> (move each output along the Sinkhorn field), model frozen",
      maj: "<b>Majorize</b>: fit the model to the new pairs (z, target)",
      done: "Converged view: press <b>Reset</b> to start again.",
      iter: "",
    };
    phase.innerHTML = Object.entries(PHASES).map(([key, html]) => `<span data-k="${key}">${html}</span>`).join("");
    let shown = null;
    function say(key, html) {
      if (key === shown && html === undefined) return;
      for (const span of phase.children) {
        const on = span.dataset.k === key;
        if (on && html !== undefined) span.innerHTML = html;
        span.classList.toggle("on", on);
      }
      shown = key;
    }
    function drawCanvas(t) { // t in [0, 2]: 0-1 Minimize (targets fade in), 1-2 Majorize (outputs move)
      const v = MM.view(cv, L), ctx = v.ctx, d = v.dpr, st = S[method];
      ctx.clearRect(0, 0, v.W, v.H);
      ctx.fillStyle = MM.rgba(C.frame, 0.6);
      for (let j = 0; j < N; j++) { ctx.beginPath(); ctx.arc(v.X(data[2 * j]), v.Y(data[2 * j + 1]), 2.3 * d, 0, 2 * Math.PI); ctx.fill(); }
      const showT = t !== null && st.Y, a1 = t === null ? 0 : Math.min(1, t), a2 = t === null ? 1 : Math.max(0, t - 1);
      const e = a2 * a2 * (3 - 2 * a2);
      const from = t === null ? st.out : st.prev, to = st.out;
      if (showT) {
        const fade = a1 * (1 - 0.85 * e);
        for (let i = 0; i < N; i++) {
          ctx.strokeStyle = zcol[i]; ctx.globalAlpha = 0.45 * fade; ctx.lineWidth = 1 * d;
          ctx.beginPath(); ctx.moveTo(v.X(from[2 * i]), v.Y(from[2 * i + 1])); ctx.lineTo(v.X(st.Y[2 * i]), v.Y(st.Y[2 * i + 1])); ctx.stroke();
        }
        ctx.globalAlpha = 1;
      }
      for (let i = 0; i < N; i++) {
        const px = from[2 * i] + (to[2 * i] - from[2 * i]) * (t === null ? 1 : e), py = from[2 * i + 1] + (to[2 * i + 1] - from[2 * i + 1]) * (t === null ? 1 : e);
        ctx.fillStyle = zcol[i]; ctx.beginPath(); ctx.arc(v.X(px), v.Y(py), 2.9 * d, 0, 2 * Math.PI); ctx.fill();
      }
    }
    function drawPlot() {
      let lo = Infinity, hi = 0;
      for (const key of Object.keys(METHODS)) for (const p of S[key].hist) { lo = Math.min(lo, p[1]); hi = Math.max(hi, p[1]); }
      const ymin = Math.pow(10, Math.floor(Math.log10(lo / 1.2) * 2) / 2), ymax = Math.pow(10, Math.ceil(Math.log10(hi * 1.2) * 2) / 2);
      const yt = [0.01, 0.02, 0.05, 0.1, 0.2, 0.5, 1, 2, 5, 10].filter((t) => t >= ymin && t <= ymax);
      drawChart(ch, {
        xmin: 0, xmax: K, ymin, ymax, logY: true, yticks: yt, xticks: [0, 5, 10, 15, 20, 25], xlabel: "MM iteration k", ylabel: "W₂²(model output, data)",
        series: ["wflow", "drift", "mmc"].map((key) => ({ pts: S[key].hist, color: METHODS[key].color, width: key === method ? 3 : 1.8, dots: key === method ? 2.5 : 0 })),
      });
    }
    function setReadout() {
      const f = (key) => S[key].hist[S[key].hist.length - 1][1].toFixed(3);
      readout.innerHTML = `k = <b>${k}</b> &nbsp;·&nbsp; W₂²: MMC <b style="color:${C.navy}">${f("mmc")}</b>, W-Flow <b style="color:${C.steel}">${f("wflow")}</b>, drifting <b style="color:#b86a00">${f("drift")}</b>`;
    }
    function stop() { playing = false; playBtn.innerHTML = "▶ Play"; if (raf) cancelAnimationFrame(raf); raf = null; anim = null; }
    function stepOnce(then) {
      if (k >= K) { stop(); say("done"); return; }
      iterate(); setReadout(); drawPlot();
      if (MM.reducedMotion) { drawCanvas(null); say("iter", `Iteration ${k}`); if (then) setTimeout(then, 500); return; }
      const t0 = performance.now(), dur = k <= 2 ? 900 : 420; // first iterations slow enough to read, then fast
      anim = (now) => {
        const t = Math.min(2, ((now - t0) / dur) * 2);
        drawCanvas(t);
        say(t < 1 ? `min_${method}` : "maj");
        if (t < 2) raf = requestAnimationFrame(anim);
        else { raf = null; drawCanvas(null); if (then) setTimeout(then, 60); }
      };
      raf = requestAnimationFrame(anim);
    }
    function loop() { if (!playing) return; stepOnce(() => { if (playing) loop(); }); }
    function play() { if (k >= K) { reset(); drawAll(); } playing = true; playBtn.innerHTML = "❚❚ Pause"; loop(); }
    function drawAll() { drawCanvas(null); drawPlot(); setReadout(); say(k === 0 ? "start" : null); }
    playBtn.addEventListener("click", () => (playing ? stop() : play()));
    $("mm-step").addEventListener("click", () => { stop(); stepOnce(null); });
    $("mm-reset").addEventListener("click", () => { stop(); reset(); drawAll(); });
    segGroup($("mm-method"), (val) => { method = val; if (!raf) drawCanvas(null); drawPlot(); });
    segGroup($("mm-data"), (val) => { stop(); dataKind = val; data = makeData(val); reset(); drawAll(); });
    window.addEventListener("resize", () => { if (!raf) drawCanvas(null); drawPlot(); });
    reset(); drawAll();
    if (!MM.reducedMotion) onVisible(cv, () => { if (k === 0 && !playing) play(); });
  }

  // =====================================================================================
  // Figure: attraction, repulsion and the debiased step on a batch (mu_1 uniform on the unit disc)
  // =====================================================================================
  function figDebias() {
    const cv = $("db-canvas"), ch = $("db-chart"); if (!cv || !window.MMC_DEBIAS) return;
    const D = window.MMC_DEBIAS, L = 1.6;
    let B = 8, m = 1, s = 1.0, seed = 1, U, Yd, V;
    const sliderS = $("db-s"), labS = $("db-s-label"), readout = $("db-readout");
    const curveB = () => (B <= 4 ? 4 : B <= 8 ? 8 : B <= 16 ? 16 : 32);
    function disc(r, n) { const a = new Float64Array(2 * n); for (let i = 0; i < n; i++) { const rr = Math.sqrt(r()), t = 2 * Math.PI * r(); a[2 * i] = rr * Math.cos(t); a[2 * i + 1] = rr * Math.sin(t); } return a; }
    function sample() { const r = MM.rng(1000 + seed); U = disc(r, B); Yd = disc(r, B * m); V = disc(r, B * m); }
    function partnerMean(x, pts) { // each output replicated m times, exact plan to the B*m points
      const n = B * m, xr = new Float64Array(2 * n);
      for (let i = 0; i < B; i++) for (let q = 0; q < m; q++) { xr[2 * (i * m + q)] = x[2 * i]; xr[2 * (i * m + q) + 1] = x[2 * i + 1]; }
      const col = MM.hungarian(MM.sqCost(xr, pts, n), n), mean = new Float64Array(2 * B), who = new Int32Array(n);
      for (let a = 0; a < n; a++) { const i = Math.floor(a / m); mean[2 * i] += pts[2 * col[a]] / m; mean[2 * i + 1] += pts[2 * col[a] + 1] / m; who[col[a]] = i; }
      return { mean, who };
    }
    function show() { return { att: $("db-att").getAttribute("aria-pressed") === "true", rep: $("db-rep").getAttribute("aria-pressed") === "true", net: $("db-net").getAttribute("aria-pressed") === "true" }; }
    function drawBatch() {
      const v = MM.view(cv, L), ctx = v.ctx, d = v.dpr;
      ctx.clearRect(0, 0, v.W, v.H);
      ctx.fillStyle = C.panel; ctx.strokeStyle = C.frame; ctx.lineWidth = 1 * d;
      ctx.beginPath(); ctx.arc(v.X(0), v.Y(0), v.s * 1, 0, 2 * Math.PI); ctx.fill(); ctx.stroke();
      ctx.setLineDash([4 * d, 4 * d]); ctx.strokeStyle = C.slate;
      ctx.beginPath(); ctx.arc(v.X(0), v.Y(0), v.s * s, 0, 2 * Math.PI); ctx.stroke(); ctx.setLineDash([]);
      const x = new Float64Array(2 * B), y = Yd, xp = new Float64Array(2 * B * m);
      for (let i = 0; i < 2 * B; i++) x[i] = s * U[i];
      for (let i = 0; i < 2 * B * m; i++) xp[i] = s * V[i];
      const A = partnerMean(x, y), R = partnerMean(x, xp), sh = show();
      const dot = (px, py, r, col) => { ctx.fillStyle = col; ctx.beginPath(); ctx.arc(v.X(px), v.Y(py), r * d, 0, 2 * Math.PI); ctx.fill(); };
      if (sh.att) for (let j = 0; j < B * m; j++) { dot(y[2 * j], y[2 * j + 1], 2.6, MM.rgba(C.teal, 0.85)); const i = A.who[j]; ctx.strokeStyle = MM.rgba(C.teal, 0.35); ctx.lineWidth = 0.8 * d; ctx.beginPath(); ctx.moveTo(v.X(x[2 * i]), v.Y(x[2 * i + 1])); ctx.lineTo(v.X(y[2 * j]), v.Y(y[2 * j + 1])); ctx.stroke(); }
      if (sh.rep) for (let j = 0; j < B * m; j++) { dot(xp[2 * j], xp[2 * j + 1], 2.6, MM.rgba(C.orange, 0.85)); const i = R.who[j]; ctx.strokeStyle = MM.rgba(C.orange, 0.35); ctx.lineWidth = 0.8 * d; ctx.beginPath(); ctx.moveTo(v.X(x[2 * i]), v.Y(x[2 * i + 1])); ctx.lineTo(v.X(xp[2 * j]), v.Y(xp[2 * j + 1])); ctx.stroke(); }
      for (let i = 0; i < B; i++) {
        const x0 = x[2 * i], y0 = x[2 * i + 1];
        const ax = A.mean[2 * i] - x0, ay = A.mean[2 * i + 1] - y0, rx = -(R.mean[2 * i] - x0), ry = -(R.mean[2 * i + 1] - y0);
        const arr = (fx, fy, col, w) => { ctx.strokeStyle = col; ctx.fillStyle = col; ctx.lineWidth = w * d; MM.arrow(ctx, v.X(x0), v.Y(y0), v.X(x0 + fx), v.Y(y0 + fy), 7 * d); };
        if (sh.att) arr(ax, ay, C.teal, 1.8);
        if (sh.rep) arr(rx, ry, C.orange, 1.8);
        if (sh.net) arr(ax + rx, ay + ry, C.navy, 2.8);
      }
      for (let i = 0; i < B; i++) { ctx.fillStyle = C.navy; ctx.strokeStyle = "#fff"; ctx.lineWidth = 1.5 * d; ctx.beginPath(); ctx.arc(v.X(x[2 * i]), v.Y(x[2 * i + 1]), 4.2 * d, 0, 2 * Math.PI); ctx.fill(); ctx.stroke(); }
    }
    function zero(sv, yv) { for (let i = 1; i < sv.length; i++) if (yv[i - 1] < 0 !== yv[i] < 0) { const t = yv[i - 1] / (yv[i - 1] - yv[i]); return sv[i - 1] + t * (sv[i] - sv[i - 1]); } return null; }
    function drawCurves() {
      const cb = curveB(), cur = D.curves[`${cb}_${m}`], sv = D.s;
      const za = zero(sv, cur.att), zn = zero(sv, cur.net);
      let lo = 0, hi = 0; cur.att.concat(cur.net).forEach((y) => { lo = Math.min(lo, y); hi = Math.max(hi, y); });
      const pad = 0.08 * (hi - lo);
      const step = hi - lo > 0.8 ? 0.2 : 0.1, yt = [];
      for (let t = Math.ceil((lo - pad) / step) * step; t <= hi + pad + 1e-9; t += step) yt.push(+t.toFixed(2));
      drawChart(ch, {
        xmin: sv[0], xmax: sv[sv.length - 1], ymin: lo - pad, ymax: hi + pad, yticks: yt, xticks: [0.5, 0.75, 1, 1.25, 1.5], hline: 0,
        xlabel: "model radius s (data: s = 1)", ylabel: "mean radial force",
        vlines: [{ x: s, color: C.slate, dash: [2, 3] }],
        series: [{ pts: sv.map((x, i) => [x, cur.att[i]]), color: C.teal, width: 2.4 }, { pts: sv.map((x, i) => [x, cur.net[i]]), color: C.navy, width: 3 }],
        marks: [za !== null ? { x: za, y: 0, color: C.teal, label: `s = ${za.toFixed(2)}`, align: "right", dx: -6 } : null, zn !== null ? { x: zn, y: 0, color: C.navy, label: `s = ${zn.toFixed(2)}`, dy: -18 } : null].filter(Boolean),
      });
      readout.innerHTML = `Batch B = ${B}${B !== cb ? ` (curves: B = ${cb})` : ""}, m = ${m}. Attraction alone is stationary at <b style="color:${C.tealdark}">s ≈ ${za ? za.toFixed(2) : "n/a"}</b>, a contracted model; the debiased step is stationary at <b style="color:${C.navy}">s ≈ ${zn ? zn.toFixed(2) : "n/a"}</b>, the data.`;
    }
    function render() { labS.textContent = `s = ${s.toFixed(2)}${Math.abs(s - 1) < 0.005 ? " (model = data)" : s < 1 ? " (contracted)" : " (dilated)"}`; drawBatch(); drawCurves(); }
    sliderS.addEventListener("input", () => { s = +sliderS.value; render(); });
    segGroup($("db-B"), (val) => { B = +val; sample(); render(); });
    segGroup($("db-m"), (val) => { m = +val; sample(); render(); });
    segGroup($("db-show"), () => drawBatch(), true);
    $("db-resample").addEventListener("click", () => { seed++; sample(); render(); });
    window.addEventListener("resize", render);
    sample(); render();
  }

  // =====================================================================================
  // SVG helpers and tooltips
  // =====================================================================================
  const SVGNS = "http://www.w3.org/2000/svg";
  function el(tag, attrs, parent, text) { const e = document.createElementNS(SVGNS, tag); for (const k in attrs) e.setAttribute(k, attrs[k]); if (text !== undefined) e.textContent = text; if (parent) parent.appendChild(e); return e; }
  function tooltip(wrap) {
    const t = document.createElement("div"); t.className = "tip"; wrap.appendChild(t);
    return {
      show(html, ev) { t.innerHTML = html; t.style.opacity = 1; const r = wrap.getBoundingClientRect(); let x = ev.clientX - r.left + 12, y = ev.clientY - r.top + 12; if (x + 220 > r.width) x = ev.clientX - r.left - 230; t.style.left = `${x}px`; t.style.top = `${y}px`; },
      hide() { t.style.opacity = 0; },
    };
  }

  // =====================================================================================
  // Figure: ImageNet FID vs FDr^5 (one-step class-conditional ImageNet 256x256)
  // =====================================================================================
  const INET = {
    B: [
      { n: "Drifting-B (MMD)", fid: 1.74, fdr: 15.30, kind: "drift", note: "trained from scratch in pixel space" },
      { n: "W-Flow-B (Sinkhorn)", fid: 1.52, fdr: 13.59, kind: "wflow", note: "trained from scratch in the SD-VAE latent space" },
      { n: "Priming-160-B, released", fid: 1.384, fdr: 11.23, kind: "prim", note: "Sinkhorn post-training, published model" },
      { n: "Priming-160-B, rerun", fid: 1.365, fdr: 11.218, kind: "prim2", note: "Sinkhorn post-training, our rerun of the released configuration" },
      { n: "MMC, m = 4", fid: 1.257, fdr: 11.238, kind: "mmc", lab: ["m = 4", 10, 4, "start"], note: "post-trained from Priming-B-160, per-feature plans" },
      { n: "MMC, m = 4, 4×4 regions", fid: 1.232, fdr: 10.810, kind: "mmc", lab: ["4×4 regions", -4, -12, "end"], note: "one plan per cell of a 4×4 grid on each spatial feature map" },
      { n: "MMC, m = 4, shaped source", fid: 1.224, fdr: 10.800, kind: "mmc", best: true, lab: ["shaped source", 2, 22, "start", 1], note: "per-feature plans, Gaussian source with the class moments of the pretraining input" },
    ],
    L: [
      { n: "Drifting-L (MMD)", fid: 1.61, fdr: 12.59, kind: "drift", note: "trained from scratch in pixel space" },
      { n: "W-Flow-L (Sinkhorn)", fid: 1.35, fdr: 12.30, kind: "wflow", note: "trained from scratch in the SD-VAE latent space" },
      { n: "Priming-160-L, released", fid: 1.187, fdr: 7.105, kind: "prim", note: "Sinkhorn post-training, published model" },
      { n: "Priming-160-L, rerun", fid: 1.191, fdr: 7.586, kind: "prim2", note: "Sinkhorn post-training, our rerun of the released configuration" },
      { n: "MMC, m = 2", fid: 1.101, fdr: 7.333, kind: "mmc", series: 1, lab: ["m = 2", 10, 4, "start"], note: "post-trained from Priming-L-160, per-feature plans" },
      { n: "MMC, m = 4", fid: 1.064, fdr: 6.922, kind: "mmc", series: 1, lab: ["4", 0, -10, "middle"], note: "post-trained from Priming-L-160, per-feature plans" },
      { n: "MMC, m = 8", fid: 1.047, fdr: 6.802, kind: "mmc", series: 1, lab: ["8", 0, -10, "middle"], note: "post-trained from Priming-L-160, per-feature plans" },
      { n: "MMC, m = 8, shaped source", fid: 1.028, fdr: 6.722, kind: "mmc", best: true, lab: ["m = 8, shaped source", -2, 22, "start", 1], note: "per-feature plans, Gaussian source with the class moments of the pretraining input" },
    ],
  };
  const KIND = { drift: { c: C.orange, label: "Drifting (from scratch)" }, wflow: { c: C.steel, label: "W-Flow (from scratch)" }, prim: { c: C.gold, label: "Priming, released" }, prim2: { c: "#b08a00", label: "Priming, our rerun" }, mmc: { c: C.navy, label: "MMC (ours)" } };
  function figInet() {
    const wrap = $("inet-wrap"); if (!wrap) return;
    const tip = tooltip(wrap);
    let scale = "L";
    function render() {
      const old = wrap.querySelector("svg"); if (old) old.remove();
      const W = 640, H = 380, m = { l: 58, r: 18, t: 16, b: 46 }, pw = W - m.l - m.r, ph = H - m.t - m.b;
      const pts = INET[scale];
      const fx = scale === "B" ? [1.15, 1.8] : [0.98, 1.65], fy = scale === "B" ? [10.0, 15.8] : [6.0, 13.0];
      const X = (v) => m.l + ((v - fx[0]) / (fx[1] - fx[0])) * pw, Y = (v) => m.t + (1 - (v - fy[0]) / (fy[1] - fy[0])) * ph;
      const svg = el("svg", { viewBox: `0 0 ${W} ${H}`, class: "plot", role: "img", "aria-label": `FID against FDr5 at ${scale} scale` }, null);
      const grid = el("g", { class: "grid" }, svg);
      const xt = scale === "B" ? [1.2, 1.3, 1.4, 1.5, 1.6, 1.7, 1.8] : [1.0, 1.1, 1.2, 1.3, 1.4, 1.5, 1.6];
      const ytk = scale === "B" ? [10, 11, 12, 13, 14, 15] : [6, 7, 8, 9, 10, 11, 12, 13];
      xt.forEach((t) => { el("line", { x1: X(t), x2: X(t), y1: m.t, y2: m.t + ph }, grid); el("text", { x: X(t), y: m.t + ph + 17, "text-anchor": "middle" }, svg, t.toFixed(1)); });
      ytk.forEach((t) => { el("line", { x1: m.l, x2: m.l + pw, y1: Y(t), y2: Y(t) }, grid); el("text", { x: m.l - 8, y: Y(t) + 4, "text-anchor": "end" }, svg, String(t)); });
      el("path", { d: `M${m.l},${m.t} V${m.t + ph} H${m.l + pw}`, fill: "none", stroke: C.frame }, svg);
      el("text", { x: m.l + pw / 2, y: H - 8, "text-anchor": "middle" }, svg, "FID ↓  (one network evaluation, no guidance)");
      const yl = el("text", { x: 15, y: m.t + ph / 2, "text-anchor": "middle", transform: `rotate(-90 15 ${m.t + ph / 2})` }, svg, "FDr⁵ ↓  (five encoders)");
      void yl;
      const ser = pts.filter((p) => p.series);
      if (ser.length > 1) el("path", { d: ser.map((p, i) => `${i ? "L" : "M"}${X(p.fid)},${Y(p.fdr)}`).join(" "), fill: "none", stroke: C.navy, "stroke-width": 1.5, "stroke-dasharray": "3 3" }, svg);
      pts.forEach((p) => {
        const k = KIND[p.kind], g = el("g", { tabindex: 0, style: "cursor:pointer" }, svg);
        const r = p.best ? 8 : 6.5;
        if (p.kind === "mmc") el("circle", { cx: X(p.fid), cy: Y(p.fdr), r, fill: k.c, stroke: "#fff", "stroke-width": 1.8 }, g);
        else el("circle", { cx: X(p.fid), cy: Y(p.fdr), r, fill: "#fff", stroke: k.c, "stroke-width": 2.4 }, g);
        const lb = p.lab || [p.n.replace(/-(B|L)\b/, "").replace(" (MMD)", "").replace(" (Sinkhorn)", "").replace("Priming-160, ", "Priming, "), 10, p.kind === "prim2" ? -9 : p.kind === "prim" ? 15 : 4, "start"];
        el("text", { x: X(p.fid) + lb[1], y: Y(p.fdr) + lb[2], "text-anchor": lb[3], style: `fill:${p.kind === "mmc" ? C.navy : C.slate};font-size:11.5px;${lb[4] ? "font-weight:bold" : ""}` }, g, lb[0]);
        const html = `<b>${p.n}</b><br>FID ${p.fid.toFixed(p.fid < 1.3 && p.kind !== "drift" ? 3 : 2)} · FDr⁵ ${p.fdr.toFixed(p.kind === "drift" || p.kind === "wflow" ? 2 : 3)}<br><span style="opacity:.8">${p.note}</span>`;
        g.addEventListener("pointermove", (ev) => tip.show(html, ev)); g.addEventListener("pointerleave", () => tip.hide());
        g.addEventListener("focus", () => { const b = g.getBoundingClientRect(); tip.show(html, { clientX: b.right, clientY: b.top }); }); g.addEventListener("blur", () => tip.hide());
      });
      wrap.insertBefore(svg, wrap.firstChild);
    }
    segGroup($("inet-scale"), (val) => { scale = val; render(); });
    render();
  }

  // =====================================================================================
  // Figure: ImageNet samples, one class at a time (first ten seeds, no selection)
  // =====================================================================================
  const CLASSES = [["c292_tiger", "tiger", 292], ["c323_monarch_butterfly", "monarch butterfly", 323], ["c483_castle", "castle", 483], ["c108_sea_anemone", "sea anemone", 108],
    ["c812_space_shuttle", "space shuttle", 812], ["c817_sports_car", "sports car", 817], ["c832_stupa", "stupa", 832], ["c945_bell_pepper", "bell pepper", 945],
    ["c970_alp", "alp", 970], ["c971_bubble", "bubble", 971], ["c980_volcano", "volcano", 980], ["c985_daisy", "daisy", 985]];
  function figGallery() {
    const chips = $("gal-chips"), img = $("gal-img"), cap = $("gal-cap"); if (!chips) return;
    let cur = 0;
    function set(i) {
      cur = (i + CLASSES.length) % CLASSES.length; const c = CLASSES[cur];
      img.src = `./static/images/samples/${c[0]}.jpg`; img.alt = `Ten one-step samples of the ImageNet class ${c[1]} (${c[2]}).`;
      cap.textContent = `${c[1]} (class ${c[2]})`;
      chips.querySelectorAll("button").forEach((b, j) => b.setAttribute("aria-pressed", j === cur ? "true" : "false"));
    }
    CLASSES.forEach((c, i) => { const b = document.createElement("button"); b.type = "button"; b.textContent = c[1]; b.addEventListener("click", () => set(i)); chips.appendChild(b); });
    $("gal-prev").addEventListener("click", () => set(cur - 1)); $("gal-next").addEventListener("click", () => set(cur + 1));
    img.addEventListener("click", () => set(cur + 1));
    set(0);
    const pre = () => CLASSES.forEach((c) => { const im = new Image(); im.src = `./static/images/samples/${c[0]}.jpg`; });
    onVisible(img, () => setTimeout(pre, 400));
  }

  // =====================================================================================
  // Figure: offline RL, success rate on the 20 OGBench tasks (each method in its reported setting)
  // =====================================================================================
  const RL = {
    "puzzle-3x3": { def: 3, MMC: [100.0, 100.0, 100.0, 99.8, 100.0], FQL: [99.3, 88.7, 76.9, 76.9, 80.7], AG: [100.0, 98.4, 93.9, 91.3, 95.5] },
    "cube-single": { def: 1, MMC: [94.4, 96.0, 94.9, 89.8, 86.9], FQL: [90.2, 95.3, 96.7, 90.7, 85.3], AG: [96.7, 99.2, 98.9, 96.0, 91.9] },
    "antmaze-large": { def: 0, MMC: [89.3, 77.3, 96.9, 86.7, 93.1], FQL: [77.6, 58.9, 94.4, 82.4, 80.9], AG: [76.7, 0.0, 19.2, 0.0, 55.2] },
    "scene": { def: 1, MMC: [100.0, 99.1, 64.4, 80.0, 55.3], FQL: [100.0, 93.6, 94.7, 74.9, 0.2], AG: [100.0, 98.0, 73.7, 99.2, 97.7] },
  };
  const RLC = { MMC: { c: "#2e5c9e", s: "#213652" }, FQL: { c: "#d99a3e", s: null }, AG: { c: "#b8574b", s: null } };
  const RLNAME = { MMC: "MMC (ours)", FQL: "FQL", AG: "AG" };
  function figRL() {
    const wrap = $("rl-wrap"); if (!wrap) return;
    const tip = tooltip(wrap);
    let view = "all";
    const mean = (a) => a.reduce((s, v) => s + v, 0) / a.length;
    function render() {
      const old = wrap.querySelector("svg"); if (old) old.remove();
      const W = 720, H = 300, m = { l: 44, r: 10, t: 14, b: 44 }, pw = W - m.l - m.r, ph = H - m.t - m.b;
      const groups = view === "all"
        ? Object.keys(RL).map((d) => ({ label: d, sub: "mean of 5 tasks", vals: { MMC: mean(RL[d].MMC), FQL: mean(RL[d].FQL), AG: mean(RL[d].AG) } })).concat([{ label: "all 20 tasks", sub: "average", vals: { MMC: mean(Object.keys(RL).map((d) => mean(RL[d].MMC))), FQL: mean(Object.keys(RL).map((d) => mean(RL[d].FQL))), AG: mean(Object.keys(RL).map((d) => mean(RL[d].AG))) } }])
        : RL[view].MMC.map((_, t) => ({ label: `task ${t + 1}${t === RL[view].def ? "*" : ""}`, sub: "", vals: { MMC: RL[view].MMC[t], FQL: RL[view].FQL[t], AG: RL[view].AG[t] } }));
      const svg = el("svg", { viewBox: `0 0 ${W} ${H}`, class: "plot", role: "img", "aria-label": "Success rates on OGBench" }, null);
      const Y = (v) => m.t + (1 - v / 100) * ph;
      const grid = el("g", { class: "grid" }, svg);
      [0, 25, 50, 75, 100].forEach((t) => { el("line", { x1: m.l, x2: m.l + pw, y1: Y(t), y2: Y(t) }, grid); el("text", { x: m.l - 7, y: Y(t) + 4, "text-anchor": "end" }, svg, String(t)); });
      el("text", { x: 13, y: m.t + ph / 2, "text-anchor": "middle", transform: `rotate(-90 13 ${m.t + ph / 2})` }, svg, "success rate (%)");
      const gw = pw / groups.length, bw = Math.min(30, (gw * 0.72) / 3);
      groups.forEach((g, gi) => {
        const cx = m.l + gw * (gi + 0.5);
        if (gi === groups.length - 1 && view === "all") el("line", { x1: m.l + gw * gi, x2: m.l + gw * gi, y1: m.t, y2: m.t + ph, stroke: C.frame }, svg);
        ["MMC", "FQL", "AG"].forEach((k, q) => {
          const v = g.vals[k], x = cx + (q - 1.5) * bw + 1, h = Math.max(0.0001, (v / 100) * ph);
          const rect = el("rect", { x, y: Y(v), width: bw - 2, height: h, fill: RLC[k].c, stroke: RLC[k].s || "none", "stroke-width": RLC[k].s ? 1.6 : 0, tabindex: 0, style: "cursor:pointer" }, svg);
          if (view === "all" || v < 3) el("text", { x: x + (bw - 2) / 2, y: Y(v) - 4, "text-anchor": "middle", style: `font-size:${view === "all" ? 11 : 10}px;fill:${C.slate}` }, svg, v.toFixed(1));
          const html = `<b>${RLNAME[k]}</b> · ${view === "all" ? g.label : `${view}, ${g.label}`}<br>success ${v.toFixed(1)}%`;
          rect.addEventListener("pointermove", (ev) => tip.show(html, ev)); rect.addEventListener("pointerleave", () => tip.hide());
        });
        el("text", { x: cx, y: m.t + ph + 17, "text-anchor": "middle", style: "font-size:12px" }, svg, g.label);
        if (g.sub) el("text", { x: cx, y: m.t + ph + 31, "text-anchor": "middle", style: `font-size:10.5px;fill:${C.muted}` }, svg, g.sub);
      });
      el("path", { d: `M${m.l},${m.t} V${m.t + ph} H${m.l + pw}`, fill: "none", stroke: C.frame }, svg);
      wrap.insertBefore(svg, wrap.firstChild);
    }
    segGroup($("rl-view"), (val) => { view = val; render(); });
    render();
  }

  // =====================================================================================
  // Page chrome: copy BibTeX, active section in the navigation bar
  // =====================================================================================
  function chrome() {
    const btn = $("bib-copy");
    if (btn) btn.addEventListener("click", () => {
      const txt = $("bib-text").textContent;
      const done = () => { btn.textContent = "Copied"; setTimeout(() => (btn.textContent = "Copy"), 1500); };
      if (navigator.clipboard) navigator.clipboard.writeText(txt).then(done, () => {});
      else { const ta = document.createElement("textarea"); ta.value = txt; document.body.appendChild(ta); ta.select(); document.execCommand("copy"); ta.remove(); done(); }
    });
    const links = Array.from(document.querySelectorAll("nav.top a.sec"));
    if ("IntersectionObserver" in window && links.length) {
      const io = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) links.forEach((a) => a.classList.toggle("active", a.getAttribute("href") === `#${e.target.id}`)); }), { rootMargin: "-45% 0px -50% 0px" });
      links.forEach((a) => { const t = document.querySelector(a.getAttribute("href")); if (t) io.observe(t); });
    }
  }

  function init() {
    chrome();
    const run = (f) => { try { f(); } catch (e) { console.error(f.name, e); } };
    [figLearn, figMM, figDebias, figInet, figGallery, figRL].forEach(run);
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => window.dispatchEvent(new Event("resize")));
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init); else init();
})();

// Stars as fluid: a small simulation of gas that pulls on itself, for stars that crash, merge or are torn apart.
// Used by the page and by the checks (node). Plain JavaScript, no page needed, the same answer every time.
//
// METHOD. Smoothed particle hydrodynamics (SPH), the method most research on stellar collisions uses. The gas is a few
// thousand moving parcels. Each parcel's density is a weighted sum over its neighbours; pressure follows from density,
// and every pair pushes and pulls with equal and opposite forces, so momentum is kept exactly. Spin is kept to
// about a thousandth: gravity from far-off cells is a little off, and then it does not point exactly along the line between them.
//   Forces      from one energy function, so energy is kept too (Springel & Hernquist 2002; Price & Monaghan 2007).
//   Parcel size set by the NUMBER of neighbours, so parcels may have unequal mass (Gaburov, Lombardi & Portegies Zwart 2010):
//               light ones near a star's surface, where the debris comes from.
//   Pressure    P = A density^gamma. A changes only where gas is shocked.
//   Shocks      artificial viscosity acting on approaching pairs, turned down in rotation (Balsara 1995; Price 2012) and,
//               parcel by parcel, wherever nothing is being squeezed (Morris & Monaghan 1997).
//   Gravity     cell against cell, both ways at once (Dehnen 2002), softened inside a parcel exactly as its mass is spread.
//   Black hole  a point that pulls and swallows; optionally with the steeper pull of Paczynski & Wiita (1980).
//
// UNITS. G = 1. Take a star of mass 1 and radius 1: then speeds come in sqrt(G M/R), times in sqrt(R^3/(G M)).
//
// NOT IN HERE. No relativity beyond the steeper pull above, no light or cooling, no nuclear reactions, no magnetic fields.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(); else root.Gas = factory();
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';
  const PI = Math.PI, ETA = 1.3;                      // smoothing length = ETA x (number density)^(-1/3): about 74 neighbours

  // ---- the shape of a parcel: Wendland's C2 function, reaching to 2 h. q = distance / h ----
  // W        density of a parcel of mass 1, times pi h^3
  // slope    how W changes with q
  // inside   the share of a parcel's mass closer than q: its pull at that distance is inside / r^2
  // phi      its potential, times h
  // phiH     how the potential changes with h, times h^2
  // With the more usual cubic spline, parcels clump in pairs and each pair then counts for one: a third of them after 40
  // time units in a star that only rests (measured here). This shape does not do that (Dehnen & Aly 2012).
  const W = q => q < 2 ? 21 / 16 * (1 - q / 2) ** 4 * (1 + 2 * q) : 0;
  const slope = q => q < 2 ? -105 / 16 * q * (1 - q / 2) ** 3 : 0;
  const inside = q => q < 2 ? q ** 3 * (7 / 4 - 21 / 8 * q * q + 35 / 16 * q ** 3 - 45 / 64 * q ** 4 + 21 / 256 * q ** 5) : 1;
  const phi = q => q < 2 ? q * q * (7 / 8 - 21 / 32 * q * q + 7 / 16 * q ** 3 - 15 / 128 * q ** 4 + 3 / 256 * q ** 5) - 1.5 : -1 / q;
  const phiH = q => q < 2 ? 1.5 - 21 / 8 * q * q + 105 / 32 * q ** 4 - 21 / 8 * q ** 5 + 105 / 128 * q ** 6 - 3 / 32 * q ** 7 : 0;
  // The inner loops look these up in one table in q^2, because a processor loses far more time on an unpredictable
  // "which piece of the spline?" than on the arithmetic. Entry CELLS and beyond is the value outside the parcel.
  const CELLS = 1024, SCALE = CELLS / 4, TAB = new Float64Array(4 * (CELLS + 2));
  for (let i = 0; i <= CELLS + 1; i++) { const q = Math.sqrt(Math.min(4, i / SCALE)), t = 4 * i; TAB[t] = W(q); TAB[t + 1] = q > 0 ? slope(q) / q : -105 / 16; TAB[t + 2] = inside(q); TAB[t + 3] = phiH(q); }
  // index for the scaled q^2 `v`, without a branch: past = -1 outside the table, 0 inside
  //   k = v | 0, past = (CELLS - 1 - k) >> 31, entry = ((k & ~past) | (past & CELLS)) * 4

  // ---- one star at rest: a polytrope, P = K density^(1 + 1/n), in the units above (Lane-Emden equation) ----
  const known = new Map();
  function polytrope(n) {
    if (known.has(n)) return known.get(n);
    const d = 2e-4, X = [0], T = [1], D = [0]; let x = 1e-3, t = 1 - x * x / 6 + n * x ** 4 / 120, u = -x / 3 + n * x ** 3 / 30;
    const f = (x, t, u) => -(Math.max(t, 0) ** n) - 2 * u / x;
    X.push(x); T.push(t); D.push(u);
    while (t > 0) {
      const a = f(x, t, u), u2 = u + d / 2 * a, b = f(x + d / 2, t + d / 2 * u, u2), u3 = u + d / 2 * b, c = f(x + d / 2, t + d / 2 * u2, u3), u4 = u + d * c, e = f(x + d, t + d * u3, u4);
      const t1 = t + d / 6 * (u + 2 * u2 + 2 * u3 + u4), u1 = u + d / 6 * (a + 2 * b + 2 * c + e);
      if (t1 <= 0) { const s = t / (t - t1); x += s * d; u += s * (u1 - u); t = 0; } else { x += d; t = t1; u = u1; }
      X.push(x); T.push(t); D.push(u);
    }
    const edge = x, mu = -edge * edge * u, rho0 = edge / (-3 * u) * 3 / (4 * PI), K = 4 * PI * rho0 ** (1 - 1 / n) / (edge * edge * (n + 1));
    const at = r => { const v = r * edge; if (v >= edge) return X.length - 1; let lo = 0, hi = X.length - 1; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (X[m] <= v) lo = m; else hi = m; } return lo + (v - X[lo]) / (X[hi] - X[lo]); };
    const mix = (A, i) => { const k = Math.floor(i); return k >= A.length - 1 ? A[A.length - 1] : A[k] + (i - k) * (A[k + 1] - A[k]); };
    const p = {
      n, K, rho0, edge, mu,
      density: r => r >= 1 ? 0 : rho0 * Math.max(0, mix(T, at(r))) ** n,
      mass: r => r >= 1 ? 1 : -((r * edge) ** 2) * mix(D, at(r)) / mu,
      gravity: -3 / (5 - n),                          // its gravitational energy in G M^2/R
      energy: gamma => -3 / (5 - n) * (1 - 1 / (3 * (gamma - 1))),   // plus heat, when the gas follows gamma
    };
    known.set(n, p); return p;
  }

  // ---- a star as parcels: a close-packed lattice, stretched so that the number of parcels follows sqrt(density).
  //      Each carries the mass of its own thin shell. Mass 1, radius 1, at rest. It still needs a short settling.
  function lattice(n, N, gamma) {
    const p = polytrope(n), M = 3000, count = new Float64Array(M + 1), mass = new Float64Array(M + 1);
    for (let i = 1; i <= M; i++) { const r = (i - 0.5) / M; count[i] = count[i - 1] + r * r * Math.sqrt(p.density(r)); mass[i] = p.mass(i / M); }
    let a = (4 * PI / 3 / N * Math.SQRT2) ** (1 / 3), pts = [];
    for (let go = 0; go < 60; go++) {
      pts = []; const g = Math.ceil(1.2 / a) + 2;
      for (let q = -g; q <= g; q++) for (let j = -g; j <= g; j++) for (let i = -g; i <= g; i++) { const x = a * (i + 0.5 * ((j + q) & 1) + 0.25), y = a * Math.sqrt(3) / 2 * (j + (q & 1) / 3 + 0.17), z = a * Math.sqrt(6) / 3 * (q + 0.31), r = Math.sqrt(x * x + y * y + z * z); if (r < 1) pts.push([x, y, z, r]); }
      if (Math.abs(pts.length - N) <= 0.004 * N) break; a *= (pts.length / N) ** (1 / 3);
    }
    pts.sort((u, v) => u[3] - v[3]); N = pts.length;
    const find = v => { let lo = 0, hi = M; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (count[m] < v) lo = m; else hi = m; } return (lo + (v - count[lo]) / (count[hi] - count[lo])) / M; };
    const all = count[M], s = { n, gamma, N, x: new Float64Array(N), y: new Float64Array(N), z: new Float64Array(N), m: new Float64Array(N), A: new Float64Array(N), h: new Float64Array(N) }; let below = 0;
    for (let i = 0; i < N; i++) {
      const r = find(all * (i + 0.5) / N), f = r / pts[i][3], top = i === N - 1 ? 1 : p.mass(find(all * (i + 1) / N)), d = Math.max(p.density(r), 1e-5 * p.rho0); s.x[i] = pts[i][0] * f; s.y[i] = pts[i][1] * f; s.z[i] = pts[i][2] * f; s.m[i] = top - below; below = top;
      s.A[i] = p.K * d ** (1 + 1 / n - gamma); s.h[i] = Math.min(0.5, ETA * (s.m[i] / d) ** (1 / 3));
    }
    return s;
  }

  // ---- the gas ----
  const FIELDS = ['x', 'y', 'z', 'vx', 'vy', 'vz', 'm', 'h', 'A', 'rho', 'num', 'nh', 'rh', 'zt', 'cs', 'div', 'cur', 'dA', 'sig', 'ax', 'ay', 'az', 'fx', 'fy', 'fz', 'fphi', 'phi', 'wx', 'wy', 'wz', 'wA', 'al'];
  const KEEP = ['x', 'y', 'z', 'vx', 'vy', 'vz', 'm', 'h', 'A', 'rho', 'cs', 'div', 'cur', 'ax', 'ay', 'az', 'dA', 'sig', 'wx', 'wy', 'wz', 'wA', 'al'];     // reordered with the parcels
  // alpha, calm: the most and the least friction of a parcel. big: no parcel may grow beyond this h. A lone one far out would
  // otherwise swell until it touches 74 others, and slow everything down.
  function create(cap, options) {
    const s = Object.assign({ n: 0, cap, t: 0, steps: 0, k: 0, dt: 0, gamma: 5 / 3, alpha: 1.5, calm: 0.1, beta: 2, big: 1, courant: 0.3, every: 2, skin: 1.1, theta: 0.8, leaf: 4, points: [], swallowed: 0, swallowedMass: 0, lost: [0, 0], extra: null }, options);
    for (const f of FIELDS) s[f] = new Float64Array(cap);
    s.id = new Int32Array(cap); s.tag = new Int32Array(cap); s.first = new Int32Array(cap + 1); s.list = new Int32Array(cap * 48); s.ord = new Int32Array(cap); s.swap = new Float64Array(cap); s.swapI = new Int32Array(cap);
    s.I = new Float64Array(16 * cap); s.O = new Float64Array(12 * cap); return s;
  }
  // put a star into the gas: `model` from lattice() or settle(), scaled to its mass and radius
  function add(s, model, { mass = 1, radius = 1, at = [0, 0, 0], v = [0, 0, 0], tag = 0 } = {}) {
    const o = s.n, fA = mass ** (2 - s.gamma) * radius ** (3 * s.gamma - 4); if (o + model.N > s.cap) throw new Error('no room for this star');
    for (let i = 0; i < model.N; i++) { const j = o + i; s.x[j] = at[0] + radius * model.x[i]; s.y[j] = at[1] + radius * model.y[i]; s.z[j] = at[2] + radius * model.z[i]; s.vx[j] = v[0]; s.vy[j] = v[1]; s.vz[j] = v[2]; s.m[j] = mass * model.m[i]; s.h[j] = radius * model.h[i]; s.A[j] = fA * model.A[i]; s.id[j] = j; s.tag[j] = tag; s.al[j] = s.calm; s.div[j] = s.cur[j] = 0; }
    s.n += model.N; return s;
  }
  // a black hole or a star too small to resolve. eat: gas closer than this is swallowed, at the end of the group of steps in which it got
  // there; until then the pull on it is no stronger than at that distance. rs: with it, the pull is GM/(r - rs)^2
  const point = o => Object.assign({ m: 1, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, ax: 0, ay: 0, az: 0, soft: 0, eat: 0, rs: 0, fine: 1, tag: 1 }, o);      // fine: how much shorter than usual the steps close to it are

  // ---- tree: halve the parcels at the middle along the longest side, again and again. Node 1 is everything, node k has 2k and 2k+1 ----
  function middle(ord, key, lo, hi, k) {               // the k-th smallest in place, smaller ones before it
    while (lo < hi) {
      const p = key[ord[(lo + hi) >> 1]]; let i = lo, j = hi;
      while (i <= j) { while (key[ord[i]] < p) i++; while (key[ord[j]] > p) j--; if (i <= j) { const t = ord[i]; ord[i] = ord[j]; ord[j] = t; i++; j--; } }
      if (k <= j) hi = j; else if (k >= i) lo = i; else return;
    }
  }
  const NODE = 12, EXP = 20;      // per node: mass, centre, reach, largest h, six second moments; and a field expansion of 1 + 3 + 6 + 10 numbers
  function buildTree(s) {
    const n = s.n, { x, y, z, h, m, ord } = s; let depth = 0; while (n / (1 << depth) > s.leaf) depth++;
    const leaves = 1 << depth, nodes = 2 * leaves;
    if (!s.tree || s.tree.nodes !== nodes) s.tree = { nodes, leaves, lo: new Int32Array(nodes), hi: new Int32Array(nodes), c: new Float64Array(NODE * nodes), e: new Float64Array(EXP * nodes), pa: new Int32Array(8192), pb: new Int32Array(8192), stack: new Int32Array(4096), head: new Int32Array(leaves + 1), at: new Int32Array(leaves + 1), nb: new Int32Array(8192), run: new Int32Array(3 * leaves + 3) };
    const { lo, hi, c } = s.tree; for (let i = 0; i < n; i++) ord[i] = i;
    for (let base = 1; base <= leaves; base *= 2) for (let k = 0; k < base; k++) {
      const a = Math.floor(n * k / base), b = Math.floor(n * (k + 1) / base); lo[base + k] = a; hi[base + k] = b; if (base === leaves) continue;
      let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity, z0 = Infinity, z1 = -Infinity;
      for (let i = a; i < b; i++) { const p = ord[i], u = x[p], v = y[p], w = z[p]; if (u < x0) x0 = u; if (u > x1) x1 = u; if (v < y0) y0 = v; if (v > y1) y1 = v; if (w < z0) z0 = w; if (w > z1) z1 = w; }
      const ex = x1 - x0, ey = y1 - y0, ez = z1 - z0; middle(ord, ex >= ey && ex >= ez ? x : ey >= ez ? y : z, a, b - 1, Math.floor(n * (2 * k + 1) / (2 * base)));
    }
    for (const f of KEEP) { const a = s[f], t = s.swap; for (let i = 0; i < n; i++) t[i] = a[ord[i]]; for (let i = 0; i < n; i++) a[i] = t[i]; }
    for (const a of [s.id, s.tag]) { const t = s.swapI; for (let i = 0; i < n; i++) t[i] = a[ord[i]]; for (let i = 0; i < n; i++) a[i] = t[i]; }
    for (let k = nodes - 1; k >= 1; k--) {
      let M = 0, X = 0, Y = 0, Z = 0, H = 0, r2 = 0, a = 0, b = 0, d = 0, e = 0, f = 0, g = 0; const i0 = lo[k], i1 = hi[k], o = NODE * k;
      if (k >= leaves) { for (let i = i0; i < i1; i++) { const w = m[i]; M += w; X += w * x[i]; Y += w * y[i]; Z += w * z[i]; if (h[i] > H) H = h[i]; } X /= M; Y /= M; Z /= M; }
      else { const l = 2 * o, r = l + NODE, u = c[l], v = c[r]; M = u + v; X = (u * c[l + 1] + v * c[r + 1]) / M; Y = (u * c[l + 2] + v * c[r + 2]) / M; Z = (u * c[l + 3] + v * c[r + 3]) / M; H = Math.max(c[l + 5], c[r + 5]); for (let q = l; q <= r; q += NODE) { const w = c[q], u = c[q + 1] - X, v = c[q + 2] - Y, t = c[q + 3] - Z; a += c[q + 6] + w * u * u; b += c[q + 7] + w * v * v; d += c[q + 8] + w * t * t; e += c[q + 9] + w * u * v; f += c[q + 10] + w * u * t; g += c[q + 11] + w * v * t; } }
      for (let i = i0; i < i1; i++) { const u = x[i] - X, v = y[i] - Y, w = z[i] - Z, t = u * u + v * v + w * w; if (t > r2) r2 = t; if (k >= leaves) { const q = m[i]; a += q * u * u; b += q * v * v; d += q * w * w; e += q * u * v; f += q * u * w; g += q * v * w; } }
      c[o] = M; c[o + 1] = X; c[o + 2] = Y; c[o + 3] = Z; c[o + 4] = Math.sqrt(r2); c[o + 5] = H; c[o + 6] = a; c[o + 7] = b; c[o + 8] = d; c[o + 9] = e; c[o + 10] = f; c[o + 11] = g;
    }
  }
  const longer = (a, need) => { const b = new Int32Array(Math.max(need, 2 * a.length)); b.set(a); return b; };

  // ---- far gravity and the list of close pairs. Changes slowly, so it is refreshed only once every few steps ----
  function far(s) {
    buildTree(s);
    const n = s.n, { x, y, z, h, m, fx, fy, fz, fphi, first, I, O } = s, T = s.tree, { lo, hi, c, e, leaves, nodes, head, at } = T, open = 1 / (s.theta * s.theta), rim = 2 * s.skin;
    let { pa, pb, stack } = T, np = 0, sp = 2; e.fill(0); stack[0] = stack[1] = 1;
    while (sp > 0) {
      const B = stack[--sp], A = stack[--sp]; if (sp + 8 > stack.length) stack = T.stack = longer(stack, sp + 8); if (np + 1 > pa.length) { pa = T.pa = longer(pa, np + 1); pb = T.pb = longer(pb, np + 1); }
      if (A === B) { if (A >= leaves) { pa[np] = A - leaves; pb[np++] = (A - leaves) * 2; } else { const l = 2 * A, r = l + 1; stack[sp++] = r; stack[sp++] = r; stack[sp++] = l; stack[sp++] = r; stack[sp++] = l; stack[sp++] = l; } continue; }
      const a = NODE * A, b = NODE * B, X = c[a + 1] - c[b + 1], Y = c[a + 2] - c[b + 2], Z = c[a + 3] - c[b + 3], r2 = X * X + Y * Y + Z * Z, w = c[a + 4] + c[b + 4], reach = w + rim * Math.max(c[a + 5], c[b + 5]), apart = reach * reach < r2;
      if (apart && w * w * open < r2) {
        // the field of each cell in the other: derivatives of 1/r up to the third, times mass and second moments
        const i2 = 1 / r2, i1 = Math.sqrt(i2), i3 = i1 * i2, i5 = 3 * i3 * i2, i7 = 5 * i5 * i2, XX = X * X, YY = Y * Y, ZZ = Z * Z, dxx = i5 * XX - i3, dyy = i5 * YY - i3, dzz = i5 * ZZ - i3, dxy = i5 * X * Y, dxz = i5 * X * Z, dyz = i5 * Y * Z;
        const ux = i5 - i7 * XX, uy = i5 - i7 * YY, uz = i5 - i7 * ZZ, xxx = X * (ux + 2 * i5), yyy = Y * (uy + 2 * i5), zzz = Z * (uz + 2 * i5), xxy = Y * ux, xxz = Z * ux, xyy = X * uy, yyz = Z * uy, xzz = X * uz, yzz = Y * uz, xyz = -i7 * X * Y * Z;
        for (let side = 0; side < 2; side++) {
          const p = EXP * (side ? B : A), q = side ? a : b, M = c[q], k6 = c[q + 6], k7 = c[q + 7], k8 = c[q + 8], k9 = c[q + 9], k10 = c[q + 10], k11 = c[q + 11], sg = side ? -1 : 1, N = sg * M;
          const sx = k6 * X + k9 * Y + k10 * Z, sy = k9 * X + k7 * Y + k11 * Z, sz = k10 * X + k11 * Y + k8 * Z, rr = X * sx + Y * sy + Z * sz, tr = k6 + k7 + k8, k = sg * (0.5 * (i5 * tr - i7 * rr) - M * i3), g5 = sg * i5;
          e[p] += M * i1 + 0.5 * (i5 * rr - i3 * tr); e[p + 1] += k * X + g5 * sx; e[p + 2] += k * Y + g5 * sy; e[p + 3] += k * Z + g5 * sz;
          e[p + 4] += M * dxx; e[p + 5] += M * dyy; e[p + 6] += M * dzz; e[p + 7] += M * dxy; e[p + 8] += M * dxz; e[p + 9] += M * dyz;
          e[p + 10] += N * xxx; e[p + 11] += N * yyy; e[p + 12] += N * zzz; e[p + 13] += N * xxy; e[p + 14] += N * xxz; e[p + 15] += N * xyy; e[p + 16] += N * yyz; e[p + 17] += N * xzz; e[p + 18] += N * yzz; e[p + 19] += N * xyz;
        }
      } else if (A >= leaves && B >= leaves) { pa[np] = A - leaves; pb[np++] = (B - leaves) * 2 + (apart ? 1 : 0); }
      else if (B >= leaves || (A < leaves && c[a + 4] > c[b + 4])) { stack[sp++] = 2 * A + 1; stack[sp++] = B; stack[sp++] = 2 * A; stack[sp++] = B; }
      else { stack[sp++] = A; stack[sp++] = 2 * B + 1; stack[sp++] = A; stack[sp++] = 2 * B; }
    }
    // hand the expansions down, from each cell to its two halves, and at the bottom to the parcels
    for (let k = 1; k < nodes; k++) {
      const q = EXP * k, b = NODE * k, leaf = k >= leaves, i0 = leaf ? lo[k] : 0, i1 = leaf ? hi[k] : 2;
      const c0 = e[q], cx = e[q + 1], cy = e[q + 2], cz = e[q + 3], cxx = e[q + 4], cyy = e[q + 5], czz = e[q + 6], cxy = e[q + 7], cxz = e[q + 8], cyz = e[q + 9], xxx = e[q + 10], yyy = e[q + 11], zzz = e[q + 12], xxy = e[q + 13], xxz = e[q + 14], xyy = e[q + 15], yyz = e[q + 16], xzz = e[q + 17], yzz = e[q + 18], xyz = e[q + 19];
      for (let i = i0; i < i1; i++) {
        const o = NODE * (2 * k + i), X = (leaf ? x[i] : c[o + 1]) - c[b + 1], Y = (leaf ? y[i] : c[o + 2]) - c[b + 2], Z = (leaf ? z[i] : c[o + 3]) - c[b + 3];
        const txx = xxx * X + xxy * Y + xxz * Z, tyy = xyy * X + yyy * Y + yyz * Z, tzz = xzz * X + yzz * Y + zzz * Z, txy = xxy * X + xyy * Y + xyz * Z, txz = xxz * X + xyz * Y + xzz * Z, tyz = xyz * X + yyz * Y + yzz * Z;
        const sx = cxx * X + cxy * Y + cxz * Z, sy = cxy * X + cyy * Y + cyz * Z, sz = cxz * X + cyz * Y + czz * Z, ux = txx * X + txy * Y + txz * Z, uy = txy * X + tyy * Y + tyz * Z, uz = txz * X + tyz * Y + tzz * Z;
        const f = c0 + X * (cx + 0.5 * sx + ux / 6) + Y * (cy + 0.5 * sy + uy / 6) + Z * (cz + 0.5 * sz + uz / 6), gx = cx + sx + 0.5 * ux, gy = cy + sy + 0.5 * uy, gz = cz + sz + 0.5 * uz;
        if (leaf) { fx[i] = gx; fy[i] = gy; fz[i] = gz; fphi[i] = -f; }
        else { const p = EXP * (2 * k + i); e[p] += f; e[p + 1] += gx; e[p + 2] += gy; e[p + 3] += gz; e[p + 4] += cxx + txx; e[p + 5] += cyy + tyy; e[p + 6] += czz + tzz; e[p + 7] += cxy + txy; e[p + 8] += cxz + txz; e[p + 9] += cyz + tyz; for (let j = 10; j < 20; j++) e[p + j] += e[q + j]; }
      }
    }
    // neighbouring leaves: pairs within reach of each other go on the list, the others pull directly
    head.fill(0); for (let k = 0; k < np; k++) head[pa[k] + 1]++; for (let k = 0; k < leaves; k++) head[k + 1] += head[k]; if (T.nb.length < np) T.nb = longer(T.nb, np);
    const nb = T.nb; at.set(head); for (let k = 0; k < np; k++) nb[at[pa[k]]++] = pb[k];
    for (let i = 0, a = 0, b = 0; i < n; i++, a += 8, b += 4) { const r = rim * h[i]; I[a] = x[i]; I[a + 1] = y[i]; I[a + 2] = z[i]; I[a + 3] = m[i]; I[a + 4] = r * r; O[b] = O[b + 1] = O[b + 2] = O[b + 3] = 0; }
    let list = s.list, count = 0;
    for (let A = 0; A < leaves; A++) {
      const n0 = head[A], n1 = head[A + 1], i0 = lo[leaves + A], i1 = hi[leaves + A], size = i1 - i0; let room = 0;
      // partners come in rising order, so neighbours in the list are neighbours in memory: join them into runs [begin, end), sure or not
      let runs = 0; const run = T.run; for (let q = n0; q < n1; q++) { const v = nb[q], B = v >> 1, a = lo[leaves + B], b = hi[leaves + B], o = 3 * runs; if (!(v & 1)) room += b - a; if (runs > 0 && run[o - 2] === a && run[o - 1] === (v & 1)) run[o - 2] = b; else { run[o] = a; run[o + 1] = b; run[o + 2] = v & 1; runs++; } }
      if (count + size * room > list.length) list = s.list = longer(list, count + size * room);
      for (let i = i0; i < i1; i++) {
        first[i] = count; const o = 8 * i, xi = I[o], yi = I[o + 1], zi = I[o + 2], mi = I[o + 3], ri = I[o + 4]; let gx = 0, gy = 0, gz = 0, gp = 0;
        for (let q = 0; q < 3 * runs; q += 3) {
          const j1 = run[q + 1]; let j = run[q]; if (j <= i) j = i + 1;
          if (run[q + 2] === 1) for (; j < j1; j++) {
            const p = 8 * j, u = xi - I[p], v = yi - I[p + 1], w = zi - I[p + 2], i1 = 1 / Math.sqrt(u * u + v * v + w * w), i3 = i1 * i1 * i1, mj = I[p + 3], a = mj * i3, b = mi * i3, t = 4 * j;
            gx -= a * u; gy -= a * v; gz -= a * w; gp -= mj * i1; O[t] += b * u; O[t + 1] += b * v; O[t + 2] += b * w; O[t + 3] -= mi * i1;
          } else for (; j < j1; j++) {
            const p = 8 * j, u = xi - I[p], v = yi - I[p + 1], w = zi - I[p + 2], r2 = u * u + v * v + w * w, rj = I[p + 4]; if (2 * r2 < ri + rj + Math.abs(ri - rj)) { list[count++] = j; continue; }
            const i1 = 1 / Math.sqrt(r2), i3 = i1 * i1 * i1, mj = I[p + 3], a = mj * i3, b = mi * i3, t = 4 * j;
            gx -= a * u; gy -= a * v; gz -= a * w; gp -= mj * i1; O[t] += b * u; O[t + 1] += b * v; O[t + 2] += b * w; O[t + 3] -= mi * i1;
          }
        }
        const t = 4 * i; O[t] += gx; O[t + 1] += gy; O[t + 2] += gz; O[t + 3] += gp;
      }
    }
    first[n] = count; for (let i = 0, t = 0; i < n; i++, t += 4) { fx[i] += O[t]; fy[i] += O[t + 1]; fz[i] += O[t + 2]; fphi[i] += O[t + 3]; }
  }

  // ---- density: number density, density, and how both change with h; then one Newton step that brings h to ETA / num^(1/3) ----
  function density(s) {
    const n = s.n, { x, y, z, m, h, num, nh, rho, rh, zt, first, list, I, O } = s, last = CELLS - 1; let worst = 0;
    for (let i = 0, a = 0, b = 0; i < n; i++, a += 16, b += 12) { const u = 1 / h[i]; I[a] = x[i]; I[a + 1] = y[i]; I[a + 2] = z[i]; I[a + 3] = u * u * SCALE; I[a + 4] = m[i]; O[b] = 21 / 16; O[b + 1] = 63 / 16; O[b + 2] = 21 / 16 * m[i]; O[b + 3] = 63 / 16 * m[i]; O[b + 4] = 1.5 * m[i]; }   // each parcel's share of its own density
    for (let i = 0; i < n; i++) {
      const o = i << 4, xi = I[o], yi = I[o + 1], zi = I[o + 2], ia = I[o + 3], mi = I[o + 4]; let N = 0, Nh = 0, R = 0, Rh = 0, Q = 0;
      for (let p = first[i], end = first[i + 1]; p < end; p++) {
        const j = list[p] << 4, t = list[p] * 12, dx = xi - I[j], dy = yi - I[j + 1], dz = zi - I[j + 2], r2 = dx * dx + dy * dy + dz * dz, mj = I[j + 4];
        const a = r2 * ia, k = a | 0, u = (last - k) >> 31, ta = ((k & ~u) | (u & CELLS)) << 2, fa = a - k, b = r2 * I[j + 3], l = b | 0, v = (last - l) >> 31, tb = ((l & ~v) | (v & CELLS)) << 2, fb = b - l;
        const w0 = TAB[ta], g0 = TAB[ta + 1], k0 = TAB[ta + 3], Wa = w0 + fa * (TAB[ta + 4] - w0), Da = 3 * Wa + a * (g0 + fa * (TAB[ta + 5] - g0)) * (1 / SCALE), w1 = TAB[tb], g1 = TAB[tb + 1], k1 = TAB[tb + 3], Wb = w1 + fb * (TAB[tb + 4] - w1), Db = 3 * Wb + b * (g1 + fb * (TAB[tb + 5] - g1)) * (1 / SCALE);
        N += Wa; Nh += Da; R += mj * Wa; Rh += mj * Da; Q += mj * (k0 + fa * (TAB[ta + 7] - k0)); O[t] += Wb; O[t + 1] += Db; O[t + 2] += mi * Wb; O[t + 3] += mi * Db; O[t + 4] += mi * (k1 + fb * (TAB[tb + 7] - k1));
      }
      const t = 12 * i; O[t] += N; O[t + 1] += Nh; O[t + 2] += R; O[t + 3] += Rh; O[t + 4] += Q;
    }
    for (let i = 0, t = 0; i < n; i++, t += 12) {
      const u = 1 / h[i], k = u * u * u / PI, want = (ETA * u) ** 3, sl = -O[t + 1] * k * u, cap = 0.2 * h[i]; let f = 3 * want * u + sl; if (!(f > 0.3 * want * u)) f = 3 * Math.max(want, O[t] * k) * u + sl;      // far too many neighbours close by: this way h is sure to shrink
      let d = (want - O[t] * k) / f; if (!(Math.abs(d) < cap)) d = d < 0 ? -cap : cap; if (d > s.big - h[i]) d = Math.max(-cap, s.big - h[i]); if (Math.abs(d * u) > worst) worst = Math.abs(d * u);
      h[i] += d; nh[i] = sl; rh[i] = -O[t + 3] * k * u; rho[i] = O[t + 2] * k + rh[i] * d; zt[i] = O[t + 4] * u * u; num[i] = (ETA / h[i]) ** 3;
      const own = 21 / 16 / PI * m[i] / (h[i] * h[i] * h[i]); if (!(rho[i] > 0.5 * own)) rho[i] = own;      // never less than what the parcel itself brings, however far that step in h went
      if (h[i] >= s.big) { num[i] = O[t] * k; nh[i] = rh[i] = zt[i] = 0; }       // held at the largest size: its h no longer answers to its neighbours
    }
    return worst;
  }

  // ---- forces of close pairs: pressure, shock friction, softened gravity. Also the rates of squeezing and swirling ----
  function near(s) {
    const n = s.n, { x, y, z, vx, vy, vz, m, h, rho, num, nh, rh, zt, A, cs, ax, ay, az, dA, sig, div, cur, first, list, gamma, I, O } = s, g1 = gamma - 1, be = 0.5 * s.beta, last = CELLS - 1;
    for (let i = 0, a = 0, b = 0; i < n; i++, a += 16, b += 12) {
      const r = rho[i], heat = A[i] * Math.pow(r, g1), c = Math.sqrt(gamma * heat), w = m[i], pr = heat / r, u = 1 / h[i], u2 = u * u, d = Math.abs(div[i]); cs[i] = c;
      I[a] = x[i]; I[a + 1] = y[i]; I[a + 2] = z[i]; I[a + 3] = u2 * SCALE; I[a + 4] = w; I[a + 5] = vx[i]; I[a + 6] = vy[i]; I[a + 7] = vz[i];
      I[a + 8] = w * pr; const om = 3 * num[i] + h[i] * nh[i]; I[a + 9] = om > 0.3 * num[i] ? -h[i] / om * w * (pr * rh[i] + 0.5 * zt[i]) : 0;   // the push through the density, and through the change of h. In a tight clump of a few parcels h has no right size and om can fall to zero or below: without the second push then
      I[a + 10] = c; I[a + 11] = 1 / r; const calm = d / (d + cur[i] + 1e-4 * c * u); I[a + 12] = calm; I[a + 13] = u2 * u2 * u / PI; I[a + 14] = 0.5 * s.al[i] * calm * c;
      O[b] = O[b + 1] = O[b + 2] = O[b + 3] = O[b + 4] = O[b + 5] = O[b + 6] = O[b + 7] = 0; O[b + 8] = c;
    }
    for (let i = 0; i < n; i++) {
      const o = i << 4, xi = I[o], yi = I[o + 1], zi = I[o + 2], ia = I[o + 3], mi = I[o + 4], ui = I[o + 5], vi = I[o + 6], wi = I[o + 7], pi = I[o + 8], ei = I[o + 9], ci = I[o + 10], ri = I[o + 11], bi = I[o + 12], ki = I[o + 13], li = I[o + 14]; let sx = 0, sy = 0, sz = 0, heat = 0, fast = ci, D = 0, X = 0, Y = 0, Z = 0;
      for (let p = first[i], end = first[i + 1]; p < end; p++) {
        const j = list[p] << 4, t = list[p] * 12, dx = xi - I[j], dy = yi - I[j + 1], dz = zi - I[j + 2], r2 = dx * dx + dy * dy + dz * dz, mj = I[j + 4], ir = 1 / Math.sqrt(r2);
        const a = r2 * ia, k = a | 0, u = (last - k) >> 31, ta = ((k & ~u) | (u & CELLS)) << 2, fa = a - k, b = r2 * I[j + 3], l = b | 0, v = (last - l) >> 31, tb = ((l & ~v) | (v & CELLS)) << 2, fb = b - l;
        const g0 = TAB[ta + 1], s0 = TAB[ta + 2], g2 = TAB[tb + 1], s2 = TAB[tb + 2], Wa = (g0 + fa * (TAB[ta + 5] - g0)) * ki, Wb = (g2 + fb * (TAB[tb + 5] - g2)) * I[j + 13], S = s0 + fa * (TAB[ta + 6] - s0) + s2 + fb * (TAB[tb + 6] - s2);
        const du = ui - I[j + 5], dv = vi - I[j + 6], dw = wi - I[j + 7], vd = du * dx + dv * dy + dw * dz, vr = vd * ir, w = 0.5 * (vr - Math.abs(vr)), cc = ci + I[j + 10], F = (be * (bi + I[j + 12]) * w - li - I[j + 14]) * w * 0.25 * (ri + I[j + 11]) * (Wa + Wb), q = 0.5 * F * w * r2 * ir, v2 = 0.5 * cc - w;
        const kx = dv * dz - dw * dy, ky = dw * dx - du * dz, kz = du * dy - dv * dx; D += vd * Wa; X += kx * Wa; Y += ky * Wa; Z += kz * Wa; O[t + 4] += vd * Wb; O[t + 5] += kx * Wb; O[t + 6] += ky * Wb; O[t + 7] += kz * Wb;
        heat += mj * q; O[t + 3] += mi * q; fast = 0.5 * (fast + v2 + Math.abs(fast - v2)); const f8 = O[t + 8]; O[t + 8] = 0.5 * (f8 + v2 + Math.abs(f8 - v2));
        const G = mi * mj * (0.5 * S * ir * ir * ir + F) + (pi * mj + ei) * Wa + (I[j + 8] * mi + I[j + 9]) * Wb, tx = G * dx, ty = G * dy, tz = G * dz; sx -= tx; sy -= ty; sz -= tz; O[t] += tx; O[t + 1] += ty; O[t + 2] += tz;
      }
      const t = 12 * i; O[t] += sx; O[t + 1] += sy; O[t + 2] += sz; O[t + 3] += heat; O[t + 4] += D; O[t + 5] += X; O[t + 6] += Y; O[t + 7] += Z; if (fast > O[t + 8]) O[t + 8] = fast;
    }
    for (let i = 0, t = 0; i < n; i++, t += 12) { const w = 1 / m[i], k = 1 / Math.max(num[i] + h[i] * nh[i] / 3, 0.1 * num[i]); ax[i] = O[t] * w; ay[i] = O[t + 1] * w; az[i] = O[t + 2] * w; dA[i] = O[t + 3] * g1 * Math.pow(rho[i], -g1); div[i] = -k * O[t + 4]; cur[i] = Math.abs(k) * Math.sqrt(O[t + 5] ** 2 + O[t + 6] ** 2 + O[t + 7] ** 2); sig[i] = O[t + 8]; }
    for (const p of s.points) p.ax = p.ay = p.az = 0;
    for (const p of s.points) {
      const M = p.m, rs = p.rs, e2 = p.soft * p.soft; let sx = 0, sy = 0, sz = 0;
      for (let i = 0; i < n; i++) { const dx = x[i] - p.x, dy = y[i] - p.y, dz = z[i] - p.z, r = Math.sqrt(dx * dx + dy * dy + dz * dz + e2), u = Math.max(Math.max(r, p.eat) - rs, 0.1 * rs), g = 1 / (u * u * r), a = M * g, b = m[i] * g; ax[i] -= a * dx; ay[i] -= a * dy; az[i] -= a * dz; sx += b * dx; sy += b * dy; sz += b * dz; }
      p.ax += sx; p.ay += sy; p.az += sz;
      for (const o of s.points) if (o !== p) { const dx = o.x - p.x, dy = o.y - p.y, dz = o.z - p.z, r2 = dx * dx + dy * dy + dz * dz + (p.soft + o.soft) ** 2, g = o.m / (r2 * Math.sqrt(r2)); p.ax += g * dx; p.ay += g * dy; p.az += g * dz; }
    }
    if (s.extra) s.extra(s);
  }

  // ---- time ----
  function stepSize(s) {                               // no signal may cross more than a part of a parcel, no push may move it by more
    const n = s.n, { h, sig, ax, ay, az, fx, fy, fz, x, y, z } = s, C = s.courant; let a = Infinity, b = Infinity;
    for (let i = 0; i < n; i++) { const u = h[i] / sig[i], X = ax[i] + fx[i], Y = ay[i] + fy[i], Z = az[i] + fz[i], v = h[i] * h[i] / (X * X + Y * Y + Z * Z); if (u < a) a = u; if (v < b) b = v; }
    let dt = C * Math.min(a, Math.sqrt(Math.sqrt(b)));
    // two stars about to touch: before they do, no parcel knows how fast the other star is coming
    { const V = [0, 0, 0, 0, 0, 0], M = [0, 0]; let H = 0; for (let i = 0; i < n; i++) { const g = s.tag[i] ? 1 : 0, w = s.m[i]; M[g] += w; V[3 * g] += w * s.vx[i]; V[3 * g + 1] += w * s.vy[i]; V[3 * g + 2] += w * s.vz[i]; H += w * h[i]; }
      if (M[0] > 0 && M[1] > 0) dt = Math.min(dt, C * H / (M[0] + M[1]) / Math.hypot(V[0] / M[0] - V[3] / M[1], V[1] / M[0] - V[4] / M[1], V[2] / M[0] - V[5] / M[1])); }
    for (const p of s.points) { let near = Infinity; for (let i = 0; i < n; i++) { const X = x[i] - p.x, Y = y[i] - p.y, Z = z[i] - p.z, r2 = X * X + Y * Y + Z * Z; if (r2 < near) near = r2; } const r = Math.max(Math.sqrt(near + p.soft * p.soft), p.eat, 1e-9), u = Math.max(r - p.rs, 0.1 * p.rs); dt = Math.min(dt, C * p.fine * Math.sqrt(r * u * u / p.m)); }
    return dt;
  }
  function begin(s) {                                  // find every h, then the first forces
    s.k = 0; for (let i = 0; i < s.n; i++) s.div[i] = s.cur[i] = 0;
    far(s); for (let go = 0; go < 80; go++) { const w = density(s); if (w > 0.03) far(s); else if (w < 1e-6) break; }
    far(s); density(s); near(s); near(s); s.dt = stepSize(s); return s;
  }
  // Gas inside a hole's reach joins the hole, with its momentum. lost: what that takes, all at once, from the sums of m (x vx - y vy) and
  // m (x vy + y vx) over everything, so that whoever follows those sums (Crash.swing) can tell a swallowing from a push
  function swallow(s) {
    const { x, y, z, vx, vy, vz, m } = s;
    for (const p of s.points) if (p.eat > 0) for (let i = 0; i < s.n; i++) {
      const X = x[i] - p.x, Y = y[i] - p.y, Z = z[i] - p.z; if (X * X + Y * Y + Z * Z >= p.eat * p.eat) continue;
      const w = m[i], M = p.m + w, u = p.m * w / M, a = vx[i] - p.vx, b = vy[i] - p.vy; s.lost[0] += u * (X * a - Y * b); s.lost[1] += u * (X * b + Y * a); p.x += X * w / M; p.y += Y * w / M; p.z += Z * w / M; p.vx += (vx[i] - p.vx) * w / M; p.vy += (vy[i] - p.vy) * w / M; p.vz += (vz[i] - p.vz) * w / M; p.m = M; s.swallowed++; s.swallowedMass += w;
      const j = --s.n; for (const f of KEEP) s[f][i] = s[f][j]; s.id[i] = s.id[j]; s.tag[i] = s.tag[j]; i--;
    }
  }
  // Far gravity and the list of close pairs serve a whole group of `every` steps. Both are taken where the parcels will be in
  // the MIDDLE of the group, so the held pull is neither early nor late, and no pair is ever counted in both lists or in none.
  function ahead(s) {
    const { x, y, z, vx, vy, vz, ax, ay, az, fx, fy, fz, wx, wy, wz } = s, n = s.n, t = 0.5 * s.every * s.dt, t2 = 0.5 * t * t;
    for (let i = 0; i < n; i++) { wx[i] = x[i]; wy[i] = y[i]; wz[i] = z[i]; x[i] += t * vx[i] + t2 * (ax[i] + fx[i]); y[i] += t * vy[i] + t2 * (ay[i] + fy[i]); z[i] += t * vz[i] + t2 * (az[i] + fz[i]); }
    far(s); for (let i = 0; i < n; i++) { x[i] = wx[i]; y[i] = wy[i]; z[i] = wz[i]; }
  }
  // One step of leapfrog: half a move, a whole push, half a move. In this order every push belongs to one group and so to one
  // list of pairs; with the push split in two halves, pairs that change lists would lose a little energy each time.
  // damp > 0 is only for settling a star.
  function step(s, damp) {
    const { x, y, z, vx, vy, vz, h, A, ax, ay, az, dA, div, wx, wy, wz, wA, fx, fy, fz } = s;
    if (s.k === 0) { if (s.points.length) swallow(s); ahead(s); }
    const n = s.n, dt = s.dt, hd = 0.5 * dt, f = damp ? Math.exp(-damp * dt) : 1;
    for (let i = 0; i < n; i++) {
      const a = vx[i], b = vy[i], c = vz[i], e = A[i]; wx[i] = a; wy[i] = b; wz[i] = c; wA[i] = e; x[i] += hd * a; y[i] += hd * b; z[i] += hd * c;
      vx[i] = a + hd * (ax[i] + fx[i]); vy[i] = b + hd * (ay[i] + fy[i]); vz[i] = c + hd * (az[i] + fz[i]); A[i] = e + hd * dA[i]; h[i] *= 1 + Math.max(-0.1, Math.min(0.1, dt * div[i] / 3));   // guesses for the middle of the step: friction and heating need them
    }
    for (const p of s.points) { p.x += hd * p.vx; p.y += hd * p.vy; p.z += hd * p.vz; }
    density(s); near(s);
    for (let i = 0; i < n; i++) {
      const a = (wx[i] + dt * (ax[i] + fx[i])) * f, b = (wy[i] + dt * (ay[i] + fy[i])) * f, c = (wz[i] + dt * (az[i] + fz[i])) * f;
      vx[i] = a; vy[i] = b; vz[i] = c; A[i] = wA[i] + dt * dA[i]; x[i] += hd * a; y[i] += hd * b; z[i] += hd * c;
    }
    // friction rises where gas is squeezed and dies away within a few parcel sizes behind the shock
    { const { al, cs } = s; for (let i = 0; i < n; i++) { const q = Math.max(-div[i], 0), out = 0.1 * cs[i] / h[i]; al[i] = (al[i] + dt * (s.alpha * q + s.calm * out)) / (1 + dt * (q + out)); } }
    for (const p of s.points) { p.vx += dt * p.ax; p.vy += dt * p.ay; p.vz += dt * p.az; p.x += hd * p.vx; p.y += hd * p.vy; p.z += hd * p.vz; }
    s.t += dt; s.steps++; if (++s.k === s.every) { s.k = 0; s.dt = Math.min(stepSize(s), 1.15 * dt); }
    return dt;
  }

  // ---- a settled star: the lattice, let go with a brake until it rests. settling() does it in slices, settle() at once ----
  function settling(n, N, gamma, time = 5) {
    const model = lattice(n, N, gamma), s = create(model.N, { gamma }); add(s, model); begin(s);
    return { s, model, get done() { return s.t >= time && s.k === 0; }, step() { step(s, 2.5); }, take() { for (let i = 0; i < s.n; i++) { const j = s.id[i]; model.x[j] = s.x[i]; model.y[j] = s.y[i]; model.z[j] = s.z[i]; model.h[j] = s.h[i]; } return model; } };
  }
  function settle(n, N, gamma, time) { const w = settling(n, N, gamma, time); while (!w.done) w.step(); return w.take(); }

  // ---- what the gas is doing ----
  function potential(s) {                              // each parcel's potential from all the gas and every point
    const n = s.n, { x, y, z, m, h, fphi, phi: out, first, list } = s; for (let i = 0; i < n; i++) out[i] = fphi[i] - 1.5 * m[i] / h[i];
    for (let i = 0; i < n; i++) for (let p = first[i]; p < first[i + 1]; p++) { const j = list[p], r = Math.sqrt((x[i] - x[j]) ** 2 + (y[i] - y[j]) ** 2 + (z[i] - z[j]) ** 2), f = 0.5 * (phi(r / h[i]) / h[i] + phi(r / h[j]) / h[j]); out[i] += m[j] * f; out[j] += m[i] * f; }
    return out;
  }
  const pull = (p, r) => -p.m / Math.max(Math.sqrt(r * r + p.soft * p.soft) - p.rs, 0.1 * p.rs || 1e-9);
  function totals(s) {                                 // energy (kinetic, heat, gravity), momentum, spin about the origin
    if (s.k === 0) { far(s); density(s); }             // density and pull where the parcels are now, not half a step ago. Only between groups of steps
    const { x, y, z, vx, vy, vz, m, A, rho } = s, g1 = s.gamma - 1, f = potential(s); let K = 0, U = 0, W = 0, M = 0, px = 0, py = 0, pz = 0, lx = 0, ly = 0, lz = 0;
    const move = (w, a, b, c, u, v, q) => { M += w; K += 0.5 * w * (u * u + v * v + q * q); px += w * u; py += w * v; pz += w * q; lx += w * (b * q - c * v); ly += w * (c * u - a * q); lz += w * (a * v - b * u); };
    for (let i = 0; i < s.n; i++) { move(m[i], x[i], y[i], z[i], vx[i], vy[i], vz[i]); U += m[i] * A[i] * rho[i] ** g1 / g1; W += 0.5 * m[i] * f[i]; for (const p of s.points) W += m[i] * pull(p, Math.hypot(x[i] - p.x, y[i] - p.y, z[i] - p.z)); }
    for (const p of s.points) { move(p.m, p.x, p.y, p.z, p.vx, p.vy, p.vz); for (const q of s.points) if (q !== p) W -= 0.5 * p.m * q.m / Math.hypot(p.x - q.x, p.y - q.y, p.z - q.z, p.soft + q.soft); }
    return { K, U, W, E: K + U + W, M, P: [px, py, pz], L: [lx, ly, lz] };
  }

  return { ETA, W, slope, inside, phi, phiH, polytrope, lattice, create, add, point, begin, step, far, density, near, stepSize, swallow, settling, settle, potential, totals };
});

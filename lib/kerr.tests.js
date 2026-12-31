/* Self-checks of lib/kerr.js, shared by two runners:

     node tests/selftest.js     the gate; it must end with the line "SPACE GATE: OK"
     the black hole page        its "Self-check" section runs the same list on the reader's own device

   Each check compares the library with something it shares no code with: the equation that defines a quantity, a
   conservation law, a slower direct calculation, or a textbook number. A check returns a short text saying what it
   measured, and throws if that is out of bounds. Checks that take a while are generators that yield now and then, so
   a page can spread the work over many frames; run(check) simply runs one to the end.

   In a browser this defines window.KerrTests; in Node it is module.exports. */
(function (root, factory) {
  const node = typeof module === 'object' && module.exports;
  const api = factory(node ? require('./kerr.js') : root.Kerr);
  if (node) module.exports = api; else root.KerrTests = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function (K) {
  'use strict';
  const SPINS = [0, 0.5, 0.9, 0.998];
  const checks = [];
  const check = (group, name, run) => checks.push({ group, name, run });

  // ---------- small tools ----------
  const fail = msg => { throw new Error(msg); };
  const sci = x => (x === 0 ? '0' : x.toExponential(1));
  const rel = (got, want) => Math.abs(got - want) / Math.abs(want);
  const norm = v => Math.hypot(...v), gap = (u, v) => Math.hypot(...u.map((x, i) => x - v[i]));
  // Keeps the worst difference a check sees. done(limit) throws if that is over the limit, else returns it as text.
  function tally() {
    let worst = 0, where = '';
    return {
      // Written so that a result that is not a number is kept, and stays kept whatever is added after it.
      add(err, label) {
        if (typeof err !== 'number') err = NaN;
        if (worst === worst && !(err <= worst)) { worst = err; where = label; }
      },
      done(limit, what = 'largest difference') {
        if (!(worst <= limit)) fail(`${what} ${sci(worst)} (${where}), limit ${sci(limit)}`);
        return `${what} ${sci(worst)}`;
      },
    };
  }
  // a repeatable stream of random numbers in [0, 1)
  const random = seed => () => {
    seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
  const unit = rnd => { const y = 2 * rnd() - 1, ph = 2 * Math.PI * rnd(), q = Math.sqrt(1 - y * y); return [q * Math.cos(ph), y, q * Math.sin(ph)]; };
  // integral of f over [lo, hi]: 5-point Gauss-Legendre on n equal panels
  const GL5 = [[0, 0.5688888888888889], [0.5384693101056831, 0.47862867049936647], [-0.5384693101056831, 0.47862867049936647],
    [0.906179845938664, 0.23692688505618908], [-0.906179845938664, 0.23692688505618908]];
  function integrate(f, lo, hi, n = 200) {
    const w = (hi - lo) / n; let s = 0;
    for (let i = 0; i < n; i++) { const c = lo + (i + 0.5) * w; for (const [x, wt] of GL5) s += wt * f(c + 0.5 * w * x); }
    return s * w / 2;
  }
  // run a check to the end, whether it is a plain function or a generator
  function run(c) {
    const out = c.run();
    if (!out || typeof out.next !== 'function') return out;
    let step; while (!(step = out.next()).done); return step.value;
  }

  // ---------- exact results the library does not use ----------
  // Edge of the shadow for an observer hovering on the equator at Boyer-Lindquist radius r: the angle between the
  // direction straight at the hole and the light that just skims the circular orbit of the given sense.
  // From the observer's own frame: sin(angle) = (b + 2a / (r - 2)) (1 - 2/r) / sqrt(r^2 - 2r + a^2).
  function equatorialEdge(a, r, sense) {
    const s = Math.abs(K.bPhoton(a, sense) + 2 * a / (r - 2)) * (1 - 2 / r) / Math.sqrt(r * r - 2 * r + a * a);
    return r > K.rPhoton(a, sense) ? Math.asin(s) : Math.PI - Math.asin(s);
  }
  // The same for an observer hovering on the spin axis at radius r, where the shadow is a circle. The light that
  // matters circles over the poles at the radius rp solving rp^3 - 3 rp^2 + a^2 rp + a^2 = 0, with Carter constant
  // Q = rp^2 (rp + 3) / (rp - 1); then sin(angle) = sqrt((Q + a^2)(r^2 - 2r + a^2)) / (r^2 + a^2).
  function polarEdge(a, r) {
    let lo = 2, hi = 3;
    for (let i = 0; i < 80; i++) { const m = (lo + hi) / 2; if (m ** 3 - 3 * m * m + a * a * m + a * a < 0) lo = m; else hi = m; }
    const rp = (lo + hi) / 2, Q = rp * rp * (rp + 3) / (rp - 1);
    return Math.asin(Math.sqrt((Q + a * a) * (r * r - 2 * r + a * a)) / (r * r + a * a));
  }
  // Gas on a circular orbit at radius r, straight from the metric: its 4-velocity lies along d/dt + W d/dphi.
  function orbitFromMetric(r, a) {
    const rho = Math.sqrt(r * r + a * a), x = [rho * Math.cos(0.7), 0, rho * Math.sin(0.7)], W = K.diskOmega(r, a);
    const m = K.metric(x, a), T = [1, 0, 0, 0], PHI = [0, x[2], 0, -x[0]], k = [1, W * x[2], 0, -W * x[0]];
    const ut = 1 / Math.sqrt(-m.g(k, k)), low = m.lower(k.map(c => c * ut));
    return { W, ut, E: -low[0], L: low[1] * x[2] - low[3] * x[0], gtt: m.g(T, T), gtp: m.g(T, PHI), gpp: m.g(PHI, PHI) };
  }
  // The three things a light ray keeps: the Hamiltonian (zero for light), its angular momentum about the spin axis and
  // Carter's constant Q = p_theta^2 + cos^2(theta) (L^2 / sin^2(theta) - a^2 E^2). Null close to the axis, where Q is 0/0.
  function constants(x, p, pt, a) {
    const m = K.metric(x, a), cos = x[1] / m.r, sin2 = 1 - cos * cos; if (sin2 < 1e-3) return null;
    const P = [pt, ...p], L = x[2] * p[0] - x[0] * p[2], sin = Math.sqrt(sin2);
    const pth = cos / sin * (x[0] * p[0] + x[2] * p[2]) - m.r * sin * p[1];
    return { H: 0.5 * m.gInv(P, P), L, Q: pth * pth + cos * cos * (L * L / sin2 - a * a * pt * pt) };
  }

  // ---------- the shadow's edge, by tracing ----------
  const equatorView = (a, dist) => K.view({ az: 0.3, el: 0, dist, fov: 55, a });
  const poleView = (a, dist) => K.viewAt([0, 2 * dist, 0], [[0, -1, 0], [1, 0, 0], [0, 0, 1]], 1, a);
  // Angle between straight ahead and the edge of the shadow, to the right (side = +1) or left (-1) of the view centre,
  // found with the library's reference tracer by halving the interval. Results are remembered under `key`.
  const edges = new Map();
  function* edgeSteps(v, side, key) {
    if (edges.has(key)) return edges.get(key);
    const dark = th => K.trace(K.launch(v, [side * Math.sin(th), 0, Math.cos(th)]), v.a).fate !== 'escaped';
    if (!dark(0)) fail('the centre of the view is not inside the shadow');
    let lo = 0, hi = Math.PI;                                    // straight ahead falls in; straight behind escapes
    for (let i = 0; i < 30; i++) { const mid = (lo + hi) / 2; if (dark(mid)) lo = mid; else hi = mid; yield; }
    edges.set(key, (lo + hi) / 2);
    return (lo + hi) / 2;
  }

  // =====================================================================================================================
  check('Geometry', 'Horizon, light orbits and innermost stable orbits solve their defining equations', () => {
    const t = tally();
    for (const a of SPINS) {
      const rp = K.rHorizon(a); t.add(Math.abs(rp * rp - 2 * rp + a * a), `horizon, spin ${a}`);
      for (const s of [1, -1]) {
        const xp = Math.sqrt(K.rPhoton(a, s)), xi = Math.sqrt(K.rIsco(a, s));
        t.add(Math.abs(xp ** 3 - 3 * xp + 2 * s * a) / xp ** 3, `light orbit, spin ${a}, sense ${s}`);
        t.add(Math.abs(xi ** 4 - 6 * xi * xi + 8 * s * a * xi - 3 * a * a) / xi ** 4, `innermost stable orbit, spin ${a}, sense ${s}`);
      }
    }
    return t.done(1e-10, 'largest leftover');
  });

  check('Geometry', 'Light on a circular orbit has exactly the angular momentum that stalls it there', () => {
    const t = tally();
    for (const a of SPINS) for (const s of [1, -1]) {
      // radial motion of light in the equatorial plane: r^4 (dr/dl)^2 = R = P^2 - D (b - a)^2; a circular orbit needs R = R' = 0
      const r = K.rPhoton(a, s), b = K.bPhoton(a, s), D = r * r - 2 * r + a * a, P = r * r + a * a - a * b;
      t.add(Math.abs(P * P - D * (b - a) ** 2) / r ** 4, `R, spin ${a}, sense ${s}`);
      t.add(Math.abs(4 * r * P - (2 * r - 2) * (b - a) ** 2) / r ** 3, `R', spin ${a}, sense ${s}`);
    }
    return t.done(1e-10, 'largest leftover');
  });

  check('Geometry', "The hovering camera's frame is orthonormal and its rays are light-like", () => {
    const t = tally(), rnd = random(1);
    for (let i = 0; i < 80; i++) {
      const a = SPINS[i % 4], v = K.view({ az: 6.28 * rnd(), el: 3 * rnd() - 1.5, dist: 1.6 + 78 * rnd() ** 2, fov: 20 + 80 * rnd(), a });
      const m = K.metric(v.camM, a), frame = [v.u4, v.er, v.eu, v.ef], want = [-1, 1, 1, 1];
      for (let j = 0; j < 4; j++) for (let k = 0; k <= j; k++) t.add(Math.abs(m.gInv(frame[j], frame[k]) - (j === k ? want[j] : 0)), `frame, spin ${a}`);
      const ray = K.launch(v, K.screenDir(v, rnd() - 0.5, rnd() - 0.5)), P = [ray.pt, ...ray.p];
      t.add(Math.abs(m.gInv(P, P)), `ray, spin ${a}`);
      // a hovering observer's clock runs slow by sqrt(-g_tt), with g_tt taken straight from the metric
      t.add(rel(v.slow, 1 / Math.sqrt(-m.g([1, 0, 0, 0], [1, 0, 0, 0]))), `clock rate, spin ${a}`);
    }
    return t.done(1e-10);
  });

  check('Light', 'The ray equations are the derivatives of the Hamiltonian (by finite differences)', () => {
    const t = tally(), rnd = random(2);
    const ham = (x, p, pt, a) => { const P = [pt, ...p]; return 0.5 * K.metric(x, a).gInv(P, P); };
    for (let i = 0; i < 240; i++) {
      const a = SPINS[i % 4], x = unit(rnd).map(c => c * (2.3 + 40 * rnd() ** 2)), p = unit(rnd).map(c => c * (0.5 + rnd())), pt = 0.5 + rnd();
      const d = K.kerrD(x, p, pt, a), fdx = [], fdp = [], h = 1e-5;
      for (let j = 0; j < 3; j++) {
        const up = v => v.map((c, k) => c + (k === j ? h : 0)), dn = v => v.map((c, k) => c - (k === j ? h : 0));
        fdx.push((ham(x, up(p), pt, a) - ham(x, dn(p), pt, a)) / (2 * h));
        fdp.push(-(ham(up(x), p, pt, a) - ham(dn(x), p, pt, a)) / (2 * h));
      }
      t.add(gap(d.dx, fdx) / norm(fdx), `position rate, spin ${a}`);
      t.add(gap(d.dp, fdp) / Math.max(norm(fdp), 1e-3), `momentum rate, spin ${a}`);
    }
    return t.done(1e-7);
  });

  check('Light', 'Rays keep their energy condition, angular momentum and Carter constant', function* () {
    const H = tally(), L = tally(), Q = tally(); let n = 0;
    for (const a of [0.5, 0.998]) for (const [el, dist] of [[0.14, 22], [0.9, 4], [-0.5, 9]]) {
      const v = K.view({ az: 0.6, el, dist, fov: 70, a });
      for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) {
        const ray = K.launch(v, K.screenDir(v, (i - 1.5) * 0.3, (j - 1.5) * 0.17)), tag = `spin ${a}, from ${dist} rs`; let first = null;
        K.trace(ray, a, { onStep: (x, r, p) => {
          const c = constants(x, p, ray.pt, a); if (!c) return;
          if (!first) { first = c; first.scale = Math.abs(c.Q) + c.L * c.L + ray.pt * ray.pt; return; }
          H.add(Math.abs(c.H) / (ray.pt * ray.pt + p[0] * p[0] + p[1] * p[1] + p[2] * p[2]), tag); L.add(Math.abs(c.L - first.L) / Math.sqrt(first.scale), tag); Q.add(Math.abs(c.Q - first.Q) / first.scale, tag);
        } });
        n++; yield;
      }
    }
    return `${n} rays: ${H.done(5e-6, 'energy condition drifts by')}, ${L.done(5e-6, 'angular momentum by')}, ${Q.done(5e-6, 'Carter constant by')}`;
  });

  for (const dist of [22, 3])
    check('Shadow', `Width of the shadow seen from the equator at ${dist} rs matches the exact formula`, function* () {
      const t = tally();
      for (const a of SPINS) {
        const v = equatorView(a, dist), r = Math.sqrt((2 * dist) ** 2 - a * a);
        const right = yield* edgeSteps(v, 1, `eq/${a}/${dist}/1`), left = yield* edgeSteps(v, -1, `eq/${a}/${dist}/-1`);
        t.add(rel(right + left, equatorialEdge(a, r, 1) + equatorialEdge(a, r, -1)), `spin ${a}`);
        // light passing against the spin is captured from further out: that is the wide side, on the right of this view
        if (a > 0 && !(right > left)) fail(`spin ${a}: the flattened side of the shadow is on the wrong side`);
      }
      return t.done(3e-5);
    });

  for (const dist of [22, 3])
    check('Shadow', `Radius of the shadow seen from above the pole at ${dist} rs matches the exact formula`, function* () {
      const t = tally();
      for (const a of SPINS) t.add(rel(yield* edgeSteps(poleView(a, dist), 1, `pole/${a}/${dist}`), polarEdge(a, 2 * dist)), `spin ${a}`);
      return t.done(2e-6);
    });

  // ---------- light in the equator: the exact results behind the ray lab ----------
  // Bend of light from far away that turns back, straight from the equations of motion in the usual (Boyer-Lindquist)
  // coordinates: twice the integral of d(angle)/du from u = 0 to the turning point, minus pi. The turning point is found by
  // stepping and halving, and the integral is done with the tanh-sinh rule in t = distance from it, so that the endpoint,
  // where the integrand is infinite, needs no special treatment. The library solves a cubic and substitutes instead.
  function bendByIntegral(b, a) {
    const p2 = a * a - b * b, p3 = 2 * (b - a) ** 2, P = u => 1 + p2 * u * u + p3 * u ** 3;
    let lo = 0, hi = 0; while (P(hi) > 0) { lo = hi; hi += 1e-3 / Math.abs(b); if (hi > 1) return NaN; }
    for (let i = 0; i < 60; i++) { const m = (lo + hi) / 2; if (P(m) > 0) lo = m; else hi = m; }
    const c1 = -(2 * p2 * lo + 3 * p3 * lo * lo), c2 = p2 + 3 * p3 * lo, h = 0.04; let sum = 0;   // P = c1 t + c2 t^2 - p3 t^3
    for (let i = -110; i <= 110; i++) {
      const s = i * h, q = 1 / (1 + Math.exp(-Math.PI * Math.sinh(s))), t = lo * q, u = lo - t;
      const rate = (b * (1 - 2 * u) + 2 * a * u) / (1 - 2 * u + a * a * u * u) / Math.sqrt(t * (c1 + t * (c2 - t * p3)));
      sum += rate * lo * q * (1 - q) * Math.PI * Math.cosh(s) * h;
    }
    return 2 * Math.abs(sum) - Math.PI;
  }
  // Light fired forward in time in the equator plane from [x, 0, z], tilted by "tilt" from straight along the circle (0 =
  // with the spin, pi/2 = at the hole) or, for a far-away start, straight along +x. Followed by the general 3D tracer, with
  // the angle it travels, its change of direction and its smallest radius all measured from the positions along the path.
  function traceInPlane(a, x, z, tilt, frac) {
    const s = Math.hypot(x, z), far = tilt === null;
    const v = K.viewAt([x, 0, z], far ? [[1, 0, 0], [0, 0, 1], [0, 1, 0]] : [[z / s, 0, -x / s], [-x / s, 0, -z / s], [0, 1, 0]], 1, -a);
    const ray = K.launch(v, far ? [0, 0, 1] : [Math.sin(tilt), 0, Math.cos(tilt)]), at = []; let angle = 0, bend = 0, low = 0;
    const turned = (p, q) => Math.atan2(p[0] * q[1] - p[1] * q[0], p[0] * q[0] + p[1] * q[1]);
    const t = K.trace(ray, -a, { frac, hMin: 0.05 * frac, maxSteps: 20000, rEsc: 1.5 * s, onStep: (p, r) => at.push([p[0], -p[2], r]) });
    for (let i = 1; i < at.length; i++) {
      angle += turned(at[i - 1], at[i]); if (at[i][2] < at[low][2]) low = i;
      if (i > 1) bend += turned([at[i - 1][0] - at[i - 2][0], at[i - 1][1] - at[i - 2][1]], [at[i][0] - at[i - 1][0], at[i][1] - at[i - 1][1]]);
    }
    let closest = at[low][2];
    if (low > 0 && low < at.length - 1) {                        // bottom of the parabola through the three lowest points
      const [p, q, r] = [at[low - 1], at[low], at[low + 1]], d0 = Math.hypot(q[0] - p[0], q[1] - p[1]), d1 = Math.hypot(r[0] - q[0], r[1] - q[1]);
      const s0 = (q[2] - p[2]) / d0, s1 = (r[2] - q[2]) / d1, k = (s1 - s0) / (d0 + d1);
      if (k > 0) closest -= (s0 + k * d0) ** 2 / (4 * k);
    }
    return { b: -ray.bPhi, fate: t.fate, angle, bend: Math.abs(bend), closest, start: at[0][2], end: at[at.length - 1][2] };
  }

  check('Light in the equator', 'The exact bend of a passing ray equals the integral that defines it, done another way', () => {
    const t = tally(); let n = 0, most = 0;
    for (const a of [0, 0.3, 0.7, 0.9, 0.998]) for (const s of [1, -1]) for (const k of [1.0001, 1.01, 1.2, 2, 8]) {
      const b = k * K.bPhoton(a, s), got = K.equatorLight(b, a).deflection, want = bendByIntegral(b, a);
      t.add(got === null ? NaN : Math.abs(got - want), `spin ${a}, aim ${b.toFixed(4)}`); n++; most = Math.max(most, want);
    }
    return t.done(1e-8, `${n} rays bent by up to ${(most * 180 / Math.PI).toFixed(0)} degrees: largest difference in radians`);
  });

  // Tolerance: the tracer's own error at this step, which grows with every turn a ray makes near the light orbit (so the
  // rays 1% from the edge get half the step). Halving the step makes the differences about 16 times smaller. The start and end at finite radius (2000 and 3000) add under 1e-5.
  check('Light in the equator', 'Fate, bend and closest approach of light from far away agree with the 3D ray tracer', function* () {
    const bend = tally(), low = tally(), turns = tally(); let n = 0;
    for (const a of SPINS) for (const s of [1, -1]) for (const k of [0.5, 0.99, 1.01, 1.5]) {
      const b0 = k * K.bPhoton(a, s), m = traceInPlane(a, -2000, b0, null, k === 1.01 ? 0.01 : 0.02), e = K.equatorLight(m.b, a), at = `spin ${a}, aim ${m.b.toFixed(4)}`;
      if (e.fate !== m.fate || (k > 1) !== (e.fate === 'escaped')) fail(`${at}: the exact result says ${e.fate}, the tracer ${m.fate}`);
      if (k > 1) { bend.add(e.deflection === null ? NaN : Math.abs(e.deflection - m.bend), at); low.add(rel(e.closest, m.closest), at); turns.add(e.turns === null ? NaN : Math.abs(e.turns - 0.5 - m.bend / (2 * Math.PI)), at); }
      n++; yield;
    }
    return `${n} rays, same fate; ${bend.done(2e-4, "bend within")} radians; ${low.done(1e-4, "closest approach within")} of its value; ${turns.done(1e-4, "times round within")}`;
  });

  // The tracer stops a hair outside the horizon, so the angle of captured light all the way down to it is compared with a plain
  // sum over the defining integral instead: d(angle)/du = (N / sqrt(P) - a) / D, plus atan(a / r) for these coordinates. Rounding
  // near the horizon, where both N / sqrt(P) - a and D go to zero, limits this to about 1e-9.
  check('Light in the equator', 'Captured light travels the angle down to the horizon that the defining integral gives', () => {
    const t = tally(); let n = 0;
    for (const a of [0, 0.3, 0.7, 0.9, 0.998]) for (const s of [1, -1]) for (const k of [0.2, 0.6, 0.95]) {
      const b = k * K.bPhoton(a, s), rp = 1 + Math.sqrt(1 - a * a), e = K.equatorLight(b, a), at = `spin ${a}, aim ${b.toFixed(4)}`;
      const rate = u => ((b + 2 * (a - b) * u) / Math.sqrt(1 - (b * b - a * a) * u * u + 2 * (b - a) ** 2 * u ** 3) - a) / (1 - 2 * u + a * a * u * u);
      const want = integrate(rate, 0, 1 / rp) + Math.atan(a / rp);
      if (e.fate !== 'captured' || e.closest !== rp || e.deflection !== null) fail(`${at}: ${e.fate}, closest ${e.closest}, deflection ${e.deflection}`);
      t.add(e.angle === null ? NaN : Math.abs(e.angle - want), at); t.add(e.turns === null ? NaN : Math.abs(e.turns - Math.abs(want) / (2 * Math.PI)), at); n++;
    }
    return `${n} rays: ${t.done(1e-7)} radians`;
  });

  // Fate and angle once more for light that starts near the hole, now comparing the angle travelled round it, down to the point where the
  // tracer stops. This is what tests the hole's dragging of the angle, which cancels out for light that comes from far away
  // and goes back there. Rays that start inside a light orbit and turn back into the hole are among them.
  check('Light in the equator', 'The angle travelled by light from a nearby source agrees with the 3D ray tracer', function* () {
    const t = tally(), seen = {};
    for (const a of SPINS) for (const r of [2.4, 3.3, 7]) for (let i = 0; i < 12; i++) {
      const tilt = Math.PI * i / 6 + (i % 6 ? 0.01 : 0), way = i % 6 ? (i < 6 ? 1 : -1) : 0;
      const m = traceInPlane(a, 0, -Math.hypot(r, a), tilt, 0.03), at = `spin ${a}, from r = ${r}, direction ${i}`;
      const e = K.equatorLight(m.b, a, { from: r, way, to: m.end });
      if (e.fate !== m.fate) fail(`${at}: the exact result says ${e.fate}, the tracer ${m.fate}`);
      t.add(e.angle === null ? NaN : Math.abs(e.angle - m.angle), at);
      const kind = e.fate + (way > 0 === (e.fate === 'escaped') && way ? ' after turning back' : ''); seen[kind] = (seen[kind] || 0) + 1; yield;
    }
    if (Object.keys(seen).length < 4) fail('not every kind of path was tried: ' + Object.keys(seen).join(', '));
    return `${Object.entries(seen).map(([k, n]) => n + ' ' + k).join(', ')}: ${t.done(1e-3)} radians`;
  });

  check('Light in the equator', 'The verdict flips exactly at the capture edge, and light there turns back at the light orbit', () => {
    const t = tally(); let n = 0;
    for (const a of [0, 0.3, 0.7, 0.9, 0.998]) for (const s of [1, -1]) {
      const edge = K.bPhoton(a, s), rc = K.rPhoton(a, s), at = `spin ${a}, ${s > 0 ? "with" : "against"} the spin`;
      for (const e of [1e-3, 1e-6, 1e-9]) for (const side of [1, -1]) {
        // does (dr/ds)^2 = 1 - (b^2 - a^2) u^2 + 2 (b - a)^2 u^3 reach zero outside the horizon? Its lowest point says.
        const b = edge * (1 + side * e), um = (b + a) / (3 * (b - a)), turns = 1 / um > K.rHorizon(a) && 1 - (b * b - a * a) * um * um + 2 * (b - a) ** 2 * um ** 3 < 0;
        const got = K.equatorLight(b, a).fate; n++;
        if (got !== (side > 0 ? 'escaped' : 'captured') || turns !== (side > 0)) fail(`${at}, ${sci(side * e)} from the edge: ${got}`);
      }
      if (K.equatorLight(edge, a).fate !== 'edge') fail(`${at}: light aimed exactly at the edge should be too close to call`);
      // the turning point nears the light orbit as the square root of the distance to the edge: 100 times closer, 10 times nearer
      const near = [1e-7, 1e-9].map(e => K.equatorLight(edge * (1 + e), a).closest / rc - 1);
      if (!(near[1] > 0 && near[1] < 1e-3)) fail(`${at}: closest approach ${sci(near[1])} from the light orbit`);
      t.add(Math.abs(near[0] / near[1] - 10), at);
    }
    return `${n} verdicts within a billionth to a thousandth of the edge; ${t.done(0.05, "approach to the light orbit off the square-root law by")}`;
  });

  // Expanding the integral in 1/b (each singular term by its finite part) gives, for light passing far away,
  //   bend = 4/b + (15 pi/4 - 4 a s) / b^2 + O(1/b^3),   s = +1 with the spin, -1 against it.
  // With u = x/b the pieces of the 1/b^2 term are 2a - pi a^2/4 from d(angle)/du, pi a^2/4 - 4a from the first correction
  // to 1/sqrt(P) and 15 pi/8 from the second: 15 pi/8 - 2a in all, once in and once out. Aims b and 2b are combined to
  // cancel the 1/b^3 term, and the tolerance covers the one after it.
  check('Light in the equator', 'Far from the hole the bend tends to 4/b, with the known next term for spin', () => {
    const lead = tally(), next = tally();
    for (const a of SPINS) for (const s of [1, -1]) {
      const at = `spin ${a}, ${s > 0 ? "with" : "against"} the spin`, rest = b => (K.equatorLight(s * b, a).deflection - 4 / b) * b * b;
      lead.add(rel(K.equatorLight(s * 1e5, a).deflection, K.bendFarOut(s * 1e5)), at);
      next.add(Math.abs(2 * rest(2000) - rest(1000) - (15 * Math.PI / 4 - 4 * a * s)), at);
    }
    return `${lead.done(1e-3, "4/b holds within")} at b = 100,000; ${next.done(1e-3, "next term off by")}`;
  });

  check('Light in the equator', 'On a light orbit sideways light circles; a hair inside it falls in, a hair outside it escapes', function* () {
    const t = tally(); let n = 0;
    for (const a of SPINS) for (const s of [1, -1]) {
      const rc = K.rPhoton(a, s), b = K.bPhoton(a, s), at = `spin ${a}, ${s > 0 ? "with" : "against"} the spin`, fate = (r, way = 0) => K.equatorLight(b, a, { from: r, way }).fate;
      if (fate(rc) !== 'circling') fail(`${at}: ${fate(rc)} on the light orbit`);
      for (const e of [1e-3, 1e-7, 1e-11]) if (fate(rc * (1 - e)) !== 'captured' || fate(rc * (1 + e)) !== 'escaped') fail(`${at}: wrong a relative ${sci(e)} from the light orbit`);
      if (fate(rc * 0.99, -1) !== 'edge' || fate(rc * 1.01, 1) !== 'edge') fail(`${at}: light heading for the orbit with exactly its aim should be too close to call`);
      if (rc > 2.05) {                                           // a source can hover there: ask the tracer about the same three cases
        const go = f => traceInPlane(a, 0, -Math.hypot(rc * f, a), s > 0 ? 0 : Math.PI, 0.03);
        const on = go(1), other = K.equatorLight(-b, a, { from: rc, way: 0 }).fate; t.add(rel(on.b, b), at);
        if (go(0.99).fate !== 'captured' || go(1.01).fate !== 'escaped') fail(`${at}: the tracer disagrees`);
        if (a > 0 && other === 'circling') fail(`${at}: light sent the other way round circles too`);
        n++;
      }
      yield;
    }
    return `${2 * SPINS.length} orbits; ${n} of them can hold a hovering source, whose sideways ray has the critical aim: ${t.done(1e-12)}`;
  });

  check('Disk', 'Orbital energy and angular momentum formulas agree with the metric', () => {
    const t = tally();
    for (const a of SPINS) for (const k of [1.001, 1.5, 4, 20]) {
      const r = K.rIsco(a) * k, o = orbitFromMetric(r, a);
      t.add(rel(K.orbitEnergy(r, a), o.E), `energy, spin ${a}`); t.add(rel(K.orbitAngMom(r, a), o.L), `angular momentum, spin ${a}`);
    }
    return t.done(1e-11);
  });

  check('Disk', 'Circular orbits are true free-fall orbits, and energy bottoms out at the innermost stable one', () => {
    const t = tally();
    for (const a of SPINS) {
      const E = r => K.orbitEnergy(r, a), L = r => K.orbitAngMom(r, a), ri = K.rIsco(a), d = (f, r) => (f(r * (1 + 1e-5)) - f(r * (1 - 1e-5))) / (2e-5 * r);
      // along the family of free circular orbits, a change of energy is the angular velocity times the change of angular momentum
      for (const k of [1.3, 2, 6, 30]) { const r = ri * k; t.add(rel(d(E, r), K.diskOmega(r, a) * d(L, r)), `dE = W dL, spin ${a}`); }
      t.add(Math.abs(d(E, ri)) * ri, `energy minimum, spin ${a}`);
    }
    return t.done(1e-7);
  });

  check('Disk', 'Redshift and orbital speed formulas agree with a direct calculation from the metric', () => {
    const t = tally(); let lo = 1, hi = 0;
    for (const a of SPINS) for (const k of [1.001, 1.5, 4, 20]) {
      const r = K.rIsco(a) * k, o = orbitFromMetric(r, a);
      for (const b of [-6, 0, 2]) t.add(rel(K.diskShift(r, a, b), 1 / (o.ut * (1 - o.W * b))), `redshift, spin ${a}`);
      // speed seen by a local observer who is dragged round with space but does not orbit
      t.add(rel(K.diskSpeed(r, a), (o.W + o.gtp / o.gpp) * o.gpp / Math.sqrt(o.gtp * o.gtp - o.gtt * o.gpp)), `speed, spin ${a}`);
    }
    for (let a = 0; a <= 0.998; a += 0.002) { const s = K.diskSpeed(K.rIsco(a), a); lo = Math.min(lo, s); hi = Math.max(hi, s); }
    if (!(lo > 0.495 && hi < 0.635)) fail(`inner-edge speed runs from ${lo.toFixed(3)} to ${hi.toFixed(3)} of light speed; the page says 50% to 63%`);
    return `${t.done(1e-11)}; inner edge orbits at ${(100 * lo).toFixed(0)}% to ${(100 * hi).toFixed(0)}% of light speed`;
  });

  check('Disk', "Disk brightness formula equals Page and Thorne's integral, done numerically", function* () {
    const t = tally();
    for (const a of SPINS) {
      const d = K.diskModel(a), ri = K.rIsco(a), E = r => K.orbitEnergy(r, a), L = r => K.orbitAngMom(r, a), W = r => K.diskOmega(r, a);
      const dL = r => (L(r * (1 + 1e-5)) - L(r * (1 - 1e-5))) / (2e-5 * r);
      for (const k of [1.05, 1.5, 3, 10, 50]) {
        const r = ri * k, sum = integrate(s => (E(s) - W(s) * L(s)) * dL(s), ri, r, 400), dW = -1.5 * Math.sqrt(r) * W(r) ** 2;
        t.add(rel(d.flux(r), -dW / (E(r) - W(r) * L(r)) ** 2 * sum / (4 * Math.PI * r)), `spin ${a}, ${k} x the inner edge`);
      }
      // the brightest ring really is the brightest, and the scale handed to the shader makes it 1
      const p = d.rPeak, h = 1e-3 * p;
      if (!(d.flux(p) >= d.flux(p + h) && d.flux(p) >= d.flux(p - h))) fail(`spin ${a}: the flux is not at its largest at the radius called the peak`);
      t.add(rel(d.norm * d.flux(p) * 8 * Math.PI / 3, d.peak), `peak scale, spin ${a}`);
      t.add(rel(d.bright(p), d.peak), `brightest ring, spin ${a}`); t.add(rel(d.temp(p) ** 4, d.peak), `hottest ring, spin ${a}`);
      if (a === 0) t.add(rel(d.peak, 1), 'unit of brightness');
      yield;
    }
    return t.done(1e-7);
  });

  check('Disk', 'Disk brightness stays accurate all the way down to the inner edge', () => {
    // There the formula's terms cancel almost completely. Its slope is rewritten here as sums of positive terms only,
    // which lose nothing, and integrated numerically. (The rewriting is first checked against the plain form.)
    const t = tally(), near = tally();
    for (const a of SPINS) {
      const d = K.diskModel(a), x0 = d.x0, P = x => (x - d.xs[0]) * (x - d.xs[1]) * (x - d.xs[2]), P0 = P(x0), s0 = 3 * (x0 * x0 - 1);
      const slope = u => u * (4 * P0 + u * (2 * s0 + u * (4 * x0 + u))) / ((x0 + u) * (P0 + u * (s0 + u * (3 * x0 + u))));
      const plain = x => (x ** 4 - 6 * x * x + 8 * a * x - 3 * a * a) / (x * (x ** 3 - 3 * x + 2 * a));
      for (const u of [0.05, 0.3, 1, 3]) t.add(rel(slope(u), plain(x0 + u)), `the two forms of the slope, spin ${a}`);
      for (const dx of [1e-9, 1e-7, 1e-5, 1e-3, 0.02, 0.3]) {
        const x = x0 + dx, want = 3 / (8 * Math.PI) * integrate(slope, 0, dx, 20) / (x ** 4 * P(x));
        (dx < 1e-6 ? near : t).add(rel(d.flux(x * x), want), `spin ${a}, ${dx} outside the inner edge (in sqrt r)`);
      }
    }
    return `${t.done(1e-9)}; within a millionth of the edge, ${near.done(1e-5)}`;
  });

  check('Disk', 'All the light a disk gives off adds up to the textbook efficiency', () => {
    const t = tally(), out = [];
    for (const a of SPINS) {
      const d = K.diskModel(a);
      // with u = 1 / sqrt(r) the integral out to infinity becomes one over a finite range
      const total = integrate(u => { const r = 1 / (u * u); return 8 * Math.PI * d.flux(r) * K.orbitEnergy(r, a) / u ** 5; }, 0, 1 / d.x0, 400);
      const eff = 1 - Math.sqrt(1 - 2 / (3 * K.rIsco(a)));         // textbook closed form for the energy at the inner edge
      t.add(rel(total, eff), `integral, spin ${a}`); t.add(rel(K.efficiency(a), eff), `formula, spin ${a}`);
      out.push(`${(100 * eff).toFixed(2)}% at spin ${a}`);
    }
    return `${out.join(', ')}; ${t.done(1e-8)}`;
  });

  // ---------- a camera in free fall ----------
  // The falling camera is checked against an independent solver in the gate (tests/fall.check.js), which does not run
  // in a page. The checks here are the ones a page can run on the reader's device: exact formulas for a hole without
  // spin, conservation laws, and the hovering picture at the moment of letting go.
  const falls = new Map();
  function fallFromFar(a, dist, start) {
    const key = `${a}/${dist}/${start}`;
    if (!falls.has(key)) falls.set(key, K.fallFrom(K.view({ az: 0.3, el: 0.5, dist, fov: 55, a }), start));
    return falls.get(key);
  }
  // energy condition, angular momentum and Carter constant of the falling camera itself (unit mass) at a point of its path
  function fallConstants(path, s) {
    const m = K.metric(s.pos, path.a, 1), cos = s.pos[1] / m.r, sin2 = 1 - cos * cos, sin = Math.sqrt(sin2), P = [path.pt, ...s.p];
    const L = s.pos[2] * s.p[0] - s.pos[0] * s.p[2], pth = cos / sin * (s.pos[0] * s.p[0] + s.pos[2] * s.p[2]) - m.r * sin * s.p[1];
    return { H: 0.5 * m.gInv(P, P), L, Q: pth * pth + cos * cos * (path.a ** 2 * (1 - path.pt ** 2) + L * L / sin2) };
  }
  // Angle from straight ahead to the edge of the black disc a falling camera sees at radius r of its path, to its right
  // (side = +1) or left (-1): by halving, with the library's tracer at the step settings given. Remembered under `key`.
  const FALL_FINE = { frac: 0.02, maxSteps: 20000 }, FALL_FINER = { frac: 0.01, maxSteps: 100000, inside: 0.1 };
  function* fallEdge(path, r, side, key, opts = FALL_FINE) {
    if (edges.has(key)) return edges.get(key);
    const view = K.fallView(path, K.fallAt(path, r));
    const dark = th => K.trace(K.launch(view, [side * Math.sin(th), 0, Math.cos(th)]), path.a, opts).fate !== 'escaped';
    if (!dark(0)) fail('the centre of the view is not inside the black disc');
    let lo = 0, hi = Math.PI;
    for (let i = 0; i < 26; i++) { const mid = (lo + hi) / 2; if (dark(mid)) lo = mid; else hi = mid; yield; }
    edges.set(key, (lo + hi) / 2);
    return (lo + hi) / 2;
  }

  check('Falling in', 'Without spin the fall keeps the textbook clock and speed, and takes 4/3 GM/c^3 from horizon to centre', () => {
    const t = tally(), rain = fallFromFar(0, 15, 'rain'), rest = fallFromFar(0, 15, 'rest'), r0 = rain.samples[0].r;
    for (const s of rain.samples) {
      t.add(Math.abs(s.tau - Math.SQRT2 / 3 * (r0 ** 1.5 - s.r ** 1.5)) / (1 + s.tau), `own time of a camera fallen from far away, r ${s.r.toFixed(2)}`);
      const speed = K.fallSpeed(rain, s);
      if (s.r > 2) t.add(Math.abs(speed - Math.sqrt(2 / s.r)), `its speed past hovering observers, r ${s.r.toFixed(2)}`);
      else if (speed !== null) fail('a speed past hovering observers was given inside the horizon, where nothing hovers');
    }
    for (const s of rest.samples) {                                 // a cycloid: r = r0 (1 + cos n) / 2, own time sqrt(r0^3 / 8) (n + sin n)
      const n = Math.acos(Math.max(-1, Math.min(1, 2 * s.r / r0 - 1)));
      t.add(Math.abs(s.tau - Math.sqrt(r0 ** 3 / 8) * (n + Math.sin(n))) / (1 + s.tau), `own time of a camera let go, r ${s.r.toFixed(2)}`);
    }
    if (K.fallSpeed(rest, rest.samples[0]) !== 0) fail('a camera just let go is not at rest');
    const inside = rain.tauEnd - K.fallAt(rain, 2).tau;
    t.add(Math.abs(inside - (4 / 3 - Math.SQRT2 / 3 * rain.rEnd ** 1.5)), 'own time from the horizon to the end of the path');
    // the same path read by own time, between its stored points: r = (r0^1.5 - 3 tau / sqrt 2)^(2/3)
    const byTime = tally();
    for (let i = 1; i < 40; i++) {
      const tau = rain.tauEnd * (1 - (i / 40) ** 3), r = (r0 ** 1.5 - 3 * tau / Math.SQRT2) ** (2 / 3);
      byTime.add(Math.abs(K.fallAtTime(rain, tau).r - r) / r, `where the camera is after own time ${tau.toFixed(2)}`);
    }
    byTime.done(1e-5);
    if (K.fallAtTime(rain, -1) !== rain.samples[0] || K.fallAtTime(rain, 2 * rain.tauEnd).r !== rain.rEnd) fail('the path read by own time does not stop at its two ends');
    return `${t.done(1e-7)}; from the horizon down to r = ${rain.rEnd} takes ${inside.toFixed(4)} GM/c^3`;
  });

  check('Falling in', 'With spin the falling camera keeps its energy, angular momentum and Carter constant, and its axes stay true', () => {
    const t = tally(), axes = tally(); let n = 0;
    for (const a of [0.5, 0.9, 0.998]) for (const start of ['rain', 'rest']) {
      const path = fallFromFar(a, 10, start), first = fallConstants(path, path.samples[0]), tag = `spin ${a}, ${start === 'rain' ? 'fallen from far away' : 'let go'}`;
      for (let i = 0; i < path.samples.length; i += 7) {
        const s = path.samples[i], c = fallConstants(path, s), m = K.metric(s.pos, a, 1), f = K.fallFrame(s, path.pt, a), all = [m.raise(f.u), ...f.vecs]; n++;
        t.add(Math.abs(c.H + 0.5), 'energy condition, ' + tag); t.add(Math.abs(c.L - first.L) / (1 + Math.abs(first.L)), 'angular momentum, ' + tag);
        t.add(Math.abs(c.Q - first.Q) / (1 + Math.abs(first.Q)), 'Carter constant, ' + tag);
        for (let j = 0; j < 4; j++) for (let k = j; k < 4; k++) axes.add(Math.abs(m.g(all[j], all[k]) - (j === k ? (j ? 1 : -1) : 0)), 'axes, ' + tag);
      }
      if (Math.abs(path.samples[path.samples.length - 1].r - path.rEnd) > 1e-9) fail('a path does not end where it says');
    }
    return `${n} points on 6 falls, through the horizon to 2% short of the inner one: ${t.done(1e-7, 'largest drift')}, axes out by ${sci(Number(axes.done(1e-9, '').trim()))}`;
  });

  check('Falling in', 'At the moment a hovering camera lets go, every ray of its picture is unchanged', function* () {
    const t = tally(), rnd = random(31); let n = 0, crossings = 0;
    for (let i = 0; i < 12; i++) {
      const a = SPINS[i % 4], v = K.view({ az: 6.28 * rnd(), el: 1.4 * (2 * rnd() - 1), dist: 1.7 + 20 * rnd() ** 2, fov: 55, a });
      const path = K.fallFrom(v, 'rest'), fv = K.fallView(path, path.samples[0]);
      if (fv.lensK !== 1 || path.ref !== v.slow) fail('the lens or the reference colour shift changed on letting go');
      for (let j = 0; j < 4; j++) {
        const sx = 1.4 * (rnd() - 0.5), sy = rnd() - 0.5, r1 = K.launch(v, K.screenDir(v, sx, sy)), r2 = K.launch(fv, K.screenDir(fv, sx, sy)), c1 = [], c2 = [];
        t.add(Math.abs(r1.pt - r2.pt), `energy, spin ${a}`); t.add(Math.abs(r1.lz - r2.lz) / (1 + Math.abs(r1.lz)), `angular momentum, spin ${a}`);
        const f1 = K.trace(r1, a, { ...FALL_FINE, onCross: c => { c1.push(c.r); } }).fate, f2 = K.trace(r2, a, { ...FALL_FINE, onCross: c => { c2.push(c.r); } }).fate, m = Math.min(c1.length, c2.length);
        // the falling camera's rules give up a doomed ray sooner, so it may miss crossings below the closest light orbit
        if (f1 !== f2 || c2.length > c1.length || c1.slice(m).some(r => r > K.rPhoton(a) * 1.001)) fail(`a ray changed on letting go (spin ${a}): ${f1} ${c1.map(r => r.toFixed(3))} became ${f2} ${c2.map(r => r.toFixed(3))}`);
        for (let k = 0; k < m; k++) { t.add(Math.abs(c1[k] - c2[k]) / c1[k], `where it crosses the disk plane, spin ${a}`); crossings++; }
        n++; yield;
      }
    }
    return `${n} rays from 12 cameras, ${crossings} crossings of the disk plane: ${t.done(1e-3)}`;
  });

  check('Falling in', 'Without spin the black disc ahead of a falling camera has its exact size, outside the horizon, on it and inside', function* () {
    const t = tally(), o = tally(), path = fallFromFar(0, 15, 'rain'), seen = [];
    for (const r of [20, 6, 3, 2, 1.5, 0.5]) {
      t.add(Math.abs((yield* fallEdge(path, r, 1, `rain/${r}`)) - K.rainDisc(r)), `r = ${r}`);
      seen.push(`${(K.rainDisc(r) * 180 / Math.PI).toFixed(1)} at ${r}`);
      // the outline a page opens its lens by, which comes from a formula of its own
      const outline = K.fallOutline(K.fallView(path, K.fallAt(path, r)));
      for (const point of outline) o.add(Math.abs(Math.acos(point[2]) - K.rainDisc(r)), `r = ${r}`);
      if (!(Math.abs(K.outlineSize(outline) / K.rainDisc(r) - 1) < 1e-3)) fail(`the outline of the black disc is given the size ${K.outlineSize(outline)} at r = ${r}`);
    }
    t.add(Math.abs(K.rainDisc(2) - 2 * Math.atan(2 / Math.sqrt(27))), 'the size on the horizon');
    return `${t.done(1e-5, 'largest difference, radians,')}; the outline the wide lens goes by: ${o.done(1e-8, 'largest difference')}; degrees from straight ahead: ${seen.join(', ')}`;
  });

  // ---------- something thrown in ----------
  // The thrown ball is checked against an independent solver in the gate (tests/throw.check.js), which does not run in a
  // page. The checks here are the ones a page can run on the reader's device: exact formulas for a hole without spin,
  // conservation laws, and the list the picture reads.
  const thrown = (a, dist, el, speed, aim, opts) => { const v = K.view({ az: 0.3, el, dist, fov: 55, a }), start = K.throwStart(v, { speed, aim }); return { v, start, path: K.throwPath(start, opts) }; };

  check('Thrown in', 'Without spin a ball let go falls along the textbook cycloid, and one thrown sideways at the right speed keeps a circle', () => {
    const t = tally(), c = tally(), w = tally(), { path } = thrown(0, 12, 0.3, 0, 0), r0 = path.nodes[0].r;
    // a cycloid: r = r0 (1 + cos n) / 2, own time sqrt(r0^3 / 8) (n + sin n)
    const own = r => { const n = Math.acos(Math.max(-1, Math.min(1, 2 * r / r0 - 1))); return Math.sqrt(r0 ** 3 / 8) * (n + Math.sin(n)); };
    if (path.fate !== 'falls in' || path.nodes[0].tau !== 0) fail('a ball let go did not fall in from rest: ' + path.fate);
    for (const q of path.nodes) if (q.r < 0.99 * r0) t.add(Math.abs(q.tau - own(q.r)) / own(q.r), `own time at r ${q.r.toFixed(2)}`);
    t.add(rel(path.tauH, own(2)), 'own time at the horizon');
    // Someone hovering at radius r sees a circular orbit pass at 1 / sqrt(r - 2) of light; it goes round once in
    // 2 pi r^1.5 of far-away time, which is the time of the hovering camera's map.
    const hand = thrown(0, 6, 0.3, 0, 0, { tMax: 1 }).start, rc = norm(hand.pos), rate = rc ** -1.5;
    const ring = thrown(0, 6, 0.3, 1 / Math.sqrt(rc - 2), Math.PI / 2, { tMax: 400 }).path; let swept = 0;
    if (ring.fate !== 'in flight' || ring.tauH !== null) fail('a ball thrown at the circular speed did not stay out: ' + ring.fate);
    ring.nodes.forEach((q, i) => {
      c.add(Math.abs(q.r - rc) / rc, `radius after ${q.t.toFixed(0)}`);
      if (i) { const p = ring.nodes[i - 1].pos; swept += Math.acos(Math.min(1, (p[0] * q.pos[0] + p[1] * q.pos[1] + p[2] * q.pos[2]) / (norm(p) * norm(q.pos)))); w.add(Math.abs(swept - rate * q.t) / (1 + rate * q.t), `angle gone round after ${q.t.toFixed(0)}`); }
    });
    return `the fall from r = ${r0.toFixed(1)}: ${t.done(1e-7)}; a circle at r = ${rc.toFixed(1)}, ${(swept / (2 * Math.PI)).toFixed(1)} times round: radius ${c.done(1e-7)}, angle ${w.done(1e-6)}`;
  });

  check('Thrown in', 'With spin a thrown ball keeps its energy, angular momentum and Carter constant, and the two maps agree on it', () => {
    const t = tally(), len = tally(), maps = tally(), rnd = random(41); let n = 0;
    for (const [a, dist, el, speed, aim] of [[0.5, 10, 0.4, 0.3, 0.3], [0.9, 8, -0.7, 0.5, -0.9], [0.998, 12, 0.9, 0.6, 1.2], [0.998, 6, 0.1, 0.45, Math.PI / 2]]) {
      const { path } = thrown(a, dist, el, speed, aim, { tMax: 300 }), tag = `spin ${a}, thrown at ${speed}`;
      const constants = q => {
        const m = K.metric(q.pos, a), p = m.lower(q.U), cos = q.pos[1] / m.r, sin2 = 1 - cos * cos, sin = Math.sqrt(sin2);
        const L = q.pos[2] * p[1] - q.pos[0] * p[3], pth = cos / sin * (q.pos[0] * p[1] + q.pos[2] * p[3]) - m.r * sin * p[2];
        return { m, E: -p[0], L, Q: pth * pth + cos * cos * (a * a * (1 - p[0] * p[0]) + L * L / sin2) };
      };
      const first = constants(path.nodes[0]);
      t.add(rel(first.E, path.energy), 'the energy the path reports, ' + tag);
      for (let i = 0; i < path.nodes.length; i += 9) {
        const q = path.nodes[i], c = constants(q); n++;
        t.add(rel(c.E, first.E), 'energy, ' + tag); t.add(Math.abs(c.L - first.L) / (1 + Math.abs(first.L)), 'angular momentum, ' + tag);
        t.add(Math.abs(c.Q - first.Q) / (1 + Math.abs(first.Q)), 'Carter constant, ' + tag);
        len.add(Math.abs(c.m.g(q.U, q.U) + 1) / (q.U[0] * q.U[0]), 'length of the 4-velocity, ' + tag);
      }
    }
    for (let i = 0; i < 200; i++) {                                 // a point and an arrow carried to the falling camera's map and back
      const a = SPINS[i % 4], x = unit(rnd).map(c => c * (K.rHorizon(a) + 0.3 + 30 * rnd() ** 2)), V = [rnd(), ...unit(rnd)];
      const there = K.toIngoing(x, a, [V]), back = K.toOutgoing(there.pos, a, there.vecs);
      maps.add(gap(back.pos, x) / norm(x), `a point, spin ${a}`); maps.add(gap(back.vecs[0], V) / norm(there.vecs[0]), `an arrow, spin ${a}`);
    }
    return `${n} points on 4 throws: ${t.done(1e-6, 'largest drift')}, 4-velocity off unit length by ${sci(Number(len.done(1e-6, '').trim()))}; to the other map and back: ${maps.done(1e-9)}`;
  });

  check('Thrown in', 'A ball put at a point of the screen is seen at that point, and sets off across the screen the way its arrow points', function* () {
    const at = tally(), turn = tally(), plane = tally(), rnd = random(43); let n = 0, moved = 0;
    for (let i = 0; i < 16; i++) {
      const a = SPINS[i % 4], v = K.view({ az: 6 * rnd(), el: 1.4 * (2 * rnd() - 1), dist: 8 + 24 * rnd(), fov: 55, a }), q = i % 8 === 7 ? 0.02 : 0.2 + 0.3 * rnd(), ph = 6.28 * rnd(), sx = q * Math.cos(ph), sy = q * Math.sin(ph);
      const spot = K.throwSpot(v, sx, sy, { least: 3, most: 150 }), tag = `spin ${a}, camera at ${norm(v.camM).toFixed(1)}, point ${sx.toFixed(2)}, ${sy.toFixed(2)}`; if (!spot) fail('no place for it: ' + tag);
      // a point where the hole itself is seen has no such place: the ball waits further out along the line from the middle, as near as it may
      if (i % 8 === 7) { moved++; if (Math.abs(spot.r - 3) > 0.02 || !(Math.hypot(spot.sx, spot.sy) > 0.02) || Math.abs(spot.sx * sy - spot.sy * sx) > 1e-9) fail(`put on the hole it waits at ${spot.r}, seen at ${spot.sx}, ${spot.sy}: ${tag}`); }
      else if (spot.sx !== sx || spot.sy !== sy) fail('it was moved to another point of the screen: ' + tag);
      plane.add(Math.abs(spot.pos[0] * v.camM[0] + spot.pos[1] * v.camM[1] + spot.pos[2] * v.camM[2]) / (norm(v.camM) * norm(spot.pos)), 'off the plane through the centre, ' + tag);
      const way = 6.28 * rnd(), dir = [Math.cos(way), Math.sin(way)], aim = spot.aimOf(...dir), again = spot.arrowOf(aim), speed = 0.2 + 0.7 * rnd();
      if (gap(again, dir) > 1e-9) fail('the arrow and its angle do not fit together: ' + tag);
      // the ball is looked for from a direction that is off on purpose
      const path = K.throwPath(K.throwStart(v, { speed, aim, at: spot.pos }), { tMax: 30 }), near = K.screenDir(v, 0.97 * spot.sx + 0.01, 0.97 * spot.sy - 0.01), point = s => [s.n[0] / s.n[2] * v.focal, s.n[1] / s.n[2] * v.focal]; yield;
      const s0 = K.throwSeen(v, path, 0, { near }); if (!s0 || !s0.held) fail('it is not seen before the throw: ' + tag);
      // where it is seen at two moments just after the throw gives the direction in which it sets off
      const dt = 0.002 * spot.r, s1 = K.throwSeen(v, path, s0.wait + dt, { near: s0.n }), s2 = K.throwSeen(v, path, s0.wait + 2 * dt, { near: s0.n }); if (!s1 || !s2 || s1.held) fail('it is not seen after the throw: ' + tag);
      const p0 = point(s0), p1 = point(s1), p2 = point(s2), u = [0, 1].map(k => 2 * p1[k] - 0.5 * p2[k] - 1.5 * p0[k]); n++;
      at.add(Math.hypot(p0[0] - spot.sx, p0[1] - spot.sy), 'seen off its point, ' + tag); turn.add(Math.abs(Math.atan2(u[0] * dir[1] - u[1] * dir[0], u[0] * dir[0] + u[1] * dir[1])), `off the arrow, thrown at ${speed.toFixed(2)}, ${tag}`); yield;
    }
    return `${n} balls, ${moved} of them moved out from in front of the hole: seen off the point by ${at.done(2e-5, 'at most')} of the picture's height; off the arrow by ${turn.done(0.02, 'at most')} radians; on the plane that faces the camera: ${plane.done(1e-9)}`;
  });

  check('Thrown in', 'The list the picture reads starts in the hand and follows the path, entry by entry', () => {
    const t = tally(), mid = tally(); let entries = 0;
    for (const [a, speed, aim] of [[0, 0.3, 0], [0.9, 0.6, 1.1]]) {
      const { start, path } = thrown(a, 10, 0.3, speed, aim, { tMax: 200 }), T = K.throwTable(path);
      if (T.width !== K.BALL.width || T.data.length !== 4 * T.width * T.rows || T.n > T.width * T.rows || T.n > K.BALL.samples || !((T.n - 1) * T.dt <= path.tEnd)) fail('the list has the wrong size');
      for (let i = 0; i < 3; i++) if (T.data[i] !== Math.fround(start.pos[i])) fail('the list does not start where the ball is held');
      if (T.data[3] !== 0) fail("the list does not start with the ball's clock at zero");
      for (let k = 0; k < T.n; k += 3) {
        const b = K.throwAt(path, k * T.dt); entries++;
        [...b.pos, b.tau].forEach((c, i) => t.add(Math.abs(T.data[4 * k + i] - c) / Math.max(Math.abs(c), 1e-30), `entry ${k}, spin ${a}`));
        // halfway to the next entry a straight line between the two is the ball's place to well within its radius
        if (k + 1 < T.n) { const h = K.throwAt(path, (k + 0.5) * T.dt); mid.add(Math.hypot(...[0, 1, 2].map(i => (T.data[4 * k + i] + T.data[4 * k + 4 + i]) / 2 - h.pos[i])) / path.radius, `between entries ${k} and ${k + 1}, spin ${a}`); }
      }
      const before = K.throwAt(path, -1), after = K.throwAt(path, path.tEnd + 1);
      if (!before.held || before.tau !== 0 || gap(before.pos, start.pos) !== 0 || after !== null) fail('before the throw the ball is not in the hand, or after the end of its path it is still there');
    }
    return `${entries} entries: ${t.done(6e-8, 'largest relative difference')}; a straight line between two leaves the path by ${sci(Number(mid.done(0.02, '').trim()))} of the ball's radius at most`;
  });

  check('Thrown in', 'Without spin, a ball thrown straight at the hole is seen when, where and how red the exact formulas say', function* () {
    const dir = tally(), way = tally(), early = tally(), shift = tally(); let n = 0, late = 0;
    for (const [dist, el, speed] of [[10, 0.2, 0.3], [15, -0.9, 0.8], [10, 0.2, 0]]) {
      const { v, start, path } = thrown(0, dist, el, speed, 0), rc = 2 * dist, r0 = norm(start.pos), E = path.energy, first = rc - r0; let near = null;
      // The light of the throw reaches the camera at 'first'. The moments just after it test the corner in the ball's
      // path, held and then moving, which falls inside one step of the ray followed back from the camera.
      const moments = [-0.5, 0.05, 0.2, 0.5, 1, 2, 4].map(d => first + d);
      for (let k = 1; k <= 8; k++) moments.push(first + 4 + k * (path.tEnd - 6) / 8);
      for (const T of moments) {
        const s = K.throwSeen(v, path, T, { near }), at = `camera at ${rc}, thrown at ${speed}, moment ${T.toFixed(2)}`;
        if (!s) fail('the ball is not seen: ' + at);
        near = s.n; n++;
        dir.add(Math.hypot(s.n[0], s.n[1], s.n[2] - 1), 'direction, ' + at);
        // light that climbs straight out keeps (time - r) in the hovering camera's map: it is on its way for the difference in r
        (T < first + 3 ? early : way).add(Math.abs(s.wait - (rc - s.r)), 'time on the way, ' + at);
        if (s.held !== (T < first)) fail('held or thrown: ' + at);
        const f = 1 - 2 / s.r, want = s.held ? Math.sqrt(f) : f / (E + Math.sqrt(Math.max(0, E * E - f)));
        shift.add(Math.abs(s.far / want - 1), 'shift for someone far away, ' + at);
        if (!s.held && s.far < 0.3) late++;
        yield;
      }
    }
    if (late < 3) fail('none of the moments tried shows the ball close to the horizon');
    return `${n} moments, ${late} with the light at under 0.3 of its frequency: direction ${dir.done(1e-9)}; time on the way ${way.done(2e-3)}, and ${sci(Number(early.done(2e-3, '').trim()))} while the throw comes into view; shift ${shift.done(1e-4)}`;
  });

  check('Numbers', 'Real-world figures match textbook values', () => {
    const { C, AU, YEAR } = K.SI, GM_SUN = 1.32712440018e20, sun = K.facts(1, 0), sgr = K.facts(4.3e6, 0), t = tally();
    const near = (got, want, tol, what) => { if (!(rel(got, want) <= tol)) fail(`${what}: ${got.toPrecision(5)} is not within ${tol * 100}% of ${want}`); };
    near(sun.rs, 2 * GM_SUN / (C * C), 1e-4, "the Sun's horizon radius, m");
    near(sun.hawking, 6.17e-8, 2e-3, 'Hawking temperature of one solar mass, K');
    near(sun.evaporation / YEAR, 2.1e67, 1e-2, 'evaporation time of one solar mass, years');
    near(sun.eddington, 1.26e31, 5e-3, 'Eddington luminosity of one solar mass, W');
    near(sgr.horizon / AU, 0.0849, 1e-3, 'horizon radius of 4.3 million solar masses, AU');
    near(sgr.iscoPeriod, 2 * Math.PI * 6 ** 1.5 * GM_SUN * 4.3e6 / C ** 3, 1e-4, 'orbit time at the innermost stable orbit, s');
    const hot = K.facts(10, 0).diskPeakTemp;
    if (!(hot > 5e6 && hot < 1.2e7)) fail(`a 10 solar mass hole fed at its limit should have a disk near ten million K, not ${sci(hot)}`);
    t.add(rel(K.facts(1e8, 0).diskPeakTemp / hot, 1e7 ** -0.25), 'disk temperature falls as mass to the power -1/4');
    for (const a of [0.3, 0.9, 0.998]) {
      const f = K.facts(7, a), rp = K.rHorizon(a), rm = 1 - Math.sqrt(1 - a * a);
      // textbook forms: surface gravity (r+ - r-) / (2 (r+^2 + a^2)), horizon rate a / (r+^2 + a^2), irreducible mass sqrt((r+^2 + a^2) / 4)
      t.add(rel(f.hawking / K.facts(7, 0).hawking, 4 * (rp - rm) / (2 * (rp * rp + a * a))), `Hawking temperature, spin ${a}`);
      t.add(rel(2 * Math.PI * f.rg / C / f.horizonPeriod, a / (rp * rp + a * a)), `horizon rotation, spin ${a}`);
      t.add(rel(f.spinEnergy, 1 - Math.sqrt((rp * rp + a * a) / 4)), `spin energy, spin ${a}`);
    }
    t.add(rel(K.facts(1, 1).spinEnergy, 1 - Math.SQRT1_2), 'most energy a spin can hold, 29.3%');
    return `Sun-mass horizon ${(sun.rs / 1000).toFixed(3)} km, Hawking temperature ${sci(sun.hawking)} K; ${t.done(1e-10)}`;
  });

  check('Camera', 'The light meter finds the average and the typical brightness of the pixels the disk lights', () => {
    // a made-up meter picture: brightnesses spread over 24 stops, written into two colour channels as the shader writes them
    const rnd = random(11), n = 4000, px = new Uint8Array(4 * n), t = tally(), all = []; let sum = 0, lit = 0;
    for (let i = 0; i < n; i++) {
      let stops = -13 + 24 * rnd(); if (Math.abs(stops + 6) < 1e-3) stops += 0.01;       // keep clear of the "lit" threshold
      const v = 255 * (stops + 14) / 28;
      px[4 * i] = Math.floor(v); px[4 * i + 1] = Math.round(255 * (v - Math.floor(v))); px[4 * i + 3] = 255;
      t.add(Math.abs(K.meterStops(px[4 * i], px[4 * i + 1]) - stops), 'one pixel read back, in stops');
      if (stops > -6) { sum += 2 ** stops; lit++; all.push(stops); }
    }
    const m = K.meterLevel(px), median = all.sort((a, b) => a - b)[lit >> 1];
    t.add(Math.abs(m.level - Math.log2(sum / lit)), 'the average, in stops');
    if (!(Math.abs(m.typical - median) < 0.02)) fail(`typical brightness ${m.typical.toFixed(3)} stops, but the median is ${median.toFixed(3)}`);
    t.add(Math.abs(m.share - lit / n), 'share of the picture lit');
    if (K.meterLevel(new Uint8Array(400)) !== null) fail('a black picture should give no reading');
    return `${n} pixels over 24 stops, ${(100 * m.share).toFixed(0)}% of them lit; ${t.done(3e-4)}`;
  });

  check('The checks themselves', 'A result that is not a number fails a check, whatever comes after it', () => {
    for (const bad of [NaN, Infinity, undefined]) for (const after of [[], [0], [0, 1e-3]]) {
      const t = tally(); t.add(0, 'before'); t.add(bad, 'the broken one'); for (const x of after) t.add(x, 'after');
      let caught = false; try { t.done(1); } catch (e) { caught = true; }
      if (!caught) fail(`a result of ${bad} followed by ${after.length} ordinary ones passed`);
    }
    const ok = tally(); ok.add(0.5, 'a'); ok.add(0.25, 'b');
    if (ok.done(1) !== 'largest difference 5.0e-1') fail('an ordinary tally reported ' + ok.done(1));
    return 'nine broken tallies failed and an ordinary one passed';
  });

  // ---------- checks of a renderer: the page's shader, on a graphics card or emulated ----------
  // Uniforms for a strip `width` pixels wide and one high, looking along the camera's horizontal: centred `centre`
  // radians to the right of straight ahead and reaching `half` radians either side, with the shader in test mode.
  function stripUniforms(v, centre, half, width, quality) {
    const q = K.QUALITY[quality];
    return { ...K.viewUniforms(K.turn(v, centre)), uRes: [width, 1], uFocal: width / 2 / Math.tan(half), uTime: 0, uDoppler: 0, uDisk: 0,
      uOverlay: 0, uRout: 26, uTemp: 5600, uBlue: 1, uExposure: 1, uStep: q.step, uSteps: q.steps, uTest: 1 };
  }
  // Largest allowed error of a shadow edge, as a fraction of its distance from the view centre, by quality setting.
  // (Measured with the shader emulated in 64-bit and 32-bit arithmetic: 0.55%, 0.30%, 0.14% and 0.08% at the worst.)
  const PICTURE_LIMIT = [0.01, 0.006, 0.003, 0.0015];
  // A strip must read as one run of shadow and one run of sky, the sky on the outer side. This many of its pixels
  // may sit on the wrong side of the edge found.
  const STRAY = 2;
  // render(uniforms, width) must draw such a strip and return, pixel by pixel from the left, 1 where the ray escaped
  // to the sky and 0 where it fell in or ran out of steps (both are drawn black, so both are "shadow").
  function pictureChecks(render, group) {
    const list = [], W = 512;
    for (const a of [0, 0.998]) for (const dist of [22, 3]) for (let q = 0; q < 4; q++)
      list.push({ group, name: `Shadow edges at ${K.QUALITY[q].name} quality, spin ${a}, from ${dist} rs`, run: function* () {
        const v = equatorView(a, dist); let worst = 0, strays = 0;
        for (const side of [1, -1]) {
          const ref = yield* edgeSteps(v, side, `eq/${a}/${dist}/${side}`), half = 0.04 * ref, F = W / 2 / Math.tan(half);
          const strip = render(stripUniforms(v, side * ref, half, W, q), W), sky = strip.reduce((s, x) => s + x, 0);
          if (strip.length !== W || sky === 0 || sky === W) fail(`the ${side > 0 ? 'right' : 'left'} edge is more than 4% away from where it should be`);
          // on the right the strip runs from shadow out to sky; on the left from sky in to shadow
          let stray = 0; for (let i = 0; i < W; i++) if ((strip[i] === 1) !== (side > 0 ? i >= W - sky : i < sky)) stray++;
          if (stray > STRAY) fail(`the ${side > 0 ? 'right' : 'left'} edge is not one clean edge: ${stray} of ${W} pixels are on the wrong side of it`);
          strays = Math.max(strays, stray);
          const got = side > 0 ? ref + Math.atan((W / 2 - sky) / F) : ref - Math.atan((sky - W / 2) / F);
          worst = Math.max(worst, Math.abs(got - ref) / ref);
          yield;
        }
        if (!(worst <= PICTURE_LIMIT[q])) fail(`an edge is ${(100 * worst).toFixed(2)}% out, limit ${100 * PICTURE_LIMIT[q]}%`);
        return `both edges within ${(100 * worst).toFixed(2)}% (limit ${100 * PICTURE_LIMIT[q]}%)${strays ? `, ${strays} stray pixel${strays > 1 ? 's' : ''}` : ''}`;
      } });
    return list;
  }

  // The same for a camera falling in from rest far away, looking at the hole: the edge of the black disc to its left
  // and right. Without spin the edge is known exactly (K.rainDisc); with spin it is found with the library's tracer at
  // fine steps, which the gate checks against an independent solver. Limits in degrees, at Low and at Ultra quality.
  // (Measured with the shader emulated in 64-bit and 32-bit arithmetic, which agree: without spin 0.009 degrees at Low
  // and under 0.001 at Ultra; a third of the way down inside the fastest-spinning hole 0.23 at Low and 0.04 at Ultra.)
  const FALL_LIMIT = { plain: [0.05, 0.01], spin: [0.5, 0.15] };
  const FALL_CASES = [[0, 'at r = 6', () => 6], [0, 'on the horizon', () => 2], [0, 'inside, at r = 1', () => 1],
    [0.998, 'at r = 3', () => 3], [0.998, 'inside, a third of the way to the inner horizon', a => { const rp = K.rHorizon(a); return rp - 0.3 * (2 * rp - 2); }]];
  function fallStrip(path, s, centre, half, width, quality) {
    const q = K.QUALITY[quality];
    return { ...K.viewUniforms(K.fallView(path, s, { yaw: centre })), uRes: [width, 1], uFocal: width / 2 / Math.tan(half), uTime: 0, uDoppler: 0, uDisk: 0,
      uOverlay: 0, uRout: 26, uTemp: 5600, uBlue: 1, uExposure: 1, uStep: q.step, uSteps: q.steps, uTest: 1 };
  }
  function fallPictureChecks(render, group) {
    const list = [], W = 256, DEG = Math.PI / 180;
    for (const [a, where, radius] of FALL_CASES) for (const [q, level] of [[0, 0], [3, 1]])
      list.push({ group, name: `Falling camera, ${K.QUALITY[q].name} quality: edge of the black disc, spin ${a}, ${where}`, run: function* () {
        const path = fallFromFar(a, 11, 'rain'), r = radius(a), s = K.fallAt(path, r), limit = (a ? FALL_LIMIT.spin : FALL_LIMIT.plain)[level] * DEG; let worst = 0, strays = 0;
        for (const side of [1, -1]) {
          const ref = a ? yield* fallEdge(path, r, side, `fall/${a}/${r}/${side}`, FALL_FINER) : K.rainDisc(r), half = 4 * limit, F = W / 2 / Math.tan(half), name = side > 0 ? 'right' : 'left';
          const strip = render(fallStrip(path, s, side * ref, half, W, q), W), sky = strip.reduce((n, x) => n + x, 0);
          if (strip.length !== W || sky === 0 || sky === W) fail(`the ${name} edge is more than ${(4 * limit / DEG).toFixed(2)} degrees from where it should be`);
          let stray = 0; for (let i = 0; i < W; i++) if ((strip[i] === 1) !== (side > 0 ? i >= W - sky : i < sky)) stray++;
          if (stray > STRAY) fail(`the ${name} edge is not one clean edge: ${stray} of ${W} pixels are on the wrong side of it`);
          strays = Math.max(strays, stray);
          worst = Math.max(worst, Math.abs(Math.atan((W / 2 - sky) / F)));
          yield;
        }
        if (!(worst <= limit)) fail(`an edge is ${(worst / DEG).toFixed(3)} degrees out, limit ${(limit / DEG).toFixed(2)}`);
        return `both edges within ${(worst / DEG).toFixed(3)} degrees (limit ${(limit / DEG).toFixed(2)})${strays ? `, ${strays} stray pixel${strays > 1 ? 's' : ''}` : ''}`;
      } });
    return list;
  }

  // The camera's exposure, start to finish: the page's opening view at three spins, and a close view.
  // read(scene, width, height) must draw the scene the way the page's light meter does and return K.meterLevel of
  // the picture. Each row below gives the stops the camera should close down and the reading behind them: the average
  // and the typical brightness of the lit pixels (in stops) and the share of the picture they cover. The reading is
  // pinned as well as the stops because in the opening view the camera does nothing, which a meter that saw no disk
  // at all would also produce. The values were read with the shader emulated in 64-bit arithmetic and on a graphics
  // card (2026-12-28), which agree to a few hundredths of a stop. They pin the camera's behaviour: a change to the
  // disk's brightness, to the meter or to the exposure rule moves them, and they are then read again both ways.
  const METER_VIEWS = [[0, 22, 0, -0.75, -2.08, 0.142], [0.9, 22, -2.36, 1.61, -0.49, 0.162], [0.998, 22, -3.85, 3.10, -0.16, 0.168], [0.998, 7, -4.89, 4.14, 1.92, 0.824]];
  const openingScene = (a, dist) => ({ ...K.viewUniforms(K.view({ az: 0.6, el: 0.14, dist, fov: 55, a })), uRes: [640, 360], uTime: 0, uDoppler: 1,
    uDisk: 1, uOverlay: 0, uRout: 26, uTemp: 5600, uExposure: 1, uStep: K.QUALITY[1].step, uSteps: K.QUALITY[1].steps, uTest: 0 });
  function meterChecks(read, group) {
    return [{ group, name: "The camera's light meter leaves the opening view alone and stops down for a brighter disk", run() {
      const t = tally(), seen = [];
      for (const [a, dist, stops, level, typical, share] of METER_VIEWS) {
        const r = read(openingScene(a, dist), 128, K.METER.rows), where = `spin ${a} from ${dist} rs`;
        if (!r) fail(`${where}: the meter gave no reading`);
        const got = K.meterExposure(r);
        seen.push(got.toFixed(2)); t.add(Math.abs(got - stops), `${where}: ${got.toFixed(2)} stops, ${stops.toFixed(2)} expected`);
        t.add(Math.abs(r.level - level), `${where}: average brightness ${r.level.toFixed(2)}, ${level.toFixed(2)} expected`);
        t.add(Math.abs(r.typical - typical), `${where}: typical brightness ${r.typical.toFixed(2)}, ${typical.toFixed(2)} expected`);
        if (!(Math.abs(r.share - share) < 0.02)) fail(`${where}: the disk lights ${(100 * r.share).toFixed(1)}% of the meter's picture, ${(100 * share).toFixed(1)}% expected`);
      }
      return `${seen.join(', ')} stops; ${t.done(0.1, 'largest difference from the reference readings')}`;
    } }, { group, name: 'The light meter still reads a disk seen nearly edge-on, thinner than its pixels', run() {
      // With light bending off, a disk seen from just above its plane is a line thinner than a pixel of the meter's
      // picture. The reading must be there, and close to the one from a picture twice as fine.
      const t = tally(), seen = [];
      for (const el of [0.006, 0.018, 0.06]) {
        const scene = { ...openingScene(0.998, 24), ...K.viewUniforms(K.view({ az: 0.6, el, dist: 24, fov: 55, a: 0.998, lens: false })) };
        const coarse = read(scene, 128, K.METER.rows), fine = read(scene, 256, 2 * K.METER.rows), where = `${el} radians above the disk's plane`;
        if (!coarse || !fine) fail(`${where}: the meter gave no reading`);
        seen.push(K.meterExposure(coarse).toFixed(2));
        t.add(Math.abs(K.meterExposure(coarse) - K.meterExposure(fine)), `${where}: ${K.meterExposure(coarse).toFixed(2)} stops, ${K.meterExposure(fine).toFixed(2)} from the finer picture`);
      }
      return `${seen.join(', ')} stops; ${t.done(0.3, 'largest difference from a picture twice as fine')}`;
    } }];
  }

  return { checks, run, pictureChecks, fallPictureChecks, meterChecks, stripUniforms, PICTURE_LIMIT, equatorialEdge, polarEdge, integrate, tally, random, unit, rel };
});

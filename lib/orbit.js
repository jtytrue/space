// Kepler orbits on the sky, and the relativity numbers that follow from them. Pure functions, no DOM.
// Browser: <script src="../lib/orbit.js"> defines globalThis.Orbit.   Node: require('../lib/orbit.js').
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api; else root.Orbit = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  // ---------- constants (SI). AU and c are exact by definition; the year is the Julian year. ----------
  const C = 299792458, AU = 149597870700, YEAR = 365.25 * 86400;
  const AU_PER_YEAR = AU / YEAR / 1000;                 // 1 AU/yr in km/s
  const TAU = 2 * Math.PI, RAD = Math.PI / 180;

  // ---------- published element sets for the star S2 ----------
  // aArcsec: semi-major axis; iDeg: inclination; OmegaDeg: position angle of the ascending node; omegaDeg: argument of
  // pericentre; tPeri: decimal year; r0pc: distance; massMsun: the mass the paper itself quotes. err: 1-sigma, as printed.
  // The GRAVITY elements are osculating (they describe the ellipse the star was on at its 2010 apocentre).
  const ELEMENT_SETS = [
    {
      id: 'gillessen2017', name: 'Gillessen 2017',
      aArcsec: 0.1255, e: 0.8839, iDeg: 134.18, OmegaDeg: 226.94, omegaDeg: 65.51, tPeri: 2002.33, periodYr: 16.00, periodDerived: false,
      r0pc: 8330, massMsun: 4.35e6,
      err: { aArcsec: 0.0009, e: 0.0019, iDeg: 0.40, OmegaDeg: 0.60, omegaDeg: 0.57, tPeri: 0.01, periodYr: 0.02, r0pc: 120, massMsun: 0.13e6 },
      citation: 'Gillessen et al. 2017, ApJ 837, 30', url: 'https://arxiv.org/abs/1611.09144',
      where: 'Elements: Table 3 (Appendix D). Mass and distance: Eq. 2 and Table 1 row 3, the combined S2 fit whose potential Table 3 was computed in.',
      note: 'The paper\'s final estimate, from 17 stars together, is 4.28 ± 0.10 million at 8,320 parsecs.',
    },
    {
      id: 'gravity2018', name: 'GRAVITY 2018',
      aArcsec: 0.12540, e: 0.88466, iDeg: 133.818, OmegaDeg: 227.85, omegaDeg: 66.13, tPeri: 2018.37974, periodYr: 16.0518, periodDerived: false,
      r0pc: 8122, massMsun: 4.100e6,
      err: { aArcsec: 0.00018, e: 0.00018, iDeg: 0.093, OmegaDeg: 0.19, omegaDeg: 0.12, tPeri: 0.00015, r0pc: 31, massMsun: 0.034e6 },
      citation: 'GRAVITY Collaboration 2018, A&A 615, L15', url: 'https://arxiv.org/abs/1807.09409',
      where: 'Table A.1, column "with Schwarzschild precession".',
      note: '',
      published: { periAU: 120, periRs: 1400, vPeriKms: 7650, betaPeri: 0.0255, redshiftPeriKms: 200 },
    },
    {
      id: 'gravity2020', name: 'GRAVITY 2020',
      aArcsec: 0.125058, e: 0.884649, iDeg: 134.567, OmegaDeg: 228.171, omegaDeg: 66.263, tPeri: 2018.37900, periodYr: 16.0455, periodDerived: false,
      r0pc: 8246.7, massMsun: 4.261e6,
      err: { aArcsec: 0.000041, e: 0.000066, iDeg: 0.033, OmegaDeg: 0.031, omegaDeg: 0.031, tPeri: 0.00016, periodYr: 0.0013, r0pc: 9.3, massMsun: 0.012e6 },
      citation: 'GRAVITY Collaboration 2020, A&A 636, L5', url: 'https://arxiv.org/abs/2004.07187',
      where: 'Table E.1 (Appendix E).',
      note: '',
      published: { periAU: 120, periRs: 1400, vPeriKms: 7700, redshiftPeriKms: 200, precessionArcmin: 12.1 },
    },
    {
      id: 'gravity2022', name: 'GRAVITY 2022',
      aArcsec: 0.12495, e: 0.88441, iDeg: 134.70, OmegaDeg: 228.19, omegaDeg: 66.25, tPeri: 2018.3789, periodYr: 0, periodDerived: true,
      r0pc: 8277, massMsun: 4.297e6,
      err: { aArcsec: 0.00004, e: 0.00006, iDeg: 0.03, OmegaDeg: 0.03, omegaDeg: 0.03, tPeri: 0.0001, r0pc: 9, massMsun: 0.012e6 },
      citation: 'GRAVITY Collaboration 2022, A&A 657, L12', url: 'https://arxiv.org/abs/2112.07478',
      where: 'Table B.1 (Appendix B), four-star fit. The table has no period.',
      note: '',
      published: { precessionArcmin: 12.1 },
    },
    {
      id: 'gravity2024', name: 'GRAVITY 2024',
      aArcsec: 0.12502, e: 0.88444, iDeg: 134.67, OmegaDeg: 228.21, omegaDeg: 66.279, tPeri: 2018.3789, periodYr: 0, periodDerived: true,
      r0pc: 8275.9, massMsun: 4.2996e6,
      err: { aArcsec: 0.00003, e: 0.00006, iDeg: 0.02, OmegaDeg: 0.03, omegaDeg: 0.029, tPeri: 0.0001, r0pc: 8.6, massMsun: 0.0118e6 },
      citation: 'GRAVITY Collaboration 2024, A&A 692, A242', url: 'https://arxiv.org/abs/2409.12261',
      where: 'Table B.1 (Appendix B), four-star fit. The table has no period.',
      note: '',
      published: { vPeriKms: 7700, periRs: 1400, precessionArcmin: 12.1 },
    },
  ];

  // ---------- Kepler ----------
  // Eccentric anomaly E solving E - e sin E = M (radians), 0 <= e < 1. Any M; E keeps M's whole turns.
  // Newton's method, kept inside a bracket that always contains the root, so it cannot run away at high e.
  function solveKepler(M, e) {
    const turns = Math.round(M / TAU) * TAU, m = M - turns, s = m < 0 ? -1 : 1, x = Math.abs(m);
    let lo = x, hi = Math.min(x + e, Math.PI), E = x + e * Math.sin(x) / (1 - Math.sin(x + e) + Math.sin(x));
    if (!(E >= lo && E <= hi)) E = 0.5 * (lo + hi);
    for (let k = 0; k < 60; k++) {
      const f = E - e * Math.sin(E) - x;
      if (Math.abs(f) < 1e-16) break;
      if (f > 0) hi = E; else lo = E;
      let next = E - f / (1 - e * Math.cos(E));
      if (!(next >= lo && next <= hi)) next = 0.5 * (lo + hi);
      if (next === E) break;
      E = next;
    }
    return turns + s * E;
  }

  // Where S2 is at time t (decimal year), and how fast it is moving.
  //
  // Axes: X toward north (Dec increasing), Y toward east (RA increasing), Z along the line of sight, AWAY from us.
  // i: 0 to 90 deg = position angle increases with time (counter-clockwise with north up, east left); 90 to 180 = clockwise.
  // Omega: position angle, from north through east, of the node where the star crosses the sky plane moving away from us.
  // omega: angle from that node to pericentre, in the orbital plane, in the direction of motion.
  // Line-of-sight velocity is positive when receding. This is the visual-binary convention (Thiele-Innes constants A B F G,
  // plus C and H for the third axis); tests/orbit.check.js confirms it against measured positions and velocities of S2.
  // Not included: relativity, light travel time across the orbit, any motion of Sgr A*.
  //
  // Returns dRA, dDec (arcsec, offsets from Sgr A*); zAU and rAU (depth, true 3-D separation); vRA, vDec, vLos, vSky, v (km/s);
  // E (eccentric anomaly).
  function skyPosition(el, t) {
    const a = el.aArcsec * el.r0pc, e = el.e, n = TAU / el.periodYr, b = Math.sqrt(1 - e * e);
    const E = solveKepler(n * (t - el.tPeri), e), cE = Math.cos(E), sE = Math.sin(E);
    const x = cE - e, y = b * sE, Edot = n / (1 - e * cE), vx = -sE * Edot, vy = b * cE * Edot;   // orbital plane, units of a
    const co = Math.cos(el.omegaDeg * RAD), so = Math.sin(el.omegaDeg * RAD), cO = Math.cos(el.OmegaDeg * RAD), sO = Math.sin(el.OmegaDeg * RAD);
    const ci = Math.cos(el.iDeg * RAD), si = Math.sin(el.iDeg * RAD);
    const A = co * cO - so * sO * ci, B = co * sO + so * cO * ci, Cz = so * si;
    const F = -so * cO - co * sO * ci, G = -so * sO + co * cO * ci, H = co * si;
    const k = a * AU_PER_YEAR;
    const vDec = k * (A * vx + F * vy), vRA = k * (B * vx + G * vy), vLos = k * (Cz * vx + H * vy);
    return {
      dRA: el.aArcsec * (B * x + G * y), dDec: el.aArcsec * (A * x + F * y),
      zAU: a * (Cz * x + H * y), rAU: a * (1 - e * cE),
      vRA, vDec, vLos, vSky: Math.hypot(vRA, vDec), v: Math.hypot(vRA, vDec, vLos), E,
    };
  }

  // ---------- Kepler's third law ----------
  // An angle in arcseconds times a distance in parsecs is a length in AU (that is how the parsec is defined).
  // Then M = a^3 / P^2 in solar masses, with a in AU and P in years.
  function massFromOrbit(aArcsec, periodYr, r0pc) {
    const aAU = aArcsec * r0pc, aCubed = aAU ** 3, pSquared = periodYr ** 2;
    return { aAU, aCubed, pSquared, massMsun: aCubed / pSquared };
  }
  const periodFromMass = (aArcsec, massMsun, r0pc) => Math.sqrt((aArcsec * r0pc) ** 3 / massMsun);

  // ---------- Thiele-Innes constants ----------
  // The orbit's size and orientation as four numbers, in the units of a:  dDec = A x + F y,  dRA = B x + G y,
  // where x = cos E - e, y = sqrt(1 - e^2) sin E. Same convention as skyPosition.
  function thieleInnes(el) {
    const co = Math.cos(el.omegaDeg * RAD), so = Math.sin(el.omegaDeg * RAD), cO = Math.cos(el.OmegaDeg * RAD), sO = Math.sin(el.OmegaDeg * RAD);
    const ci = Math.cos(el.iDeg * RAD), a = el.aArcsec;
    return { A: a * (co * cO - so * sO * ci), B: a * (co * sO + so * cO * ci), F: a * (-so * cO - co * sO * ci), G: a * (-so * sO + co * cO * ci) };
  }
  // The way back. (Omega, omega) and (Omega + 180, omega + 180) give the same A B F G, so this returns the one with
  // 0 <= Omega < 180, the usual choice when nobody knows which node is the ascending one.
  const wrap360 = d => ((d % 360) + 360) % 360, wrap180 = d => d - 360 * Math.round(d / 360);
  function fromThieleInnes({ A, B, F, G }) {
    const u = 0.5 * Math.hypot(A + G, B - F), v = 0.5 * Math.hypot(A - G, B + F);       // a cos^2(i/2), a sin^2(i/2)
    const sum = Math.atan2(B - F, A + G), diff = Math.atan2(B + F, A - G);
    let OmegaDeg = wrap360((sum + diff) / 2 / RAD), omegaDeg = (sum - diff) / 2 / RAD;
    if (Math.abs(wrap180(OmegaDeg + omegaDeg - sum / RAD)) > 90) omegaDeg += 180;
    if (OmegaDeg >= 180) { OmegaDeg -= 180; omegaDeg += 180; }
    return { aArcsec: u + v, iDeg: 2 * Math.atan2(Math.sqrt(v), Math.sqrt(u)) / RAD, OmegaDeg, omegaDeg: wrap360(omegaDeg) };
  }

  // ---------- fitting an orbit to measured positions ----------
  // Inverse of a symmetric positive definite matrix, or null when it is singular to working precision. Rows and columns
  // are first scaled to unit diagonal, so parameters in different units do not matter.
  function invertSPD(M) {
    const n = M.length, d = M.map((r, i) => Math.sqrt(r[i])), L = M.map(() => new Array(n).fill(0)), inv = M.map(() => new Array(n).fill(0));
    if (!d.every(x => x > 0 && Number.isFinite(x))) return null;
    for (let i = 0; i < n; i++) for (let j = 0; j <= i; j++) {
      let q = M[i][j] / (d[i] * d[j]);
      for (let k = 0; k < j; k++) q -= L[i][k] * L[j][k];
      if (i === j) { if (!(q > 1e-13)) return null; L[i][i] = Math.sqrt(q); } else L[i][j] = q / L[j][j];
    }
    for (let c = 0; c < n; c++) {
      const y = new Array(n).fill(0);
      for (let i = 0; i < n; i++) { let q = i === c ? 1 : 0; for (let k = 0; k < i; k++) q -= L[i][k] * y[k]; y[i] = q / L[i][i]; }
      for (let i = n - 1; i >= 0; i--) { let q = y[i]; for (let k = i + 1; k < n; k++) q -= L[k][i] * y[k]; y[i] = q / L[i][i]; }
      for (let i = 0; i < n; i++) inv[i][c] = y[i] / (d[i] * d[c]);
    }
    return inv;
  }

  // Nelder-Mead: walk a simplex downhill. f may return Infinity outside its bounds.
  function nelderMead(f, start, steps, maxIter) {
    const n = start.length, mix = (a, b, k) => a.map((x, i) => x + k * (b[i] - x));
    let S = [start, ...steps.map((h, i) => start.map((x, j) => j === i ? x + h : x))].map(p => ({ p, v: f(p) }));
    for (let k = 0; k < maxIter; k++) {
      S.sort((a, b) => a.v - b.v);
      const best = S[0], worst = S[n];
      if (worst.v - best.v <= 1e-10 * (best.v + 1e-12) && S.every(s => s.p.every((x, i) => Math.abs(x - best.p[i]) <= 1e-7 * (1 + Math.abs(steps[i]))))) break;
      const mid = start.map((_, i) => S.slice(0, n).reduce((q, s) => q + s.p[i], 0) / n), at = m => { const p = mix(mid, worst.p, m); return { p, v: f(p) }; };
      const r = at(-1);
      if (r.v < best.v) { const x = at(-2); S[n] = x.v < r.v ? x : r; continue; }
      if (r.v < S[n - 1].v) { S[n] = r; continue; }
      const c = at(r.v < worst.v ? -0.5 : 0.5);
      if (c.v < Math.min(r.v, worst.v)) { S[n] = c; continue; }
      S = S.map((s, i) => { if (!i) return s; const p = mix(best.p, s.p, 0.5); return { p, v: f(p) }; });
    }
    return S.sort((a, b) => a.v - b.v)[0];
  }

  // At most max items of a list, evenly spread through it, first and last included.
  const thin = (list, max) => list.length <= max ? list : Array.from({ length: max }, (_, k) => list[Math.round(k * (list.length - 1) / (max - 1))]);

  const NODE_FLOOR = 300, NODE_R0 = 8000;                                // km/s and pc, for choosing the ascending node in fit()

  // Fit a Kepler orbit to positions: points = [{ t, dRA, dDec, eRA, eDec }], decimal years and arcseconds, east and north
  // positive, errors 1-sigma. Variable projection: once (e, period, tPeri) are given, the sky position is linear in A B F G
  // (and in a frame offset and drift), so those come from weighted linear least squares and only three numbers are searched:
  // a coarse grid, then Nelder-Mead from the best few grid cells, then Gauss-Newton on all parameters to finish.
  //
  // options: frame       true = also fit where the black hole sits in the data's coordinates and how that point drifts
  //          velocities  [{ t, v, eV }] line-of-sight, km/s, positive receding. Used ONLY to pick the ascending node, and
  //                      only when speeds that are all wrong by NODE_FLOOR km/s could not change the choice (see below).
  //          periodMin, periodMax (years), eMax (default 0.99). periodMax defaults to 5 times the time covered, periodMin to
  //                      1/12 of it. With fewer than about two dates per lap a short period can imitate a long one, so with
  //                      few dates periodMin is larger, up to 1/5 of the time covered.
  //
  // With more than 300 points the search runs on 300 of them, spread evenly in time; the final Gauss-Newton uses them all.
  //
  // Returns { ok: false, reason } when there are too few points or no orbital motion can be seen in them, or { ok: true, ... }:
  //   aArcsec e iDeg OmegaDeg omegaDeg tPeri periodYr   as in ELEMENT_SETS. tPeri is the passage nearest the middle of the data.
  //   massPerR0Cubed   a^3/P^2 with a in arcsec. Times (distance in pc)^3 it is the mass in Suns; positions give nothing more.
  //   err              1-sigma for all of the above, or null when the data do not determine them (see errReason).
  //                    From the covariance of the full linearised fit; multiplied by sqrt(reduced chi^2) if that exceeds 1.
  //   rough            true when err should be read as a minimum: less than 90 % of a lap is covered, or a^3/P^2 is uncertain by
  //                    more than 10 %. The error formula assumes small errors, and then the true misfit can be several times larger.
  //   poor             true when reduced chi^2 is above 10: the orbit does not pass through the points. Do not trust it.
  //   faceOn           true when the orbit is face-on (iDeg near 0 or 180) as far as the points can tell. The node and the
  //                    pericentre angle are then not separately defined: OmegaDeg and omegaDeg are null, in err too. What is
  //                    defined is periAngleDeg, the direction from the black hole to pericentre on the sky (north through
  //                    east): Omega + omega near 0, Omega - omega near 180. It is null for any other orbit.
  //   thieleInnes      { A, B, F, G } in arcsec: the fitted ellipse, always defined. fromThieleInnes gives angles to draw it with.
  //   frame            null, or { t0, x0, y0, vx, vy, err }: arcsec and arcsec/yr, x east, y north. The black hole is at
  //                    x0 + vx (t - t0), y0 + vy (t - t0) in the data's coordinates.
  //   node             'velocities' = the velocities chose the branch; 'ambiguous' = Omega is the one below 180, and
  //                    (Omega + 180, omega + 180) fits exactly as well; 'undefined' = face-on, no node.
  //   chi2 dof redChi2, rmsArcsec (per coordinate, unweighted), n (points used), orbitsCovered, residuals [{ t, dRA, dDec }]
  function fit(points, options = {}) {
    const fail = reason => ({ ok: false, reason });
    const good = points.filter(p => [p.t, p.dRA, p.dDec, p.eRA, p.eDec].every(Number.isFinite) && p.eRA > 0 && p.eDec > 0);
    const N = good.length, frame = !!options.frame, nLin = frame ? 4 : 2, nPar = 3 + 2 * nLin, dof = 2 * N - nPar;
    if (dof < 1) return fail('Not enough points: this fit needs at least ' + (Math.floor(nPar / 2) + 1) + ', and there are ' + N + '.');
    let tMin = Infinity, tMax = -Infinity;                               // a loop: spreading a long list into Math.min overflows the stack
    for (const p of good) { tMin = Math.min(tMin, p.t); tMax = Math.max(tMax, p.t); }
    const span = tMax - tMin, t0 = (tMin + tMax) / 2;
    if (!(span > 0)) return fail('All the points have the same date.');
    good.sort((a, b) => a.t - b.t);
    let dates = 1; for (let k = 1, from = tMin; k < N; k++) if (good[k].t - from > span / 200) { dates++; from = good[k].t; }
    const pMin = options.periodMin || Math.min(span / 5, Math.max(span / 12, 2 * span / (dates - 1))), pMax = options.periodMax || 5 * span, eMax = options.eMax || 0.99;
    const pack = pts => {                                                // points as columns; [0] is Dec, [1] is RA
      const T = pts.map(p => p.t), basis = Array.from({ length: 4 }, () => new Float64Array(pts.length)); basis[2].fill(1); T.forEach((t, k) => { basis[3][k] = t - t0; });
      return { T, basis, obs: [pts.map(p => p.dDec), pts.map(p => p.dRA)], w: [pts.map(p => p.eDec ** -2), pts.map(p => p.eRA ** -2)] };
    };
    const every = pack(good), few = N > 300 ? pack(thin(good, 300)) : every;

    // weighted linear least squares in one coordinate c, using the basis functions from..to-1
    function linear({ T, basis, obs, w }, c, from, to) {
      const M = [], rhs = [], n = T.length, W = w[c], O = obs[c];
      for (let i = from; i < to; i++) {
        const row = [], a = basis[i]; let q = 0;
        for (let k = 0; k < n; k++) q += W[k] * a[k] * O[k];
        rhs.push(q);
        for (let j = from; j <= i; j++) { const b = basis[j]; q = 0; for (let k = 0; k < n; k++) q += W[k] * a[k] * b[k]; row.push(q); }
        M.push(row);
      }
      for (let i = 0; i < M.length; i++) for (let j = i + 1; j < M.length; j++) M[i][j] = M[j][i];
      const inv = invertSPD(M); if (!inv) return null;
      const x = inv.map(r => r.reduce((q, v, j) => q + v * rhs[j], 0));
      let chi2 = 0;
      for (let k = 0; k < n; k++) { let r = O[k]; for (let i = 0; i < x.length; i++) r -= x[i] * basis[from + i][k]; chi2 += W[k] * r * r; }
      return { x, chi2 };
    }
    // best linear coefficients for this shape: lin[0] for Dec (A, F, y0, vy), lin[1] for RA (B, G, x0, vx)
    function solve([e, P, tp], D = every) {
      if (!(e >= 0 && e <= eMax && P >= pMin && P <= pMax)) return null;
      const n = TAU / P, b = Math.sqrt(1 - e * e), { T, basis } = D;
      for (let k = 0; k < T.length; k++) { const E = solveKepler(n * (T[k] - tp), e); basis[0][k] = Math.cos(E) - e; basis[1][k] = b * Math.sin(E); }
      const y = linear(D, 0, 0, nLin), x = y && linear(D, 1, 0, nLin);
      return x ? { q: [e, P, tp], lin: [y.x, x.x], chi2: y.chi2 + x.chi2 } : null;
    }
    const costOn = D => q => { const s = solve(q, D); return s ? s.chi2 : Infinity; }, cost = costOn(few);

    // Coarse grid over the three non-linear numbers. A period wrong by dP puts the first and last point wrong by
    // (span / 2) dP / P^2 laps, so the step in P shrinks as P^2 / span: neighbours differ there by at most a tenth of a lap.
    const grid = [], nT = 24, stepP = P => P * Math.min(0.134, 0.2 * P / span);
    for (const e of [0.05, 0.3, 0.5, 0.7, 0.8, 0.88, 0.94]) if (e < eMax) for (let P = pMin + stepP(pMin) / 2; P < pMax; P += stepP(P)) {
      for (let j = 0; j < nT; j++) { const q = [e, P, t0 + P * (j / nT - 0.5)]; grid.push({ q, v: cost(q) }); }
    }
    grid.sort((a, b) => a.v - b.v);
    const starts = [];
    for (const g of grid) {                                              // the best cells that are not neighbours of each other
      if (starts.length === 10 || !Number.isFinite(g.v)) break;
      if (!starts.some(s => Math.abs(s.q[0] - g.q[0]) < 0.15 && Math.abs(s.q[1] - g.q[1]) < 1.5 * stepP(g.q[1]) && Math.abs(s.q[2] - g.q[2]) < 0.1 * g.q[1])) starts.push(g);
    }
    if (!starts.length) return fail('No orbit could be fitted to these points.');
    const walk = (f, q, k, it) => nelderMead(f, q, [q[0] > 0.5 ? -0.05 * k : 0.05 * k, 0.05 * k * q[1] * Math.min(1, q[1] / span), 0.03 * k * q[1]], it);
    const ends = starts.map(s => walk(cost, s.q, 1, 150)).sort((a, b) => a.v - b.v).slice(0, 3).map(s => walk(cost, s.p, 0.2, 400)).map(s => ({ p: s.p, v: costOn(every)(s.p) })).sort((a, b) => a.v - b.v);
    let best = solve(ends[0].p);
    if (!best) return fail('No orbit could be fitted to these points.');

    // full normal matrix, all parameters: e, P, tPeri, then the Dec and the RA coefficients
    function linearise(s) {
      const [e, P, tp] = s.q, n = TAU / P, b = Math.sqrt(1 - e * e), M = Array.from({ length: nPar }, () => new Array(nPar).fill(0)), g = new Array(nPar).fill(0), res = [], { T, obs, w } = every;
      for (let k = 0; k < N; k++) {
        const m = n * (T[k] - tp), E = solveKepler(m, e), c = Math.cos(E), q = Math.sin(E), D = 1 / (1 - e * c), x = [c - e, b * q, 1, T[k] - t0];
        const dx = [-q * q * D - 1, q * D * m / P, q * D * n], dy = [b * c * q * D - e / b * q, -b * c * D * m / P, -b * c * D * n], out = [];
        for (let a = 0; a < 2; a++) {
          const L = s.lin[a], row = new Array(nPar).fill(0); let r = obs[a][k];
          for (let i = 0; i < 3; i++) row[i] = L[0] * dx[i] + L[1] * dy[i];
          for (let i = 0; i < nLin; i++) { row[3 + a * nLin + i] = x[i]; r -= L[i] * x[i]; }
          for (let i = 0; i < nPar; i++) if (row[i]) { g[i] += w[a][k] * row[i] * r; for (let j = 0; j < nPar; j++) M[i][j] += w[a][k] * row[i] * row[j]; }
          out.push(r);
        }
        res.push({ t: T[k], dRA: out[1], dDec: out[0] });
      }
      return { cov: invertSPD(M), g, res };
    }
    let lin = linearise(best);
    for (let k = 0; k < 30 && lin.cov; k++) {                            // Gauss-Newton, halving any step that goes uphill
      const step = lin.cov.slice(0, 3).map(r => r.reduce((q, v, j) => q + v * lin.g[j], 0));
      let next = null;
      for (let h = 1; h > 1e-3 && !next; h /= 2) { const s = solve(best.q.map((x, i) => x + h * step[i])); if (s && s.chi2 < best.chi2) next = s; }
      if (!next) break;
      best = next; lin = linearise(best);
    }

    // Is there an orbit in these points at all? Compare with a star that stands still or drifts in a straight line at constant
    // speed: no bend, no pull, no mass. Tried on pure noise, the orbit's extra freedom lowers chi^2 by up to about 30; ask for
    // 60, times the reduced chi^2 when the errors are too small (up to 10; beyond that the fit is flagged as poor anyway).
    const straight = linear(every, 0, 2, 4), straightRA = linear(every, 1, 2, 4), scale = Math.max(1, best.chi2 / dof);
    if (straight && straightRA && straight.chi2 + straightRA.chi2 - best.chi2 < 60 * Math.min(10, scale))
      return fail('These positions show no clear orbital motion: a star that stands still, or drifts in a straight line, matches them about as well as an orbit does.');

    // back to orbital elements
    const [e, P] = best.q, tPeri = best.q[2] + P * Math.round((t0 - best.q[2]) / P), chi2 = best.chi2, redChi2 = chi2 / dof;
    if (tPeri !== best.q[2]) { best.q[2] = tPeri; lin = linearise(best); }   // so the error quoted belongs to this passage
    const iF = 4, iB = 3 + nLin, iG = iB + 1;
    const flat = [e, P, tPeri, ...best.lin[0], ...best.lin[1]];
    // the ellipse as two lengths and two angles: near = a cos^2(i/2) at angle Omega + omega, far = a sin^2(i/2) at Omega - omega
    const halves = p => { const A = p[3], F = p[iF], B = p[iB], G = p[iG]; return [[(A + G) / 2, (B - F) / 2], [(A - G) / 2, (B + F) / 2]]; };
    const derive = p => {
      const o = fromThieleInnes({ A: p[3], F: p[iF], B: p[iB], G: p[iG] }), [u, v] = halves(p);
      return [o.aArcsec, o.iDeg, o.OmegaDeg, o.omegaDeg, o.aArcsec ** 3 / (p[1] * p[1]), Math.hypot(...u), Math.atan2(u[1], u[0]) / RAD, Math.hypot(...v), Math.atan2(v[1], v[0]) / RAD, ...u, ...v];
    };
    const val = derive(flat), aFit = val[0], small = val[5] < val[7] ? 5 : 7, big = 12 - small;   // small: the half that vanishes when face-on

    let err = null, frameErr = null, errReason = '', faceOn = val[small] < 1e-8 * aFit || (!lin.cov && Math.sin(val[1] * RAD) < 0.02);
    if (!lin.cov) errReason = 'The points do not pin the orbit down, so no uncertainties are given.';
    else {
      const k = Math.max(1, redChi2), C2 = lin.cov, sd = i => Math.sqrt(k * C2[i][i]);
      const grad = val.map(() => new Array(nPar).fill(0));                // d(derived)/d(parameter), by central differences
      for (const j of [1, 3, iF, iB, iG]) {
        const h = 1e-5 * (j === 1 ? P : aFit), up = derive(flat.map((x, i) => i === j ? x + h : x)), dn = derive(flat.map((x, i) => i === j ? x - h : x));
        up.forEach((u, i) => { let d = u - dn[i]; if ([2, 3, 6, 8].includes(i)) d -= 180 * Math.round(d / 180); grad[i][j] = d / (2 * h); });
      }
      const spread = r => Math.sqrt(Math.max(0, k * r.reduce((q, x, i) => q + x * r.reduce((z, y, j) => z + C2[i][j] * y, 0), 0))), D = grad.map(spread);
      // Face-on: the vanishing half is a little arrow, and its direction means nothing while its length is within 2.5 sigma of zero.
      // (The tilt grows as the square root of that length, so this is the tilt being within 5 of its own formal errors of 0 or 180.)
      const g0 = small === 5 ? 9 : 11, tiny = Math.max(D[g0], D[g0 + 1]);
      // Beyond about 37 degrees (a tenth of a) that only says the whole orbit is loose, not that it is face-on.
      faceOn = faceOn || val[small] < Math.min(2.5 * tiny, 0.1 * aFit);
      if (faceOn) {                                                       // the straight-line error formula breaks down here, so go around it
        const tilt = x => 2 * Math.asin(Math.sqrt(Math.min(1, x / aFit))) / RAD, now = tilt(val[small]), slack = Math.max(tiny, val[small]);
        D[1] = Math.max(tilt(val[small] + tiny) - now, now - tilt(Math.max(0, val[small] - tiny)));
        D[0] = Math.hypot(D[big], slack);                                 // a is the sum of the two halves, and the small one may really be zero
        D[4] = Math.hypot(spread(grad[big].map((x, j) => 3 * aFit * aFit / (P * P) * x - (j === 1 ? 2 * val[4] / P : 0))), 3 * aFit * aFit / (P * P) * slack);
        D[2] = D[3] = null;
      }
      err = { aArcsec: D[0], e: sd(0), iDeg: D[1], OmegaDeg: D[2], omegaDeg: D[3], tPeri: sd(2), periodYr: sd(1), massPerR0Cubed: D[4], periAngleDeg: faceOn ? D[big + 1] : null };
      if (!Object.values(err).every(x => x === null || Number.isFinite(x))) { err = null; errReason = 'The uncertainties could not be computed.'; }
      else if (e > eMax - 1e-3 || P > pMax * 0.999 || P < pMin * 1.001) { err = null; errReason = 'The best orbit is at the edge of the range searched, so no uncertainties are given.'; }
      else if (frame) frameErr = { y0: sd(5), vy: sd(6), x0: sd(9), vx: sd(10) };
    }
    if (err && redChi2 <= 10 && aFit < 3 * err.aArcsec) return fail('No orbit can be made out: the size of the best one is not clearly larger than its uncertainty.');

    const out = {
      ok: true, aArcsec: val[0], e, iDeg: val[1], OmegaDeg: faceOn ? null : val[2], omegaDeg: faceOn ? null : val[3], tPeri, periodYr: P, massPerR0Cubed: val[4],
      faceOn, periAngleDeg: faceOn ? wrap360(val[big + 1]) : null, thieleInnes: { A: flat[3], B: flat[iB], F: flat[iF], G: flat[iG] },
      err, errReason, poor: redChi2 > 10, rough: span / P < 0.9 || !err || err.massPerR0Cubed > 0.1 * val[4], node: faceOn ? 'undefined' : 'ambiguous',
      frame: frame ? { t0, x0: best.lin[1][2], y0: best.lin[0][2], vx: best.lin[1][3], vy: best.lin[0][3], err: frameErr } : null,
      chi2, dof, redChi2, rmsArcsec: Math.sqrt(lin.res.reduce((q, r) => q + r.dRA ** 2 + r.dDec ** 2, 0) / (2 * N)), n: N, orbitsCovered: span / P, residuals: lin.res,
    };
    // Swapping the nodes flips the sign of every line-of-sight velocity, whatever the distance. Add up measured times predicted
    // speed: positive = this branch, negative = the other.
    // The prediction leaves out relativity (up to about 200 km/s near pericentre), light travel time across the orbit, and any
    // offset shared by all the speeds. So the sum must keep its sign even if EVERY speed were wrong by NODE_FLOOR in the
    // unlucky direction, and by 3 sigma of the quoted errors on top. For a single speed that means |v| > 300 + 3 eV.
    // Speeds predicted to be below the floor (at NODE_R0 parsecs) are not used: a small error in the orbit can flip their sign.
    let sum = 0, bias = 0, noise = 0;
    if (!faceOn) for (const { t, v, eV } of options.velocities || []) if (Number.isFinite(v) && Number.isFinite(t) && eV > 0) {
      const u = skyPosition({ ...out, r0pc: NODE_R0 }, t).vLos, q = u / (eV * eV + NODE_FLOOR ** 2);
      if (Math.abs(u) > NODE_FLOOR) { sum += q * v; bias += Math.abs(q) * NODE_FLOOR; noise += (q * eV) ** 2; }
    }
    if (Math.abs(sum) > bias + 3 * Math.sqrt(noise)) {
      out.node = 'velocities';
      if (sum < 0) { out.OmegaDeg = wrap360(out.OmegaDeg + 180); out.omegaDeg = wrap360(out.omegaDeg + 180); }
    }
    return out;
  }

  // ---------- reading pasted measurements ----------
  // Rows in the column order of VizieR table J/ApJ/707/L114/table1: an optional record number, then
  //   Ep.A  oRA  e_oRA  oDE  e_oDE  Tel.A   Ep.V  VLSR  e_VLSR  Tel.V
  // separated by spaces, tabs, ; | or commas. The last four are often blank. A year is recognised by its size.
  // units: 'mas', 'arcsec' or 'auto' (offsets larger than 2 can only be mas: S2 never gets 0.3 arcsec away).
  // The position and the speed on a row are read separately: with a separator, a bad position does not cost a good speed.
  // Returns { points (arcsec), velocities (km/s), units, skipped (lines with text that were not used at all),
  // badPositions (lines whose speed was used but whose position was incomplete or unusable) }.
  function parseMeasurements(text, units = 'auto') {
    const isYear = x => x >= 1950 && x < 2100, points = [], velocities = [];
    let skipped = 0, badPositions = 0;
    for (const raw of String(text).split(/\r?\n|\r/)) {
      const lineText = raw.replace(/[\u2212\u2013]/g, '-').replace(/\u00b1|\+\/-/g, ' ').replace(/\u00a0/g, ' ');
      if (!lineText.trim()) continue;
      const sep = ['\t', ';', '|', ','].find(c => lineText.includes(c));      // with a separator, a blank cell keeps its place
      const cells = (sep ? lineText.split(sep) : lineText.trim().split(/\s+/)).map(c => c.trim()), v = cells.map(c => c === '' ? NaN : Number(c));
      let used = false, k = lineText.trim()[0] === '#' ? -1 : v.findIndex(isYear);
      if (k >= 0) {
        const [x, ex, y, ey] = v.slice(k + 1, k + 5);
        if ([x, ex, y, ey].every(q => Math.abs(q) < 1900) && ex > 0 && ey > 0) {
          points.push({ t: v[k], dRA: x, dDec: y, eRA: ex, eDec: ey }); used = true;
        }
        // the speed's own date comes after the position columns
        const k2 = used || sep ? v.findIndex((q, i) => i > k + 4 && isYear(q)) : -1, second = k2 >= 0, first = k;
        if (used || second) k = k2;
        // a row holding only a velocity must name its telescope, or it could be a position with its errors missing
        if (k >= 0 && Number.isFinite(v[k + 1]) && v[k + 2] > 0 && (second || /^[A-Za-z]/.test(cells[k + 3] || ''))) {
          velocities.push({ t: v[k], v: v[k + 1], eV: v[k + 2] });
          if (!used && second && cells.slice(first + 1, first + 5).some(c => c !== '')) badPositions++;
          used = true;
        }
      }
      if (!used) skipped++;
    }
    if (units === 'auto') units = points.some(p => Math.max(Math.abs(p.dRA), Math.abs(p.dDec)) > 2) ? 'mas' : 'arcsec';
    if (units === 'mas') for (const p of points) for (const q of ['dRA', 'dDec', 'eRA', 'eDec']) p[q] /= 1000;
    return { points, velocities, units, skipped, badPositions };
  }

  // ---------- made-up measurements ----------
  // A repeatable random generator (mulberry32) and normally distributed numbers from it.
  function seededNormal(seed) {
    let s = seed >>> 0;
    const u = () => { s = (s + 0x6D2B79F5) >>> 0; let z = s; z = Math.imul(z ^ (z >>> 15), z | 1); z ^= z + Math.imul(z ^ (z >>> 7), z | 61); return ((z ^ (z >>> 14)) >>> 0) / 4294967296; };
    return () => Math.sqrt(-2 * Math.log(1 - u())) * Math.cos(TAU * u());
  }
  // n positions evenly spaced from t1 to t2 on the orbit el, each coordinate with random error sigma (arcsec).
  // frame = { t0, x0, y0, vx, vy } shifts them the way a wrong zero point would.
  function syntheticPoints(el, { t1, t2, n, sigma, seed = 1, noise = true, frame = null }) {
    const g = seededNormal(seed);
    return Array.from({ length: n }, (_, k) => {
      const t = t1 + (t2 - t1) * k / (n - 1), p = skyPosition(el, t), f = frame || { t0: 0, x0: 0, y0: 0, vx: 0, vy: 0 }, dt = t - f.t0;
      return { t, dRA: p.dRA + f.x0 + f.vx * dt + (noise ? sigma * g() : 0), dDec: p.dDec + f.y0 + f.vy * dt + (noise ? sigma * g() : 0), eRA: sigma, eDec: sigma };
    });
  }

  // ---------- relativity ----------
  // GM is taken from the orbit itself, 4 pi^2 a^3 / P^2, so speeds and separations are exactly consistent. (It differs from
  // massMsun times the Sun's GM by a few parts in 100,000, because "a in AU, P in years" is only that accurate.)
  // Redshift: leading order in v/c, z = v^2/(2c^2) [transverse Doppler] + GM/(r c^2) [gravitational], quoted as c z.
  // It leaves out the ordinary Doppler shift from motion along the line of sight, and terms of order (v/c)^3 and beyond.
  // Precession: Schwarzschild, 6 pi GM / (c^2 a (1 - e^2)) per orbit, in the orbital plane.
  function relativity(el) {
    const { aAU, massMsun } = massFromOrbit(el.aArcsec, el.periodYr, el.r0pc), e = el.e;
    const a = aAU * AU, P = el.periodYr * YEAR, GM = TAU * TAU * a ** 3 / (P * P), rs = 2 * GM / (C * C);
    const rp = a * (1 - e), ra = a * (1 + e);
    const speed = r => Math.sqrt(GM * (2 / r - 1 / a)), shift = r => C * (speed(r) ** 2 / 2 + GM / r) / (C * C) / 1000;
    return {
      aAU, massMsun, rsAU: rs / AU,
      periAU: rp / AU, periRs: rp / rs, apoAU: ra / AU,
      vPeriKms: speed(rp) / 1000, betaPeri: speed(rp) / C, vApoKms: speed(ra) / 1000,
      redshiftPeriKms: shift(rp), redshiftApoKms: shift(ra),
      precessionArcmin: 6 * Math.PI * GM / (C * C * a * (1 - e * e)) / RAD * 60,
    };
  }

  // sets with no tabulated period: derive it from each paper's own mass, a and distance
  for (const s of ELEMENT_SETS) if (s.periodDerived) s.periodYr = periodFromMass(s.aArcsec, s.massMsun, s.r0pc);

  return { solveKepler, skyPosition, massFromOrbit, periodFromMass, relativity, ELEMENT_SETS,
    thieleInnes, fromThieleInnes, fit, thin, parseMeasurements, seededNormal, syntheticPoints,
    constants: { C, AU, YEAR, AU_PER_YEAR } };
});

// Weighing a black hole from the bright ring in its picture, and the outline of the shadow of a spinning hole.
// Pure functions, no DOM. The physical constants come from lib/kerr.js, which must be loaded first.
// Browser: <script src="../lib/ring.js"> defines globalThis.Ring.   Node: require('../lib/ring.js').
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./kerr.js')); else root.Ring = factory(root.Kerr);
})(typeof globalThis !== 'undefined' ? globalThis : this, function (Kerr) {
  'use strict';
  const { G, C, MSUN, AU } = Kerr.SI, RAD = Math.PI / 180;

  // ---------- units ----------
  const UAS = Math.PI / (180 * 3600 * 1e6);             // one microarcsecond in radians
  const PC = AU * 648000 / Math.PI;                     // one parsec in metres: the definition of the parsec
  const MPC = 1e6 * PC;
  // Suns per (microarcsecond x megaparsec): the whole unit conversion of the weighing in one number
  const SUNS_PER_UAS_MPC = UAS * MPC * C * C / (G * MSUN);

  // ---------- published numbers ----------
  // Every number was read in the paper named beside it. Each is { v, plus, minus }: a value and its upward and downward
  // uncertainty, about 68% confidence. d: ring diameter, microarcseconds. alpha: ring diameter in units of theta_g.
  // D: distance, megaparsecs. theta: the angle theta_g, microarcseconds. Masses in Suns.
  const q = (v, plus, minus = plus) => ({ v, plus, minus });
  const PRESETS = [
    {
      id: 'm87', name: 'M87*', unit: 'Mpc', perMpc: 1,
      d: q(42, 3), alpha: q(11, 0.5, 0.3), D: q(16.8, 0.8, 0.7),
      theta: q(3.8, 0.4), mass: q(6.5e9, 0.7e9),
      beamUas: 25, tiltDeg: 17,
      others: [
        { name: 'speeds of stars', mass: q(6.2e9, 1.1e9, 0.6e9), who: 'Gebhardt et al. 2011, as rederived in EHT 2019 Paper I' },
        { name: 'speed of a gas disk', mass: q(3.5e9, 0.9e9, 0.3e9), who: 'Walsh et al. 2013, as rederived in EHT 2019 Paper I' },
      ],
    },
    {
      // alpha: the middle value of the 11 analyses in Table 5 of EHT 2022 Paper IV (which range from 10.3 to 12.0), with the
      // middle of their total upward and downward uncertainties. The paper itself averages the angles, not the alphas.
      id: 'sgra', name: 'Sgr A*', unit: 'kpc', perMpc: 1000,
      d: q(51.8, 2.3), alpha: q(10.6, 1.7, 3.1), D: q(8.15e-3, 0.15e-3),
      theta: q(4.8, 1.4, 0.7), mass: q(4.0e6, 1.1e6, 0.6e6),
      beamUas: 24, tiltDeg: 30,
      others: [
        { name: 'the star S2, GRAVITY 2022', mass: q(4.297e6, 0.012e6), theta: q(5.125, 0.022), who: 'GRAVITY Collaboration 2022' },
        { name: 'the star S2, Keck 2019', mass: q(3.951e6, 0.047e6), theta: q(4.92, 0.032), who: 'Do et al. 2019, as quoted in EHT 2022 Paper I' },
      ],
    },
  ];
  // Table 5 of EHT 2022 Paper IV: alpha and its total uncertainty for each way of measuring the ring of Sgr A*
  const SGRA_ALPHAS = [[12.0, 1.6, 1.4], [11.0, 2.2, 4.3], [11.7, 1.3, 1.3], [10.5, 2.0, 2.3], [10.6, 1.7, 3.1], [11.0, 2.1, 2.5],
    [11.0, 1.7, 3.2], [10.3, 2.8, 4.4], [10.4, 1.8, 3.7], [10.3, 1.5, 2.7], [10.6, 1.2, 3.9]];

  // ---------- weighing ----------
  // theta_g = d / alpha and M = theta_g D c^2 / G, with d in microarcseconds and D in megaparsecs.
  // Relative uncertainties are added in quadrature, up and down separately. Dividing by alpha swaps its two sides: a
  // smaller alpha means a larger mass. This is a first-order rule, good while each uncertainty is well below 30%.
  function weigh({ d, alpha, D }) {
    const theta = d.v / alpha.v, thetaRad = theta * UAS, metres = D.v * MPC, rg = thetaRad * metres, kg = rg * C * C / G, suns = kg / MSUN;
    const up = { d: d.plus / d.v, alpha: alpha.minus / alpha.v, D: D.plus / D.v }, down = { d: d.minus / d.v, alpha: alpha.plus / alpha.v, D: D.minus / D.v };
    const angle = r => Math.hypot(r.d, r.alpha), all = r => Math.hypot(r.d, r.alpha, r.D);
    return {
      theta: q(theta, theta * angle(up), theta * angle(down)), thetaRad, metres, rg, kg,
      mass: q(suns, suns * all(up), suns * all(down)),
      rel: { up: { ...up, angle: angle(up), all: all(up) }, down: { ...down, angle: angle(down), all: all(down) } },
    };
  }
  // How far apart two measured values are, in units of their combined uncertainty (the sides that face each other).
  function tension(p, s) {
    const [lo, hi] = p.v <= s.v ? [p, s] : [s, p], width = Math.hypot(lo.plus, hi.minus);
    return width > 0 ? (hi.v - lo.v) / width : hi.v === lo.v ? 0 : Infinity;
  }

  // ---------- the edge of the shadow of a spinning hole (Bardeen 1973), seen from far away ----------
  // Units G = c = M = 1, so lengths on the sky are in units of theta_g. Light that can circle the hole at a constant radius
  // r has a fixed aim: xi (its angular momentum about the spin axis) and eta (Carter's constant), both per unit energy.
  // Written with r = 3 + a s, the usual formulas lose their division by a and also hold without spin:
  //   xi = -(r^2 s + a (r + 1)) / (r - 1),   eta = r^3 (4 - r s^2) / (r - 1)^2.
  // s runs from the orbit that goes round the equator with the spin (s < 0) to the one that goes against it (s > 0).
  function photonOrbit(a, s) {
    const r = 3 + a * s;
    return { r, xi: -(r * r * s + a * (r + 1)) / (r - 1), eta: r ** 3 * (4 - r * s * s) / (r - 1) ** 2 };
  }
  // where f changes sign between `yes` (f true) and `no` (f false)
  function halve(f, yes, no) {
    for (let i = 0; i < 100; i++) { const m = (yes + no) / 2; if (m === yes || m === no) break; if (f(m)) yes = m; else no = m; }
    return yes;
  }
  const MAX_SPIN = 0.9999;                              // at exactly 1 part of the edge collapses onto r = 1

  // The outline for spin a (0 to 0.9999) and tilt iDeg, the angle between the spin axis and the line of sight (0 to 180).
  // The spin axis points up on the screen and the origin is the hole itself. Light passing the hole on the left went round
  // with the spin. Returns the points [x, y, r] of the upper half from left to right (the lower half is its mirror image) and:
  //   left, right   where the outline crosses the horizontal axis;   width, height
  //   mean          the average of width and height;                 change   mean relative to a hole without spin, minus 1
  //   offset        how far the middle of the outline lies to the right of the hole
  function criticalCurve(a, iDeg, n = 180) {
    if (!(a >= 0 && a <= MAX_SPIN) || !(iDeg >= 0 && iDeg <= 180)) throw new RangeError('spin must be 0 to ' + MAX_SPIN + ' and tilt 0 to 180 degrees');
    const S = Math.sin(iDeg * RAD), c = Math.cos(iDeg * RAD), ends = [halve(s => photonOrbit(a, s).eta >= 0, -1, -2), halve(s => photonOrbit(a, s).eta >= 0, 1, 1.2)];
    const polar = halve(s => photonOrbit(a, s).xi <= 0, 0, ends[0]);      // the orbit over the poles: no angular momentum
    let pts, height;
    if (S < 1e-6) {                                     // from above a pole: a circle, traced by the polar orbit alone
      const o = photonOrbit(a, polar), R = Math.sqrt(o.eta + a * a);
      pts = Array.from({ length: n + 1 }, (_, k) => { const t = Math.PI * (1 - k / n); return [R * Math.cos(t), k === 0 || k === n ? 0 : R * Math.sin(t), o.r]; });
      height = 2 * R;
    } else {
      // y^2 sin^2 i. It is positive at the polar orbit and falls to zero on both sides of it.
      const y2 = s => { const o = photonOrbit(a, s); return (o.eta + a * a * c * c) * S * S - (o.xi * c) ** 2; };
      const s0 = halve(s => y2(s) >= 0, polar, ends[0]), s1 = halve(s => y2(s) >= 0, polar, ends[1]);
      const y = s => Math.sqrt(Math.max(0, y2(s))) / S;
      pts = Array.from({ length: n + 1 }, (_, k) => {   // closer together at the ends, where the outline turns fastest
        const s = k === 0 ? s0 : k === n ? s1 : (s0 + s1) / 2 - (s1 - s0) / 2 * Math.cos(Math.PI * k / n), o = photonOrbit(a, s);
        return [-o.xi / S, k === 0 || k === n ? 0 : y(s), o.r];
      });
      let lo = s0, hi = s1;                             // the highest point, by thirds
      for (let i = 0; i < 120; i++) { const p = lo + (hi - lo) / 3, r = hi - (hi - lo) / 3; if (y2(p) < y2(r)) lo = p; else hi = r; }
      height = 2 * y((lo + hi) / 2);
    }
    const left = pts[0][0], right = pts[n][0], width = right - left, mean = (width + height) / 2;
    return { points: pts, left, right, width, height, mean, change: mean / NO_SPIN - 1, offset: (left + right) / 2 };
  }
  const NO_SPIN = 2 * Math.sqrt(27);                    // diameter without spin, in units of theta_g

  return { UAS, PC, MPC, SUNS_PER_UAS_MPC, PRESETS, SGRA_ALPHAS, weigh, tension, photonOrbit, criticalCurve, NO_SPIN, MAX_SPIN };
});

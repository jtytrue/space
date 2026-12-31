// The expanding universe in its simplest standard form: flat space filled with matter, radiation and a cosmological
// constant. Distances, ages and the size of the observable universe. Pure functions, no DOM.
// The physical constants come from lib/kerr.js, which must be loaded first.
// Browser: <script src="../lib/cosmos.js"> defines globalThis.Cosmos.   Node: require('../lib/cosmos.js').
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./kerr.js')); else root.Cosmos = factory(root.Kerr);
})(typeof globalThis !== 'undefined' ? globalThis : this, function (Kerr) {
  'use strict';
  const { G, C, AU, YEAR, SIGMA_SB } = Kerr.SI;

  // ---------- units ----------
  const PC = AU * 648000 / Math.PI;                     // one parsec in metres: the definition of the parsec
  const MPC = 1e6 * PC;
  const LY = C * YEAR;                                  // one light-year: light's path in a year of exactly 365.25 days
  const GYR = 1e9 * YEAR;                               // a billion years, in seconds

  // ---------- measured numbers ----------
  // Planck 2018 results VI (arXiv:1807.06209), Table 2, last column: the microwave background with lensing, plus galaxy
  // surveys (BAO). H0 in km/s per Mpc. Om: share of matter today. Obh2: ordinary matter, times (H0/100)^2.
  // Tcmb: temperature of the microwave background today, kelvin (Fixsen 2009). Neff: effective number of neutrino kinds.
  // "published" holds the same paper's own derived numbers, which the checks compare against: [value, uncertainty].
  const PLANCK18 = {
    H0: 67.66, Om: 0.3111, Obh2: 0.02242, Tcmb: 2.7255, Neff: 3.046,
    published: { H0: [67.66, 0.42], Om: [0.3111, 0.0056], age: [13.787, 0.020], zStar: [1089.80, 0.21], rStar: [144.57, 0.22],
      theta100: [1.04119, 0.00029], zDrag: [1060.01, 0.29], rDrag: [147.21, 0.23] },
  };

  // ---------- integration ----------
  // Simpson's rule that halves an interval wherever the two halves disagree with the whole.
  function integral(f, lo, hi, tol = 1e-11) {
    if (!(hi > lo)) return 0;
    const piece = (a, fa, b, fb) => { const m = (a + b) / 2, fm = f(m); return [m, fm, (b - a) / 6 * (fa + 4 * fm + fb)]; };
    const walk = (a, fa, b, fb, m, fm, whole, eps, depth) => {
      const [lm, flm, left] = piece(a, fa, m, fm), [rm, frm, right] = piece(m, fm, b, fb), d = left + right - whole;
      if (depth <= 0 || Math.abs(d) <= 15 * eps) return left + right + d / 15;
      return walk(a, fa, m, fm, lm, flm, left, eps / 2, depth - 1) + walk(m, fm, b, fb, rm, frm, right, eps / 2, depth - 1);
    };
    const fa = f(lo), fb = f(hi), [m, fm, whole] = piece(lo, fa, hi, fb);
    // six forced halvings first, so that a narrow feature cannot hide between the first few sample points
    const forced = (a, fa2, b, fb2, m2, fm2, whole2, level) => {
      if (level === 0) return walk(a, fa2, b, fb2, m2, fm2, whole2, tol * Math.abs(whole2) + 1e-300, 40);
      const [lm, flm, left] = piece(a, fa2, m2, fm2), [rm, frm, right] = piece(m2, fm2, b, fb2);
      return forced(a, fa2, m2, fm2, lm, flm, left, level - 1) + forced(m2, fm2, b, fb2, rm, frm, right, level - 1);
    };
    return forced(lo, fa, hi, fb, m, fm, whole, 6);
  }

  // ---------- the model ----------
  // model({ H0, Om, Tcmb, Neff, Obh2 }) for flat space. The radiation is worked out from the temperature: photons from
  // the black-body law, neutrinos as Neff kinds without mass. (Planck's own fit gives one kind a small mass, 0.06 eV.
  // That one already counts as matter in Om, so here it is counted twice: as matter today and as radiation early on.
  // The cost differs from one result to the next: the age and the distance to the oldest light come out within 0.05%
  // of Planck's own, the two sound horizons 0.1% short, and the moment matter overtook radiation 0.5% early. The
  // checks hold each against the published figure.)
  // Or can be given directly instead, and Tcmb: 0 switches radiation off: both are there for the checks.
  // With a = 1 / (1 + z), the size of the universe relative to today, the expansion rate is
  //   H(a) = H0 sqrt(Or / a^4 + Om / a^3 + OL),   OL = 1 - Om - Or   (what is left over, so that space is flat).
  // Every distance returned is the distance today ("comoving"), in metres. Times are in seconds.
  function model(p = PLANCK18) {
    const H0 = p.H0 * 1000 / MPC, h = p.H0 / 100;                         // H0 per second
    const critical = 3 * H0 * H0 / (8 * Math.PI * G);                     // density of a flat universe today, kg/m^3
    const Og = p.Tcmb ? 4 * SIGMA_SB * p.Tcmb ** 4 / C ** 3 / critical : 0;   // photons: energy density a T^4, a = 4 sigma / c
    const Or = p.Or ?? Og * (1 + 7 / 8 * (4 / 11) ** (4 / 3) * (p.Neff ?? 3.046));
    const Om = p.Om, OL = 1 - Om - Or;
    if (!(H0 > 0 && Om >= 0 && Or >= 0 && Om + Or > 0 && OL > -1e-12)) throw new RangeError('needs H0 > 0, and matter plus radiation between 0 and 1 of the total');
    const hubbleTime = 1 / H0, hubbleDistance = C / H0;
    // a^2 H(a) / H0. All the integrals below are taken over x = sqrt(a), which smooths the early, radiation-filled part.
    const root = a => Math.sqrt(Or + Om * a + OL * a ** 4);
    const x0 = z => z === Infinity ? 0 : 1 / Math.sqrt(1 + z);
    const need = z => { if (!(z >= 0)) throw new RangeError('redshift must be 0 or more'); };

    const rate = z => Math.sqrt(Or * (1 + z) ** 4 + Om * (1 + z) ** 3 + OL);                 // H(z) / H0
    // Close to home, below redshift NEAR, the integrals from there to here are taken over z itself. Over x the stretch
    // from x0(z) to 1 becomes too short to tell from nothing: for a place a kilometre away it rounds to no stretch at all.
    const NEAR = 0.01;
    // how far away, today, is the place whose light reaches us with redshift z
    const path = x => x === 0 ? (Or > 0 ? 0 : 2 / Math.sqrt(Om)) : 2 * x / root(x * x);
    const comoving = z => { need(z); return hubbleDistance * (z < NEAR ? integral(s => 1 / rate(s), 0, z) : integral(path, x0(z), 1)); };
    // how old the universe was when that light set out
    const clock = x => x === 0 ? 0 : 2 * x ** 3 / root(x * x);
    const age = (z = 0) => { need(z); return hubbleTime * integral(clock, 0, x0(z)); };
    // how long ago it set out
    const lookback = z => { need(z); return hubbleTime * (z < NEAR ? integral(s => 1 / ((1 + s) * rate(s)), 0, z) : integral(clock, x0(z), 1)); };
    // comoving() turned round: the redshift of light arriving from a place that is now d metres away.
    // Infinity at the horizon itself, and NaN beyond it, where no light has arrived from yet.
    function redshiftAt(d) {
      if (!(d >= 0)) throw new RangeError('distance must be 0 or more');
      if (d === 0) return 0;
      const edge = comoving(Infinity), goal = d / hubbleDistance;
      if (d > edge * (1 + 1e-12)) return NaN;
      if (d >= edge * (1 - 1e-12)) return Infinity;
      if (goal < NEAR / 2) {                                // Newton's method on z: the slope of comoving(z) is c / H(z)
        let z = goal;
        for (let i = 0; i < 20; i++) { const step = (comoving(z) / hubbleDistance - goal) * rate(z); z -= step; if (Math.abs(step) <= 1e-13 * z) break; }
        return z;
      }
      // Farther out, on x = 1 / sqrt(1 + z), which stays between 0 and 1. Newton's method again, kept inside a bracket
      // that closes in from both sides: the distance falls as x rises, and its slope is -path(x).
      const far = x => integral(path, x, 1);
      let lo = 0, hi = 1, x = 0.5;
      for (let i = 0; i < 200; i++) {
        const miss = far(x) - goal;
        if (miss > 0) lo = x; else hi = x;
        if (Math.abs(miss) <= 1e-13 * goal || hi - lo <= 1e-15 * hi) break;
        const next = x + miss / path(x), to = next > lo && next < hi ? next : (lo + hi) / 2;
        if (Math.abs(to - x) <= 1e-15 * x) break;
        x = to;
      }
      return 1 / (x * x) - 1;
    }
    // How long light took to arrive today from a place that is now d metres away. Less than d / c, because space was
    // smaller while the light was on its way. At the horizon it is the age of the universe. Beyond: Infinity, not yet.
    // Nearer than a billionth of the Hubble distance (about 14 light-years) the difference from d / c is under a billionth.
    const travel = d => { if (d < 1e-9 * hubbleDistance) return d / C; const z = redshiftAt(d); return Number.isNaN(z) ? Infinity : lookback(z); };
    // how far a sound wave in the early gas of light and ordinary matter had spread by redshift z. Its speed is
    // c / sqrt(3 (1 + R)), where R = 3/4 x (density of ordinary matter) / (density of light) grows in step with a.
    const R1 = p.Obh2 && Og ? 0.75 * (p.Obh2 / (h * h)) / Og : NaN;
    const soundHorizon = z => { need(z); if (!(R1 > 0)) throw new RangeError('the sound horizon needs Obh2 and a temperature'); return hubbleDistance * integral(x => x === 0 ? 0 : 2 * x / (root(x * x) * Math.sqrt(3 * (1 + R1 * x * x))), 0, x0(z)); };

    // Is the expansion slowing today? Matter and radiation pull it back, the cosmological constant pushes it on:
    // q0 = Or + Om / 2 - OL, positive while slowing. It began to speed up at the redshift where
    // 2 Or (1 + z)^4 + Om (1 + z)^3 = 2 OL: found by Newton's method on s = 1 + z. NaN if it never did.
    const slowing = Or + Om / 2 - OL;
    function turn() {
      if (!(OL > 0) || slowing > 0) return NaN;
      // start where matter alone, or radiation alone, would put the turn, whichever is nearer: both lie beyond the
      // true one, and from there Newton's method walks down to it without overshooting
      let s = Math.min(Om > 0 ? Math.cbrt(2 * OL / Om) : Infinity, Or > 0 ? (OL / Or) ** 0.25 : Infinity);
      for (let i = 0; i < 50; i++) { const step = (2 * Or * s ** 4 + Om * s ** 3 - 2 * OL) / (8 * Or * s ** 3 + 3 * Om * s * s); s -= step; if (Math.abs(step) <= 1e-15 * s) break; }
      return s - 1;
    }
    // How far away a lamp of known power seems, going by how faint it looks: (1 + z) times the distance today, because
    // the stretch both reddens its light and spreads its arrival. Supernova teams take the distance at the redshift
    // corrected for our own motion and the galaxy's (z), and the stretch at the redshift as observed (seen).
    const luminosity = (z, seen = z) => (1 + seen) * comoving(z);
    // the same as a distance modulus: how many magnitudes fainter than the lamp would look from 10 parsecs
    const modulus = (z, seen = z) => 5 * Math.log10(luminosity(z, seen) / (10 * PC));

    return {
      H0: p.H0, h, Om, OL, Or, Og, critical, hubbleTime, hubbleDistance, rate, comoving, age, lookback, redshiftAt, travel, soundHorizon,
      slowing, turn, luminosity, modulus,
      horizon: () => comoving(Infinity),                    // the farthest place any signal could have reached us from
      then: z => comoving(z) / (1 + z),                     // how far away that place was when the light set out
      recession: z => comoving(z) / hubbleDistance,         // how fast it is moving away today, in units of the speed of light
    };
  }

  let cached = null;
  const standard = () => cached || (cached = model(PLANCK18));

  // A flat universe that coasts: every galaxy keeps the speed it has, so the expansion neither slows nor speeds up.
  // It is the yardstick that supernova distances are held against. Its size grows in step with time, a = t / t0, so
  // H(z) = H0 (1 + z), its age is 1 / H0, and the distance today is (c / H0) ln(1 + z).
  // In flat space the distance today to redshift z is c times the sum of dz / H. With H = (1 + z) x (the speed at
  // which a pair of galaxies part, per unit of today's distance), the distance over this universe's distance is the
  // average, over the light's journey in equal steps of ln(1 + z), of (today's parting speed) / (the speed then).
  // So MORE distance than coasting means that ratio averages above 1, which needs the speed to have been below
  // today's for part of the journey; and a speed that was always above today's gives LESS distance.
  // It is the ratio that is averaged, not the speed. The two rules differ: with 30% matter, light from redshift 5.2
  // crossed speeds that average 1% ABOVE today's, and the distance is still 0.8% more than coasting.
  function coasting(H0km) {
    if (!(H0km > 0)) throw new RangeError('needs H0 > 0');
    const hubbleDistance = C / (H0km * 1000 / MPC);
    const comoving = z => hubbleDistance * Math.log1p(z);
    const luminosity = (z, seen = z) => (1 + seen) * comoving(z);
    return { H0: H0km, hubbleDistance, hubbleTime: hubbleDistance / C, comoving, luminosity, modulus: (z, seen = z) => 5 * Math.log10(luminosity(z, seen) / (10 * PC)), age: () => hubbleDistance / C };
  }

  // A universe with nothing in it. It coasts too, and supernova papers have drawn its line (Perlmutter et al. 1999,
  // Figures 1 and 2, among others). But its space is curved, which model() does not do, and the curvature alone lifts
  // its distances above the flat coasting ones: across the line of sight (c / 2 H0) ((1 + z) - 1 / (1 + z)), so
  // (c / H0) (z + z^2 / 2) for a lamp against (c / H0) (1 + z) ln(1 + z). Here only to say how much higher its line is.
  function empty(H0km) {
    if (!(H0km > 0)) throw new RangeError('needs H0 > 0');
    const hubbleDistance = C / (H0km * 1000 / MPC);
    const across = z => hubbleDistance / 2 * ((1 + z) - 1 / (1 + z));
    const luminosity = (z, seen = z) => (1 + seen) * across(z);
    return { H0: H0km, hubbleDistance, across, luminosity, modulus: (z, seen = z) => 5 * Math.log10(luminosity(z, seen) / (10 * PC)) };
  }

  return { PC, MPC, LY, GYR, PLANCK18, integral, model, standard, coasting, empty };
});

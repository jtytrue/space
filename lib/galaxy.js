// A galaxy that builds itself: gas comes down into a halo of dark matter, settles in a turning disk and becomes stars.
// Used by the page and by the checks (node). Plain JavaScript, no page needed, the same answer every time.
//
// WHAT IS WORKED OUT, step by step, for every particle (each stands for about a million Suns):
//   The stars and the gas of the disk pull on each other. Their mass is laid on a grid in the plane of the disk, and the pull
//               of all of it at once comes from two Fourier transforms (a "particle mesh", Hockney & Eastwood 1988). Arms and
//               a bar are not put in: they grow out of this pull, or do not.
//   Gas         is kept cool: its random motion dies away, as clouds that collide lose theirs.
//   New stars   form out of gas, and hardly where it is thin (Leroy et al. 2008).
// WHAT IS PUT IN BY RULE:
//   Dark matter and the small round bulge are a fixed pull, of the measured shape. They do not react.
//   How much gas arrives, when and how far out: a smooth history, and the size that the halo's spin gives (Mo, Mao & White 1998).
//   A heavy black hole stops the supply and clears most of the gas out of the disk within a billion years (see QUENCH).
// NOT IN HERE: collisions with other galaxies, exploding stars that stir the gas, magnetic fields, a halo that grows.
//
// UNITS: kiloparsec, million years, the Sun's mass. Speeds for people are in km/s.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(); else root.Galaxy = factory();
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';
  const PI = Math.PI, KMS = 1.0227122e-3;               // 1 km/s in kpc per million years
  const G_KMS = 4.300917e-6, G = G_KMS * KMS * KMS;     // kpc (km/s)^2 per Sun; kpc^3 per Sun per (million years)^2
  const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
  function random(seed) { let a = seed >>> 0; const next = () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; next.at = v => (v === undefined ? a : (a = v >>> 0)); return next; }

  // ====================================================================================== the pull of a flat sheet of mass
  // M cells each way, in a field of 2M so that the sheet does not feel copies of itself. The forward transform leaves its
  // numbers in scrambled order and the backward one takes them so; the kernel is scrambled alike, and nobody has to sort.
  function mesh(M, half, eps) {
    const n = 2 * M, cell = 2 * half / M, re = new Float64Array(n * n), im = new Float64Array(n * n), kr = new Float64Array(n * n), ki = new Float64Array(n * n);
    const c = new Float64Array(n / 2), s = new Float64Array(n / 2); for (let i = 0; i < n / 2; i++) { c[i] = Math.cos(2 * PI * i / n); s[i] = Math.sin(2 * PI * i / n); }
    function rows(re, im, count, back) {
      for (let y = 0; y < count; y++) { const o = y * n;
        if (!back) for (let h = n >> 1, st = 1; h; h >>= 1, st <<= 1) for (let a = o; a < o + n; a += 2 * h) for (let k = 0; k < h; k++) { const i = a + k, j = i + h, x = re[i] - re[j], z = im[i] - im[j], w = c[k * st], v = -s[k * st]; re[i] += re[j]; im[i] += im[j]; re[j] = x * w - z * v; im[j] = x * v + z * w; }
        else for (let h = 1, st = n >> 1; h < n; h <<= 1, st >>= 1) for (let a = o; a < o + n; a += 2 * h) for (let k = 0; k < h; k++) { const i = a + k, j = i + h, w = c[k * st], v = s[k * st], x = re[j] * w - im[j] * v, z = re[j] * v + im[j] * w; re[j] = re[i] - x; im[j] = im[i] - z; re[i] += x; im[i] += z; }
      }
    }
    function columns(re, im, back) {
      if (!back) for (let h = n >> 1, st = 1; h; h >>= 1, st <<= 1) for (let a = 0; a < n; a += 2 * h) for (let k = 0; k < h; k++) { const w = c[k * st], v = -s[k * st]; let i = (a + k) * n, j = i + h * n; for (const e = i + n; i < e; i++, j++) { const x = re[i] - re[j], z = im[i] - im[j]; re[i] += re[j]; im[i] += im[j]; re[j] = x * w - z * v; im[j] = x * v + z * w; } }
      else for (let h = 1, st = n >> 1; h < n; h <<= 1, st >>= 1) for (let a = 0; a < n; a += 2 * h) for (let k = 0; k < h; k++) { const w = c[k * st], v = s[k * st]; let i = (a + k) * n, j = i + h * n; for (const e = i + n; i < e; i++, j++) { const x = re[j] * w - im[j] * v, z = re[j] * v + im[j] * w; re[j] = re[i] - x; im[j] = im[i] - z; re[i] += x; im[i] += z; } }
    }
    // the pull to the right as the real part and the pull upwards as the imaginary part: one transform gives both
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const dx = (x < M ? x : x - n) * cell, dy = (y < M ? y : y - n) * cell, f = x === M || y === M ? 0 : -G / (n * n) / (dx * dx + dy * dy + eps * eps) ** 1.5; kr[y * n + x] = f * dx; ki[y * n + x] = f * dy; }
    rows(kr, ki, n, false); columns(kr, ki, false);
    return { M, n, half, cell, eps, re, im,
      clear() { re.fill(0); im.fill(0); },
      solve() {
        rows(re, im, M, false); columns(re, im, false);
        for (let i = 0; i < n * n; i++) { const a = re[i], b = im[i]; re[i] = a * kr[i] - b * ki[i]; im[i] = a * ki[i] + b * kr[i]; }
        columns(re, im, true); rows(re, im, M, true);
      } };
  }

  // =================================================================================================== the published numbers
  // Each with its source (PAPERS). Masses in Suns, lengths in kiloparsec, speeds in km/s.
  const PAPERS = {
    mcmillan: { who: "McMillan 2017", title: "The mass distribution and gravitational potential of the Milky Way", where: "arXiv 1608.00971", href: 'https://arxiv.org/abs/1608.00971' },
    eilers: { who: "Eilers et al. 2019", title: "The Circular Velocity Curve of the Milky Way from 5 to 25 kpc", where: "arXiv 1810.09466", href: 'https://arxiv.org/abs/1810.09466' },
    ou: { who: "Ou et al. 2024", title: "The dark matter profile of the Milky Way inferred from its circular velocity curve", where: "arXiv 2303.12838", href: 'https://arxiv.org/abs/2303.12838' },
    jiao: { who: "Jiao et al. 2023", title: "Detection of the Keplerian decline in the Milky Way rotation curve", where: "Astronomy and Astrophysics 678, A208", href: 'https://arxiv.org/abs/2309.00048' },
    gravity: { who: "GRAVITY Collaboration 2022", title: "The mass distribution in the Galactic Centre from interferometric astrometry of multiple stellar orbits", where: "arXiv 2112.07478", href: 'https://arxiv.org/abs/2112.07478' },
    context: { who: "Bland-Hawthorn and Gerhard 2016", title: "The Galaxy in Context: Structural, Kinematic and Integrated Properties", where: "Annual Review of Astronomy and Astrophysics 54, 529", href: 'https://arxiv.org/abs/1602.07702' },
    elia: { who: "Elia et al. 2022", title: "The Star Formation Rate of the Milky Way as seen by Herschel", where: "arXiv 2211.05573", href: 'https://arxiv.org/abs/2211.05573' },
    mmw: { who: "Mo, Mao and White 1998", title: "The Formation of Galactic Disks", where: "Monthly Notices of the Royal Astronomical Society 295, 319", href: 'https://arxiv.org/abs/astro-ph/9707093' },
    bullock: { who: "Bullock et al. 2001", title: "A universal angular momentum profile for galactic halos", where: "Astrophysical Journal 555, 240", href: 'https://arxiv.org/abs/astro-ph/0011001' },
    obreja: { who: "Obreja et al. 2022", title: "A first estimate of the Milky Way dark matter halo spin", where: "Astronomy and Astrophysics 657, A15", href: 'https://arxiv.org/abs/2110.11490' },
    reid: { who: "Reid et al. 2019", title: "Trigonometric Parallaxes of High-mass Star Forming Regions: Our View of the Milky Way", where: "Astrophysical Journal 885, 131", href: 'https://arxiv.org/abs/1910.03357' },
    jiang: { who: "Jiang et al. 2019", title: "Is the dark-matter halo spin a predictor of galaxy spin and size?", where: "arXiv 1804.07306", href: 'https://arxiv.org/abs/1804.07306' },
    dutton: { who: "Dutton and Macciò 2014", title: "Cold dark matter haloes in the Planck era: evolution of structural parameters for Einasto and NFW profiles", where: "arXiv 1402.7073", href: 'https://arxiv.org/abs/1402.7073' },
    moster: { who: "Moster, Naab and White 2013", title: "Galactic star formation and accretion histories from matching galaxies to dark matter haloes", where: "arXiv 1205.5807", href: 'https://arxiv.org/abs/1205.5807' },
    leroy: { who: "Leroy et al. 2008", title: "The Star Formation Efficiency in Nearby Galaxies: Measuring Where Gas Forms Stars Effectively", where: "Astronomical Journal 136, 2782", href: 'https://arxiv.org/abs/0810.2556' },
    kormendy: { who: "Kormendy and Ho 2013", title: "Coevolution (Or Not) of Supermassive Black Holes and Host Galaxies", where: "Annual Review of Astronomy and Astrophysics 51, 511", href: 'https://arxiv.org/abs/1304.7762' },
    terrazas: { who: "Terrazas et al. 2020", title: "The relationship between black hole mass and galaxy properties: Examining the black hole feedback model in IllustrisTNG", where: "arXiv 1906.02747", href: 'https://arxiv.org/abs/1906.02747' }
  };
  const MW = {
    halo: { rho0: 8.54e6, rs: 19.6 },                   // McMillan 2017: dark matter density scale (Suns per cubic kpc) and scale radius
    stars: 5.43e10, bulge: 9.23e9, gas: 1.22e10,        // the same model: all stars, the bulge among them, and the gas of the disk
    discScale: 2.5,                                     // McMillan 2017: scale length of the thin disk
    sun: 8.277, sunSpeed: [229.0, 232.8],                // GRAVITY 2022; Eilers et al. 2019 and Ou et al. 2024
    hole: 4.297e6,                                      // GRAVITY 2022
    rate: [2.0, 0.7], bar: [5.0, 0.2], spread: [34, 51], starsError: 0.57e10, scaleError: 0.14, spinGuess: [0.061, 0.088],
    // how fast things circle at each distance: kpc, km/s, and the larger of the two errors (Eilers et al. 2019, table 1, out to 20 kpc)
    curve: [[5.27,226.83,1.91],[5.74,230.8,1.43],[6.23,231.2,1.7],[6.73,229.88,1.44],[7.22,229.61,1.37],[7.82,229.91,0.92],[8.19,228.86,0.8],[8.78,226.5,1.07],[9.27,226.2,0.72],[9.76,225.94,0.52],[10.26,225.68,0.44],[10.75,224.73,0.41],[11.25,224.02,0.54],[11.75,223.86,0.4],[12.25,222.23,0.51],[12.74,220.77,0.54],[13.23,220.92,0.57],[13.74,217.47,0.64],[14.24,217.31,0.77],[14.74,217.6,0.68],[15.22,217.07,1.06],[15.74,217.38,1.07],[16.24,216.14,1.48],[16.74,212.52,1.43],[17.25,216.41,1.85],[17.75,213.7,2.22],[18.24,207.89,1.88],[18.74,209.6,2.77],[19.22,206.45,2.54],[19.71,201.91,2.99]]
  };

  // ==================================================================================== a galaxy from its halo: the formulas
  const H0 = 67.66, RHO_CRIT = 3 * H0 * H0 * 1e-6 / (8 * PI * G_KMS);       // today's critical density, Suns per cubic kpc (Planck 2018)
  const mu = x => Math.log(1 + x) - x / (1 + x);
  const r200of = M => Math.cbrt(M / (800 / 3 * PI * RHO_CRIT));
  // the Milky Way's dark halo in the 200-times-critical convention
  const HOME = (() => { const { rho0, rs } = MW.halo, f = c => 200 / 3 * c ** 3 / mu(c) - rho0 / RHO_CRIT; let a = 1, b = 60; for (let i = 0; i < 80; i++) { const m = (a + b) / 2; if (f(m) < 0) a = m; else b = m; } return { c: a, r200: a * rs, M200: 4 * PI * rho0 * rs ** 3 * mu(a) }; })();
  const concentration = M => HOME.c * (M / HOME.M200) ** -0.101;             // the slope of Dutton & Maccio 2014, through the Milky Way's value
  // stars made by a halo of this mass (Moster, Naab & White 2013, today), and the Milky Way's share above that average
  const moster = M => { const x = M / 10 ** 11.590; return M * 2 * 0.0351 / (x ** -1.376 + x ** 0.608); };
  const LUCK = MW.stars / moster(HOME.M200);
  // Mo, Mao & White 1998: the gas keeps its spin while it sinks, and ends as a disk of this scale length
  const fc = c => 2 / 3 + (c / 21.5) ** 0.7;
  const fR = (l, c, md) => (l / 0.1) ** (-0.06 + 2.71 * md + 0.0047 / l) * (1 - 3 * md + 5.2 * md * md) * (1 - 0.019 * c + 0.00025 * c * c + 0.52 / c);
  const discScale = (spin, M, md) => { const c = concentration(M); return spin * r200of(M) / Math.SQRT2 / Math.sqrt(fc(c)) * fR(spin, c, md); };
  const discShare = M => (MW.stars - MW.bulge + MW.gas) / MW.stars * LUCK * moster(M) / M;
  // the spin at which that formula gives the disk we live in
  const HOME_SPIN = (() => { let a = 0.005, b = 0.2; for (let i = 0; i < 60; i++) { const m = (a + b) / 2; if (discScale(m, HOME.M200, discShare(HOME.M200)) < MW.discScale) a = m; else b = m; } return a; })();
  const SPIN = { middle: 0.042, scatter: 0.50 };                              // Bullock et al. 2001: median, and the spread of its natural logarithm
  // the hole that usually goes with a bulge (Kormendy & Ho 2013, equation 10), and how far its pull rules
  const usualHole = bulge => 0.49e9 * (bulge / 1e11) ** 1.16;
  const QUENCH = 10 ** 8.2;                                                   // above this mass holes end star formation in the IllustrisTNG universe (Terrazas et al. 2020)
  const LIMITS = { halo: [11.5, 12.8], spin: [0.02, 0.1], hole: [5, 10] };    // powers of ten, the spin itself, powers of ten

  function plan({ halo = HOME.M200, spin = HOME_SPIN, hole = MW.hole, dark = true } = {}) {       // dark: false leaves everything as it is, but the dark matter does not pull
    const stars = LUCK * moster(halo), k = stars / MW.stars, bulge = MW.bulge * k, disc = discShare(halo) * halo, c = concentration(halo), r200 = r200of(halo), rs = r200 / c;
    return { halo, spin, hole, dark, stars, bulge, disc, gas: MW.gas * k, c, r200, rs, rho0: (dark ? 1 : 0) * 200 / 3 * RHO_CRIT * c ** 3 / mu(c), Rd: discScale(spin, halo, disc / halo), bulgeSize: 0.75 * Math.cbrt(k), usual: usualHole(bulge), home: Math.abs(halo / HOME.M200 - 1) < 0.02 && Math.abs(spin / HOME_SPIN - 1) < 0.03 };
  }

  // ================================================================================================= the pull that is given
  const haloMass = (p, r) => 4 * PI * p.rho0 * p.rs ** 3 * mu(r / p.rs);
  const bulgeMass = (p, r) => p.bulge * r ** 3 / (r * r + p.bulgeSize ** 2) ** 1.5;       // a Plummer ball
  const AGE = 13.8, START = 0.8;                                                             // billions of years: today, and when the first gas lands
  const TAU = 2;                                                                             // the supply rises, peaks this long after the start and fades
  const arrived = t => { const u = Math.max(0, t - START) / TAU, U = (AGE - START) / TAU; return (1 - (1 + u) * Math.exp(-u)) / (1 - (1 + U) * Math.exp(-U)); };
  const arrivalTime = f => { let a = START, b = AGE; for (let i = 0; i < 40; i++) { const m = (a + b) / 2; if (arrived(m) < f) a = m; else b = m; } return (a + b) / 2; };
  const bulgeThen = t => clamp(arrived(t) / 0.35, 0, 1);                                    // the bulge comes from the first third of the supply
  const grown = s => bulgeThen(Math.min(s.t, s.stop) / 1000);                               // and no more of it once the supply has stopped
  const holeNow = s => s.p.hole * (s.t / 1000 >= AGE ? 1 : arrived(s.t / 1000));             // it grows on a fixed schedule to the mass it has today, even after it has cut off the gas
  const stopTime = p => p.hole <= QUENCH ? Infinity : arrivalTime(QUENCH / p.hole);          // the hole grows in step with the supply

  // =============================================================================================================== the run
  const WAIT = 0, FALL = 1, GAS = 2, STAR = 3, GONE = 4, BULGE = 5;
  const DT = 2, FALLING = 500, TAB = 2048;                                                   // million years: one step, and how long gas takes to come down
  function create(p, { N = 12000, M = 64, seed = 1, pull = true } = {}) {
    const rnd = random(seed), gauss = () => { let u; do u = rnd(); while (u < 1e-12); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * PI * rnd()); };
    const nb = Math.round(N * p.bulge / (p.bulge + p.disc)), nd = N - nb, half = Math.max(12, 8 * p.Rd), F = mesh(M, half, Math.max(0.8, 2.56 * half / M)), cool = 48;
    const s = { p, began: START * 1000 - FALLING, N, nd, nb, F, half, pull, seed, t: START * 1000 - FALLING, steps: 0, unit: p.disc / nd, stop: stopTime(p) * 1000,
      x: new Float32Array(N), y: new Float32Array(N), z: new Float32Array(N), vx: new Float32Array(N), vy: new Float32Array(N), vz: new Float32Array(N), born: new Float32Array(N).fill(1e9), state: new Uint8Array(N), lands: new Float32Array(N), R: new Float32Array(N), turn: new Float32Array(N),
      count: new Int32Array(6), made: [], next: 0, table: new Float64Array(TAB + 2), sheet: new Float64Array(260), gasMap: new Float64Array(cool * cool), mx: new Float64Array(cool * cool), my: new Float64Array(cool * cool) };
    s.reach = 1.6 * half;
    // where and when each parcel of gas lands: later ones farther out, and in all an exponential disk of scale length Rd
    for (let i = 0; i < nd; i++) { const f = (i + 0.5) / nd, t = arrivalTime(f); s.lands[i] = 1000 * t; let u = -Math.log((1 - rnd()) * (1 - rnd())); if (u > 7) u = 7 * rnd(); s.R[i] = Math.max(0.05, p.Rd * u * (0.55 + 0.45 * f / 0.5)); s.turn[i] = 2 * PI * rnd(); }
    for (let i = nd; i < N; i++) { const f = (i - nd + 0.5) / nb; s.lands[i] = 1000 * arrivalTime(0.35 * f); }
    s.count[WAIT] = N; given(s); return s;
  }
  function given(s) {                                                                         // the fixed pull, divided by the distance, in steps of equal distance
    const { p, table, reach } = s, b = grown(s), m = holeNow(s), soft = 0.4; for (let i = 0; i <= TAB + 1; i++) { const r = Math.max(0.5, i) * reach / TAB; table[i] = -G * ((haloMass(p, r) + b * bulgeMass(p, r)) / r ** 3 + m / (r * r + soft * soft) ** 1.5); } s.tabled = s.t;
  }
  const fixed = (s, r) => { const q = r * TAB / s.reach; if (q >= TAB) return -G * (haloMass(s.p, r) + s.p.bulge * grown(s) + holeNow(s)) / r ** 3; const i = q | 0, f = q - i, T = s.table; return T[i] + f * (T[i + 1] - T[i]); };

  function spread(s) {                                                                        // the disk's mass on the grid, shared by the four cells around each particle
    const { F, x, y, state, nd, unit } = s, { M, n, half, cell, re } = F; F.clear(); let out = 0;
    for (let i = 0; i < nd; i++) { const k = state[i]; if (k !== GAS && k !== STAR) continue; const a = (x[i] + half) / cell - 0.5, b = (y[i] + half) / cell - 0.5; if (!(a >= 0 && b >= 0 && a < M - 1 && b < M - 1)) { out++; continue; } const ix = a | 0, iy = b | 0, u = a - ix, v = b - iy, j = iy * n + ix; re[j] += unit * (1 - u) * (1 - v); re[j + 1] += unit * u * (1 - v); re[j + n] += unit * (1 - u) * v; re[j + n + 1] += unit * u * v; }
    s.outside = out;
  }
  function rings(s) {                                                                         // how much disk there is above each square kiloparsec, ring by ring
    const { sheet, half, nd, x, y, state, unit } = s, w = half / 256; sheet.fill(0); for (let i = 0; i < nd; i++) if (state[i] === GAS || state[i] === STAR) { const k = Math.hypot(x[i], y[i]) / w | 0; if (k < 256) sheet[k] += unit; }
    for (let k = 0; k < 256; k++) sheet[k] /= PI * w * w * (2 * k + 1); const raw = sheet.slice(); for (let k = 0; k < 256; k++) { let t = 0, c = 0; for (let j = Math.max(0, k - 4); j <= Math.min(255, k + 4); j++) { t += raw[j] * (2 * j + 1); c += 2 * j + 1; } sheet[k] = t / c; }
  }
  const STIFF = 0.03;                                                                         // the steepest vertical pull that steps of this length can follow
  const TALL = 0.3;                                                                           // half-thickness of the disk, kpc
  function speedAt(s, r) {                                                                    // circular speed from everything there is, kpc per million years. After a solve() of the grid
    const { F, half } = s; let f = fixed(s, r) * r; if (s.pull && s.ready) { const e = Math.min(r, half - 1.5 * F.cell); let a = 0; for (let k = 0; k < 24; k++) { const q = 2 * PI * k / 24, [u, v] = gridPull(s, e * Math.cos(q), e * Math.sin(q)); a += u * Math.cos(q) + v * Math.sin(q); } f += a / 24 * (e / r) ** 2; } return Math.sqrt(Math.max(0, -f * r));
  }
  function gridPull(s, x, y) { const { M, n, half, cell, re, im } = s.F, a = clamp((x + half) / cell - 0.5, 0, M - 1.001), b = clamp((y + half) / cell - 0.5, 0, M - 1.001), ix = a | 0, iy = b | 0, u = a - ix, v = b - iy, j = iy * n + ix, p = (1 - u) * (1 - v), q = u * (1 - v), r = (1 - u) * v, t = u * v; return [p * re[j] + q * re[j + 1] + r * re[j + n] + t * re[j + n + 1], p * im[j] + q * im[j + 1] + r * im[j + n] + t * im[j + n + 1]]; }

  // gas: clouds that meet lose their random motion, and where there is much gas stars form
  function weather(s, dt) {
    const { x, y, z, vx, vy, vz, state, gasMap: g, mx, my, half, nd, unit, rnd } = s, m = 48, w = 2 * half / m, area = w * w * 1e6; g.fill(0); mx.fill(0); my.fill(0); const cellOf = i => { const a = (x[i] + half) / w | 0, b = (y[i] + half) / w | 0; return a >= 0 && b >= 0 && a < m && b < m ? b * m + a : -1; };
    // the motion round the centre is taken out first, so that what is averaged in a cell is only what differs from it
    const V = s.round || (s.round = new Float64Array(66)); if (s.steps % 50 === 4 || !V[65]) { for (let k = 0; k < 65; k++) V[k] = speedAt(s, Math.max(0.1, k * half / 64)); V[65] = 1; }
    const way = (i, o) => { const r = Math.hypot(x[i], y[i]) + 1e-9, q = Math.min(63.99, r / half * 64), k = q | 0, v = (V[k] + (q - k) * (V[k + 1] - V[k])) / r; o[0] = vx[i] + v * y[i]; o[1] = vy[i] - v * x[i]; return o; }, o = [0, 0];
    for (let i = 0; i < nd; i++) if (state[i] === GAS) { const c = cellOf(i); if (c >= 0) { way(i, o); g[c]++; mx[c] += o[0]; my[c] += o[1]; } }
    const core = CORE * s.p.Rd, calm = Math.exp(-dt / 40), push = 6 * KMS * Math.sqrt(1 - calm * calm), fade = s.t > s.stop ? 1 - Math.exp(-dt / 400) : 0;
    for (let i = 0; i < nd; i++) if (state[i] === GAS) { const c = cellOf(i); if (c < 0) continue; way(i, o);
      const a = mx[c] / g[c], b = my[c] / g[c], rr = Math.hypot(x[i], y[i]), keep = rr < core ? 1 : calm, stir = rr < core ? 0 : push; vx[i] += (keep - 1) * (o[0] - a) + stir * s.gauss(); vy[i] += (keep - 1) * (o[1] - b) + stir * s.gauss(); vz[i] *= keep; z[i] *= keep + (1 - keep) * 0.3; vz[i] += stir * s.gauss();
      if (fade && rnd() < fade) { state[i] = GONE; s.count[GAS]--; s.count[GONE]++; continue; }
      const thick = g[c] * unit / area;                                                       // Suns per square parsec
      if (rnd() < RETAINED * dt / USED * thick / (thick + THICK)) { state[i] = STAR; s.born[i] = s.t; s.count[GAS]--; s.count[STAR]++; }
    }
  }
  const USED = 1900, THICK = 14;                                                              // dense gas is used up in 1.9 billion years; at 14 Suns per square parsec half of the gas is dense (Leroy et al. 2008)
  const CORE = 1.6;                                                                           // no cooling nearer to the centre than this many scale lengths: chosen by trial, so that a bar can live (see the page)
  const RETAINED = 0.6;                                                                       // of the gas that turns into stars this share stays in them; the rest comes back at once

  function land(s) {
    const { p, nd, N, x, y, z, vx, vy, vz, state, lands, R, turn, born, count, gauss } = s;
    for (let i = s.next; i < N; i++) { if (i === nd) break; const k = state[i]; if (k > FALL) { if (i === s.next) s.next++; continue; } const left = lands[i] - s.t; if (left > FALLING) break;
      if (lands[i] > s.stop) { if (k === FALL) { state[i] = GONE; count[FALL]--; count[GONE]++; } continue; }
      if (k === WAIT) { state[i] = FALL; count[WAIT]--; count[FALL]++; }
      if (left > 0) { const u = left / FALLING, far = R[i] * (1 + 5 * u * u) + 5 * p.Rd * u * u, a = turn[i] - Math.atan(3 * u) * 2; x[i] = far * Math.cos(a); y[i] = far * Math.sin(a); z[i] = p.Rd * 5 * u ** 1.5 * Math.sin(7 * turn[i]); continue; }   // the way down is drawn, not worked out
      const v = speedAt(s, R[i]), a = turn[i], q = 8 * KMS; x[i] = R[i] * Math.cos(a); y[i] = R[i] * Math.sin(a); z[i] = 0.1 * gauss(); vx[i] = -v * Math.sin(a) + q * gauss(); vy[i] = v * Math.cos(a) + q * gauss(); vz[i] = q * gauss(); state[i] = GAS; count[FALL]--; count[GAS]++; }
    while (s.nextB < N && lands[s.nextB] <= Math.min(s.t, s.stop)) { const i = s.nextB++, a = p.bulgeSize; let r; do r = a / Math.sqrt(Math.max(1e-6, rndPow(s))  - 1); while (!(r < 6 * a)); const c = 2 * s.rnd() - 1, q = 2 * PI * s.rnd(), h = Math.sqrt(1 - c * c), v = 0.56 * speedAt(s, Math.max(r, 0.2)); x[i] = r * h * Math.cos(q); y[i] = r * h * Math.sin(q); z[i] = r * c; vx[i] = v * gauss(); vy[i] = v * gauss(); vz[i] = v * gauss(); state[i] = BULGE; born[i] = s.t; count[WAIT]--; count[BULGE]++; }
  }
  const rndPow = s => (1 - s.rnd() * 0.999) ** (-2 / 3);                                     // the Plummer ball: share of mass u inside r gives r = a / sqrt(u^(-2/3) - 1)

  function step(s) {
    if (!s.gauss) { s.rnd = random(s.seed * 7919 + 5); s.gauss = () => { let u; do u = s.rnd(); while (u < 1e-12); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * PI * s.rnd()); }; s.nextB = s.nd; }
    const { F, N, nd, x, y, z, vx, vy, vz, state, half, unit, sheet } = s, dt = DT;
    if (s.t - s.tabled >= 50) given(s);
    if (s.steps % 10 === 0) rings(s);
    if (s.pull) { spread(s); F.solve(); s.ready = true; }
    land(s);
    const { M, n, cell, re, im } = F, lid = M - 1, T = s.table, scale = TAB / s.reach, disc = (s.count[GAS] + s.count[STAR]) * unit, w = 256 / half, up = 2 * PI * G, A = 1.55 * s.p.Rd;
    for (let i = 0; i < N; i++) { const k = state[i]; if (k < GAS || k === GONE) continue;
      const X = x[i], Y = y[i], Z = z[i], r2 = X * X + Y * Y, r = Math.sqrt(r2 + Z * Z), q = r * scale; let f; if (q < TAB) { const j = q | 0; f = T[j] + (q - j) * (T[j + 1] - T[j]); } else f = fixed(s, r);
      let ax = f * X, ay = f * Y, az = f * Z; const H = Math.sqrt(Z * Z + TALL * TALL) - TALL, Q = (r2 + A * A) / (r2 + (A + H) * (A + H)), high = Q * Math.sqrt(Q);      // how the disk's pull fades above its plane, as it does for a Kuzmin disk, both along the plane and towards it
      if (s.pull) { const a = (X + half) / cell - 0.5, b = (Y + half) / cell - 0.5; if (a >= 0 && b >= 0 && a < lid && b < lid) { const ix = a | 0, iy = b | 0, u = a - ix, v = b - iy, j = iy * n + ix, c0 = (1 - u) * (1 - v), c1 = u * (1 - v), c2 = (1 - u) * v, c3 = u * v, h = high; ax += h * (c0 * re[j] + c1 * re[j + 1] + c2 * re[j + n] + c3 * re[j + n + 1]); ay += h * (c0 * im[j] + c1 * im[j + 1] + c2 * im[j + n] + c3 * im[j + n + 1]);
        } else { const g = -G * disc / (r * r + 1) ** 1.5; ax += g * X; ay += g * Y; az += g * Z; } }
      const k2 = Math.sqrt(r2) * w | 0; if (k2 < 256) az -= Math.min(up * sheet[k2], STIFF) * high * (1 + H / A) * Z / Math.sqrt(Z * Z + TALL * TALL);
      vx[i] += dt * ax; vy[i] += dt * ay; vz[i] += dt * az; x[i] += dt * vx[i]; y[i] += dt * vy[i]; z[i] += dt * vz[i];
    }
    if (s.steps % 5 === 4) weather(s, 5 * dt);
    s.t += dt; s.steps++; if (s.steps % 50 === 0) s.made.push([s.t, s.count[STAR], s.count[GAS]]);
  }
  // every particle in place at once, without its history: only good for timing a step
  function crowd(p, options) { const s = create({ ...p, hole: Math.min(p.hole, QUENCH) }, options); s.t = AGE * 1000; given(s); s.lands.fill(s.t); step(s); return s; }
  const over = s => s.t >= AGE * 1000;
  // one moment of a run, to come back to: from there it goes on exactly as it did the first time
  const KEPT = ['x', 'y', 'z', 'vx', 'vy', 'vz', 'born', 'state', 'count', 'table', 'sheet', 'round'];
  function save(s) { const k = { t: s.t, steps: s.steps, next: s.next, nextB: s.nextB, tabled: s.tabled, made: s.made.length, luck: s.rnd && s.rnd.at() }; for (const n of KEPT) k[n] = s[n] && s[n].slice(); return k; }
  function load(s, k) { for (const n of KEPT) if (k[n] && s[n]) s[n].set(k[n]); else if (!k[n]) s[n] = undefined; else s[n] = k[n].slice(); s.t = k.t; s.steps = k.steps; s.next = k.next; s.nextB = k.nextB; s.tabled = k.tabled; s.made.length = k.made; if (s.rnd && k.luck !== undefined) s.rnd.at(k.luck); else { s.gauss = s.rnd = undefined; } if (s.pull && s.steps) { spread(s); s.F.solve(); s.ready = true; } }

  // ================================================================================ the real Milky Way, drawn from measurements
  // Nothing moves here. The arms are those of Reid et al. 2019 (table 2): through the kink (angle b as seen from the centre, 0 towards the
  // Sun and growing the way the galaxy turns; distance r) with one slope before it and one behind. `from`, `to`: where stars were measured.
  const ARMS = [
    { name: 'Norma', stars: 11, b: 18, r: 4.46, out: -1.0, in: 19.5, from: 5, to: 54, sigma: 0.14 }, { name: 'Scutum–Centaurus', stars: 36, b: 23, r: 4.91, out: 14.1, in: 12.1, from: 0, to: 104, sigma: 0.23 },
    { name: 'Sagittarius–Carina', stars: 35, b: 24, r: 6.04, out: 17.1, in: 1.0, from: 2, to: 97, sigma: 0.27 }, { name: 'Local', stars: 28, b: 9, r: 8.26, out: 11.4, in: 11.4, from: -8, to: 34, sigma: 0.31 },
    { name: 'Perseus', stars: 41, b: 40, r: 8.87, out: 10.3, in: 8.7, from: -23, to: 115, sigma: 0.35 }, { name: 'Outer', stars: 11, b: 18, r: 12.24, out: 3.0, in: 9.4, from: -16, to: 71, sigma: 0.65 }];
  const RAD = PI / 180, along = (arm, b) => arm.r * Math.exp(-(b - arm.b) * RAD * Math.tan((b > arm.b ? arm.in : arm.out) * RAD));
  // the whole arms: [angle, distance] from the inner end outwards. Between and beyond the measured parts they are joined up as the paper describes:
  // Norma runs round the far side into the Outer arm, Scutum into the piece seen behind the centre (G007.47, 20.4 kpc from us), the others go on at about 10 degrees
  const WHOLE = (() => { const [nor, sct, sgr, loc, per, outer] = ARMS, on = (r, d, slope) => r * Math.exp(d * RAD * Math.tan(slope * RAD)), far = [20.4 * Math.sin(7.47 * RAD), 8.15 - 20.4 * Math.cos(7.47 * RAD)], behind = [Math.atan2(far[0], far[1]) / RAD - 360, Math.hypot(...far)], at = (arm, ...b) => b.map(q => [q, along(arm, q)]);
    return [{ name: 'Norma–Outer', old: 0.35, weight: 0.9, nodes: [...at(nor, 54, 18, -40), ...at(outer, 71, 18, -16, -60).map(([b, r]) => [b - 360, r])] },
      { name: 'Scutum–Centaurus', old: 1, weight: 1, nodes: [...at(sct, 104, 23, -54), behind, [behind[0] - 110, on(behind[1], 110, 10)]] },
      { name: 'Sagittarius–Carina', old: 0.35, weight: 1, nodes: [[225, 4.24], ...at(sgr, 97, 24, -33), [-200, on(along(sgr, -33), 167, 10)]] },
      { name: 'Perseus', old: 1, weight: 0.8, nodes: [[262, 3.54], ...at(per, 225, 115, 40, -23, -130)] }, { name: 'Local', old: 0.2, weight: 0.75, nodes: at(loc, 40, 9, -14) }]; })();
  const BAR_ANGLE = 30, BAR_MASS = 1e10;                                                     // degrees from the line to the Sun (28 to 33), and the long bar's mass: Bland-Hawthorn & Gerhard 2016
  function real({ N = 40000, size = 384, seed = 3, face = -1.2 } = {}) {                     // face: the direction in which the Sun lies. Seen from where the galaxy turns clockwise
    const rnd = random(seed), half = 20, cell = 2 * half / size, data = new Float32Array(4 * size * size), young = new Float32Array(size * size), old = new Float32Array(size * size), bump = Array.from({ length: 64 * 64 }, rnd);
    const knots = (x, y) => { const q = (v, w) => bump[(v & 63) * 64 + (w & 63)], a = Math.floor(x), b = Math.floor(y), u = x - a, v = y - b, f = u * u * (3 - 2 * u), g = v * v * (3 - 2 * v); return (q(a, b) * (1 - f) + q(a + 1, b) * f) * (1 - g) + (q(a, b + 1) * (1 - f) + q(a + 1, b + 1) * f) * g; };
    const near = (arm, r, b) => { let best = 0; for (let turn = b + 360; turn > -520; turn -= 360) { const n = arm.nodes, last = n.length - 1; if (turn > n[0][0] || turn < n[last][0]) continue; let k = 0; while (k < last - 1 && turn < n[k + 1][0]) k++; const f = (n[k][0] - turn) / (n[k][0] - n[k + 1][0]), R = n[k][1] * (n[k + 1][1] / n[k][1]) ** f, d = (r - R) / Math.max(0.16, 0.336 + 0.036 * (R - 8.15)), end = clamp((n[0][0] - turn) / 14, 0, 1) * clamp((turn - n[last][0]) / 30, 0, 1); best = Math.max(best, end * (0.62 * Math.exp(-d * d / 2) + 0.38 * Math.exp(-d * d / 14))); } return best; };
    let gas = 0, disc = 0, bar = 0; const long = new Float32Array(size * size);
    for (let j = 0; j < size; j++) for (let i = 0; i < size; i++) { const x = (i + 0.5) * cell - half, y = (j + 0.5) * cell - half, r = Math.hypot(x, y), k = j * size + i; if (r > 18.5) continue; const sway = 0.5 * (knots(x * 0.9 + 50, y * 0.9 + 50) - 0.5); let b = (face - Math.atan2(y, x)) / RAD; b -= 360 * Math.round(b / 360); let arm = 0, wide = 0; for (const a of WHOLE) { const q = near(a, r + sway, b); arm = Math.max(arm, a.weight * q); wide = Math.max(wide, a.old * q); }
      const u = r * Math.cos((b - BAR_ANGLE) * RAD), v = r * Math.sin((b - BAR_ANGLE) * RAD), edge = 1 - clamp((r - 14) / 4.5, 0, 1), rough = 0.15 + 3.2 * (0.6 * knots(x * 1.3 + 30, y * 1.3 + 30) + 0.4 * knots(x * 3.1 + 9, y * 3.1 + 9)) ** 2;
      long[k] = Math.exp(-(((u / MW.bar[0]) ** 2) ** 2) * 1.6 - (v / 1.05) ** 2 / 1.3); old[k] = Math.exp(-r / MW.discScale) * (1 - 0.35 * Math.exp(-((r / 3) ** 4))) * (0.82 + 0.7 * wide) * edge; data[4 * k + 2] = (0.3 + 1.5 * arm * rough) * Math.exp(-Math.max(0, r - 4) / 7) * (1 - 0.9 * Math.exp(-((r / 3.3) ** 4))) * edge; gas += data[4 * k + 2]; disc += old[k]; bar += long[k]; }
    const area = cell * cell * 1e8, kg = MW.gas / gas / area, kd = (MW.stars - MW.bulge - BAR_MASS) / disc / area, kb = BAR_MASS / bar / area; let most = 0, mostY = 0;
    for (let k = 0; k < size * size; k++) { old[k] = old[k] * kd + long[k] * kb; const g = data[4 * k + 2] *= kg; data[4 * k] = old[k]; young[k] = data[4 * k + 1] = g * g / (g + 0.14); most = Math.max(most, old[k]); mostY = Math.max(mostY, young[k]); }
    const nb = Math.round(N * 0.09), ny = Math.round(N * 0.2), nd = N - nb, s = { real: true, picture: { size, data }, half, N, nd, nb, unit: MW.stars / N, t: AGE * 1000, count: [0, 0, 0, nd, 0, nb], p: { bulge: MW.bulge, bulgeSize: 0.75, Rd: MW.discScale }, x: new Float32Array(N), y: new Float32Array(N), z: new Float32Array(N), born: new Float32Array(N), state: new Uint8Array(N).fill(STAR) };
    for (let i = 0; i < N; i++) { if (i >= nd) { let r; do r = 0.75 / Math.sqrt((1 - rnd() * 0.999) ** (-2 / 3) - 1 + 1e-6); while (!(r < 4.5)); const c = 2 * rnd() - 1, q = 2 * PI * rnd(), h = Math.sqrt(1 - c * c); s.x[i] = r * h * Math.cos(q); s.y[i] = r * h * Math.sin(q); s.z[i] = r * c; s.state[i] = BULGE; continue; }
      const fresh = i < ny, from = fresh ? young : old, top = fresh ? mostY : most; let a, b, k; do { a = rnd() * size; b = rnd() * size; k = (b | 0) * size + (a | 0); } while (rnd() * top > from[k]); s.x[i] = a * cell - half; s.y[i] = half - b * cell; s.z[i] = (fresh ? 0.05 : 0.25) * Math.log(1e-3 + rnd()) * (rnd() < 0.5 ? -1 : 1); s.born[i] = s.t - 1000 * (fresh ? 0.5 * rnd() : 1 + 9 * rnd()); }
    const spot = (b, r) => [r * Math.cos(face - b * RAD), r * Math.sin(face - b * RAD)]; s.names = [['Sun', ...spot(0, MW.sun)], ['Norma', ...spot(-22, 4.5)], ['Scutum–Centaurus', ...spot(-100, 8.3)], ['Sagittarius–Carina', ...spot(-48, 8.7)], ['Perseus', ...spot(62, along(ARMS[4], 62))], ['Outer', ...spot(45, along(ARMS[5], 45))]];
    return s;
  }

  // ============================================================================================================ measuring it
  function measure(s) {
    const { nd, x, y, state, born, p, unit, count } = s, stars = count[STAR] * unit + p.bulge * grown(s), rs = []; let young = 0;
    const wave = (m, a, b, only = 0) => { let c = 0, d = 0, k = 0; for (let i = 0; i < nd; i++) if (only ? state[i] === only : state[i] === STAR || state[i] === GAS) { const r = Math.hypot(x[i], y[i]); if (r >= a && r < b) { const q = m * Math.atan2(y[i], x[i]); c += Math.cos(q); d += Math.sin(q); k++; } } return k > 20 ? Math.hypot(c, d) / k : 0; };
    for (let i = 0; i < nd; i++) if (state[i] === STAR) { rs.push(Math.hypot(x[i], y[i])); if (s.t - born[i] < 500) young++; } rs.sort((a, b) => a - b);
    // scale length: the slope of the logarithm of the light against distance, between one and four scale lengths as planned
    const a = p.Rd, k = 12, h = new Float64Array(k); for (const r of rs) { const i = Math.floor((r / a - 1) / 3 * k); if (i >= 0 && i < k) h[i]++; } let n = 0, sx = 0, sy = 0, xx = 0, xy = 0; for (let i = 0; i < k; i++) if (h[i] > 3) { const r = a * (1 + 3 * (i + 0.5) / k), v = Math.log(h[i] / r); n += h[i]; sx += h[i] * r; sy += h[i] * v; xx += h[i] * r * r; xy += h[i] * r * v; } const slope = (n * xy - sx * sy) / (n * xx - sx * sx);
    // the bar: how lopsided each ring is, and how far out that stays above half of its strongest
    const ring = new Float64Array(3 * 40), wide = a / 5; for (let i = 0; i < nd; i++) if (state[i] === STAR || state[i] === GAS) { const r = Math.hypot(x[i], y[i]), j = r / wide | 0; if (j < 40) { const q = 2 * Math.atan2(y[i], x[i]); ring[3 * j] += Math.cos(q); ring[3 * j + 1] += Math.sin(q); ring[3 * j + 2]++; } }
    const odd = j => ring[3 * j + 2] > 20 ? Math.hypot(ring[3 * j], ring[3 * j + 1]) / ring[3 * j + 2] : 0; let top = 1; for (let j = 1; j < 15; j++) if (odd(j) > odd(top)) top = j; const lean = j => Math.atan2(ring[3 * j + 1], ring[3 * j]), aligned = j => Math.cos(lean(j) - lean(top)) > 0.5; let end = top; while (end < 30 && odd(end) > odd(top) / 2 && aligned(end)) end++;      // and points the same way within 30 degrees: arms wind, a bar does not
    let hot = 0, cnt = 0; for (let i = 0; i < nd; i++) if (state[i] === STAR) { const r = Math.hypot(x[i], y[i]); if (Math.abs(r - MW.sun) < 1) { const v = (x[i] * s.vx[i] + y[i] * s.vy[i]) / r; hot += v * v; cnt++; } }
    return { stars, gas: count[GAS] * unit, rate: young * unit / RETAINED / 5e8, scale: n > 50 ? -1 / slope : NaN, half: rs.length ? rs[rs.length >> 1] : NaN, bar: wave(2, 0.4 * a, 1.2 * a), barLength: (end + 0.5) * wide, arms: [2, 3, 4].map(m => wave(m, 1.6 * a, 3.6 * a)), gasArms: [2, 3, 4].map(m => wave(m, 1.6 * a, 3.6 * a, GAS)), sunSpread: cnt > 20 ? Math.sqrt(hot / cnt) / KMS : NaN, sunSpeed: speedAt(s, MW.sun) / KMS, hole: holeNow(s), ring: wide };
  }
  const curve = (s, rs) => rs.map(r => speedAt(s, r) / KMS);
  const BAR = 0.2;                                                                            // from here on the page speaks of a bar; a round disk of 5,000 particles stays well below it
  const ruled = (m, v) => G_KMS * m / (v * v);                                          // kpc: inside this the hole's pull beats the stars' own motion v

  return { PI, KMS, G, G_KMS, clamp, random, mesh, PAPERS, MW, HOME, HOME_SPIN, SPIN, LUCK, LIMITS, QUENCH, RHO_CRIT, AGE, START, DT, FALLING, RETAINED, CORE, TALL, WAIT, FALL, GAS, STAR, GONE, BULGE, mu, r200of, concentration, moster, fc, fR, discScale, discShare, usualHole, plan, haloMass, bulgeMass, arrived, arrivalTime, stopTime, holeNow, bulgeThen, create, crowd, step, over, measure, save, load, real, ARMS, BAR_ANGLE, BAR, curve, speedAt, ruled };
});

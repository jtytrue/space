// Two black holes spiralling together and merging, as a gravitational wave: the leading-order chirp, the ringing of the
// final hole, a labelled join between the two, and the published numbers of three mergers.
// Pure functions, no DOM. The physical constants come from lib/kerr.js, which must be loaded first.
// Browser: <script src="../lib/waves.js"> defines globalThis.Waves.   Node: require('../lib/waves.js').
// Check of this file: node tests/waves.check.js
//
// Units, unless a name says otherwise: masses in Suns, times in seconds, distances in megaparsecs, and every frequency
// is the WAVE's frequency in hertz, which is twice the orbit's (the pattern of two masses repeats every half turn).
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./kerr.js')); else root.Waves = factory(root.Kerr);
})(typeof globalThis !== 'undefined' ? globalThis : this, function (Kerr) {
  'use strict';
  const { G, C, AU } = Kerr.SI, PI = Math.PI;

  // ---------- units ----------
  // The Sun's mass comes into these formulas only as G x mass. That product is measured to ten digits, from the orbits of
  // the planets, while G alone is known to five: GM_SUN is the nominal value that the IAU fixed in 2015 (PAPERS.sun). The
  // mass in kilograms is therefore whatever makes the product right with the G in use: GM_SUN / G, written to the six
  // digits that the page prints, so that every printed line is exactly the arithmetic of its printed numbers.
  // lib/kerr.js lists the same kilograms for the other pages that use them, and tests/waves.check.js holds the two together.
  // (Until the end of 2026 it listed 1.98847e30, which goes with an older G: with today's G the product came out 0.003% too
  // large, which showed in the fifth digit of the working.)
  const GM_SUN = 1.3271244e20;                          // m^3/s^2, the measured product
  const SUN_KG = 1.98841e30;                            // GM_SUN / G to six digits (tests/waves.check.js holds it to that)
  const SUN_S = G * SUN_KG / C ** 3;                    // the Sun's mass as a time: 4.93 millionths of a second
  const SUN_M = G * SUN_KG / C ** 2;                    // the Sun's mass as a length: 1.48 km, half the size of its black hole
  const SUN_J = SUN_KG * C * C;                         // the Sun's mass as an energy, joules
  const PC = AU * 648000 / PI, MPC = 1e6 * PC;          // the parsec by its definition, metres
  const ERG = 1e-7;                                     // joules
  const TOP_POWER = C ** 5 / G;                         // watts: the natural unit of power in gravity, 3.6e52 W
  const sec = suns => suns * SUN_S;

  // ---------- published numbers ----------
  // Every number below was read in the paper named beside it. Each is { v, plus, minus }: the middle value and how far the
  // 90% credible range reaches above and below it. Masses are in the source's own frame (see `stretch` further down)
  // unless the name ends in Det, which means as received at the detector. D in megaparsecs, energy in Suns x c^2, power
  // in erg per second, frequencies in hertz, times in seconds.
  const q = (v, plus, minus = plus) => ({ v, plus, minus });
  const PAPERS = {
    discovery: { who: 'Abbott et al. 2016 (LIGO and Virgo)', where: 'Physical Review Letters 116, 061102', title: 'Observation of Gravitational Waves from a Binary Black Hole Merger', href: 'https://arxiv.org/abs/1602.03837' },
    properties: { who: 'Abbott et al. 2016 (LIGO and Virgo)', where: 'Physical Review Letters 116, 241102', title: 'Properties of the Binary Black Hole Merger GW150914', href: 'https://arxiv.org/abs/1602.03840' },
    tests: { who: 'Abbott et al. 2016 (LIGO and Virgo)', where: 'Physical Review Letters 116, 221101', title: 'Tests of General Relativity with GW150914', href: 'https://arxiv.org/abs/1602.03841' },
    basic: { who: 'Abbott et al. 2017 (LIGO and Virgo)', where: 'Annalen der Physik 529, 1600209', title: 'The basic physics of the binary black hole merger GW150914', href: 'https://arxiv.org/abs/1608.01940' },
    gw151226: { who: 'Abbott et al. 2016 (LIGO and Virgo)', where: 'Physical Review Letters 116, 241103', title: 'GW151226: Observation of Gravitational Waves from a 22-Solar-Mass Binary Black Hole Coalescence', href: 'https://arxiv.org/abs/1606.04855' },
    gw190521: { who: 'Abbott et al. 2020 (LIGO and Virgo)', where: 'Physical Review Letters 125, 101102', title: 'GW190521: A Binary Black Hole Merger with a Total Mass of 150 Suns', href: 'https://arxiv.org/abs/2009.01075' },
    catalog: { who: 'Abbott et al. 2019 (LIGO and Virgo)', where: 'Physical Review X 9, 031040', title: 'GWTC-1: A Gravitational-Wave Transient Catalog of Compact Binary Mergers', href: 'https://arxiv.org/abs/1811.12907' },
    ringing: { who: 'Berti, Cardoso and Will 2006', where: 'Physical Review D 73, 064030', title: 'Gravitational-wave spectroscopy of massive black holes with the space interferometer LISA', href: 'https://arxiv.org/abs/gr-qc/0512160' },
    finalSpin: { who: 'Barausse and Rezzolla 2009', where: 'Astrophysical Journal Letters 704, L40', title: 'Predicting the direction of the final spin from the coalescence of two black holes', href: 'https://arxiv.org/abs/0904.2577' },
    finalMass: { who: 'Barausse, Morozova and Rezzolla 2012', where: 'Astrophysical Journal 758, 63', title: 'On the mass radiated by coalescing black hole binaries', href: 'https://arxiv.org/abs/1206.3803' },
    peak: { who: 'Pan et al. 2011', where: 'Physical Review D 84, 124052', title: 'Inspiral-merger-ringdown multipolar waveforms of nonspinning black-hole binaries using the effective-one-body formalism', href: 'https://arxiv.org/abs/1106.1021' },
    orbits1963: { who: 'Peters and Mathews 1963', where: 'Physical Review 131, 435', title: 'Gravitational Radiation from Point Masses in a Keplerian Orbit', href: 'https://doi.org/10.1103/PhysRev.131.435' },
    orbits1964: { who: 'Peters 1964', where: 'Physical Review 136, B1224', title: 'Gravitational Radiation and the Motion of Two Point Masses', href: 'https://doi.org/10.1103/PhysRev.136.B1224' },
    sun: { who: 'Mamajek et al. 2015 (International Astronomical Union)', where: 'arXiv 1510.07674', title: 'IAU 2015 Resolution B3 on Recommended Nominal Conversion Constants for Selected Solar and Planetary Properties', href: 'https://arxiv.org/abs/1510.07674' },
    openData: { who: 'Abbott et al. 2021 (LIGO and Virgo)', where: 'SoftwareX 13, 100658', title: 'Open data from the first and second observing runs of Advanced LIGO and Advanced Virgo', href: 'https://doi.org/10.1016/j.softx.2021.100658' },
    equalMass: { who: 'Scheel et al. 2009', where: 'Physical Review D 79, 024003', title: 'High-accuracy waveforms for binary black hole inspiral, merger, and ringdown', href: 'https://arxiv.org/abs/0810.1767' },
    sxs0305: { who: 'Lovelace et al. 2016', where: 'Classical and Quantum Gravity 33, 244002', title: 'Modeling the source of GW150914 with targeted numerical-relativity simulations', href: 'https://arxiv.org/abs/1607.05377' },
    sxsCatalog: { who: 'Boyle et al. 2019 (SXS Collaboration)', where: 'Classical and Quantum Gravity 36, 195006', title: 'The SXS Collaboration catalog of binary black hole simulations', href: 'https://arxiv.org/abs/1904.04831' },
    corrections: { who: 'Blanchet, Damour, Iyer, Will and Wiseman 1995', where: 'Physical Review Letters 74, 3515', title: 'Gravitational-radiation damping of compact binary systems to second post-Newtonian order', href: 'https://arxiv.org/abs/gr-qc/9501027' },
    series: { who: 'Buonanno, Iyer, Ochsner, Pan and Sathyaprakash 2009', where: 'Physical Review D 80, 084043', title: 'Comparison of post-Newtonian templates for compact binary inspiral signals in gravitational-wave detectors', href: 'https://arxiv.org/abs/0907.0700' },
    quadrupole: { who: 'Poisson 1998', where: 'Physical Review D 57, 5287', title: 'Gravitational waves from inspiraling compact binaries: The quadrupole-moment term', href: 'https://arxiv.org/abs/gr-qc/9709032' },
    ownSpin: { who: 'Mikóczi, Vasúth and Gergely 2005', where: 'Physical Review D 71, 124043', title: 'Self-interaction spin effects in inspiralling compact binaries', href: 'https://arxiv.org/abs/astro-ph/0504538' },
  };
  const EVENTS = [
    {
      // Table I and the text of the discovery paper; the chirp masses and the as-received masses from Table I ("Overall")
      // of the properties paper; the ring from the tests paper, which derived it from the final mass and spin.
      id: 'gw150914', name: 'GW150914', when: '14 September 2015, 09:50:45 UTC', paper: 'discovery',
      m1: q(36, 5, 4), m2: q(29, 4), D: q(410, 160, 180), z: q(0.09, 0.03, 0.04),
      finalMass: q(62, 4), finalSpin: q(0.67, 0.05, 0.07), energy: q(3.0, 0.5), power: q(3.6e56, 0.5e56, 0.4e56),
      chirp: q(28.0, 2.0, 1.7), chirpDet: q(30.4, 2.1, 1.9), totalDet: q(70.6, 4.6, 4.5), finalMassDet: q(67.4, 4.1, 4.0), chirpPaper: 'properties',
      ringF: q(251, 8), ringTau: q(4.0e-3, 0.3e-3), ringPaper: 'tests',
      // "from 35 to 150 Hz, where the amplitude reaches a maximum", "about 8 cycles", "over 0.2 s", "peak strain of 1.0e-21"
      heard: { from: 35, to: 150, cycles: 8, seconds: 0.2, strain: 1.0e-21 },
      // the paper's own back-of-envelope case for black holes, all as received: chirp mass, total mass, the sum of the
      // two horizon sizes (m), the wave frequency at the loudest moment and the separation there (m)
      rough: { chirpDet: 30, totalDet: 70, horizons: 210e3, f: 150, separation: 350e3 },
      // the basic physics paper on the real recording: the straight line through the sign changes "gives an estimate of the
      // chirp mass of about 37" Suns (figure 3), and the orbit's energy at 350 km is "about 3" Suns x c^2, "an estimate for
      // a lower bound on the total emitted energy" (equation 23)
      byHand: { lineFit: 37, energy: 3 },
      // The recording, in the words of the discovery paper's figure 1: "GW150914 arrived first at L1 and 6.9 +0.5 -0.4 ms
      // later at H1"; the H1 data are shown "shifted in time by this amount and inverted (to account for the detectors'
      // relative orientations)"; "all time series are filtered with a 35-350 Hz bandpass filter ... and band-reject
      // filters to remove the strong instrumental spectral lines". Its text: "the 10-ms intersite propagation time".
      // Its figure 3 names the lines: "calibration lines (33-38, 330, and 1080 Hz), vibrational modes of suspension
      // fibers (500 Hz and harmonics), and 60 Hz electric power grid harmonics".
      // gps: the event's page at the Open Science Center, "GPS time 1126259462 = September 14 2015, 09:50:45 UTC".
      recorded: { delay: q(6.9e-3, 0.5e-3, 0.4e-3), band: [35, 350], flipped: true, lightTime: 10e-3, gps: 1126259462, utc: '09:50:45', mains: 60, calibration: [[33, 38], [330, 330]] },
      // A full solution of Einstein's equations for a pair like this one, which the Open Science Center publishes with
      // the event as GW150914_4_NR_waveform.txt. The event's page (read on 28 December 2026): "waveform ID SXS:BBH:0305,
      // with mass ratio m1/m2 = 1.221 and aligned spins", its time axis "rescaled for a system with detector frame total
      // mass of 74.6 solar masses", height and phase adjusted too, "all to get good agreement with the data".
      // The rest is the simulation's own description (metadata.txt of its finest run, Lev6, in the record of the SXS
      // catalogue at https://doi.org/10.5281/zenodo.3301877, licence CC BY 4.0): each hole's spin along the axis of the
      // orbit as a share of the most a hole can have (0.330 and -0.440: the lighter hole spins against the orbit), 15.2
      // orbits before the merger, and the hole that is left, with 0.9520 of the two masses added and a spin of 0.692.
      // That description also names what to credit: Lovelace et al. 2016, the catalogue paper, and the catalogue's site.
      solution: {
        id: 'SXS:BBH:0305', totalDet: 74.6, ratio: 1.221, spins: [0.330, -0.440], orbits: 15.2, finalShare: 0.9520, finalSpin: 0.692,
        papers: ['sxs0305', 'sxsCatalog'], record: 'https://doi.org/10.5281/zenodo.3301877', home: 'https://www.black-holes.org/waveforms',
      },
    },
    {
      id: 'gw151226', name: 'GW151226', when: '26 December 2015, 03:38:53 UTC', paper: 'gw151226',
      m1: q(14.2, 8.3, 3.7), m2: q(7.5, 2.3), D: q(440, 180, 190), z: q(0.09, 0.03, 0.04),
      finalMass: q(20.8, 6.1, 1.7), finalSpin: q(0.74, 0.06), energy: q(1.0, 0.1, 0.2), power: q(3.3e56, 0.8e56, 1.6e56),
      chirp: q(8.9, 0.3), chirpPaper: 'gw151226',
      heard: { from: 35, to: 450, cycles: 55, seconds: 1, strain: 3.4e-22 },
      // "at least one of the component black holes has spin greater than 0.2" (the paper's abstract)
      spinAbove: 0.2,
    },
    {
      // Table I of the paper gives no energy or power. Its text: "a duration of approximately 0.1 s and around four cycles
      // in the frequency band 30-80 Hz", "a frequency of 60 Hz at the signal peak".
      id: 'gw190521', name: 'GW190521', when: '21 May 2019, 03:02:29 UTC', paper: 'gw190521',
      m1: q(85, 21, 14), m2: q(66, 17, 18), D: q(5300, 2400, 2600), z: q(0.82, 0.28, 0.34),
      finalMass: q(142, 28, 16), finalSpin: q(0.72, 0.09, 0.12),
      heard: { from: 30, to: 80, cycles: 4, seconds: 0.1, peakF: 60 },
    },
  ];
  // The heaviest a neutron star can be before it collapses, in Suns: "about 3", from the basic physics paper (appendix B)
  const NEUTRON_STAR_MAX = 3;
  // The length of each arm of the two LIGO detectors, metres (discovery paper: "L = 4 km"). A wave of strain h changes
  // the difference between the two arms by h x L.
  const LIGO_ARM = 4000;
  // Where the model signal starts unless told otherwise, hertz: the low end of the band in which the GW150914 data were
  // analysed (properties paper: "the frequency region between 20 Hz" and 1024 Hz), and about the lowest pitch people hear.
  const LOW_HZ = 20;

  // ---------- the two masses ----------
  // The chirp mass is the one combination of the two masses that the early signal depends on.
  const chirpMass = (m1, m2) => (m1 * m2) ** 0.6 / (m1 + m2) ** 0.2;
  // m1 m2 / (m1 + m2)^2: 1/4 for equal masses, smaller the more unequal they are.
  const symmetricRatio = (m1, m2) => m1 * m2 / (m1 + m2) ** 2;
  // For a given chirp mass the total is smallest when the masses are equal: total = chirp mass x 2^(6/5).
  const MIN_TOTAL = 2 ** 1.2;
  // The partner of a body of mass m2 in a pair with chirp mass mc: solves (m1 m2)^3 = mc^5 (m1 + m2) for m1.
  function partnerMass(mc, m2) {
    const f = m1 => (m1 * m2) ** 3 - mc ** 5 * (m1 + m2);
    let lo = 0, hi = mc;
    while (f(hi) < 0) hi *= 2;
    for (let i = 0; i < 200; i++) { const mid = (lo + hi) / 2; if (mid === lo || mid === hi) break; if (f(mid) < 0) lo = mid; else hi = mid; }
    return (lo + hi) / 2;
  }

  // ---------- the chirp: two point masses on a slowly shrinking circle (Peters and Mathews 1963; Peters 1964) ----------
  // All of it follows from Newton's orbit, Kepler's third law and Einstein's quadrupole formula for the power radiated.
  // mc is the chirp mass, f the wave frequency. Good while the bodies are far apart and slow; see `model` for where it stops.
  const fDot = (mc, f) => 96 / 5 * PI ** (8 / 3) * sec(mc) ** (5 / 3) * f ** (11 / 3);            // hertz per second
  const timeToMerge = (mc, f) => 5 / 256 * (PI * f) ** (-8 / 3) * sec(mc) ** (-5 / 3);             // until the formula's frequency runs to infinity
  const freqAt = (mc, tau) => (5 / (256 * tau)) ** (3 / 8) * sec(mc) ** (-5 / 8) / PI;             // the inverse of timeToMerge
  const phaseToMerge = (mc, f) => (PI * sec(mc) * f) ** (-5 / 3) / 16;                             // radians of wave still to come
  const cyclesBetween = (mc, f1, f2) => (phaseToMerge(mc, f1) - phaseToMerge(mc, f2)) / (2 * PI);
  // Strain at distance D for an orbit seen face-on, the loudest view. Tilted by an angle i, the two polarisations are
  // h+ = strain (1 + cos^2 i) / 2 cos(phase) and hx = strain cos(i) sin(phase).
  const strain = (mc, f, D) => 4 * C * sec(mc) ** (5 / 3) * (PI * f) ** (2 / 3) / (D * MPC);
  // A detector's typical share of the face-on strain: the root mean square over every direction on the sky, every tilt of
  // the orbit and every twist of the detector's arms.
  const TYPICAL_SHARE = 2 / 5;
  const power = (mc, f) => 32 / 5 * TOP_POWER * (PI * sec(mc) * f) ** (10 / 3);                    // watts, all directions together
  const energyTo = (mc, f) => 0.5 * mc * (PI * sec(mc) * f) ** (2 / 3);                            // Suns x c^2 radiated on the way in to f
  // Weighing: the chirp mass from a frequency and how fast it is rising (equation 1 of the discovery paper) ...
  const chirpMassFrom = (f, fdot) => (5 / 96 * PI ** (-8 / 3) * f ** (-11 / 3) * fdot) ** 0.6 / SUN_S;
  // ... or from the slope of f^(-8/3) against time, which is a straight line: f^(-8/3) = (256/5) pi^(8/3) (G mc/c^3)^(5/3) (tc - t).
  const chirpMassFromSlope = slope => slope < 0 ? (5 / 256 * PI ** (-8 / 3) * -slope) ** 0.6 / SUN_S : NaN;     // a line that does not fall is no chirp
  // Kepler's third law for total mass M: the distance between the two centres when the wave frequency is f, metres.
  const separation = (M, f) => Math.cbrt(G * M * SUN_KG / (PI * f) ** 2);
  const horizonRadius = m => 2 * m * SUN_M;                                                        // of a hole without spin, metres
  // Separation over the sum of the two horizon radii. Near 1 the bodies would be touching even if they were black holes.
  const compactness = (M, f) => separation(M, f) / horizonRadius(M);
  const orbitSpeed = (M, f) => Math.cbrt(PI * sec(M) * f);                                         // of one body past the other, as a fraction of light speed
  // The chirp formula is the first term of a series in that speed. This is the series six terms further: the number by
  // which the true rise of the pitch differs from the chirp formula's, for a pair of total mass M (Suns), one mass
  // `ratio` times the other, at a wave frequency of f hertz. `spins` are those of the heavier and of the lighter hole,
  // each as a share of the most a hole can spin, along the orbit's axis (negative: against the orbit). The corrections
  // go as the speed squared, cubed, and so on to its seventh power (the fifth also holds the speed's logarithm), so the
  // mass and the frequency come in only as their product, and the answer is the same for mass and frequency as received
  // as for both at the source.
  // Where each part is from. The first three corrections, with the pull of each spin on the orbit and of the two spins
  // on each other: equation 3 of Blanchet, Damour, Iyer, Will and Wiseman 1995. What each hole's own spin adds to the
  // third: its bulge (equation 7 of Poisson 1998, with the quadrupole of a spinning black hole given there, minus its
  // spin squared times its mass cubed) and the spin's pull on itself (equation 9c of Mikoczi, Vasuth and Gergely 2005).
  // For spins along the axis the two together are 5 + 1/16 times the square of each hole's spin and of its share of the
  // mass. `own: false` leaves both out, which gives the 1995 formula as printed. Corrections four to six, for holes
  // without spin: equation 3.6 of Buonanno, Iyer, Ochsner, Pan and Sathyaprakash 2009. What spins add beyond the third
  // correction is left out.
  // `terms` says how many corrections to keep. A line through f^(-8/3) reads the chirp mass too heavy by the factor to
  // the power 3/5, where the factor changes little along the line. The series does not settle steadily: the fourth and
  // fifth corrections are larger than the third and nearly cancel. So it can be trusted only where all its terms are
  // small, and `terms` in the answer holds them for the caller to judge. Close to the merger they are not small, and
  // the answer has to come from a full solution or from a model tuned to full solutions.
  const EULER = 0.5772156649015329;                                                                // Euler's constant: what 1 + 1/2 + ... + 1/n - ln n tends to
  function chirpCorrection(M, ratio, f, spins = [0, 0], { terms: keep = 6, own = true } = {}) {
    const heavy = ratio / (1 + ratio), light = 1 / (1 + ratio), nu = heavy * light, x = (PI * sec(M) * f) ** (2 / 3);          // x: the speed squared
    const spinOrbit = ((113 * heavy * heavy + 75 * nu) * spins[0] + (113 * light * light + 75 * nu) * spins[1]) / 12;
    const spinSpin = nu / 48 * (721 - 247) * spins[0] * spins[1], ownSpins = own ? (5 + 1 / 16) * ((heavy * spins[0]) ** 2 + (light * spins[1]) ** 2) : 0;
    const terms = [-(743 / 336 + 11 / 4 * nu) * x,
      (4 * PI - spinOrbit) * x ** 1.5,
      (34103 / 18144 + 13661 / 2016 * nu + 59 / 18 * nu * nu + spinSpin + ownSpins) * x * x,
      -(4159 / 672 + 189 / 8 * nu) * PI * x ** 2.5,
      (16447322263 / 139708800 + 16 / 3 * PI * PI - 1712 / 105 * EULER + (451 / 48 * PI * PI - 56198689 / 217728) * nu + 541 / 896 * nu * nu - 5605 / 2592 * nu ** 3 - 856 / 105 * Math.log(16 * x)) * x ** 3,
      -(4415 / 4032 - 358675 / 6048 * nu - 91495 / 1512 * nu * nu) * PI * x ** 3.5].slice(0, keep);
    return { factor: terms.reduce((sum, t) => sum + t, 1), terms, speed: Math.sqrt(x) };
  }
  // The sign changes of a wave whose pitch rises exactly as that series says: `count` moments in seconds, the first at
  // 0, for a pair of total mass M (Suns as received), one mass `ratio` times the other. `first` is how long the wave's
  // first half-swing lasts: the pitch at the first sign change is searched for until it does. So the series can be read
  // by the same straight line as a recording or a full solution, over the same pitches, and the readings compared.
  // The pitch is stepped forward `steps` times in each stretch as long as `first` (fourth-order steps) and the wave's
  // phase is followed with it; a sign change is where the phase passes a whole number of half turns. With `terms: 0`
  // this is the chirp formula's own wave. Fewer than `count` moments come back where the series, cut off as asked,
  // stops making the pitch rise.
  function seriesChanges(M, ratio, first, count, { spins = [0, 0], terms = 6, own = true, steps = 64 } = {}) {
    const mc = chirpMass(M * ratio / (1 + ratio), M / (1 + ratio)), h = first / steps;
    const rise = f => fDot(mc, f) * chirpCorrection(M, ratio, f, spins, { terms, own }).factor;
    const from = (f0, n) => {                                                                      // the first n sign changes of a wave that has one at time 0, where its pitch is f0
      const out = [0]; let f = f0, r = rise(f), p = 0, t = 0;                                      // p: the phase in half turns, which rises by 2 f a second
      for (let i = 0; out.length < n && i < 64 * steps * n && r > 0; i++) {
        const k2 = rise(f + h / 2 * r), k3 = rise(f + h / 2 * k2), k4 = rise(f + h * k3), f1 = f + h / 6 * (r + 2 * k2 + 2 * k3 + k4), r1 = rise(f1);
        if (!(f1 > f) || !Number.isFinite(r1)) break;
        const mid = (f + f1) / 2 + h / 8 * (r - r1), p1 = p + h / 3 * (f + 4 * mid + f1);            // Simpson's rule, with the pitch half-way from the cubic through both ends
        for (let next = Math.floor(p) + 1; p1 >= next && out.length < n; next++) {
          // inside the step the phase is the cubic that has the right values and the right rates at both ends
          const at = s => { const s2 = s * s, s3 = s2 * s; return (2 * s3 - 3 * s2 + 1) * p + (s3 - 2 * s2 + s) * 2 * h * f + (3 * s2 - 2 * s3) * p1 + (s3 - s2) * 2 * h * f1; };
          let lo = 0, hi = 1; for (let j = 0; j < 54; j++) { const s = (lo + hi) / 2; if (at(s) < next) lo = s; else hi = s; }
          out.push(t + h * (lo + hi) / 2);
        }
        f = f1; r = r1; p = p1; t += h;
      }
      return out;
    };
    // the pitch at the first sign change: below 1 / (2 first), the pitch of the whole half-swing, because the pitch rises
    const half = f0 => from(f0, 2)[1] || 0;
    let hi = 0.5 / first, lo = hi / 2;
    for (let j = 0; j < 20 && !(half(lo) > first); j++) lo /= 2;
    if (!(half(lo) > first)) return [0];
    for (let j = 0; j < 54; j++) { const mid = (lo + hi) / 2; if (half(mid) > first) lo = mid; else hi = mid; }
    return from((lo + hi) / 2, count);
  }
  // The wave frequency of a small body on the last stable circular orbit of a hole of mass M without spin. Past it there
  // is no slow spiral left for the chirp formulas to describe.
  const lastOrbitFreq = M => 1 / (PI * sec(M) * Kerr.rIsco(0) ** 1.5);

  // ---------- the ringing of the final hole ----------
  // Fits to the main tone (l = m = 2, n = 0) of a spinning black hole, Table VIII of Berti, Cardoso and Will 2006:
  //   F = M omega = f1 + f2 (1 - j)^f3,   Q = pi f tau = q1 + q2 (1 - j)^q3,   for spin j from 0 to 0.99,
  // good to 1.85% (F) and 0.88% (Q) by the paper's own count. tests/qnm-oracle.js solves the wave equation itself to check.
  const RING_FIT = { f: [1.5251, -1.1568, 0.1292], q: [0.7000, 1.4187, -0.4990], maxSpin: 0.99, errF: 0.0185, errQ: 0.0088 };
  // A hole of M Suns and spin j rings at f hertz and the ringing falls to 1/e in tau seconds.
  function ringdown(M, spin) {
    if (!(spin >= 0 && spin <= RING_FIT.maxSpin)) throw new RangeError('the ringing fit holds for spins from 0 to ' + RING_FIT.maxSpin);
    const [f1, f2, f3] = RING_FIT.f, [q1, q2, q3] = RING_FIT.q;
    const F = f1 + f2 * (1 - spin) ** f3, Q = q1 + q2 * (1 - spin) ** q3, f = F / (2 * PI * sec(M));
    return { F, Q, f, tau: Q / (PI * f) };
  }

  // ---------- what is left after the merger, for two holes that were not spinning ----------
  // Final spin: Barausse and Rezzolla 2009, equation 1 with both spins zero (equations 6 and 10 say the same):
  //   a = nu (2 sqrt(3) + t2 nu + t3 nu^2), with t3 from their equation 3 and t2 from the sentence after equation 2.
  // Energy radiated: Barausse, Morozova and Rezzolla 2012, equation 18 with both spins zero and p0 from equation 12:
  //   E / M = (1 - sqrt(8/9)) nu + 4 nu^2 (4 p0 + sqrt(8/9) - 1).
  // Both are fits to supercomputer simulations. Their first terms are exact for a small body: 2 sqrt(3) is its angular
  // momentum on the last stable orbit and 1 - sqrt(8/9) the energy it has given up by then, both taken from lib/kerr.js.
  const REMNANT_FIT = { t2: -3.5171, t3: 2.5763, p0: 0.04827 };
  function remnant(m1, m2) {
    const M = m1 + m2, nu = symmetricRatio(m1, m2), lost = Kerr.efficiency(0), turn = Kerr.orbitAngMom(Kerr.rIsco(0), 0);
    const spin = nu * (turn + REMNANT_FIT.t2 * nu + REMNANT_FIT.t3 * nu * nu);
    const radiated = lost * nu + 4 * nu * nu * (4 * REMNANT_FIT.p0 - lost);
    return { nu, spin, radiated, energy: radiated * M, mass: M * (1 - radiated) };
  }

  // ---------- the loudest moment ----------
  // Table III of Pan et al. 2011: fits to simulations of holes without spin (mass ratios 1 to 6) for the main part of
  // the wave (l = m = 2) at the moment its strength peaks, in units G = c = total mass = 1:
  //   omega     the wave's angular frequency              amp     its strength, times distance / mass
  //   omegaDot  how fast that frequency is rising         curve   the second time derivative of the strength
  const PEAK_FIT = { omega: [0.2733, 0.2316, 0.4463], amp: [1.422, 0.3013, 1.246], omegaDot: [0.005862, 0.01506, 0.02625], curve: [0.1679, 1.44, -2.001] };
  const FIT_MAX_RATIO = 6;                              // the most unequal pair in those simulations: heavier mass / lighter mass
  const quad = (c, x) => c[0] + c[1] * x + c[2] * x * x;
  const peakFit = nu => ({ omega: quad(PEAK_FIT.omega, nu), amp: nu * quad(PEAK_FIT.amp, nu), omegaDot: quad(PEAK_FIT.omegaDot, nu), curve: -nu * quad(PEAK_FIT.curve, nu) / 100 });
  // How much of that part of the wave an observer on the orbit's axis receives: the size of its angular pattern there.
  const FACE_ON = Math.sqrt(5 / (4 * PI));

  // ---------- the expanding universe ----------
  // The values the LIGO papers used (Planck 2015): Hubble constant in km/s per megaparsec and the share of matter, in a
  // flat universe whose remaining share is dark energy. Light and gravitational waves arrive stretched by 1 + z, and the
  // "luminosity distance" D is the one that makes brightness fall as 1 / D^2.
  const COSMO = { H0: 67.9, matter: 0.306 };
  function lumDist(z, cosmo = COSMO) {
    const E = x => Math.sqrt(cosmo.matter * (1 + x) ** 3 + 1 - cosmo.matter), n = 2 * Math.max(8, Math.ceil(32 * z)), h = z / n;
    let sum = 1 + 1 / E(z);
    for (let k = 1; k < n; k++) sum += (k % 2 ? 4 : 2) / E(k * h);                                  // Simpson's rule
    return (1 + z) * (C / 1000 / cosmo.H0) * sum * h / 3;
  }
  function redshift(D, cosmo = COSMO) {
    if (!(D >= 0)) throw new RangeError('distance must not be negative');
    if (D === 0) return 0;
    let lo = 0, hi = 1;
    while (lumDist(hi, cosmo) < D) hi *= 2;
    for (let i = 0; i < 200; i++) { const mid = (lo + hi) / 2; if (mid === lo || mid === hi) break; if (lumDist(mid, cosmo) < D) lo = mid; else hi = mid; }
    return (lo + hi) / 2;
  }

  // ---------- the model signal ----------
  // m1, m2: the two masses in their own frame. D: luminosity distance. Everything about the wave is "as received": the
  // expansion of the universe stretches every time by 1 + z, which is the same as making every mass heavier by 1 + z.
  //
  // Three parts, and only the first and last are textbook physics:
  //   1. the chirp above (leading order), from fLow up to a join frequency;
  //   3. at late times, the ringing of the final hole: a pure tone at ring.f whose strength falls by 1/e every ring.tau;
  //   2. between them THIS FILE'S OWN JOIN, chosen to be smooth and not derived from Einstein's equations. With s the
  //      time since the join and y = s / ring.tau:
  //        strength   A = Aj [(1 + b/2) e^(-y) - (b/2) e^(-3y)]
  //        frequency  f = ring.f - gap [(1 + g) e^(-2y) - g e^(-4y)],   gap = ring.f - (join frequency)
  //      That is the ringing tone plus one faster-fading piece each. b and g are fixed by asking that the strength, the
  //      frequency and the rates of change of both run on without a kink at the join. A real merger also has faster-fading
  //      tones (the first overtone fades about three times faster, which is where the 3 comes from), but their sizes
  //      come from the full equations, not from smoothness.
  //      The join frequency is the one that makes the wave loudest exactly when its frequency equals the published fit
  //      to simulations (peakFit), so the loudest moment happens at the right pitch.
  // What that leaves wrong is measured in tests/waves.check.js and said on the page: the chirp is pushed far beyond where
  // it is accurate, so the loudest swing comes out about a quarter too tall.
  //
  // Returns the numbers of the signal and three functions of t, the time in seconds from the loudest moment:
  //   at(t) -> { f, phase, amp, h }: frequency, phase (radians, 0 at the loudest moment), face-on strength, and the
  //            face-on strain h = amp cos(phase);   fill(t, out) writes [f, phase, amp, d amp/dt] without making an object;
  //   power(t): watts radiated in all directions together.
  function model({ m1, m2, D, fLow = LOW_HZ, maxSeconds = 8 }) {
    if (!(m1 > 0 && m2 > 0 && D > 0 && fLow > 0 && maxSeconds > 0)) throw new RangeError('masses, distance, starting frequency and length must be positive');
    const z = redshift(D), stretch = 1 + z, total = m1 + m2, nu = symmetricRatio(m1, m2), chirp = chirpMass(m1, m2), chirpDet = chirp * stretch;
    const rem = remnant(m1, m2), ring = ringdown(rem.mass * stretch, rem.spin), fit = peakFit(nu), fPeak = fit.omega / (2 * PI * sec(total * stretch));
    const tm = sec(chirpDet);
    // the join for a trial join frequency: the chirp's own values there, the two constants, and where the strength peaks
    const joinAt = fj => {
      const rise = fDot(chirpDet, fj), left = timeToMerge(chirpDet, fj), gap = ring.f - fj;
      const b = 1 + ring.tau / (4 * left), g = 1 - rise * ring.tau / (2 * gap), yPeak = 0.5 * Math.log(3 * b / (2 + b)), e2 = Math.exp(-2 * yPeak);
      return { f: fj, rise, left, gap, b, g, yPeak, fAtPeak: ring.f - gap * ((1 + g) * e2 - g * e2 * e2) };
    };
    let lo = 0.2 * fPeak, hi = fPeak;
    for (let i = 0; i < 200; i++) { const mid = (lo + hi) / 2; if (mid === lo || mid === hi) break; if (joinAt(mid).fAtPeak < fPeak) lo = mid; else hi = mid; }
    const J = joinAt((lo + hi) / 2), tau = ring.tau, sPeak = J.yPeak * tau, aJoin = strain(chirpDet, J.f, D);
    const toMerge = s => 2 * (s / (5 * tm)) ** (5 / 8);                                             // chirp phase left when s seconds are left
    // [frequency, phase counted from the join, strength, its rate of change] at time s from the join
    const raw = (s, out) => {
      if (s < 0) {
        const left = J.left - s, f = freqAt(chirpDet, left), a = strain(chirpDet, f, D);
        out[0] = f; out[1] = toMerge(J.left) - toMerge(left); out[2] = a; out[3] = a / (4 * left);
      } else {
        const y = s / tau, e1 = Math.exp(-y), e2 = e1 * e1, e3 = e2 * e1, e4 = e2 * e2;
        out[0] = ring.f - J.gap * ((1 + J.g) * e2 - J.g * e4);
        out[1] = 2 * PI * (ring.f * s - J.gap * tau * ((1 + J.g) * (1 - e2) / 2 - J.g * (1 - e4) / 4));
        out[2] = aJoin * ((1 + J.b / 2) * e1 - J.b / 2 * e3);
        out[3] = aJoin / tau * (3 * J.b / 2 * e3 - (1 + J.b / 2) * e1);
      }
      return out;
    };
    const phase0 = raw(sPeak, [])[1];
    const fill = (t, out) => { raw(t + sPeak, out); out[1] -= phase0; return out; };
    const at = t => { const [f, phase, amp] = fill(t, []); return { f, phase, amp, h: amp * Math.cos(phase) }; };
    // The power carried by a wave of this shape: (c^3 D^2 / 10 G) [(dA/dt)^2 + (2 pi f A)^2], the quadrupole pattern
    // summed over every direction. Early in the chirp the first term is negligible and this is `power` above.
    const metres = D * MPC, powerAt = t => { const [f, , a, da] = fill(t, []); return C ** 3 * metres * metres / (10 * G) * (da * da + (2 * PI * f * a) ** 2); };
    // the most powerful moment, a little after the loudest one because the frequency is still rising: search by thirds
    let p0 = -sPeak, p1 = 3 * tau;
    for (let i = 0; i < 200; i++) { const u = p0 + (p1 - p0) / 3, v = p1 - (p1 - p0) / 3; if (powerAt(u) < powerAt(v)) p0 = u; else p1 = v; }
    const tPower = (p0 + p1) / 2;
    // Energy, two ways. `fit`: the published fit for the mass lost. `summed`: this model's own power added up: in closed
    // form (energyTo) until 40 fading times before the join, where the chirp is still slow, and by Simpson's rule from
    // there to 14 fading times after it. The stretch turns received seconds into the source's.
    const steps = 6000, back = 40 * tau, dt = (back + 14 * tau) / steps;
    let sum = powerAt(-back - sPeak) + powerAt(14 * tau - sPeak);
    for (let k = 1; k < steps; k++) sum += (k % 2 ? 4 : 2) * powerAt(k * dt - back - sPeak);
    const summed = (energyTo(chirpDet, freqAt(chirpDet, J.left + back)) + sum * dt / 3 / SUN_J) / stretch;
    // where the signal starts: at fLow, or later if that would be longer than maxSeconds, or lower for very heavy pairs
    const fAsked = Math.min(fLow, 0.6 * J.f);
    let lead = timeToMerge(chirpDet, fAsked) - J.left;
    const cut = lead > maxSeconds;
    if (cut) lead = maxSeconds;
    const peakAmp = fill(0, [])[2];
    return {
      m1, m2, D, z, stretch, total, nu, chirp, chirpDet, totalDet: total * stretch,
      remnant: rem,                                     // in the source's frame: spin, mass, energy (Suns), radiated (share)
      ring,                                             // as received: f, tau; and the pure numbers F, Q
      peak: { f: fPeak, strain: peakAmp, fit, tooTall: peakAmp / (fit.amp * FACE_ON * total * stretch * SUN_M / metres) },
      join: { f: J.f, t: -sPeak, rise: J.rise, left: J.left, b: J.b, g: J.g, speed: orbitSpeed(total * stretch, J.f), strain: aJoin },
      power: { t: tPower, watts: powerAt(tPower) },
      energy: { fit: rem.energy, summed },
      tStart: -sPeak - lead, fStart: freqAt(chirpDet, J.left + lead), tEnd: 10 * tau - sPeak, cut,
      at, fill, powerAt,
    };
  }
  // The model as a detector would store it: h at the times t0 + k / rate, none of them after t1. A row of numbers can
  // only hold pitches below half its rate, and anything higher would turn up as a false lower pitch, so a rate that is
  // not above twice the ringing (the highest pitch the model reaches) is refused. For clean pictures and timings, use
  // several times the ringing.
  const FILE_RATE = 4096;        // numbers a second in the public files of the LIGO recordings ("4096 Hz" on the event's page)
  function samples(mod, rate = FILE_RATE, t0 = mod.tStart, t1 = mod.tEnd) {
    if (!(rate > 2 * mod.ring.f)) throw new RangeError(`${rate} numbers a second cannot hold a ringing of ${mod.ring.f.toFixed(0)} Hz: the rate must be more than twice the highest pitch`);
    const n = Math.max(1, Math.floor((t1 - t0) * rate) + 1), h = new Float64Array(n), out = [];
    for (let k = 0; k < n; k++) { mod.fill(t0 + k / rate, out); h[k] = out[2] * Math.cos(out[1]); }
    return { h, rate, t0, n };
  }

  // ---------- the model as sound ----------
  // Numbers between -1 and 1 for a loudspeaker that plays `rate` of them a second. Three ways to change the wave, each of
  // which the page has to say out loud when it is used:
  //   times    every pitch multiplied by this (4 is two octaves up); the timing is unchanged
  //   plus     every pitch raised by this many hertz; the timing is unchanged
  //   slower   played this many times slower with every pitch kept, so the wave has that many times more swings
  // With times = 1, plus = 0 and slower = 1 it is the wave itself and only the loudness is chosen: the tallest swing reaches
  // `peak` at most (the numbers may just miss its top). A short fade at both ends avoids a click. The model is worked out at moments `every` samples of the real-speed
  // sound apart; between those, phase and strength follow the cubic that has the right value and the right slope at both
  // ends. The moments are counted from the join, the one place where the model has a kink in its curvature.
  function sound(mod, { rate = 48000, times = 1, plus = 0, slower = 1, peak = 0.9, fade = 0.004, every = 4 } = {}) {
    if (!(slower >= 1 && every >= 1 && rate > 0 && times > 0 && plus >= 0)) throw new RangeError('slower and every must be 1 or more, rate and times positive, plus not negative');
    const top = times * mod.ring.f + plus;                              // the highest pitch the sound reaches
    if (!(rate > 2 * top)) throw new RangeError(`this sound reaches ${top.toFixed(0)} Hz, and ${rate} numbers a second can only hold pitches below ${(rate / 2).toFixed(0)} Hz`);
    const span = mod.tEnd - mod.tStart, dt = 1 / (rate * slower), n = Math.floor(span / dt) + 1, data = new Float32Array(n), gain = peak / mod.peak.strain;
    const H = every / rate, turn = slower * times, shift = 2 * PI * plus / rate;
    let k = Math.floor((mod.tStart - mod.join.t) / H), tk = mod.join.t + k * H, a = mod.fill(tk, []), b = mod.fill(tk + H, []);
    for (let i = 0; i < n; i++) {
      const t = mod.tStart + i * dt;
      while (t >= tk + H) { k++; tk = mod.join.t + k * H; const old = a; a = b; b = mod.fill(tk + H, old); }
      const u = (t - tk) / H, u2 = u * u, u3 = u2 * u, h00 = 2 * u3 - 3 * u2 + 1, h10 = u3 - 2 * u2 + u, h01 = 3 * u2 - 2 * u3, h11 = u3 - u2, w = 2 * PI * H;
      data[i] = gain * (h00 * a[2] + h10 * a[3] * H + h01 * b[2] + h11 * b[3] * H) * Math.cos(turn * (h00 * a[1] + h10 * a[0] * w + h01 * b[1] + h11 * b[0] * w) + shift * i);
    }
    const edge = Math.min(Math.floor(fade * rate), n >> 1);
    for (let i = 0; i < edge; i++) { const w = 0.5 - 0.5 * Math.cos(PI * i / edge); data[i] *= w; data[n - 1 - i] *= w; }
    return { data, rate, seconds: n / rate, tStart: mod.tStart, slower, gain };
  }

  // ---------- reading a recorded wave: the same steps would work on real data ----------
  // The moments a sampled wave changes sign, each by a straight line between the two samples on either side. A sample
  // of exactly zero is a crossing only if the wave comes out on the other side: touching zero and turning back is none.
  // Through a run of exact zeros the crossing is put in the middle of the run.
  function zeroCrossings(h, rate, t0 = 0) {
    const out = [];
    for (let k = 0, was = 0, at = -1; k < h.length; k++) {          // was: the sign of the latest sample that was not zero; at: where it was
      const sign = Math.sign(h[k]); if (!sign) continue;
      if (was && sign !== was) out.push(t0 + (k === at + 1 ? at + h[at] / (h[at] - h[k]) : (at + k) / 2) / rate);
      was = sign; at = k;
    }
    return out;
  }
  // Half a swing lies between two crossings, so crossings dt apart mean a frequency 1 / (2 dt), placed halfway between them.
  const swingFrequencies = times => times.slice(1).map((t, k) => ({ t: (t + times[k]) / 2, f: 0.5 / (t - times[k]) }));
  // The straight line y = slope x + intercept that best fits the points [x, y] (least squares), and how well: r2 = 1 is
  // perfect. Points that do not hold two different x give no line: every answer is then NaN.
  function fitLine(pts) {
    const n = pts.length, mx = pts.reduce((s, p) => s + p[0], 0) / n, my = pts.reduce((s, p) => s + p[1], 0) / n;
    let sxx = 0, sxy = 0, syy = 0;
    for (const [x, y] of pts) { sxx += (x - mx) ** 2; sxy += (x - mx) * (y - my); syy += (y - my) ** 2; }
    if (!(sxx > 0)) return { slope: NaN, intercept: NaN, r2: NaN, n };          // fewer than two different x: no line
    const slope = sxy / sxx, intercept = my - slope * mx;
    return { slope, intercept, r2: syy > 0 ? sxy * sxy / (sxx * syy) : 1, n };
  }
  // Weighing from the swings alone, as in figure 3 of the basic physics paper: fit a line to f^(-8/3) against time.
  // Returns the line, the points [t, f^(-8/3)] it was fitted to, the chirp mass it implies (as received) and tc, the
  // moment the line reaches zero.
  function weighBySwings(swings) {
    const points = swings.map(p => [p.t, p.f ** (-8 / 3)]), line = fitLine(points);
    return { ...line, points, chirpDet: chirpMassFromSlope(line.slope), tc: -line.intercept / line.slope };
  }

  // A time-frequency picture: how strongly the wave swings at each pitch around each moment. For every row (a frequency,
  // evenly spaced on a logarithmic scale) and column (a moment) the samples are compared with a short burst of that
  // frequency under a bell-shaped window whose width is q / (2 pi f) seconds, so every row sees the same number of cycles.
  // The window runs out to four widths and is lowered by its value there, so that it ends at exactly zero: a window cut
  // off at a step would answer faintly to pitches far from its own. Scaled so that a steady tone of strength A reads A on
  // its own row. Returns the grid row by row, lowest pitch first, with the pitch of each row (freqs) and the moment each
  // column is centred on (times): the sample nearest to the moment asked for, at most half a sample away from it.
  //   fadeIn  seconds over which the start of the samples is faded in first (0 = not at all). A signal that begins at
  //           full strength has a sudden start, and a sudden start holds every pitch at once: it would show as a stripe.
  // Two limits, both of the method:
  //   - Samples cannot tell a pitch f from the pitch rate - f. A row near half the rate would answer to both and could
  //     read up to twice too much or far too little, so rows may only go up to pictureTop(rate, q) = rate / (2 + 4 / q).
  //     There the two pitches lie four of the row's own widths (f / q) apart, and a steady tone reads right to 0.1%.
  //   - Outside the samples the wave counts as zero. Within a window's reach of either end the reading therefore falls,
  //     to about half at the very end.
  const PICTURE_Q = 8;
  const pictureTop = (rate, q = PICTURE_Q) => rate / (2 + 4 / q);
  function timeFrequency(h, rate, { t0 = 0, tFrom = t0, tTo = t0 + (h.length - 1) / rate, cols = 256, rows = 64, fMin = 20, fMax = rate / 4, q: sharp = PICTURE_Q, fadeIn = 0 } = {}) {
    if (!(fMin > 0 && fMax > fMin && fMax <= pictureTop(rate, sharp) * (1 + 1e-12))) throw new RangeError(`the picture's pitches must rise from above zero to at most ${pictureTop(rate, sharp).toFixed(0)} Hz for ${rate} numbers a second, not from ${fMin} to ${fMax} Hz`);
    const grid = new Float32Array(rows * cols), freqs = [], times = [], at = [], nFade = Math.min(h.length, Math.round(fadeIn * rate));
    let x = h;
    if (nFade > 0) { x = Float64Array.from(h); for (let k = 0; k < nFade; k++) x[k] *= 0.5 - 0.5 * Math.cos(PI * k / nFade); }
    for (let c = 0; c < cols; c++) { const k0 = Math.round((tFrom + (tTo - tFrom) * c / Math.max(1, cols - 1) - t0) * rate); at.push(k0); times.push(t0 + k0 / rate); }
    let max = 0;
    for (let r = 0; r < rows; r++) {
      const f = fMin * (fMax / fMin) ** (r / Math.max(1, rows - 1)), width = sharp / (2 * PI * f) * rate, half = Math.ceil(4 * width), floor = Math.exp(-0.5 * (half / width) ** 2);
      const wc = new Float64Array(2 * half + 1), ws = new Float64Array(2 * half + 1);
      let norm = 0;
      for (let j = -half; j <= half; j++) { const w = Math.exp(-0.5 * (j / width) ** 2) - floor, ang = 2 * PI * f * j / rate; wc[j + half] = w * Math.cos(ang); ws[j + half] = w * Math.sin(ang); norm += w; }
      freqs.push(f);
      for (let c = 0; c < cols; c++) {
        const k0 = at[c], from = Math.max(-half, -k0), to = Math.min(half, x.length - 1 - k0);
        let re = 0, im = 0;
        for (let j = from; j <= to; j++) { const v = x[k0 + j]; re += v * wc[j + half]; im += v * ws[j + half]; }
        const a = 2 * Math.hypot(re, im) / norm;
        grid[r * cols + c] = a; if (a > max) max = a;
      }
    }
    return { grid, rows, cols, freqs, times, max };
  }

  return {
    GM_SUN, SUN_KG, SUN_S, SUN_M, SUN_J, PC, MPC, ERG, TOP_POWER, PAPERS, EVENTS, NEUTRON_STAR_MAX, LIGO_ARM, LOW_HZ, FILE_RATE,
    chirpMass, symmetricRatio, MIN_TOTAL, partnerMass,
    fDot, timeToMerge, freqAt, phaseToMerge, cyclesBetween, strain, TYPICAL_SHARE, power, energyTo, chirpMassFrom, chirpMassFromSlope,
    separation, horizonRadius, compactness, orbitSpeed, chirpCorrection, seriesChanges, lastOrbitFreq,
    RING_FIT, ringdown, REMNANT_FIT, remnant, PEAK_FIT, FIT_MAX_RATIO, peakFit, FACE_ON, COSMO, lumDist, redshift,
    model, samples, sound, zeroCrossings, swingFrequencies, fitLine, weighBySwings, timeFrequency, pictureTop,
  };
});

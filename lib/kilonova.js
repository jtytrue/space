// The light of a kilonova: the cloud of fresh heavy elements that two colliding neutron stars throw out, kept hot by its
// own radioactivity. The standard simple model of that light, the parts that fit the kilonova of 2017, the colour the eye
// would see, a fit of the model to the measurements, the gold, and the published numbers of the event GW170817.
// Pure functions, no DOM. lib/kerr.js and lib/waves.js must be loaded first.
// Browser: <script src="../lib/kilonova.js"> defines globalThis.Kilonova.   Node: require('../lib/kilonova.js').
// Check of this file: node tests/kilonova.check.js
//
// Units: masses in Suns, speeds as a fraction of light speed, opacities in cm^2 per gram (as the papers give them),
// times in days after the merger unless a name says seconds, distances in megaparsecs, wavelengths in nanometres.
// What comes out is in SI: watts, kelvin, metres.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./kerr.js'), require('./waves.js')); else root.Kilonova = factory(root.Kerr, root.Waves);
})(typeof globalThis !== 'undefined' ? globalThis : this, function (Kerr, Waves) {
  'use strict';
  const { G, C, SIGMA_SB, LSUN, MSUN, MEARTH, AU, KB } = Kerr.SI, { MPC } = Waves, PI = Math.PI;
  const H = 6.62607015e-34;                             // Planck's constant, joule seconds (exact since 2019)
  const DAY = 86400;                                    // seconds

  // ---------- where the numbers come from ----------
  const arxiv = id => 'https://arxiv.org/abs/' + id;
  const PAPERS = {
    villar: { who: 'Villar et al. 2017', where: 'Astrophysical Journal Letters 851, L21', title: 'The Combined Ultraviolet, Optical, and Near-infrared Light Curves of the Kilonova Associated with the Binary Neutron Star Merger GW170817', href: arxiv('1710.11576') },
    korobkin: { who: 'Korobkin, Rosswog, Arcones and Winteler 2012', where: 'Monthly Notices of the Royal Astronomical Society 426, 1940', title: 'On the astrophysical robustness of the neutron star merger r-process', href: arxiv('1206.2379') },
    barnes: { who: 'Barnes, Kasen, Wu and Martínez-Pinedo 2016', where: 'Astrophysical Journal 829, 110', title: 'Radioactivity and Thermalization in the Ejecta of Compact Object Mergers and Their Impact on Kilonova Light Curves', href: arxiv('1605.07218') },
    arnett: { who: 'Chatzopoulos, Wheeler and Vinko 2012', where: 'Astrophysical Journal 746, 121', title: 'Generalized Semi-analytical Models of Supernova Light Curves', href: arxiv('1111.5237') },
    mosfit: { who: 'Guillochon et al. 2018', where: 'Astrophysical Journal Supplement 236, 6', title: 'MOSFiT: Modular Open Source Fitter for Transients', href: arxiv('1710.02145') },
    kasen: { who: 'Kasen, Metzger, Barnes, Quataert and Ramirez-Ruiz 2017', where: 'Nature 551, 80', title: 'Origin of the heavy elements in binary neutron-star mergers from a gravitational-wave event', href: arxiv('1710.05463') },
    rosswog: { who: 'Rosswog and Korobkin 2024', where: 'Annalen der Physik 536, 2200306', title: 'Heavy elements and electromagnetic transients from neutron star mergers', href: arxiv('2208.14026') },
    tanaka: { who: 'Tanaka, Kato, Gaigalas and Kawaguchi 2020', where: 'Monthly Notices of the Royal Astronomical Society 496, 1369', title: 'Systematic opacity calculations for kilonovae', href: arxiv('1906.08914') },
    metzger: { who: 'Metzger 2019', where: 'Living Reviews in Relativity 23, 1', title: 'Kilonovae', href: arxiv('1910.01617') },
    dust: { who: 'Schlafly and Finkbeiner 2011', where: 'Astrophysical Journal 737, 103', title: 'Measuring Reddening with Sloan Digital Sky Survey Stellar Spectra and Recalibrating SFD', href: arxiv('1012.4804') },
    eye: { who: 'Wyman, Sloan and Shirley 2013', where: 'Journal of Computer Graphics Techniques 2, no. 2, 1', title: 'Simple Analytic Approximations to the CIE XYZ Color Matching Functions', href: 'https://jcgt.org/published/0002/02/01/' },
    discovery: { who: 'Abbott et al. 2017 (LIGO and Virgo)', where: 'Physical Review Letters 119, 161101', title: 'GW170817: Observation of Gravitational Waves from a Binary Neutron Star Inspiral', href: arxiv('1710.05832') },
    properties: { who: 'Abbott et al. 2019 (LIGO and Virgo)', where: 'Physical Review X 9, 011001', title: 'Properties of the Binary Neutron Star Merger GW170817', href: arxiv('1805.11579') },
    radii: { who: 'Abbott et al. 2018 (LIGO and Virgo)', where: 'Physical Review Letters 121, 161101', title: 'GW170817: Measurements of Neutron Star Radii and Equation of State', href: arxiv('1805.11581') },
    grb: { who: 'Abbott et al. 2017 (LIGO, Virgo, Fermi and INTEGRAL)', where: 'Astrophysical Journal Letters 848, L13', title: 'Gravitational Waves and Gamma-Rays from a Binary Neutron Star Merger: GW170817 and GRB 170817A', href: arxiv('1710.05834') },
    firstLight: { who: 'Coulter et al. 2017', where: 'Science 358, 1556', title: 'Swope Supernova Survey 2017a (SSS17a), the optical counterpart to a gravitational wave source', href: arxiv('1710.05452') },
    place: { who: 'Blanchard et al. 2017', where: 'Astrophysical Journal Letters 848, L22', title: 'The Electromagnetic Counterpart of the Binary Neutron Star Merger LIGO/Virgo GW170817. VII. Properties of the Host Galaxy and Constraints on the Merger Timescale', href: arxiv('1710.05458') },
    shock: { who: 'Piro and Kollmeier 2018', where: 'Astrophysical Journal 855, 103', title: 'Evidence for Cocoon Emission from the Early Light Curve of SSS17a', href: arxiv('1710.05822') },
    drout: { who: 'Drout et al. 2017', where: 'Science 358, 1570', title: 'Light curves of the neutron star merger GW170817/SSS17a: Implications for r-process nucleosynthesis', href: arxiv('1710.05443') },
    distance: { who: 'Cantiello et al. 2018', where: 'Astrophysical Journal Letters 854, L31', title: 'A Precise Distance to the Host Galaxy of the Binary Neutron Star Merger GW170817 Using Surface Brightness Fluctuations', href: arxiv('1801.06080') },
    jet: { who: 'Mooley et al. 2022', where: 'Nature 610, 273', title: 'Optical superluminal motion measurement in the neutron-star merger GW170817', href: arxiv('2210.06568') },
    jetAgain: { who: 'Gourdji et al. 2026', where: 'arXiv preprint', title: 'Revisiting GW170817 at milliarcsecond scale: high-precision constraints on jet geometry and H₀', href: arxiv('2605.11437') },
    jetRadio: { who: 'Mooley et al. 2018', where: 'Nature 561, 355', title: 'Superluminal motion of a relativistic jet in the neutron-star merger GW170817', href: arxiv('1806.09693') },
    remnant: { who: 'Margalit and Metzger 2017', where: 'Astrophysical Journal Letters 850, L19', title: 'Constraining the Maximum Mass of Neutron Stars From Multi-Messenger Observations of GW170817', href: arxiv('1710.05938') },
    collapse: { who: 'Gill, Nathanail and Rezzolla 2019', where: 'Astrophysical Journal 876, 139', title: 'When Did the Remnant of GW170817 Collapse to a Black Hole?', href: arxiv('1901.04138') },
    helium: { who: 'Sneppen et al. 2026', where: 'Physical Review D 113, 063038', title: 'Helium as an Indicator of the Neutron-Star Merger Remnant Lifetime and its Potential for Equation of State Constraints', href: arxiv('2411.03427') },
    longer: { who: 'Murguia-Berthier et al. 2021', where: 'Astrophysical Journal 908, 152', title: 'The Fate of the Merger Remnant in GW170817 and Its Imprint on the Jet Structure', href: arxiv('2007.12245') },
    wholeRun: { who: 'Kiuchi et al. 2026', where: 'arXiv 2608.27555, not yet refereed', title: 'A first-principles binary neutron star merger model of GW170817, GRB170817A, and AT2017gfo', href: arxiv('2608.27555') },
    crash: { who: 'Radice, Bernuzzi and Perego 2020', where: 'Annual Review of Nuclear and Particle Science 70, 95', title: 'The Dynamics of Binary Neutron Star Mergers and of GW170817', href: arxiv('2002.03863') },
    ejecta: { who: 'Shibata and Hotokezaka 2019', where: 'Annual Review of Nuclear and Particle Science 69, 41', title: 'Merger and Mass Ejection of Neutron-Star Binaries', href: arxiv('1908.02350') },
    share: { who: 'Fishbach et al. 2026', where: 'Astrophysical Journal Letters 1006, L49', title: 'Implications of low neutron star merger rates for gamma-ray bursts, r-process production and Galactic double neutron stars', href: arxiv('2604.05059') },
    strontium: { who: 'Watson et al. 2019', where: 'Nature 574, 497', title: 'Identification of strontium in the merger of two neutron stars', href: arxiv('1910.10510') },
    tellurium: { who: 'Hotokezaka, Tanaka, Kato and Gaigalas 2023', where: 'Monthly Notices of the Royal Astronomical Society 526, L155', title: 'Tellurium emission line in kilonova AT 2017gfo', href: arxiv('2307.00988') },
    noGold: { who: 'Gillanders, McCann, Sim, Smartt and Ballance 2021', where: 'Monthly Notices of the Royal Astronomical Society 506, 3560', title: 'Constraints on the presence of platinum and gold in the spectra of the kilonova AT2017gfo', href: arxiv('2101.08271') },
    cote: { who: 'Côté et al. 2018', where: 'Astrophysical Journal 855, 99', title: 'The Origin of r-Process Elements in the Milky Way', href: arxiv('1710.05875') },
    yield: { who: 'Metzger 2017', where: 'arXiv 1710.05931', title: 'Welcome to the Multi-Messenger Era! Lessons from a Neutron Star Merger and the Landscape Ahead', href: arxiv('1710.05931') },
    solar: { who: 'Prantzos et al. 2020', where: 'Monthly Notices of the Royal Astronomical Society 491, 1832', title: 'Chemical evolution with rotating massive star yields II. A new assessment of the solar s- and r-process components', href: arxiv('1911.02545') },
    flares: { who: 'Patel et al. 2025', where: 'Astrophysical Journal Letters 984, L29', title: 'Direct evidence for r-process nucleosynthesis in delayed MeV emission from the SGR 1806-20 magnetar giant flare', href: arxiv('2501.09181') },
    crust: { who: 'Pitik, Radice, Fields and Qiu 2026', where: 'arXiv preprint', title: 'General-relativistic neutrino-radiation hydrodynamics of crust ejection in magnetar giant flares', href: arxiv('2611.07022') },
    round: { who: 'Sneppen et al. 2023', where: 'Nature 614, 436', title: 'Spherical symmetry in the kilonova AT2017gfo/GW170817', href: arxiv('2302.06621') },
    roundReply: { who: 'Collins et al. 2024', where: 'Monthly Notices of the Royal Astronomical Society 529, 1333', title: 'Towards inferring the geometry of kilonovae', href: arxiv('2309.05579') },
    catalogue: { who: 'LIGO, Virgo and KAGRA 2026', where: 'arXiv 2612.23563', title: 'GWTC-6.0: Observations Up to the End of the Fourth LIGO-Virgo-KAGRA Observing Run', href: arxiv('2612.23563') },
    rates: { who: 'LIGO, Virgo and KAGRA 2026', where: 'arXiv 2612.23189', title: 'GWTC-6.0: Population Properties of Merging Compact Binaries', href: arxiv('2612.23189') },
    heavyPair: { who: 'Abbott et al. 2020 (LIGO and Virgo)', where: 'Astrophysical Journal Letters 892, L3', title: 'GW190425: Observation of a Compact Binary Coalescence with Total Mass ~3.4 Solar Masses', href: arxiv('2001.01761') },
    longBurst: { who: 'Rastinejad et al. 2022', where: 'Nature 612, 223', title: 'A kilonova following a long-duration gamma-ray burst at 350 Mpc', href: arxiv('2204.10864') },
    webb: { who: 'Levan et al. 2024', where: 'Nature 626, 737', title: 'Heavy-element production in a compact object merger observed by JWST', href: arxiv('2307.02098') },
    notOne: { who: 'Ackley et al. 2026 (ENGRAVE)', where: 'Astronomy & Astrophysics 714, A284', title: 'ENGRAVE follow-up of a type IIb supernova spatially coincident with the sub-threshold gravitational wave trigger S250818k', href: arxiv('2605.02639') },
  };

  // ---------- the event: published numbers of GW170817 and its light ----------
  // Each { v, plus, minus } is a middle value and how far the stated range reaches above and below it. The ranges from
  // the gravitational wave hold 90 times in 100, the others 68 times in 100. Each [low, high] is such a range by itself.
  const q = (v, plus, minus = plus) => ({ v, plus, minus });
  const EVENT = {
    utc: '17 August 2017, 12:41:04 UTC', gps: 1187008882.43,           // properties: the merger, as the detectors received it
    total: q(2.73, 0.04, 0.01), chirp: q(1.186, 0.001), chirpDet: q(1.1975, 0.0001),        // Suns; Det: as received, stretched by the redshift
    heavy: [1.36, 1.60], light: [1.16, 1.36],                          // Suns, for stars that hardly spin, like those known in our galaxy
    redshift: 0.0099, lowest: 23, highest: 2048,                       // hertz: the band the properties paper analysed
    radius: q(11.9, 1.4),                                              // km, radii: of each star, if it must also hold up the heaviest pulsars
    distance: q(40.7, 1.4), distanceSys: 1.9,                          // megaparsecs
    gamma: q(1.74, 0.05), gammaLasts: q(2.0, 0.5),                     // seconds after the merger, and how long the burst lasted
    firstLight: 10.87,                                                 // hours: the first picture that shows it, Las Campanas, Chile
    aside: 10.315,                                                     // seconds of arc between the light and the middle of its galaxy, on the sky
    view: [19, 25], viewAgain: [18.3, 20.3], jetSpeed: q(7.6, 1.3), jetLater: q(4.1, 0.5),      // degrees off the jet, and the same worked out anew in 2026 for the same distance; the spot's apparent speed over days 0 to 75, and 75 to 230
    collapse: [0.03, 1.7],                                             // seconds the merged star may have lasted: the shortest and the longest of four models' answers (at most 0.02 to 0.03; 0.07; about 1; 1 to 1.7), not a sighting
    collapseRun: 0.07,                                                 // seconds, wholeRun: the one simulation that follows the event from the orbits to the glow
    scores: { l1: 26.4, h1: 18.8, both: 32.4 },                        // discovery: how far the signal stood above the noise in Livingston, in Hanford, together
    hum: 2650,                                                         // hertz: the merged star's ringing in one simulation; never heard
    fitDistance: 39.5,                                                 // megaparsecs: the distance the light was fitted with
    src: { utc: 'properties', total: 'properties', chirp: 'properties', chirpDet: 'properties', heavy: 'properties', light: 'properties', redshift: 'properties', radius: 'radii', distance: 'distance', gamma: 'grb', gammaLasts: 'grb', firstLight: 'firstLight', aside: 'place', view: 'jet', viewAgain: 'jetAgain', jetSpeed: 'jet', jetLater: 'jetRadio', collapseRun: 'wholeRun', scores: 'discovery', collapse: 'helium', collapseLong: 'longer', hum: 'wholeRun', fitDistance: 'villar' },
  };
  // How often such pairs merge: per year in a cube a thousand megaparsecs on a side (a 90 in 100 range), and what the catalogue holds.
  // (The numbers are those of the paper's table. Its abstract prints 5.7 where the table has 5.0.)
  const RATES = { stars: [3.9, 107.7], starsBest: [15.4, 33.1], starHole: [5.0, 31.8], signals: 490, src: 'rates' };

  // Other events that belong beside this one, and where each stands at the end of 2026. heard: in gravitational waves. seen: as a glow.
  const OTHERS = [
    { name: 'GW190425', day: '25 April 2019', heard: 'yes', seen: 'no', tale: 'A heavier pair, about 3.4 Suns together. It was much farther away, and nobody knew well where to look.', src: 'heavyPair' },
    { name: 'GRB 211211A', day: '11 December 2021', heard: 'detectors were off', seen: 'yes', tale: 'A glow like that of 2017, after a burst of gamma rays that lasted almost a minute. Such long bursts were thought to come only from dying giant stars.', src: 'longBurst' },
    { name: 'GRB 230307A', day: '7 March 2023', heard: 'detectors were off', seen: 'yes', tale: 'One of the strongest bursts ever measured. The Webb telescope followed its glow and found what looks like tellurium.', src: 'webb' },
    { name: 'AT2025ulz', day: '18 August 2025', heard: 'a weak alert, probably noise', seen: 'an exploding star', tale: 'It looked like a second kilonova for a few days. Then it brightened again like a supernova, and most astronomers take it for one.', src: 'notOne' },
  ];

  // ---------- the heat ----------
  // How strongly a kilogram of fresh heavy elements heats itself, in watts, `s` seconds after it was thrown out. For the
  // first second or so the new nuclei are being made and the rate is flat. After that thousands of kinds of nuclei decay,
  // each in its own time, and together they fade as time to the power -1.3 (Korobkin et al. 2012, their equation 4).
  const HEAT = { top: 4e14, start: 1.3, width: 0.11, power: 1.3 };
  // 1/2 - atan(x)/pi written as atan2(1, x)/pi: the same number, without losing its digits late on
  const heating = s => HEAT.top * Math.pow(Math.atan2(1, (s - HEAT.start) / HEAT.width) / PI, HEAT.power);

  // How much of that heat the cloud keeps. Gamma rays and fast particles leak out as it thins (neutrinos always do).
  // Barnes et al. 2016 fitted their simulations with 0.36 [e^(-a t) + ln(1 + 2 b t^d) / (2 b t^d)], t in days; these are
  // their a, b and d for clouds of five masses (rows) and three speeds (columns). The last row is not in the paper: it
  // comes from the program that made the 2017 fit (MOSFiT), whose authors had it from Barnes.
  const KEEP = { M: [0.001, 0.005, 0.01, 0.05, 0.1], v: [0.1, 0.2, 0.3],
    a: [[2.01, 4.52, 8.16], [0.81, 1.90, 3.20], [0.56, 1.31, 2.19], [0.27, 0.55, 0.95], [0.20, 0.39, 0.65]],
    b: [[0.28, 0.62, 1.19], [0.19, 0.28, 0.45], [0.17, 0.21, 0.31], [0.10, 0.13, 0.15], [0.06, 0.11, 0.12]],
    d: [[1.12, 1.39, 1.52], [0.86, 1.21, 1.39], [0.74, 1.13, 1.32], [0.60, 0.90, 1.13], [0.63, 0.79, 1.04]] };
  const spot = (list, x) => { x = Math.min(Math.max(x, list[0]), list[list.length - 1]); let i = 0; while (i < list.length - 2 && x > list[i + 1]) i++; return [i, (x - list[i]) / (list[i + 1] - list[i])]; };
  // straight lines between the table's entries; past its edges the edge is used
  function keepShape(M, v) {
    const [i, x] = spot(KEEP.M, M), [j, y] = spot(KEEP.v, v), mix = t => (1 - x) * ((1 - y) * t[i][j] + y * t[i][j + 1]) + x * ((1 - y) * t[i + 1][j] + y * t[i + 1][j + 1]);
    return { a: mix(KEEP.a), b: mix(KEEP.b), d: mix(KEEP.d) };
  }
  function kept(days, { a, b, d }) {
    if (!(days > 0)) return 0.72;
    const x = 2 * b * Math.pow(days, d);
    return 0.36 * (Math.exp(-a * days) + (x > 1e-8 ? Math.log1p(x) / x : 1));
  }

  // ---------- the light ----------
  // Light made inside a thick cloud leaks out by bouncing from atom to atom. It gets out about as fast as the cloud
  // grows after t = sqrt(2 opacity M / (BETA v c)), v in metres per second here. BETA stands for how the mass is spread through the cloud.
  // (The paper prints 13.4. The program that made its fit uses 13.7, and with that its numbers come out.)
  const BETA = 13.7;
  const leakTime = (M, v, kappa) => Math.sqrt(2 * (kappa / 10) * M * MSUN / (BETA * v * C * C)) / DAY;   // days; 1 cm^2/g = 0.1 m^2/kg

  // One part of the cloud: { M, v, kappa, floor }, floor being the temperature at which its surface stops cooling and
  // starts to sink inwards instead. The light L(t) of such a part obeys
  //     dL/dx = heat kept - L,     x = t^2 / leakTime^2
  // (Arnett's rule, as in Chatzopoulos et al. 2012, equation 3. Villar et al. print its solution without a factor
  // 2/leakTime; with the factor their published numbers fit the measurements, and without it they do not.)
  // It is solved once on a grid of times, by steps that are exact for heat that is a parabola in x.
  const GRID = [];
  for (let s = 0.05; s < 3; s += 0.05) GRID.push(s / DAY);
  for (let k = 0, n = 300, lo = 3, hi = 60 * DAY; k <= n; k++) GRID.push(lo * (hi / lo) ** (k / n) / DAY);
  // the weights of the heat at the start, middle and end of a step of length D in x
  function weights(D) {
    let i0, i1, i2;
    if (D < 0.05) {                                     // the exact forms below lose their digits when the step is short
      i0 = D * (1 - D / 2 * (1 - D / 3 * (1 - D / 4 * (1 - D / 5))));
      i1 = D / 2 * (1 - D / 3 * (1 - D / 4 * (1 - D / 5 * (1 - D / 6))));
      i2 = D / 3 * (1 - D / 4 * (1 - D / 5 * (1 - D / 6 * (1 - D / 7))));
    } else { i0 = -Math.expm1(-D); i1 = 1 - i0 / D; i2 = 1 - 2 * i1 / D; }
    return [i0 - 3 * i1 + 2 * i2, 4 * (i1 - i2), 2 * i2 - i1];
  }
  function part({ M, v, kappa, floor, name = '' }) {
    if (!(M > 0 && v > 0 && v < 1 && kappa > 0 && floor > 0)) throw new RangeError('a part needs a mass, a speed below light speed, an opacity and a floor temperature');
    const shape = keepShape(M, v), leak = leakTime(M, v, kappa), kg = M * MSUN;
    const heat = days => kg * heating(days * DAY) * kept(days, shape);                                      // watts
    const stepTo = (t0, L0, Q0, t1) => {
      const D = (t1 * t1 - t0 * t0) / (leak * leak), [w0, w1, w2] = weights(D), Qm = heat(Math.sqrt((t0 * t0 + t1 * t1) / 2)), Q1 = heat(t1);
      return [L0 * Math.exp(-D) + w0 * Q0 + w1 * Qm + w2 * Q1, Q1];
    };
    const n = GRID.length, light = new Float64Array(n), heats = new Float64Array(n);
    let t = 0, L = 0, Q = heat(0);
    for (let i = 0; i < n; i++) { [L, Q] = stepTo(t, L, Q, GRID[i]); t = GRID[i]; light[i] = L; heats[i] = Q; }
    // the light at any time: one more step of the same kind from the grid's last time before it
    function lightAt(days) {
      if (!(days > 0)) return 0;
      let lo = -1, hi = n;
      while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (GRID[mid] <= days) lo = mid; else hi = mid; }
      return lo < 0 ? stepTo(0, 0, heat(0), days)[0] : days === GRID[lo] ? light[lo] : stepTo(GRID[lo], light[lo], heats[lo], days)[0];
    }
    // The surface: the light leaves as from a glowing ball that grows at v. Once it has cooled to the floor it stays
    // that hot, and what light is left sets how big the glowing ball still is.
    function look(days) {
      const L = lightAt(days), R = v * C * days * DAY, T = Math.pow(L / (4 * PI * SIGMA_SB * R * R), 0.25);
      return T > floor ? { L, T, R, sinking: false } : { L, T: floor, R: Math.sqrt(L / (4 * PI * SIGMA_SB)) / (floor * floor), sinking: true };
    }
    return { M, v, kappa, floor, name, shape, leak, heat, light: lightAt, look };
  }

  // The parts that fit the kilonova of 2017 best, from Table 2 of Villar et al. 2017. The names are the authors': blue
  // matter lets light through easily, red matter is thick with lanthanides, which block it. The opacities in the fit
  // of three parts were chosen, not fitted. `scatter`: how many magnitudes the measurements stray from the model
  // beyond their stated errors. The errors on M and v are the fit's own (68 times in 100); the authors say the true
  // uncertainty is larger, and other teams' answers differ by a factor of two or three.
  const FITS = {
    three: { scatter: 0.242, parts: [
      { name: 'blue', M: 0.020, v: 0.266, kappa: 0.5, floor: 674, err: { M: [0.001, 0.001], v: [0.008, 0.008] } },
      { name: 'purple', M: 0.047, v: 0.152, kappa: 3, floor: 1308, err: { M: [0.001, 0.002], v: [0.005, 0.005] } },
      { name: 'red', M: 0.011, v: 0.137, kappa: 10, floor: 3745, err: { M: [0.002, 0.001], v: [0.025, 0.021] } }] },
    two: { scatter: 0.256, parts: [
      { name: 'blue', M: 0.023, v: 0.256, kappa: 0.5, floor: 3983 }, { name: 'red', M: 0.050, v: 0.149, kappa: 3.65, floor: 1151 }] },
  };

  // A hot surface's light at one wavelength: watts per square metre of surface, per hertz, all directions together.
  const surface = (nu, T) => { const x = H * nu / (KB * T); return x > 700 ? 0 : 2 * PI * H * nu * nu * nu / (C * C) / Math.expm1(x); };
  const AB_ZERO = -48.60;                               // the zero of the AB scale, for light in erg/s/cm^2/Hz
  // Several parts together. D: megaparsecs. z: redshift, which stretches the light and slows the clock a little.
  function cloud(list, { D = EVENT.fitDistance, z = EVENT.redshift } = {}) {
    const parts = list.map(part), far = D * MPC;
    const looks = days => parts.map(p => p.look(days / (1 + z)));
    const fluxOf = (seen, nm) => { const nu = C / (nm * 1e-9) * (1 + z); let f = 0; for (const s of seen) f += surface(nu, s.T) * (s.R / far) ** 2; return f * (1 + z); };     // watts per square metre per hertz
    const magnitudeOf = f => f > 0 ? -2.5 * Math.log10(f * 1e3) + AB_ZERO : Infinity;                       // 1 W/m^2/Hz = 1000 erg/s/cm^2/Hz
    return { parts, D, z, looks, light: days => looks(days).reduce((s, p) => s + p.L, 0), mass: parts.reduce((s, p) => s + p.M, 0),
      magnitude: (days, nm) => magnitudeOf(fluxOf(looks(days), nm)), magnitudes: (days, nms) => { const seen = looks(days); return nms.map(nm => magnitudeOf(fluxOf(seen, nm))); } };
  }

  // ---------- the measurements ----------
  // Takes the data file apart: one entry per measurement, with our own galaxy's dust taken off.
  const measured = data => data.day.map((t, i) => { const f = data.filters[data.filter[i]]; return { t, nm: f.nm, colour: f.colour, mag: data.mag[i] - f.dust, seen: data.mag[i], err: data.err[i], paper: data.paper[i] }; });
  // How far a cloud's light is from the measurements. `off`: measurement minus model, in magnitudes (above 0: the real
  // thing was fainter). mean, scatter: of all of them. misfit: each miss in units of its own error and the usual extra
  // scatter together, squared and averaged, so 1 means as good as the published fit claims to be.
  function compare(model, points, { extra = FITS.three.scatter } = {}) {
    const at = new Map(), off = new Float64Array(points.length); let sum = 0, square = 0, chi = 0;
    points.forEach((p, i) => {
      let seen = at.get(p.t); if (!seen) at.set(p.t, seen = new Map());
      if (!seen.has(p.nm)) { if (!seen.looks) seen.looks = model.looks(p.t); seen.set(p.nm, magnitudeFrom(model, seen.looks, p.nm)); }
      const o = off[i] = p.mag - seen.get(p.nm); sum += o; square += o * o; chi += o * o / (p.err * p.err + extra * extra);
    });
    const n = points.length;
    return { off, mean: sum / n, scatter: Math.sqrt(square / n), misfit: chi / n };
  }
  function magnitudeFrom(model, looks, nm) {
    const nu = C / (nm * 1e-9) * (1 + model.z), far = model.D * MPC; let f = 0;
    for (const s of looks) f += surface(nu, s.T) * (s.R / far) ** 2;
    return f > 0 ? -2.5 * Math.log10(f * (1 + model.z) * 1e3) + AB_ZERO : Infinity;
  }
  // The page's own fit: moves the masses, speeds and floors of the parts (their opacities stay) until the misfit is as
  // small as it gets. Every value is kept positive by working with its logarithm, and inside LIMITS. The method is the
  // usual one for smooth problems (Levenberg and Marquardt). Yields after every round, so that a page can show progress.
  const LIMITS = { M: [0.0005, 0.1], v: [0.04, 0.4], floor: [300, 6000], kappa: [0.3, 30] };
  function* fitting(points, start, { extra = FITS.three.scatter, rounds = 40, keys = ['M', 'v', 'floor'], D, z } = {}) {
    const lo = [], hi = [], n = points.length, w = points.map(p => 1 / Math.hypot(p.err, extra));
    const pack = list => list.flatMap(p => keys.map(k => Math.log(p[k])));
    const unpack = x => start.map((p, i) => ({ ...p, ...Object.fromEntries(keys.map((k, j) => [k, Math.exp(x[i * keys.length + j])])) }));
    start.forEach(() => keys.forEach(k => { lo.push(Math.log(LIMITS[k][0])); hi.push(Math.log(LIMITS[k][1])); }));
    const misses = x => { const { off } = compare(cloud(unpack(x), { D, z }), points, { extra }); for (let i = 0; i < n; i++) off[i] = Number.isFinite(off[i]) ? off[i] * w[i] : 50; return off; };
    const cost = r => { let s = 0; for (let i = 0; i < n; i++) s += r[i] * r[i]; return s; };
    let x = pack(start).map((v, i) => Math.min(hi[i], Math.max(lo[i], v))), r = misses(x), best = cost(r), damp = 1e-2;
    const m = x.length, h = 1e-4;
    for (let round = 0; round < rounds; round++) {
      const J = x.map((v, k) => { const y = x.slice(), s = v + h > hi[k] ? -h : h; y[k] += s; const q = misses(y); for (let i = 0; i < n; i++) q[i] = (q[i] - r[i]) / s; return q; });
      const A = J.map(a => J.map(b => { let s = 0; for (let i = 0; i < n; i++) s += a[i] * b[i]; return s; })), g = J.map(a => { let s = 0; for (let i = 0; i < n; i++) s += a[i] * r[i]; return s; });
      let better = false, gain = 0;
      for (let tries = 0; tries < 12 && !better; tries++) {
        const B = A.map((row, i) => row.map((v, j) => i === j ? v * (1 + damp) + 1e-9 : v)), d = solve(B, g);
        const y = x.map((v, i) => Math.min(hi[i], Math.max(lo[i], v - Math.min(0.7, Math.max(-0.7, d[i]))))), q = misses(y), c = cost(q);
        if (c < best) { gain = 1 - c / best; x = y; r = q; best = c; damp = Math.max(damp / 5, 1e-7); better = true; } else damp *= 4;
      }
      const list = unpack(x), done = !better || gain < 1e-7;
      yield { round, parts: list, misfit: best / n, done };
      if (done) return list;
    }
    return unpack(x);
  }
  function fit(points, start, options) { let last = null; for (const step of fitting(points, start, options)) last = step; return last; }
  // a small set of linear equations, by elimination with the largest pivot
  function solve(A, b) {
    const n = b.length, M = A.map((r, i) => [...r, b[i]]);
    for (let c = 0; c < n; c++) {
      let p = c; for (let i = c + 1; i < n; i++) if (Math.abs(M[i][c]) > Math.abs(M[p][c])) p = i;
      [M[c], M[p]] = [M[p], M[c]];
      for (let i = c + 1; i < n; i++) { const f = M[i][c] / M[c][c]; for (let j = c; j <= n; j++) M[i][j] -= f * M[c][j]; }
    }
    const x = new Array(n);
    for (let i = n - 1; i >= 0; i--) { let s = M[i][n]; for (let j = i + 1; j < n; j++) s -= M[i][j] * x[j]; x[i] = s / M[i][i]; }
    return x;
  }

  // ---------- what the eye would see ----------
  // The three curves by which light of each wavelength acts on the eye (the standard observer of 1931), as the sums of
  // half-bells of Wyman, Sloan and Shirley 2013: [height, centre, width below, width above], in nanometres.
  const EYE = { x: [[1.056, 599.8, 37.9, 31.0], [0.362, 442.0, 16.0, 26.7], [-0.065, 501.1, 20.4, 26.2]], y: [[0.821, 568.8, 46.9, 40.5], [0.286, 530.9, 16.3, 31.1]], z: [[1.217, 437.0, 11.8, 36.0], [0.681, 459.0, 26.0, 13.8]] };
  const bells = (list, nm) => { let s = 0; for (const [h, c, a, b] of list) { const u = (nm - c) / (nm < c ? a : b); s += h * Math.exp(-0.5 * u * u); } return s; };
  const SEEN = []; for (let nm = 360; nm <= 830; nm += 5) SEEN.push([nm, bells(EYE.x, nm), bells(EYE.y, nm), bells(EYE.z, nm)]);
  // a glowing surface as the eye takes it in: [X, Y, Z]. Y is its brightness; EYE_SUN is that of the Sun's surface.
  function eye(T) {
    const out = [0, 0, 0];
    for (const [nm, x, y, z] of SEEN) { const l = nm * 1e-9, a = H * C / (l * KB * T), B = a > 700 ? 0 : 5e-9 / (l ** 5 * Math.expm1(a)); out[0] += B * x; out[1] += B * y; out[2] += B * z; }
    return out;
  }
  const SUN_SURFACE = 5772, EYE_SUN = eye(SUN_SURFACE)[1];               // kelvin: the Sun's surface, by the IAU's nominal values
  // from [X, Y, Z] to the screen's own red, green and blue (sRGB primaries), as amounts of light, not yet as levels
  const toRGB = ([X, Y, Z]) => [3.2404542 * X - 1.5371385 * Y - 0.4985314 * Z, -0.9692660 * X + 1.8760108 * Y + 0.0415560 * Z, 0.0556434 * X - 0.2040259 * Y + 1.0572252 * Z];
  // a colour the screen cannot show gets just enough white to bring it back; the brightest channel is then set to 1
  function pure(rgb) { const low = Math.min(...rgb, 0), c = rgb.map(v => v - low), top = Math.max(...c); return top > 0 ? c.map(v => v / top) : [0, 0, 0]; }
  const level = v => v <= 0.0031308 ? 12.92 * v : 1.055 * Math.pow(v, 1 / 2.4) - 0.055;                    // amount of light to screen level, 0 to 1
  const hex = rgb => '#' + rgb.map(v => Math.round(255 * level(Math.min(1, Math.max(0, v)))).toString(16).padStart(2, '0')).join('');
  const glow = T => pure(toRGB(eye(T)));                                // the colour of a body at T kelvin, brightest channel 1
  const glowHex = T => hex(glow(T));
  // The whole cloud as one dot, as it was from the Earth: its colour, and how bright it is to the eye (square metres of the
  // Sun's surface that would look as bright).
  function dot(model, days) {
    const sum = [0, 0, 0];
    for (const s of model.looks(days)) { const e = eye(s.T), a = s.R * s.R * PI; for (let k = 0; k < 3; k++) sum[k] += e[k] * a; }
    return { rgb: pure(toRGB(sum)), hex: hex(pure(toRGB(sum))), bright: sum[1] / EYE_SUN };
  }

  // ---------- gold ----------
  // Nobody has seen the gold. This is a guess with a reason: if the debris has the mix of heavy elements that neutron
  // captures left in the Sun, this share of it is gold (Prantzos et al. 2020, every kind of nucleus from mass 69 up;
  // low and high: other ways to split the Sun's elements). `claimed`: published, in masses of the Earth. `other`: another
  // published answer, by adding up the heavy part of the debris as the author read it from the light.
  const GOLD = { share: 0.0025, low: 0.0023, high: 0.0028, from: 69, claimed: [3, 13], other: [100, 200], src: 'solar', claimedSrc: 'cote', otherSrc: 'yield' };
  const inEarths = suns => suns * MSUN / MEARTH;
  const gold = (M, share = GOLD.share) => inEarths(M * share);          // masses of the Earth, for M Suns of debris
  // How much of our galaxy's heavy elements (barium and up, gold among them) such mergers can have made, as a share of
  // what is there: Fishbach et al. 2026, their equations 4 and 5. rate: mergers per year in a cube of a thousand
  // megaparsecs. each: Suns of those elements per merger. past: how much commoner mergers were on average (1 to 3).
  const HEAVY = { needed: 3800, per: 1120, each: 0.01, past: [1, 3], src: 'share' };
  const shareMade = (rate, past = 1, each = HEAVY.each) => HEAVY.per * (rate / 100) * (each / 0.01) * past / HEAVY.needed;

  // How many years go by, on average, between two such mergers within `far` megaparsecs of us, at `rate` mergers a year in a cube of a
  // thousand megaparsecs. (Space is taken as flat and evenly filled, which is good enough this close by.)
  const wait = (rate, far = EVENT.distance.v) => 1 / (rate * 4 / 3 * PI * (far / 1000) ** 3);

  // ---------- how big, how far, how fast ----------
  const metresAt = (v, days) => v * C * days * DAY;
  // things to hold the cloud against: how far from its middle each reaches, metres
  const MARKS = [
    { id: 'earth', name: "as big as the Earth", r: 6.371e6 }, { id: 'moon', name: "the Moon's orbit", r: 3.844e8 }, { id: 'sun', name: "as big as the Sun", r: 6.957e8 },
    { id: 'orbit', name: "the Earth's orbit", r: AU }, { id: 'jupiter', name: "Jupiter's orbit", r: 5.203 * AU }, { id: 'neptune', name: "Neptune's orbit", r: 30.07 * AU },
  ];
  const passes = (r, v) => r / (v * C);                                  // seconds until something thrown out at v has gone r metres
  // How fast a spot seems to cross the sky when it comes almost straight at us at speed v, `degrees` off the line of sight,
  // in units of light speed. It nearly keeps up with its own light, so it can seem to outrun light. Nothing does.
  const seemingSpeed = (v, degrees) => { const a = degrees * PI / 180; return v * Math.sin(a) / (1 - v * Math.cos(a)); };
  // Two equal stars at the moment their surfaces meet, each `radius` kilometres, `total` Suns together, by Newton's rules: how far apart
  // their middles are (metres), how often a second they go round each other, the pitch of the wave (twice that), and how fast one
  // passes the other, as a share of light speed.
  const touch = (total = EVENT.total.v, radius = EVENT.radius.v) => { const apart = 2e3 * radius, turns = Math.sqrt(G * total * MSUN / apart ** 3) / (2 * PI); return { apart, turns, wave: 2 * turns, speed: 2 * PI * turns * apart / C }; };
  // optical depth from the surface to the middle of a ball of mass M (even density) grown for `days`: above 1, no seeing through
  const depth = (M, v, kappa, days) => 3 * (kappa / 10) * M * MSUN / (4 * PI * metresAt(v, days) ** 2);

  return {
    H, DAY, PAPERS, EVENT, RATES, OTHERS, HEAT, heating, KEEP, keepShape, kept, BETA, leakTime, part, cloud, FITS, surface,
    measured, compare, LIMITS, fitting, fit, solve,
    eye, EYE_SUN, SUN_SURFACE, toRGB, pure, level, hex, glow, glowHex, dot,
    GOLD, inEarths, gold, HEAVY, shareMade, wait, metresAt, MARKS, passes, seemingSpeed, touch, depth, LSUN,
  };
});

// Two bodies on course for each other: stars, white dwarfs, neutron stars, black holes, in every combination.
//   - what is known about each of the fifteen pairs, with the papers behind it
//   - how to aim one body at another, and the path they would take as two points
//   - the crash itself, run with the gas simulation of lib/gas.js and recorded so that it can be replayed
//   - the count at the end: what stays together, what a black hole keeps, what gets away
//   - a star torn apart by a giant black hole: how its pieces go on along their orbits, and when they come back
// Pure functions, no DOM. lib/kerr.js and lib/gas.js must be loaded first.
// Browser: <script src="../lib/crash.js"> defines globalThis.Crash.   Node: require('../lib/crash.js').
// Check of this file: node tests/crash.check.js
//
// Units: inside a run G = 1, and the first star has mass 1 and radius 1 (see lib/gas.js); units() turns that into seconds
// and kilometres. Everywhere else masses are in Suns, lengths in metres and times in seconds, unless a name says otherwise.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./kerr.js'), require('./gas.js')); else root.Crash = factory(root.Kerr, root.Gas);
})(typeof globalThis !== 'undefined' ? globalThis : this, function (Kerr, Gas) {
  'use strict';
  const { G, C, MSUN } = Kerr.SI, PI = Math.PI, RSUN = 6.957e8, DAY = 86400;      // RSUN: the Sun's nominal radius (IAU 2015), as in lib/scale.js
  const GMSUN = G * MSUN;

  // ---------- where the numbers come from ----------
  const arxiv = id => 'https://arxiv.org/abs/' + id, ApJ = 'Astrophysical Journal ', ApJL = 'Astrophysical Journal Letters ', MN = 'Monthly Notices of the Royal Astronomical Society ', AA = 'Astronomy and Astrophysics ';
  const paper = (who, title, id, where) => ({ who, title, where: where || 'arXiv ' + id, href: arxiv(id) });
  const PAPERS = {
    // the published simulations that this one is compared with
    hits: paper('González Prieto et al. 2026', 'Machine Learning Methods for Stellar Collisions. I. Predicting Outcomes of SPH Simulations', '2602.10191'),
    lombardi: paper('Lombardi, Rasio and Shapiro 1995', 'Collisions of Main-Sequence Stars and the Formation of Blue Stragglers in Globular Clusters', 'astro-ph/9511074'),
    freitag: paper('Freitag and Benz 2005', 'A comprehensive set of simulations of high-velocity collisions between main sequence stars', 'astro-ph/0403621', MN + '358, 1133'),
    kremer: paper('Kremer, Lombardi, Lu, Piro and Rasio 2022', 'Hydrodynamics of Collisions and Close Encounters between Stellar Black Holes and Main-sequence Stars', '2201.12368', ApJ + '933, 203'),
    kiroglu: paper('Kıroğlu et al. 2023', 'Partial Tidal Disruptions of Main-sequence Stars by Intermediate-mass Black Holes', '2210.08002', ApJ + '948, 89'),
    mainetti: paper('Mainetti et al. 2017', 'The fine line between total and partial tidal disruption events', '1702.07730', AA + '600, A124'),
    guillochon: paper('Guillochon and Ramirez-Ruiz 2013', 'Hydrodynamical Simulations to Determine the Feeding Rate of Black Holes by the Tidal Disruption of Stars: The Importance of the Impact Parameter and Stellar Structure', '1206.2350', ApJ + '767, 25'),
    lawsmith: paper('Law-Smith, Coulter, Guillochon, Mockler and Ramirez-Ruiz 2020', 'Stellar Tidal Disruption Events with Abundances and Realistic Structures (STARS): Library of Fallback Rates', '2007.10996', ApJ + '905, 141'),
    dan: paper('Dan, Rosswog, Brüggen and Podsiadlowski 2014', 'The structure and fate of white dwarf merger remnants', '1308.1667', MN + '438, 14'),
    zhuge: paper('Zhuge, Centrella and McMillan 1994', 'Gravitational Radiation from Coalescing Binary Neutron Stars', 'gr-qc/9411029', 'Physical Review D 50, 6247'),
    mummery: paper('Mummery 2024', 'The maximum mass of a black hole which can tidally disrupt a star: measuring black hole spins with tidal disruption events', '2312.00557', MN + '527, 6233'),
    foucart: paper('Foucart, Hinderer and Nissanke 2018', 'Remnant baryon mass outside of the black hole after a neutron star-black hole merger', '1807.00011', 'Physical Review D 98, 081501'),
    // what is known about each pair
    v1309: paper('Tylenda et al. 2011', 'V1309 Scorpii: merger of a contact binary', '1012.0163', AA + '528, A114'),
    kochanek: paper('Kochanek, Adams and Belczynski 2014', 'Stellar Mergers Are Common', '1405.1042', MN + '443, 1319'),
    novae: paper('Kaminski and Blagorodnova 2026', 'Red novae, their progenitors, and remnants', '2605.17005'),
    abao: paper('Karambelkar et al. 2026', 'An inspiral of a star inside a common envelope with its giant companion', '2611.23470', 'Nature 659, 628'),
    scaringi: paper('Scaringi, Breivik, Littenberg and Knigge 2023', 'Cataclysmic variables are a key population of gravitational wave sources for LISA', '2307.02553', MN + 'Letters 525, L50'),
    metzger: paper('Metzger et al. 2021', 'Transients from the Cataclysmic Deaths of Cataclysmic Variables', '2108.04305'),
    ckvul: paper('Tylenda, Kamiński and Smolec 2024', 'On the nature of Nova 1670 (CK Vulpeculae): a merger of a red giant with a helium white dwarf', '2312.07433', AA + '685, A49'),
    wrapped: paper('Kremer et al. 2022', 'Formation of Low-mass Black Holes and Single Millisecond Pulsars in Globular Clusters', '2204.07169', ApJL + '934, L1'),
    sunk: paper('Dong et al. 2021', 'A transient radio source consistent with a merger-triggered core collapse supernova', '2109.01752', 'Science 373, 1125'),
    micro: paper('Beniamini, Perets and Granot 2026', 'Ultra-long Gamma-ray Bursts from Micro-Tidal Disruption Events: The Case of GRB 250702B', '2509.22779', 'Open Journal of Astrophysics 9'),
    ideas: paper('Goodwin et al. 2026', 'One year of broadband radio monitoring of the enigmatic transient GRB 250702B reveals the evolution of the relativistic jet', '2608.03205'),
    yao: paper('Yao et al. 2023', 'Tidal Disruption Event Demographics with the Zwicky Transient Facility: Volumetric Rates, Luminosity Function, and Implications for the Local Black Hole Mass Function', '2303.06523', ApJL + '955, L6'),
    flares: paper('Yao et al. 2026', 'Tidal Disruption Events as Probes of Black Hole Accretion Physics and Demographics', '2612.29943'),
    qiz: paper('Nicholl et al. 2020', 'An outflow powers the optical rise of the nearby, fast-evolving tidal disruption event AT2019qiz', '2006.02454', MN + '499, 482'),
    maoz: paper('Maoz, Hallakoun and Badenes 2018', 'The separation distribution and merger rate of double white dwarfs: improved constraints', '1801.04275', MN + '476, 2584'),
    burdge: paper('Burdge et al. 2019', 'General relativistic orbital decay in a seven-minute-orbital-period eclipsing binary system', '1907.11291', 'Nature 571, 528'),
    pa30: paper('Gvaramadze et al. 2019', 'A massive white-dwarf merger product before final collapse', '1904.00012', 'Nature 569, 684'),
    guest: paper('Schaefer 2023', 'The Path from the Chinese and Japanese Observations of Supernova 1181 AD, to a Type Iax Supernova, to the Merger of CO and ONe White Dwarfs', '2301.04807', MN + '523, 3885'),
    kang: paper('Kang, Zhu, Shao et al. 2026', 'Mini-supernovae from white dwarf-neutron star mergers: Viewing-angle-dependent spectra and lightcurves', '2512.04378', AA + '706, A106'),
    chrimes: paper('Chrimes et al. 2025', 'White dwarf-neutron star binaries: a plausible pathway for long-duration gamma-ray bursts from compact object mergers', '2508.10984', AA + '702, A168'),
    bobrick: paper('Bobrick, Davies and Church 2017', 'Mass transfer in white dwarf-neutron star binaries', '1702.02377', MN + '467, 3556'),
    peculiar: paper('Yang et al. 2022', 'A long-duration gamma-ray burst with a peculiar origin', '2204.12771', 'Nature 612, 232'),
    fryer: paper('Fryer, Woosley, Herant and Davies 1999', 'Merging White Dwarf/Black Hole Binaries and Gamma-Ray Bursts', 'astro-ph/9808094', ApJ + '520, 650'),
    maguire: paper('Maguire et al. 2020', 'Tidal Disruptions of White Dwarfs: Theoretical Models and Observational Prospects', '2004.00146', 'Space Science Reviews 216, 39'),
    rates: paper('LIGO, Virgo and KAGRA 2026', 'GWTC-6.0: Population Properties of Merging Compact Binaries', '2612.23189'),
    gw170817: paper('Abbott et al. 2017 (LIGO and Virgo)', 'GW170817: Observation of Gravitational Waves from a Binary Neutron Star Inspiral', '1710.05832', 'Physical Review Letters 119, 161101'),
    nsbh: paper('Abbott et al. 2021 (LIGO, Virgo and KAGRA)', 'Observation of gravitational waves from two neutron star-black hole coalescences', '2106.15163', ApJL + '915, L5'),
    gw230529: paper('LIGO, Virgo and KAGRA 2024', 'Observation of Gravitational Waves from the Coalescence of a 2.5-4.5 Solar-Mass Compact Object and a Neutron Star', '2404.04248', ApJL + '970, L34'),
    emri: paper('Babak et al. 2017', 'Science with the space-based interferometer LISA. V: Extreme mass-ratio inspirals', '1703.09722', 'Physical Review D 95, 103012'),
    lisa: paper('Colpi et al. 2024', 'LISA Definition Study Report', '2402.07571'),
    gw150914: paper('Abbott et al. 2016 (LIGO and Virgo)', 'Observation of Gravitational Waves from a Binary Black Hole Merger', '1602.03837', 'Physical Review Letters 116, 061102'),
    nanograv: paper('Agazie et al. 2023 (NANOGrav)', 'The NANOGrav 15-year Data Set: Evidence for a Gravitational-Wave Background', '2306.16213'),
    // formulas from papers older than arXiv, or not on it
    eggleton: { who: 'Eggleton 1983', title: 'Approximations to the radii of Roche lobes', where: ApJ + '268, 368', href: 'https://doi.org/10.1086/160960' },
    verbunt: { who: 'Verbunt and Rappaport 1988', title: 'Mass transfer instabilities due to angular momentum flows in close binaries', where: ApJ + '332, 193', href: 'https://doi.org/10.1086/166645' },
  };

  // ---------- the bodies ----------
  // A cold white dwarf's radius from its mass (Eggleton's formula, as printed by Verbunt & Rappaport 1988, eq. 15): the heavier, the smaller
  const whiteRadius = M => 0.0114 * Math.sqrt((M / 1.44) ** (-2 / 3) - (M / 1.44) ** (2 / 3)) * (1 + 3.5 * (M / 0.00057) ** (-2 / 3) + 0.00057 / M) ** (-2 / 3) * RSUN;
  // mass in Suns, radius in metres. n: how the star is packed (Gas.polytrope). gamma: how its gas resists squeezing. kelvin: about
  // the heat of its surface; it only sets the colour that the star is drawn in before the crash. For a hole the radius is that of its horizon, if it does not spin.
  const star = (name, mass, radius, n, gamma, kelvin) => ({ name, mass, radius, n, gamma, kelvin }), hole = (name, mass) => ({ name, mass, radius: 2 * GMSUN * mass / C ** 2, hole: true });
  const BODIES = {
    sun: star('a star like the Sun', 1, RSUN, 3, 5 / 3, 5772),
    red: star('a small red star', 0.4, 0.3395 * RSUN, 1.5, 5 / 3, 3500),          // the size of the 0.4-Sun stars in PAPERS.hits
    white: star('a white dwarf', 0.6, whiteRadius(0.6), 1.5, 5 / 3, 12000),
    heavyWhite: star('a heavy white dwarf', 0.9, whiteRadius(0.9), 1.5, 5 / 3, 16000),
    neutron: star('a neutron star', 1.4, 12000, 1, 2, 1e6),
    hole: hole('a black hole', 10),
    lightHole: hole('a light black hole', 3.6),                                   // as in GW230529
    giant: hole('a giant black hole', 1e6),
  };
  // the units of a run whose first star is `a`. squeeze: G M/(R c^2), how strong its gravity is by Einstein's measure
  const units = a => { const T = Math.sqrt(a.radius ** 3 / (GMSUN * a.mass)); return { L: a.radius, T, V: a.radius / T, M: a.mass, squeeze: GMSUN * a.mass / (a.radius * C * C) }; };

  // ---------- where two bodies on a shrinking orbit touch, in the sense that matters for them ----------
  const roche = q => 0.49 * q ** (2 / 3) / (0.6 * q ** (2 / 3) + Math.log(1 + Math.cbrt(q)));      // Eggleton 1983: a star's share of the distance, q = its mass over the other's
  // Next to a hole nothing circles closer than its last steady orbit, six times G M / c^2 for a hole without spin.
  function contact(a, b) {
    const M = a.mass + b.mass, big = a.hole ? a : b.hole ? b : null, small = big === a ? b : a; let apart, how;
    if (a.hole && b.hole) { apart = 6 * GMSUN * M / C ** 2; how = 'last orbit'; }
    else if (big && small.n === 1) { apart = 6 * GMSUN * M / C ** 2; how = 'last orbit'; }
    else if (a.n === 1 && b.n === 1) { apart = a.radius + b.radius; how = 'surfaces touch'; }
    else if (big && big.mass / small.mass > 1000) { const tear = small.radius * Math.cbrt(big.mass / small.mass), last = 6 * GMSUN * M / C ** 2; apart = Math.max(tear, last); how = tear > last ? 'torn apart' : 'last orbit'; }
    else { apart = Math.max(...[[a, b], [b, a]].filter(([s]) => !s.hole).map(([s, o]) => s.radius / roche(s.mass / o.mass))); how = 'one spills over'; }
    const turn = 2 * PI * Math.sqrt(apart ** 3 / (GMSUN * M));
    return { apart, how, turn, wave: 2 / turn, speed: Math.sqrt(2 * GMSUN * M / (a.radius + b.radius)) };       // speed: at first touch, dropped from rest
  }

  // The heaviest hole, without spin, that can still tear a star open outside its horizon, in Suns: above it the star is swallowed whole
  // (Mummery 2024: Einstein's tide at the last orbit from which one can still escape)
  const swallowsWhole = star => Math.sqrt(5 / 64 * star.radius ** 3 * C ** 6 / (G ** 3 * star.mass * MSUN)) / MSUN;
  // which waves each detector can hear, in hertz. LIGO: from where the shaking of the ground lets it (the same 20 as LOW_HZ in waves.js, and where people begin to hear) to the upper end of the search for GW170817. LISA: as planned
  const EARS = { ligo: { name: 'LIGO', from: 20, to: 2048, src: 'gw170817' }, lisa: { name: 'LISA', from: 1e-4, to: 1, src: 'lisa' } };

  // ---------- the fifteen pairs ----------
  // seen: 'seen', the event itself was observed, by its light or by its waves, and that is widely accepted. 'hinted', something observed is best explained by it.
  // 'computed', nobody has seen one for sure. Rates per volume are per cubic gigaparsec and year, a cube with 3.3 billion light years a side.
  const KINDS = [['star', 'Star'], ['white', 'White dwarf'], ['neutron', 'Neutron star'], ['hole', 'Black hole'], ['giant', 'Giant black hole']];
  const PAIRS = {
    'star+star': { a: 'sun', b: 'sun', seen: 'seen', story: 'Usually they become one star, which puffs up, glows red and fades over months.', light: 'from 30,000 times the Sun for small stars to 300 million times for big ones, for a month to more than a year', waves: 'none that a planned detector could hear', often: 'about once in two years in our galaxy, but one as bright as V1309 Scorpii only about once in ten', example: 'V1309 Scorpii, 2008: years of old pictures show its two stars circling faster and faster until they merged', src: ['v1309', 'novae', 'kochanek', 'abao'] },
    'star+white': { a: 'sun', b: 'white', seen: 'hinted', story: 'The star is shredded, and within days most of it is blown away; a cool giant is left.', light: '26,000 times the Sun or more, for about a month', waves: 'not from a star like the Sun; LISA should hear at least a few small stars circling their white dwarfs', often: 'about once in ten years in our galaxy, by one estimate', example: 'CK Vulpeculae, the “new star” of 1670, may have been a white dwarf sinking into a giant star', src: ['metzger', 'ckvul', 'scaringi'] },
    'star+neutron': { a: 'sun', b: 'neutron', seen: 'hinted', story: 'A direct hit shreds the star, and most of its gas stays wrapped round the neutron star.', light: 'not known; the best case was found by its radio waves', waves: 'none that a planned detector could hear', often: 'direct hits: about once in ten million years in our galaxy’s star clusters, by one estimate', example: 'VT J1210+4956: something small and heavy, a neutron star or a black hole, sank into its partner star', src: ['wrapped', 'sunk'] },
    'star+hole': { a: 'sun', b: 'hole', seen: 'hinted', story: 'The star is torn apart, at once if it comes very close, or else bit by bit, a little more each time it comes back. Much of the torn-off gas, often half of it or more, stays with the hole and can feed it for days; much of that may be blown away again.', light: 'mostly X-rays, for days', waves: 'none that a planned detector could hear', often: '10 to 450 per volume: the estimates disagree', example: 'GRB 250702B, the longest gamma-ray burst known, may have been one. Of the four leading ideas about it, three are a star and a black hole', src: ['kremer', 'kiroglu', 'micro', 'ideas'] },
    'star+giant': { a: 'sun', b: 'giant', seen: 'seen', story: 'The star is pulled out into a long stream. If nothing of it holds together, about half comes back and lights up the middle of its galaxy; if its middle survives, less does.', light: 'about 20 billion times the Sun, for weeks to months', waves: 'too weak, unless it happens very near', often: 'about once in 30,000 years in a galaxy; some 300 have been found', example: 'AT2019qiz, 210 million light years away: a star much like the Sun and a hole of about a million Suns', src: ['yao', 'flares', 'qiz', 'guillochon'] },
    'white+white': { a: 'heavyWhite', b: 'white', seen: 'hinted', story: 'The lighter one is torn into a disk round the heavier, which then burns, collapses or explodes.', light: 'usually like a giant star, for thousands of years; if it explodes, 3 billion times the Sun for weeks', waves: 'yes: LISA, planned for the 2030s, will hear thousands of such pairs long before they touch', often: 'about three in a century in our galaxy', example: 'the new star that people in China and Japan saw in 1181 was probably one. It left the nebula Pa 30, with a strange hot star in it', src: ['dan', 'maoz', 'burdge', 'guest', 'pa30', 'lisa'] },
    'white+neutron': { a: 'white', b: 'neutron', seen: 'hinted', story: 'The white dwarf is torn into a disk within a few turns, and much of it is blown away.', light: 'faint, for some days', waves: 'yes: LISA could hear it coming', often: 'once in 2,000 to a million years in our galaxy: the estimates disagree', example: 'the gamma-ray burst GRB 211211A may have been one', src: ['bobrick', 'kang', 'chrimes', 'peculiar'] },
    'white+hole': { a: 'white', b: 'hole', seen: 'computed', story: 'The white dwarf is torn into a disk that feeds the hole for about a minute.', light: 'perhaps a gamma-ray burst', waves: 'yes: LISA could hear it coming', often: 'at most about once in 300,000 years in our galaxy, by one estimate', example: 'none known', src: ['fryer', 'chrimes'] },
    'white+giant': { a: 'white', b: 'giant', seen: 'computed', story: 'A hole of more than about 200,000 Suns swallows it whole, in the dark, unless the hole spins fast. A lighter one tears it apart, and may squeeze it until it explodes.', light: 'none from a giant hole; from a lighter one X-rays, and once in about six times a short flash like a small supernova', waves: 'yes: LISA could hear it', often: 'very uncertain', example: 'none for certain', src: ['maguire'] },
    'neutron+neutron': { a: 'neutron', b: 'neutron', seen: 'seen', story: 'They smash into one body and throw out a glowing cloud of freshly made heavy elements, very likely with gold among them.', light: 'a kilonova: about 200 million times the Sun on the first day, fading within weeks', waves: 'yes: LIGO hears the last seconds to minutes', often: '3.9 to 108 per volume', example: 'GW170817, on 17 August 2017', src: ['gw170817', 'rates'] },
    'neutron+hole': { a: 'neutron', b: 'lightHole', seen: 'seen', story: 'Usually the hole swallows the star whole, in the dark. A light, fast-spinning hole tears it apart first.', light: 'usually none; nobody has seen any yet', waves: 'yes: LIGO has heard a few', often: '5.0 to 32 per volume', example: 'GW200105 and GW200115, ten days apart in January 2020, heard but not seen', src: ['nsbh', 'gw230529', 'foucart', 'rates'] },
    'neutron+giant': { a: 'neutron', b: 'giant', seen: 'computed', story: 'It spirals in quietly over many thousand turns and disappears.', light: 'none', waves: 'yes: LISA could hear it', often: 'not known', example: 'none', src: ['emri', 'lisa'] },
    'hole+hole': { a: 'hole', b: 'hole', seen: 'seen', story: 'They shake space itself and become one bigger hole.', light: 'none', waves: 'yes: LIGO has heard hundreds', often: '16 to 32 per volume', example: 'GW150914, the first gravitational wave ever measured', src: ['gw150914', 'rates'] },
    'hole+giant': { a: 'hole', b: 'giant', seen: 'computed', story: 'The small hole circles the giant for years, feeling out the space around it, and then vanishes.', light: 'none, unless there is gas', waves: 'yes: LISA is built to hear this', often: 'LISA should catch between a few and a few thousand a year: the estimates disagree', example: 'none', src: ['emri', 'lisa'] },
    'giant+giant': { a: 'giant', b: 'giant', seen: 'hinted', story: 'When two galaxies have merged, the giant holes from their middles meet. No other crash sets free so much energy.', light: 'none for certain', waves: 'yes: LISA for the lighter ones; for the heaviest, tiny shifts in the ticking of pulsars', often: 'LISA should catch between a few and about a hundred a year', example: 'the slow hum that pulsar watchers announced in 2023 fits a sky full of such pairs', src: ['nanograv', 'lisa'] },
  };

  // ---------- aiming ----------
  // Two points of total mass M, seen from the first: the second at `apart`, having fallen from rest far away, on the path that would
  // bring the two to `closest`. Everything moves in the plane z = 0.
  const aim = (M, apart, closest) => { const v = Math.sqrt(2 * M / apart), t = Math.min(v, Math.sqrt(2 * M * closest) / apart); return { x: apart, y: 0, vx: -Math.sqrt(v * v - t * t), vy: t }; };
  const circle = (M, apart, rs = 0) => ({ x: apart, y: 0, vx: 0, vy: Math.sqrt(M * apart) / (apart - rs) });      // rs: the hole's reach, for its steeper pull (Gas.point)
  const fall = (M, apart, closest) => { const c = Math.max(closest, 1e-9 * apart), D = Math.sqrt(Math.max(0, apart / c - 1)); return Math.sqrt(2 * c ** 3 / M) * (D + D ** 3 / 3); };      // how long it takes from `apart` to the closest approach
  // that path: its energy and spin, how close it comes, how far it swings out again, how long one turn takes
  function path(M, { x, y, vx, vy }) {
    const r = Math.hypot(x, y), E = 0.5 * (vx * vx + vy * vy) - M / r, L = x * vy - y * vx, p = L * L / M, e = Math.sqrt(Math.max(0, 1 + 2 * E * p / M)), closing = x * vx + y * vy <= 0;
    return { E, L, e, closing, closest: E < 0 || closing ? p / (1 + e) : r, far: E < 0 ? p / (1 - e) : Infinity, turn: E < 0 ? 2 * PI * M / (-2 * E) ** 1.5 : Infinity };
  }
  // points along it, up to where the two touch, or have passed each other, or `long` has gone by. Of the list, `meets` says when they meet: when
  // they are `touch` apart (hit: true), or closest to each other; t: Infinity if neither comes before the end of the list
  function track(M, from, { touch = 0, long = 80, most = 700 } = {}) {
    let { x, y, vx, vy } = from, t = 0, r = Math.hypot(x, y), q = x * vx + y * vy, low = 0; const out = [[x, y, 0]], pull = (x, y) => { const q = x * x + y * y, k = -M / (q * Math.sqrt(q)); return [k * x, k * y]; }; out.meets = { t: Infinity, hit: false };
    while (out.length < most && t < long) {
      const h = 0.03 * Math.sqrt(r * r * r / M) + 1e-6, a = pull(x, y), X = x + h * vx + h * h / 2 * a[0], Y = y + h * vy + h * h / 2 * a[1], b = pull(X, Y), r0 = r, q0 = q; vx += h / 2 * (a[0] + b[0]); vy += h / 2 * (a[1] + b[1]); x = X; y = Y; t += h; r = Math.hypot(x, y); q = x * vx + y * vy; out.push([x, y, t]);
      if (r < touch) { if (!low) out.meets = { t: t - h * (touch - r) / Math.max(r0 - r, touch - r), hit: true }; break; }
      if (low ? r > 1.6 * low : q0 < 0 && q >= 0) { if (low) break; low = r; out.meets = { t: t - h * q / (q - q0), hit: false }; }      // q: below zero while they come nearer to each other
    }
    return out;
  }

  // ---------- how much of a neutron star stays outside a black hole that takes it (Foucart et al. 2018, eq. 4) ----------
  // Q: the hole's mass over the star's. spin: the hole's, 0 to 1. squeeze: G M/(R c^2) of the star. Out: a share of its matter.
  const FOUCART = { a: 0.406, b: 0.139, c: 0.255, d: 1.761, Q: [1, 7], spin: [-0.5, 0.9], squeeze: [0.13, 0.182] };
  const leftOutside = (Q, spin, squeeze) => { const eta = Q / (1 + Q) ** 2; return Math.max(0, FOUCART.a * (1 - 2 * squeeze) / Math.cbrt(eta) - FOUCART.b * Kerr.rIsco(Math.abs(spin), spin < 0 ? -1 : 1) * squeeze / eta + FOUCART.c) ** FOUCART.d; };
  const matter = (M, squeeze) => M * (1 + 0.6 * squeeze / (1 - 0.5 * squeeze));      // a neutron star's matter weighs more before it is packed (Lattimer & Prakash 2001, as used there)

  // ---------- how each pair is set up ----------
  // near    how close the two would come if they were points: 1 is where they just touch; for a black hole, where the star is just torn apart
  // from    or: where the second body starts and how it moves, seen from the first (see aim), instead of near
  // circle  true: they start on a circle and lose orbit until they merge. spin: of a black hole that takes a neutron star, 0 to 0.9
  // Two neutron stars, or a neutron star and a hole, lose their orbit to gravitational waves, as fast as Einstein says. Nothing here
  // makes white dwarfs or stars do so: that takes millions of years. Theirs is made so strong that their first circle would be used up in
  // HASTE turns: `hurried` gives the squeeze (see braking) that does it, for a second body of mass m, a total mass M and a circle of that radius.
  const LIVE = ['star+star', 'star+white', 'star+neutron', 'star+hole', 'star+giant', 'white+white', 'white+neutron', 'white+hole', 'neutron+neutron', 'neutron+hole'];      // the others are told, not run: nothing of them would be gas, or nothing would be seen
  const HASTE = 1.5, hurried = (m, M, start) => (5 / 256 * start ** 4 / (m * M * HASTE * 2 * PI * Math.sqrt(start ** 3 / M))) ** 0.4;
  // Past a giant hole a star is so fast that the usual step cuts the corner: its energy then drifts by about as much as what holds the star
  // together. Steps this many times as long near the hole keep that to a few hundredths, for a fifth to twice as many steps in all. What is left and what
  // comes back was the same before, because the drift was in the star's way round the hole, and small beside the spread of its pieces
  const FINE = 0.015;
  function set(key, { a = BODIES[PAIRS[key].a], b = BODIES[PAIRS[key].b], near = 0, from = null, circle: round = false, spin = 0, apart = 0, long = 0 } = {}) {
    const m = b.mass / a.mass, r = b.radius / a.radius, M = 1 + m, tear = Math.cbrt(m), out = { key, a, b, point: !!b.hole || b.n !== undefined && r < 0.2, wave: false, frame: 0.12 };
    // a neutron star and a black hole: the steeper pull, with the last steady orbit (3 rs) where Einstein puts it for that spin. Gas that comes
    // from afar and gets closer than 2 rs never comes back out, so there it is swallowed
    if (b.hole && a.n === 1) {
      const squeeze = units(a).squeeze, rs = Kerr.rIsco(spin) * m * squeeze / 3, start = apart || 4.5; return { ...out, spin, rs, eat: 2 * rs, soft: 0, from: from || circle(M, start, rs), drag: { squeeze, until: 0.5 * start }, frame: 0.2, long: long || 110, wave: true };
    }
    if (out.point) out.big = 2.5;
    if (b.hole && m > 1000) { const c = near * tear, d = apart || 5 * tear; return { ...out, soft: 0.1, fine: FINE, from: from || aim(M, d, c), follow: true, tear, frame: 0.1, long: long || fall(M, d, c) + 20 }; }
    out.soft = b.hole ? 0.3 : out.point ? 0.15 : 0; const reach = b.hole ? tear : 1 + r; out.tear = b.hole ? tear : 0; out.reach = reach;
    if (round) { const neutron = a.n === 1, e = eggs(a, b), start = apart || (neutron ? 3.3 : 1.12 * e); return { ...out, from: from || circle(M, start), drag: { squeeze: neutron ? units(a).squeeze : hurried(m, M, start), until: neutron ? 2.4 : (out.point ? 0.8 : 0.5) * e }, frame: 0.2, long: long || (neutron ? 110 : 40 + 2.8 * HASTE * Math.sqrt(start ** 3 / M) * PI), wave: true }; }
    const d = apart || Math.max(4, (b.hole ? 3.5 : 2.5) * reach), c = near * reach; return { ...out, from: from || aim(M, d, c), long: long || fall(M, d, c) + (b.hole ? 22 : 32) };
  }
  // The ways to meet that the page offers: a name, and what set() needs. Two neutron stars, or one and a hole, are only ever brought
  // together by the waves they send out. A giant hole is met by falling past it. near 0.4 at a giant hole is 1/2.5: enough to undo a Sun
  const OFF = ['Off-centre', { near: 0.4 }], HEAD = ['Head-on', { near: 0 }], GRAZE = ['A graze', { near: 0.8 }], SPIRAL = ['Spiral in', { circle: true }];
  const WAYS = {
    'star+star': [OFF, HEAD, GRAZE, SPIRAL], 'star+white': [OFF, HEAD, GRAZE], 'star+neutron': [OFF, HEAD, GRAZE], 'star+hole': [['Close', { near: 0.4 }], HEAD, ['At the edge', { near: 1.1 }]],
    'star+giant': [['Deep', { near: 0.4 }], ['Halfway', { near: 2 / 3 }], ['At the edge', { near: 1 }]], 'white+white': [SPIRAL, OFF, HEAD], 'white+neutron': [SPIRAL, OFF, HEAD], 'white+hole': [SPIRAL, ['Close', { near: 0.6 }], HEAD],
    'neutron+neutron': [SPIRAL], 'neutron+hole': [['Spiral in', { spin: 0.75 }]],
  };
  // and which stars, where there is a choice. The first is what the pair starts with
  const STARS = { 'star+star': [['Two Suns', 'sun', 'sun'], ['A Sun and a small red star', 'sun', 'red'], ['Two small red stars', 'red', 'red']], 'white+white': [['A heavy one and a lighter one', 'heavyWhite', 'white'], ['Two alike', 'white', 'white']] };

  // the distance at which the first of the two spills over, in radii of a (Eggleton 1983)
  const eggs = (a, b) => Math.max(1 / roche(a.mass / b.mass), b.hole || b.radius / a.radius < 0.2 ? 0 : b.radius / a.radius / roche(b.mass / a.mass));

  // ---------- the crash ----------
  // plan: { a, b            the two bodies (from BODIES, or alike); a is made of gas, b may be a hole or be treated as a point
  //         point           b is a point: a hole, or a star too small to resolve next to a
  //         from            where b starts, seen from a, and how it moves: { x, y, vx, vy } in the units of a
  //         soft, eat, rs   of the point (Gas.point)
  //         drag            { squeeze, until }: the two lose orbit to gravitational waves as fast as bodies that relativistic would, down to a distance
  //         frame, long     how often a frame is kept, and how long the run goes on
  //         big             the largest a parcel may grow }
  // models: the settled stars, one for each body made of gas (Gas.settle or Gas.settling)
  // How many steps a crash takes, for each unit of its time, with a thousand parcels: measured once for all the pairs and ways of this
  // file. From it the page works out how many parcels the visitor's device can follow. With two bodies of gas the number of steps grows about like
  // N^0.35, with one much more slowly
  const STEPS = { 'star+star': 40, 'star+white': 48, 'star+neutron': 70, 'star+hole': 56, 'star+giant': 42, 'white+white': 20, 'white+neutron': 82, 'white+hole': 65, 'neutron+neutron': 18, 'neutron+hole': 14 };
  const steps = (plan, N) => plan.long * STEPS[plan.key] * (plan.a.n === plan.b.n && plan.a.n < 2 && plan.key === 'star+star' ? 0.5 : !plan.point && plan.a.n !== plan.b.n ? 1.6 : 1) * (N / 1000) ** (plan.point ? 0.15 : 0.35);
  const WIDE = 8;                                       // numbers per parcel and frame: place, the size to draw it with, velocity, and how much shocks have heated it (the logarithm)
  function run(plan, models) {
    const { a, b, from } = plan, mb = b.mass / a.mass, rb = b.radius / a.radius, M = 1 + mb, N = models[0].N + (plan.point ? 0 : models[1].N);
    const s = Gas.create(N, { gamma: a.gamma, big: plan.big || 1, ...plan.gas }), put = (k, sign) => [[sign * k * from.x, sign * k * from.y, 0], [sign * k * from.vx, sign * k * from.vy, 0]];
    { const [at, v] = put(mb / M, -1); Gas.add(s, models[0], { at, v, tag: 0 }); }
    { const [at, v] = put(1 / M, 1); if (plan.point) s.points.push(Gas.point({ m: mb, x: at[0], y: at[1], vx: v[0], vy: v[1], soft: plan.soft || 0, eat: plan.eat || 0, rs: plan.rs || 0, fine: plan.fine || 1 })); else Gas.add(s, models[1], { mass: mb, radius: rb, at, v, tag: 1 }); }
    const w = { plan, s, N, M, mb, rb, units: units(a), frames: [], wave: [], done: false, broken: false, long: plan.long, tag: Int8Array.from(s.tag), mass: Float64Array.from(s.m), A0: null, spent: 0 };
    if (plan.drag) s.extra = braking(plan.drag);
    Gas.begin(s); w.A0 = new Float64Array(N); for (let i = 0; i < N; i++) w.A0[s.id[i]] = s.A[i];
    keep(w); let last = null; w.nearest = { t: 0, r: Infinity }; let past = false;
    w.work = ms => {                                    // compute for about this many milliseconds; true while there is more to do
      const t0 = now(); while (!w.done) {
        Gas.step(s); if (plan.wave) { const q = swing(s); if (last) w.wave.push([(s.t + last[2]) / 2, (q[0] - last[0]) / (s.t - last[2]), (q[1] - last[1]) / (s.t - last[2])]); last = [q[0], q[1], s.t]; }
        if (plan.point && !past) { const { a: p, b: q } = middles(s), r = Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]); if (r < w.nearest.r) w.nearest = { t: s.t, r }; else if (r > 1.2 * w.nearest.r) past = true; }
        if (s.t >= w.frames[w.frames.length - 1].t + plan.frame - 1e-9) keep(w);
        if (!(s.dt > 1e-7) || !Number.isFinite(s.x[0] + s.vx[s.n >> 1])) w.broken = w.done = true;      // never let a run that went wrong hang the page
        if (s.t >= w.long && s.k === 0) { if (w.frames[w.frames.length - 1].t < s.t) keep(w); w.done = true; }
        if (now() - t0 >= ms) break;
      } w.spent += now() - t0; return !w.done;
    };
    w.more = time => { w.long = s.t + time; if (!w.broken) w.done = false; };
    return w;
  }
  // ---------- when a crash may end ----------
  // the middle of a star in a kept frame: of its dense part, by which parcels are small. Gas that flies off counts for nothing. A body that is a point is where it is
  function core(w, k, tag) {
    const all = w.cores = w.cores || [], at = all[2 * k + tag]; if (at) return at; const f = w.frames[k], d = f.d, c = [0, 0, 0]; let m = 0; if (tag && w.plan.point) return all[2 * k + tag] = c.map((_, i) => f.p[0][i] - f.o[i]);
    for (let i = 0; i < w.N; i++) if (w.tag[i] === tag && d[WIDE * i + 3] > 0) { const q = w.mass[i] / d[WIDE * i + 3] ** 6; m += q; for (let j = 0; j < 3; j++) c[j] += q * d[WIDE * i + j]; } return all[2 * k + tag] = c.map(v => v / (m || 1));
  }
  const apart = (w, k) => { const a = core(w, k, 0), b = core(w, k, 1); return Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]); };
  // when the two have become one for good: from then on their middles stay closer than half as far apart as when they touch. Infinity: they are not one yet
  function joined(w) { const F = w.frames; let k = F.length; while (k && apart(w, k - 1) < w.plan.reach / 2) k--; return k < F.length ? F[k].t : Infinity; }
  // How much longer a crash has to go on after its planned end; 0 if it may end. Two bodies that met and parted may be falling together again
  // just then, and the count would take two stars that touch for one, or a star that is being torn apart for one that survives. So it ends only
  // when the two have been one, or out of each other's reach, for QUIET units of time, and will not touch in the next QUIET units at the speed
  // at which they close in. Two that have met a second time part less and less far, so they are given twice as long to come back. After MOST
  // units more it ends in any case
  const QUIET = 5, MOST = 30;
  function unfinished(w) {
    const { plan, frames: F } = w, n = F.length - 1, t = F[n].t, room = plan.long + MOST - t; if (w.broken || plan.drag || plan.follow || !(room > 0.01)) return 0;
    const one = joined(w); if (one < Infinity) return Math.min(room, Math.max(0, one + QUIET - t));
    let turns = 0; for (let j = 0; j <= n; j++) if (apart(w, j) < plan.reach !== turns % 2 > 0) turns++; const wait = turns > 2 ? 2 * QUIET : QUIET;      // turns 1: they touch, 2: they are apart again, 3: they have met again
    let k = n; while (k && F[k].t > t - wait && apart(w, k) > plan.reach) k--; const now = apart(w, n), j = Math.max(0, n - 4), closing = (apart(w, j) - now) / (t - F[j].t || 1), near = now - plan.reach < Math.max(0, closing) * QUIET;
    return Math.min(room, near ? 4 : Math.min(4, Math.max(0, F[k].t + wait - t)));
  }
  // Gas that is so thin that its parcels have reached their largest size (plan.big) would look like separate drops. For the picture such a
  // parcel reaches as far as its eighth neighbour, up to four times the largest size. Writes the sizes into `size`
  function airy(s, size) {
    const n = s.n, { x, y, z, h } = s, top = 0.999 * s.big, near = new Float64Array(8); let any = false; for (let i = 0; i < n; i++) { size[i] = h[i]; if (h[i] >= top) any = true; } if (!any) return size;
    const o = Array.from({ length: n }, (_, i) => i).sort((a, b) => x[a] - x[b]);             // in order from left to right: then only those that are near enough in this direction have to be looked at
    for (let p = 0; p < n; p++) {
      const i = o[p]; if (h[i] < top) continue; near.fill(16 * s.big * s.big); let l = p - 1, r = p + 1;
      for (;;) { const a = l >= 0 ? x[i] - x[o[l]] : Infinity, b = r < n ? x[o[r]] - x[i] : Infinity, d = Math.min(a, b); if (!(d * d < near[7])) break; const j = a < b ? o[l--] : o[r++], q = (x[i] - x[j]) ** 2 + (y[i] - y[j]) ** 2 + (z[i] - z[j]) ** 2; if (q < near[7]) { let k = 7; while (k > 0 && near[k - 1] > q) { near[k] = near[k - 1]; k--; } near[k] = q; } }
      size[i] = Math.max(h[i], Math.sqrt(near[7]));
    } return size;
  }
  const now = typeof performance === 'object' ? () => performance.now() : () => Date.now();
  function keep(w) {
    const { s, N } = w, d = new Float32Array(WIDE * N), size = airy(s, w.size || (w.size = new Float64Array(N))), p = s.points.map(p => [p.x, p.y, p.z, p.vx, p.vy, p.vz, p.m]), o = [0, 0, 0]; let m = 0;
    if (w.plan.follow) { for (let i = 0; i < s.n; i++) { const q = s.m[i]; m += q; o[0] += q * s.x[i]; o[1] += q * s.y[i]; o[2] += q * s.z[i]; } for (let k = 0; k < 3; k++) o[k] /= m || 1; }       // with a giant hole far away, places are kept relative to the star's middle
    for (let i = 0; i < s.n; i++) { const j = WIDE * s.id[i]; d[j] = s.x[i] - o[0]; d[j + 1] = s.y[i] - o[1]; d[j + 2] = s.z[i] - o[2]; d[j + 3] = size[i]; d[j + 4] = s.vx[i]; d[j + 5] = s.vy[i]; d[j + 6] = s.vz[i]; d[j + 7] = Math.log(s.A[i] / w.A0[s.id[i]]); }
    w.frames.push({ t: s.t, d, p, o });                 // a parcel that a hole has swallowed keeps size 0
  }
  // the state at any time between two frames. out: Float32Array of 5 numbers per parcel: place, size, heating
  function look(w, t, out) {
    const F = w.frames; let lo = 0, hi = F.length - 1; t = Math.max(F[0].t, Math.min(F[hi].t, t)); while (hi - lo > 1) { const m = (lo + hi) >> 1; if (F[m].t <= t) lo = m; else hi = m; }
    const A = F[lo], B = F[hi], D = B.t - A.t, u = D > 0 ? (t - A.t) / D : 0, u2 = u * u, u3 = u2 * u, h0 = 2 * u3 - 3 * u2 + 1, h1 = 3 * u2 - 2 * u3, g0 = (u3 - 2 * u2 + u) * D, g1 = (u3 - u2) * D, a = A.d, b = B.d, ox = B.o[0] - A.o[0], oy = B.o[1] - A.o[1], oz = B.o[2] - A.o[2];
    const vx = D > 0 ? ox / D : 0, vy = D > 0 ? oy / D : 0, vz = D > 0 ? oz / D : 0;             // the frame's own motion, when it follows the star
    for (let i = 0, j = 0, k = 0; i < w.N; i++, j += WIDE, k += 5) {
      if (!(b[j + 3] > 0)) { out[k] = a[j] + (a[j + 4] - vx) * u * D; out[k + 1] = a[j + 1] + (a[j + 5] - vy) * u * D; out[k + 2] = a[j + 2] + (a[j + 6] - vz) * u * D; out[k + 3] = a[j + 3] * (1 - u); out[k + 4] = a[j + 7]; continue; }      // being swallowed: it shrinks away
      const dx = b[j] - a[j], dy = b[j + 1] - a[j + 1], dz = b[j + 2] - a[j + 2]; let p = g0, q = g1; const c = 2 * Math.sqrt(dx * dx + dy * dy + dz * dz), va = D * Math.hypot(a[j + 4] - vx, a[j + 5] - vy, a[j + 6] - vz), vb = D * Math.hypot(b[j + 4] - vx, b[j + 5] - vy, b[j + 6] - vz); if (va > c) p *= c / va; if (vb > c) q *= c / vb;       // a curve through both places with the right speeds; tamed where a parcel turned several times in between
      out[k] = h0 * a[j] + h1 * b[j] + p * (a[j + 4] - vx) + q * (b[j + 4] - vx); out[k + 1] = h0 * a[j + 1] + h1 * b[j + 1] + p * (a[j + 5] - vy) + q * (b[j + 5] - vy); out[k + 2] = h0 * a[j + 2] + h1 * b[j + 2] + p * (a[j + 6] - vz) + q * (b[j + 6] - vz);
      out[k + 3] = a[j + 3] + u * (b[j + 3] - a[j + 3]); out[k + 4] = a[j + 7] + u * (b[j + 7] - a[j + 7]);
    }
    const mix = (x, y, k, v0, v1) => h0 * x[k] + h1 * y[k] + g0 * v0 + g1 * v1;
    return { t, points: A.p.map((x, i) => { const y = B.p[i]; return { x: mix(x, y, 0, x[3], y[3]) - A.o[0] - u * ox, y: mix(x, y, 1, x[4], y[4]) - A.o[1] - u * oy, z: mix(x, y, 2, x[5], y[5]) - A.o[2] - u * oz, m: x[6] + u * (y[6] - x[6]) }; }) };
  }
  // The colour a parcel is drawn in, as the temperature of a glowing body. This is a rule for drawing, not a computed temperature: a star
  // starts at that of its surface, and a parcel then follows its heat: hotter when squeezed or shocked, cooler when it spreads out. The
  // fourth root, because the light of a surface goes with the fourth power of its temperature. grown: the logarithm of its size over its first size
  const shown = (kelvin, gamma, heated, grown) => kelvin * Math.exp((heated - 3 * (gamma - 1) * grown) / 4);
  // the middles of the two bodies, by which star each parcel came from
  function middles(s) {
    const a = [0, 0, 0, 0, 0, 0], b = [0, 0, 0, 0, 0, 0]; let ma = 0, mb = 0; const { x, y, z, vx, vy, vz, m, tag } = s;
    for (let i = 0; i < s.n; i++) { const w = m[i]; if (tag[i]) { mb += w; b[0] += w * x[i]; b[1] += w * y[i]; b[2] += w * z[i]; b[3] += w * vx[i]; b[4] += w * vy[i]; b[5] += w * vz[i]; } else { ma += w; a[0] += w * x[i]; a[1] += w * y[i]; a[2] += w * z[i]; a[3] += w * vx[i]; a[4] += w * vy[i]; a[5] += w * vz[i]; } }
    for (let k = 0; k < 6; k++) { a[k] /= ma || 1; b[k] /= mb || 1; } const p = s.points[0]; if (p) { mb = p.m; b.splice(0, 6, p.x, p.y, p.z, p.vx, p.vy, p.vz); } return { a, b, ma, mb };
  }
  // The loss of orbit to gravitational waves, as one push on each body as a whole (Zhuge, Centrella & McMillan 1994): the two pushes
  // cancel, and take from the orbit exactly what Einstein's formula for two points says. It ends where the stars touch.
  function braking({ squeeze, until, fade = 0.1 }) {
    let off = false, whole = 0; return s => {
      if (off) return; const { a, b, ma, mb } = middles(s); if (!whole) whole = ma; const X = a[0] - b[0], Y = a[1] - b[1], Z = a[2] - b[2], r = Math.sqrt(X * X + Y * Y + Z * Z); if (r < until || ma < 0.9 * whole) { off = true; return; }
      const M = ma + mb, k = 32 / 5 * ma * mb * M * squeeze ** 2.5 / r ** 4 * Math.min(1, (r - until) / fade), kx = k * (a[3] - b[3]), ky = k * (a[4] - b[4]), kz = k * (a[5] - b[5]), A = mb / M, B = ma / M;
      for (let i = 0; i < s.n; i++) if (s.tag[i]) { s.ax[i] += B * kx; s.ay[i] += B * ky; s.az[i] += B * kz; } else { s.ax[i] -= A * kx; s.ay[i] -= A * ky; s.az[i] -= A * kz; } const p = s.points[0]; if (p) { p.ax += B * kx; p.ay += B * ky; p.az += B * kz; }
    };
  }
  // what makes the waves: how fast the lopsidedness of the whole mass changes, seen along the axis of the orbit. Its next change with time is the wave
  function swing(s) { let a = 0, b = 0; const { x, y, vx, vy, m } = s; for (let i = 0; i < s.n; i++) { a += m[i] * (x[i] * vx[i] - y[i] * vy[i]); b += m[i] * (x[i] * vy[i] + y[i] * vx[i]); } for (const p of s.points) { a += p.m * (p.x * p.vx - p.y * p.vy); b += p.m * (p.x * p.vy + p.y * p.vx); } if (s.lost) { a += s.lost[0]; b += s.lost[1]; } return [2 * a, 2 * b]; }

  // ---------- the count ----------
  // A star is the gas that its own pull holds together, found by going round until nothing changes, starting from its densest spot
  // (as in PAPERS.guillochon). Near a hole it counts as a star only if it is packed tightly enough to stand the hole's pull.
  const LEAST = 20, FATE = { first: 0, second: 1, held: 2, gone: 3, eaten: 4, around: 5 };      // around: loosely held by both stars together
  function clump(s, tag, others) {
    const { x, y, z, vx, vy, vz, m, h, rho, A } = s, n = s.n, g = s.gamma - 1, p = s.points[0], safe = i => !p || rho[i] > 3 / (2 * PI) * p.m / Math.max((x[i] - p.x) ** 2 + (y[i] - p.y) ** 2 + (z[i] - p.z) ** 2, p.soft ** 2, 1e-12) ** 1.5;      // gas packed round a hole is dense too, but the hole would pull it apart
    let c = -1; for (let i = 0; i < n; i++) if ((tag < 0 || s.tag[i] === tag) && (c < 0 || rho[i] > rho[c]) && safe(i) && !(others && others(i))) c = i; if (c < 0) return null;
    const P = [x[c], y[c], z[c]], V = [0, 0, 0]; let w = 0; for (let i = 0; i < n; i++) if (Math.hypot(x[i] - P[0], y[i] - P[1], z[i] - P[2]) < 1.5 * h[c]) { V[0] += m[i] * vx[i]; V[1] += m[i] * vy[i]; V[2] += m[i] * vz[i]; w += m[i]; } for (let k = 0; k < 3; k++) V[k] /= w;
    const r = new Float64Array(n), o = []; for (let i = 0; i < n; i++) { r[i] = Math.max(0.02, Math.hypot(x[i] - P[0], y[i] - P[1], z[i] - P[2])); if (!others || !others(i)) o.push(i); } o.sort((i, j) => r[i] - r[j]);
    let inn = new Uint8Array(n), mass = 0; for (const i of o) inn[i] = 1;
    for (let go = 0; go < 60; go++) {
      let below = 0, above = 0, now = 0; const next = new Uint8Array(n), Q = [0, 0, 0]; for (const i of o) if (inn[i]) above += m[i] / r[i];
      for (const i of o) { if (inn[i]) { above -= m[i] / r[i]; below += m[i]; } if (0.5 * ((vx[i] - V[0]) ** 2 + (vy[i] - V[1]) ** 2 + (vz[i] - V[2]) ** 2) + A[i] * rho[i] ** g / g - (inn[i] ? below - m[i] : below) / r[i] - above < 0) { next[i] = 1; now += m[i]; Q[0] += m[i] * vx[i]; Q[1] += m[i] * vy[i]; Q[2] += m[i] * vz[i]; } }
      inn = next; if (now) for (let k = 0; k < 3; k++) V[k] = Q[k] / now; const same = Math.abs(now - mass) < 1e-9; mass = now; if (same) break;
    }
    let parcels = 0, half = 0, q = 0; for (const i of o) parcels += inn[i]; for (const i of o) if (inn[i]) { q += m[i]; if (q >= mass / 2) { half = r[i]; break; } } return { at: P, v: V, mass, parcels, half, inn, top: rho[c] };
  }
  const thick = (s, p) => { let d = 0; for (let i = 0; i < s.n; i++) { const q = Math.hypot(s.x[i] - p[0], s.y[i] - p[1], s.z[i] - p[2]) / s.h[i]; if (q < 2) d += s.m[i] * Gas.W(q) / (PI * s.h[i] ** 3); } return d; };
  function tally(w) {
    const { s } = w, n = s.n, p = s.points[0]; if (s.k === 0) { Gas.far(s); Gas.density(s); } Gas.potential(s); const fate = new Uint8Array(w.N).fill(FATE.eaten), set = (i, f) => { fate[s.id[i]] = f; }, sum = { first: 0, second: 0, held: 0, gone: 0, eaten: s.swallowedMass, around: 0 }; let count = 0, stars = [], far = null, cloud = false;
    if (p) {
      // A clump of gas counts as a star that is left only if its own gravity wins over the pull of the point well outside its middle (3 M / D^3 is where the two are equal).
      // Clumps nearer to that limit were seen to come apart within a few units of time. And one that is much wider than the star was is no star any more, but a thin cloud
      // Nor does a handful of parcels: fewer than LEAST cannot show whether they hold together
      const c = clump(s, 0), D = c ? Math.hypot(c.at[0] - p.x, c.at[1] - p.y, c.at[2] - p.z) : 0, own = c && c.mass > 0.01 && c.parcels >= LEAST && c.mass / 2 / c.half ** 3 > 6 * p.m / D ** 3; if (own) { cloud = c.half > 1.5; stars.push(c); const v = [c.v[0] - p.vx, c.v[1] - p.vy, c.v[2] - p.vz], x = [c.at[0] - p.x, c.at[1] - p.y, c.at[2] - p.z]; far = orbit(p.m + c.mass, x, v); }
      for (let i = 0; i < n; i++) { const e = 0.5 * ((s.vx[i] - p.vx) ** 2 + (s.vy[i] - p.vy) ** 2 + (s.vz[i] - p.vz) ** 2) - p.m / Math.max(Math.sqrt((s.x[i] - p.x) ** 2 + (s.y[i] - p.y) ** 2 + (s.z[i] - p.z) ** 2 + p.soft ** 2) - p.rs, 0.1 * p.rs || 1e-9) + s.phi[i], k = own && c.inn[i] ? 'first' : e < 0 ? 'held' : 'gone'; sum[k] += s.m[i]; set(i, FATE[k]); if (k === 'gone') count++; }
    } else {
      const free = i => 0.5 * (s.vx[i] ** 2 + s.vy[i] ** 2 + s.vz[i] ** 2) + s.phi[i] > 0, c = clump(s, 0), from = (i, q) => Math.hypot(s.x[i] - q.at[0], s.y[i] - q.at[1], s.z[i] - q.at[2]);
      // two stars or one: is there a gap between their densest spots?
      const split = d => c && d && Math.hypot(...c.at.map((v, k) => v - d.at[k])) > 0.2 && Math.min(...[0.3, 0.4, 0.5, 0.6, 0.7].map(u => thick(s, c.at.map((v, k) => v + u * (d.at[k] - v))))) < 0.35 * Math.min(c.top, d.top);
      // gas of the second star that has landed on the first can be squeezed harder there than what is left of the second star itself: then that is looked for farther out
      let d = clump(s, 1), two = split(d); if (c && !two) { const e = clump(s, 1, i => from(i, c) < 0.6 * (1 + w.rb)); if (e && e.mass > 0.05 * w.mb && split(e)) { d = e; two = true; } }
      if (two) { const nearer = i => from(i, c) - from(i, d) / w.rb, A = clump(s, 0, i => nearer(i) > 0), B = clump(s, 1, i => nearer(i) <= 0); stars = [A, B]; far = orbit(A.mass + B.mass, A.at.map((v, k) => v - B.at[k]), A.v.map((v, k) => v - B.v[k]));
        for (let i = 0; i < n; i++) { const k = A.inn[i] ? 'first' : B.inn[i] ? 'second' : free(i) ? 'gone' : 'around'; sum[k] += s.m[i]; set(i, FATE[k]); if (k === 'gone') count++; } }
      else { for (let i = 0; i < n; i++) { const k = free(i) ? 'gone' : 'first'; sum[k] += s.m[i]; set(i, FATE[k]); if (k === 'gone') count++; } const one = clump(s, -1); if (one) stars = [one]; }
    }
    return { ...sum, count, fate, stars: stars.map(c => ({ mass: c.mass, half: c.half, v: Math.hypot(...c.v), at: c.at })), two: stars.length === 2, cloud, orbit: far, t: s.t };
  }
  // the orbit of two bodies from their distance and relative velocity: bound or not, how long one turn takes, and how long from now until
  // they are next at their closest
  function orbit(M, x, v) {
    const r = Math.hypot(...x), E = 0.5 * (v[0] ** 2 + v[1] ** 2 + v[2] ** 2) - M / r; if (E >= 0) return { bound: false, E, turn: Infinity, next: Infinity, leaves: Math.sqrt(2 * E) };
    const turn = 2 * PI * M / (-2 * E) ** 1.5, a = -M / (2 * E), es = (x[0] * v[0] + x[1] * v[1] + x[2] * v[2]) / Math.sqrt(M * a), past = (Math.atan2(es, 1 - r / a) - es) / (2 * PI) * turn;      // Kepler's equation. past: the time since they were at their closest, below nothing while they fall towards it
    return { bound: true, E, turn, next: past > 0 ? turn - past : -past, leaves: 0 };
  }

  // ---------- after a giant black hole ----------
  // Once the star is past, its pieces hardly feel each other, and each follows its own orbit round the hole. glide() moves a body along
  // such an orbit for any length of time in one go (universal variables, solved by the method of Laguerre and Conway).
  function glide(mu, x, v, dt, out, k = 0) {
    const r0 = Math.sqrt(x[0] ** 2 + x[1] ** 2 + x[2] ** 2), v2 = v[0] ** 2 + v[1] ** 2 + v[2] ** 2, rv = x[0] * v[0] + x[1] * v[1] + x[2] * v[2], al = 2 / r0 - v2 / mu, q = Math.sqrt(mu), sg = rv / q; let c2, c3;
    const stumpff = z => { if (z > 0.1) { const s = Math.sqrt(z); c2 = (1 - Math.cos(s)) / z; c3 = (s - Math.sin(s)) / (z * s); } else if (z < -0.1) { const s = Math.sqrt(-z); c2 = (Math.cosh(s) - 1) / -z; c3 = (Math.sinh(s) - s) / (-z * s); } else { c2 = 1 / 2 - z / 24 * (1 - z / 30 * (1 - z / 56 * (1 - z / 90))); c3 = 1 / 6 - z / 120 * (1 - z / 42 * (1 - z / 72 * (1 - z / 110))); } };
    // first guess: as if on a parabola, which these orbits nearly are
    const B = 3 * q * dt, w = Math.cbrt(B + Math.sqrt(B * B + 1)); let X = al > 1e-6 && Math.abs(dt) * q * al ** 1.5 > 1 ? q * dt * al : w - 1 / w; if (!Number.isFinite(X)) X = q * dt / r0;
    for (let go = 0; go < 60; go++) {
      const z = al * X * X; stumpff(z); const F = X * X * X * c3 + sg * X * X * c2 + r0 * X * (1 - z * c3) - q * dt, D = X * X * c2 + sg * X * (1 - z * c3) + r0 * (1 - z * c2), DD = sg * (1 - z * c2) + (1 - al * r0) * X * (1 - z * c3), R = Math.sqrt(Math.abs(16 * D * D - 20 * F * DD)), d = 5 * F / (D + (D < 0 ? -R : R)); X -= d; if (Math.abs(d) < 1e-9 * (Math.abs(X) + 1e-9)) break;
    }
    const z = al * X * X; stumpff(z); const f = 1 - X * X / r0 * c2, g = dt - X * X * X / q * c3; out[k] = f * x[0] + g * v[0]; out[k + 1] = f * x[1] + g * v[1]; out[k + 2] = f * x[2] + g * v[2]; return out;
  }
  // when something on an orbit with energy E is back at its closest point to the hole. x, v: where it is at time t, and how fast
  function backAt(mu, x, v, E, t) {
    if (!(E < 0)) return Infinity; const a = mu / (-2 * E), n = Math.sqrt(mu / a ** 3), turn = 2 * PI / n, ec = 1 - Math.hypot(...x) / a, es = (x[0] * v[0] + x[1] * v[1] + x[2] * v[2]) / Math.sqrt(mu * a); return t + turn - (((Math.atan2(es, ec) - es) / n) % turn + turn) % turn;
  }
  // The pieces of a star that has passed a giant hole: which are on their way out for good, and when each of the others is back.
  // Times are counted from the star's closest approach, in the units of the run.
  function pieces(w, count) {
    const { s } = w, p = s.points[0], T = count || tally(w), list = [], core = T.stars[0] && T.first > 0.01 ? { x: [T.stars[0].at[0] - p.x, T.stars[0].at[1] - p.y, T.stars[0].at[2] - p.z], v: null, m: T.first } : null, t0 = w.nearest ? w.nearest.t : 0;
    if (core) { const v = [0, 0, 0]; let m = 0; for (let i = 0; i < s.n; i++) if (T.fate[s.id[i]] === FATE.first) { m += s.m[i]; v[0] += s.m[i] * s.vx[i]; v[1] += s.m[i] * s.vy[i]; v[2] += s.m[i] * s.vz[i]; } core.v = [v[0] / m - p.vx, v[1] / m - p.vy, v[2] / m - p.vz]; }
    for (let i = 0; i < s.n; i++) {
      const id = s.id[i], x = [s.x[i] - p.x, s.y[i] - p.y, s.z[i] - p.z], v = [s.vx[i] - p.vx, s.vy[i] - p.vy, s.vz[i] - p.vz], kept = T.fate[id] === FATE.first && core;
      if (kept) { list.push({ id, m: s.m[i], kept: true, off: x.map((q, k) => q - core.x[k]), h: s.h[i], back: Infinity }); continue; }
      const r = Math.hypot(...x), E = 0.5 * (v[0] ** 2 + v[1] ** 2 + v[2] ** 2) - p.m / r;
      list.push({ id, m: s.m[i], x, v, E, h: s.h[i], r, back: backAt(p.m, x, v, E, s.t - t0) });
    }
    const flow = list.filter(q => !q.kept).sort((a, b) => a.E - b.E); return { list, flow, core, mu: p.m, t: s.t - t0, tally: T, knots: knotsOf(flow) };      // flow: the loose gas, from the most tightly bound to the fastest: its order along the stream
  }
  // Where they are at time t after the closest approach. out: 5 numbers per parcel, as look() gives them; places relative to the hole, sizes as
  // they were. Size 0: back at the hole. Returns how much is back
  function scatter(P, t, out) {
    const dt = t - P.t, at = [0, 0, 0]; if (P.core) glide(P.mu, P.core.x, P.core.v, dt, at); let back = 0;
    for (const q of P.list) { const k = 5 * q.id; out[k + 3] = q.h; if (q.kept) { out[k] = at[0] + q.off[0]; out[k + 1] = at[1] + q.off[1]; out[k + 2] = at[2] + q.off[2]; } else if (t >= q.back) { out[k] = out[k + 1] = out[k + 2] = out[k + 3] = 0; back += q.m; } else glide(P.mu, q.x, q.v, dt, out, k); }
    return back;
  }
  // The loose gas as one thread. Weeks later the parcels lie too far apart to look like a stream. But in the order of their energies their
  // orbits change smoothly, so gas with any energy in between can be followed too. The knots: some 160 places along the stream, with
  // energy, place, speed, and how much gas is more tightly bound than that. Place and speed come from a straight line through a few dozen neighbours
  function knotsOf(flow) {
    const m = flow.length, K = Math.min(160, m >> 1), out = [], sum = [0]; if (K < 6) return out; for (const q of flow) sum.push(sum[sum.length - 1] + q.m);
    for (let j = 0; j < K; j++) {
      const c = Math.round(j / (K - 1) * (m - 1)), w = Math.round(Math.max(m / 25, Math.min(24, m / 6))), from = Math.max(0, c - w), to = Math.min(m - 1, c + w), n = to - from + 1, E = flow[c].E, line = f => [0, 1, 2].map(k => { let e = 0, y = 0, ee = 0, ey = 0; for (let i = from; i <= to; i++) { const q = flow[i], d = q.E - E; e += d / n; y += q[f][k] / n; ee += d * d / n; ey += d * q[f][k] / n; } return y - (ey - e * y) / (ee - e * e || 1) * e; });
      if (!out.length || E > out[out.length - 1].E) out.push({ E, x: line('x'), v: line('v'), mass: sum[c] + flow[c].m / 2, from, to });
    } return out;
  }
  // Points along it at time t, from the gas that is just now back at the hole to the fastest: no farther apart than `step`, none beyond
  // `far` from the hole, `most` at the most. out: 6 numbers each: place relative to the hole, how much of the thread's length it
  // stands for, how much of the star that is, and which knot it is at (3.4: between the fourth and the fifth). Returns how many
  function thread(P, t, { step, far = Infinity, most = 1200 }, out) {
    const K = P.knots, mu = P.mu, dt = t - P.t, x = [0, 0, 0], v = [0, 0, 0]; if (K.length < 6) return 0; let knot = 0;
    const state = E => { let a = 0, b = K.length - 1; while (b - a > 1) { const c = (a + b) >> 1; if (K[c].E <= E) a = c; else b = c; } const A = K[a], B = K[b], q = (E - A.E) / (B.E - A.E); for (let k = 0; k < 3; k++) { x[k] = A.x[k] + q * (B.x[k] - A.x[k]); v[k] = A.v[k] + q * (B.v[k] - A.v[k]); } const s = Math.sqrt(2 * (E + mu / Math.hypot(...x))) / Math.hypot(...v); for (let k = 0; k < 3; k++) v[k] *= s; knot = a + q; };
    const back = E => { state(E); return backAt(mu, x, v, E, P.t); }, top = K[K.length - 1].E; let low = K[0].E;
    if (back(low) <= t) { let a = low, b = Math.min(top, -1e-9 * mu); if (back(b) <= t) return 0; for (let i = 0; i < 50; i++) { const c = (a + b) / 2; if (back(c) <= t) a = c; else b = c; } low = b; }
    if (!P.rope || P.rope[0].length < 5 * most) P.rope = [new Float64Array(5 * most), new Float64Array(5 * most)]; let [A, B] = P.rope, n = 0; const put = (T, i, E) => { state(E); T[5 * i] = E; T[5 * i + 4] = knot; glide(mu, x, v, dt, T, 5 * i + 1); };
    for (let i = 0; i <= 40; i++) { put(A, n++, low + (top - low) * i / 40); if (Math.hypot(A[5 * n - 4], A[5 * n - 3], A[5 * n - 2]) > far) break; }
    const gap = (T, i) => Math.hypot(T[5 * i + 6] - T[5 * i + 1], T[5 * i + 7] - T[5 * i + 2], T[5 * i + 8] - T[5 * i + 3]);
    for (let go = 0, grew = true; grew && go < 14; go++) {                              // halve every piece that is too long
      if (go === 3) { let all = 0; for (let i = 0; i < n - 1; i++) all += gap(A, i); step = Math.max(step, 1.6 * all / most); }
      let m = 0; grew = false; for (let i = 0; i < n; i++) { for (let k = 0; k < 5; k++) B[5 * m + k] = A[5 * i + k]; m++; if (i < n - 1 && m + n - i < most && gap(A, i) > step) { put(B, m++, (A[5 * i] + A[5 * i + 5]) / 2); grew = true; } } [A, B] = [B, A]; n = m;
    }
    const mass = q => { const a = Math.min(K.length - 2, Math.floor(q)); return K[a].mass + (q - a) * (K[a + 1].mass - K[a].mass); };
    for (let i = 0; i < n; i++) { const a = Math.max(0, i - 1), b = Math.min(n - 1, i + 1); for (let k = 0; k < 3; k++) out[6 * i + k] = A[5 * i + 1 + k]; out[6 * i + 3] = ((a < i ? gap(A, a) : 0) + (b > i ? gap(A, i) : 0)) / 2; out[6 * i + 4] = (mass(A[5 * b + 4]) - mass(A[5 * a + 4])) / 2; out[6 * i + 5] = A[5 * i + 4]; }
    return n;
  }
  // How fast the gas comes back: share of the star per unit of time, smoothed over `soft` in the logarithm of time. And the simple law it is compared with
  const comeback = (P, t, soft = 0.13) => { let f = 0; for (const q of P.list) if (q.back < Infinity) { const u = Math.log(t / q.back) / soft; if (Math.abs(u) < 5) f += q.m * Math.exp(-0.5 * u * u); } return f / (soft * Math.sqrt(2 * PI) * t); };
  const firstBack = q => PI / Math.SQRT2 * Math.sqrt(q);                               // the most tightly bound gas, if a star came apart at once at the tidal radius ("41 days" for a Sun and a million Suns)
  const simpleLaw = (q, t) => { const t0 = firstBack(q); return t < t0 ? 0 : (t / t0) ** (-5 / 3) / (3 * t0); };

  // ---------- how far to trust it ----------
  // The same crashes, here and in published work. here: what this file gave with about as many parcels as the page uses (made again by
  // tests/crash.check.js, which also says how each was set up). there: the lowest and the highest published value. In percent of the gas, or in days.
  const TRUST = [
    { key: 'red head-on', what: 'Two small red stars, head-on: gas that gets away', here: 3.0, there: [3.2, 3.75], unit: '%', src: ['hits', 'lombardi'] },
    { key: 'sun head-on', what: 'Two Sun-like stars, head-on: gas that gets away', here: 7.8, there: [5.9, 8.3], unit: '%', src: ['hits', 'lombardi', 'freitag'] },
    { key: 'sun aside', what: 'The same, passing at a quarter of the two radii', here: 2.3, there: [1.9, 2.5], unit: '%', src: ['hits', 'lombardi'] },
    { key: 'hole near', what: 'A small red star and a 10-Sun hole, at 0.75 of the tearing distance: what is left of the star', here: 25.3, there: [24.6, 24.6], unit: '%', src: ['kremer'] },
    { key: 'hole far', what: 'The same at 1.25', here: 65.9, there: [63.6, 63.6], unit: '%', src: ['kremer'] },
    { key: 'giant grazed', what: 'A Sun-like star just at the tearing distance of a giant hole: gas it loses', here: 7.8, there: [6.5, 8.1], unit: '%', src: ['guillochon', 'mainetti'] },
    { key: 'giant deep', what: 'The same, passing one and a half times closer', here: 51.5, there: [46.5, 52.7], unit: '%', src: ['guillochon', 'mainetti'] },
    { key: 'giant peak', what: 'and the day on which the flow back is strongest', here: 29.3, there: [29.3, 29.3], unit: 'days', src: ['guillochon'] },
    { key: 'spinning hole', what: 'A neutron star and a black hole with 0.75 of the most possible spin: matter left outside', here: 18.9, there: [14.48, 14.48], unit: '%', src: ['foucart'] },
    { key: 'still hole', what: 'The same with a hole that does not spin', here: 6.9, there: [0, 0], unit: '%', src: ['foucart'] },
  ];

  return { PAPERS, RSUN, DAY, whiteRadius, BODIES, units, roche, contact, swallowsWhole, EARS, KINDS, PAIRS, aim, circle, fall, path, track, LIVE, HASTE, hurried, set, WAYS, STARS, eggs, FOUCART, leftOutside, matter, WIDE, run, core, joined, unfinished, look, shown, middles, braking, swing, FATE, tally, orbit, glide, pieces, scatter, knotsOf, thread, STEPS, steps, comeback, firstBack, simpleLaw, TRUST };
});

// Sizes and distances, from a star the size of a city out to the edge of what can be seen: the catalogue behind the
// scale page, and the wording of lengths and times. Pure functions, no DOM.
// Needs lib/kerr.js (constants, black hole facts), lib/ring.js (the published black hole masses) and lib/cosmos.js
// (distances in the expanding universe), loaded first in that order.
// Browser: <script src="../lib/scale.js"> defines globalThis.Scale.   Node: require('../lib/scale.js').
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./kerr.js'), require('./ring.js'), require('./cosmos.js'));
  else root.Scale = factory(root.Kerr, root.Ring, root.Cosmos);
})(typeof globalThis !== 'undefined' ? globalThis : this, function (Kerr, Ring, Cosmos) {
  'use strict';
  const { G, C, MSUN, AU, YEAR } = Kerr.SI, { PC, LY } = Cosmos, U = Cosmos.standard();

  // ---------- units, in metres ----------
  const RSUN = 6.957e8;                                 // nominal solar radius, IAU 2015 Resolution B3
  const UNIT = { km: 1000, Rsun: RSUN, AU, ly: LY, pc: PC, kpc: 1e3 * PC, Mpc: 1e6 * PC };
  const UNIT_NAME = { km: 'km', Rsun: 'times the radius of the Sun', AU: 'AU', ly: 'light-years', pc: 'parsecs', kpc: 'thousand parsecs', Mpc: 'million parsecs' };

  // ---------- numbers as words ----------
  const group = v => { const [whole, part] = String(v).split('.'); return whole.replace(/\B(?=(\d{3})+(?!\d))/g, ',') + (part ? '.' + part : ''); };
  // x to n figures: thousands separated, then the words million, billion and trillion
  function count(x, n = 3) {
    if (!Number.isFinite(x)) return String(x);
    if (x === 0) return '0';
    const sign = x < 0 ? '−' : '', v = Number(Math.abs(x).toPrecision(n));
    if (v >= 1e15 || v < 1e-4) { const [m, e] = v.toExponential().split('e'); return `${sign}${m} × 10^${Number(e)}`; }
    for (const [size, word] of [[1e12, 'trillion'], [1e9, 'billion'], [1e6, 'million']]) if (v >= size) return `${sign}${Number((v / size).toPrecision(n))} ${word}`;
    return sign + group(v);
  }
  // A length in the unit a reader would reach for. Below a kilometre the everyday units, for the scale model.
  const LENGTHS = [[1e-6, 1e-9, 'millionths of a millimetre'], [1e-3, 1e-6, 'thousandths of a millimetre'], [1e-2, 1e-3, 'mm'], [1, 1e-2, 'cm'],
    [1000, 1, 'metres'], [0.1 * AU, 1000, 'km'], [0.1 * LY, AU, 'AU'], [Infinity, LY, 'light-years']];
  // "1 light-years" reads badly: one of anything takes the singular
  const withUnit = (text, unit) => `${text} ${text === '1' ? unit.replace(/^(light-year|year|day|hour|minute|second|metre|millionth|thousandth)s/, '$1') : unit}`;
  // The unit is chosen by the amount itself. If rounding then lifts it to the top of that unit's range, it moves up one
  // unit, so that 47.99 hours reads "2 days" and never "48 hours".
  function inUnits(table, x, n) {
    let i = table.findIndex(([top]) => x < top);
    if (Number((x / table[i][1]).toPrecision(n)) * table[i][1] >= table[i][0] * (1 - 1e-12)) i++;
    return withUnit(count(x / table[i][1], n), table[i][2]);
  }
  function lengthText(m, n = 3) {
    if (!(m >= 0)) return String(m);
    if (m < 1e-10) return 'smaller than an atom';
    return inUnits(LENGTHS, m, n);
  }
  // the same length in every unit that suits it, largest unit last
  function lengths(m, n = 3) {
    const out = [];
    if (m < 1e17) out.push(`${count(m / 1000, n)} km`);
    if (m >= 0.01 * AU && m < 1e18) out.push(`${count(m / AU, n)} AU`);
    if (m >= 0.001 * LY) out.push(withUnit(count(m / LY, n), 'light-years'));
    return out;
  }
  const TIMES = [[1e-3, 1e-6, 'millionths of a second'], [1, 1e-3, 'thousandths of a second'], [120, 1, 'seconds'], [7200, 60, 'minutes'],
    [172800, 3600, 'hours'], [YEAR, 86400, 'days'], [Infinity, YEAR, 'years']];
  function timeText(s, n = 3) {
    if (!(s >= 0)) return String(s);
    return inUnits(TIMES, s, n);
  }

  // ---------- where the numbers were read ----------
  const arxiv = id => 'https://arxiv.org/abs/' + id;
  const SOURCES = {
    riley2019: ['Riley et al. 2019, ApJL 887, L21 (NICER)', arxiv('1912.05702')],
    millerjones2021: ['Miller-Jones et al. 2021, Science 371, 1046', arxiv('2102.09091')],
    nimmo2017: ['Nimmo et al. 2017, Icarus 287, 12 (New Horizons)', arxiv('1603.00821')],
    moonSheet: ['NASA NSSDC Moon fact sheet', 'https://nssdc.gsfc.nasa.gov/planetary/factsheet/moonfact.html'],
    earthSheet: ['NASA NSSDC Earth fact sheet', 'https://nssdc.gsfc.nasa.gov/planetary/factsheet/earthfact.html'],
    jupiterSheet: ['NASA NSSDC Jupiter fact sheet', 'https://nssdc.gsfc.nasa.gov/planetary/factsheet/jupiterfact.html'],
    orbits: ['NASA Earth Observatory, Catalog of Earth Satellite Orbits', 'https://science.nasa.gov/earth/earth-observatory/catalog-of-earth-satellite-orbits'],
    iau2015: ['IAU 2015 Resolution B3, nominal solar and planetary values', arxiv('1510.07674')],
    gravity2022: ['GRAVITY Collaboration 2022, A&A 657, L12', arxiv('2112.07478')],
    jplElements: ['JPL, Approximate Positions of the Planets, Table 1', 'https://ssd.jpl.nasa.gov/planets/approx_pos.html'],
    au: ['IAU 2012 Resolution B2: the astronomical unit is 149,597,870,700 m by definition', null],
    joyce2020: ['Joyce et al. 2020, ApJ 902, 63', arxiv('2006.09837')],
    wittkowski2012: ['Wittkowski et al. 2012, A&A 540, L12', arxiv('1203.5194')],
    eht2019: ['Event Horizon Telescope Collaboration 2019, ApJL 875, L1', arxiv('1906.11238')],
    eht2019vi: ['Event Horizon Telescope Collaboration 2019, ApJL 875, L6', arxiv('1906.11243')],
    horizons: ['JPL Horizons (predicted position), and NASA, Voyager 1: What Is a Light-Day?', 'https://science.nasa.gov/mission/voyager/voyager-1/voyager-1-what-is-a-light-day/'],
    ge2019: ['Ge et al. 2019, AJ 157, 148, Table 2', arxiv('1903.08830')],
    oort: ['NASA Science, Oort Cloud facts', 'https://science.nasa.gov/solar-system/oort-cloud/facts/'],
    lightYear: ['A definition: the path of light in a year of 365.25 days', null],
    gaia: ['Gaia EDR3, as listed by Reylé et al. 2021, A&A 650, A201', arxiv('2104.14972')],
    bond2017: ['Bond et al. 2017, ApJ 840, 70', arxiv('1703.10625')],
    nasaGalaxies: ['NASA Science, Galaxies', 'https://science.nasa.gov/universe/galaxies/'],
    pietrzynski2019: ['Pietrzyński et al. 2019, Nature 567, 200', arxiv('1903.08096')],
    li2021: ['Li et al. 2021, ApJ 920, 84', arxiv('2107.08029')],
    karachentsev2009: ['Karachentsev et al. 2009, MNRAS 393, 1265', arxiv('0811.4610')],
    tully2014: ['Tully et al. 2014, Nature 513, 71', arxiv('1409.0880')],
    valade2024: ['Valade et al. 2024, Nature Astronomy 8, 1610', arxiv('2409.17261')],
    planck2018: ['Planck Collaboration 2020, A&A 641, A6 (Planck 2018 results VI), Table 2', arxiv('1807.06209')],
    gott2005: ['Gott et al. 2005, ApJ 624, 463', arxiv('astro-ph/0310571')],
    naidu2025: ['Naidu et al. 2025, MoM-z14', arxiv('2505.11263')],
    worked: ['Worked out here from the Planck numbers, by lib/cosmos.js', arxiv('1807.06209')],
  };

  // ---------- the catalogue ----------
  // q(value, plus, minus): a published value with its upward and downward uncertainty.
  // "as" is the number as its source gives it: [what, value, unit]. The radius of the circle on the picture follows from it:
  //   radius, distance   as they stand         diameter   halved              time       the path of light in that time
  //   mass (Suns)        2 G M / c^2, the horizon of a hole without spin      parallax   1000 / (thousandths of an arcsecond), in parsecs
  //   redshift           the distance today, from the expansion (lib/cosmos.js)           worked     a function of the expansion model
  // kind says how it is drawn. The first five are things, and the circle is the thing's own outline. The rest are
  // distances from here, and the circle's radius is the distance.
  const q = (v, plus = 0, minus = plus) => ({ v, plus, minus });
  const SOLID = ['ball', 'star', 'hole', 'galaxy', 'swarm'];
  const sgr = Ring.PRESETS.find(p => p.id === 'sgra').others[0], m87 = Ring.PRESETS.find(p => p.id === 'm87');
  const RAW = [
    { id: 'neutron', name: 'A neutron star', what: 'Dead star', kind: 'ball', as: ['radius', q(12.71, 1.14, 1.19), 'km'], src: 'riley2019',
      text: () => 'The crushed core left behind when a heavy star explodes. This one, the pulsar PSR J0030+0451, packs more mass than the Sun into a ball the size of a city.',
      note: 'A second team got 13.0 km from the same measurements. The sizes of neutron stars are known to about 10%.' },
    { id: 'cygx1', name: 'Cygnus X-1', what: 'Black hole', kind: 'hole', as: ['mass', q(21.2, 2.2), 'Suns'], spin: 0.998, src: 'millerjones2021',
      text: () => 'A black hole with the mass of 21 Suns. A giant star circles it, and gas pulled from that star glows in X-rays as it falls in. It was the first black hole that astronomers came to accept as one.' },
    { id: 'pluto', name: 'Pluto', what: 'Dwarf planet', kind: 'ball', as: ['radius', q(1188.3, 1.6), 'km'], src: 'nimmo2017',
      text: () => 'Measured by the New Horizons probe as it flew past in 2015.' },
    { id: 'moon', name: 'The Moon', what: 'Moon', kind: 'ball', as: ['radius', q(1737.4), 'km'], src: 'moonSheet',
      text: x => `Earth's moon, ${x.share('moon', 'earth')} as wide as Earth.` },
    { id: 'earth', name: 'Earth', what: 'Planet', kind: 'ball', as: ['radius', q(6371.0), 'km'], src: 'earthSheet',
      text: () => 'Home. The radius is an average: Earth bulges slightly at the equator.' },
    { id: 'geo', round: 'Earth', name: 'Geostationary orbit', what: 'Orbit round Earth', kind: 'orbit', as: ['distance', q(42164), 'km'], src: 'orbits',
      text: () => 'A satellite here goes round once a day, in step with the turning Earth, so it stays above the same spot. Television and weather satellites use it. The distance is from the centre of Earth.' },
    { id: 'jupiter', name: 'Jupiter', what: 'Planet', kind: 'ball', as: ['radius', q(69911), 'km'], src: 'jupiterSheet',
      text: x => `The largest planet. ${x.times('jupiter', 'earth', 2)} Earths would fit across it.` },
    { id: 'moonorbit', round: 'Earth', name: "The Moon's orbit", what: 'Orbit round Earth', kind: 'orbit', as: ['distance', q(384400), 'km'], src: 'moonSheet',
      text: () => 'How far the Moon is from the centre of Earth. Its path is slightly oval, so it comes nearer and goes farther each month, and this is the middle value. The Apollo astronauts took three days to cross it.' },
    { id: 'sun', name: 'The Sun', what: 'Star', kind: 'star', as: ['radius', q(RSUN / 1000), 'km'], src: 'iau2015',
      text: x => `Our star. ${x.times('sun', 'earth')} Earths would fit across it, and it is wider than the Moon's whole orbit round Earth.`,
      note: 'This radius is the agreed standard value that the sizes of other stars are given in.' },
    { id: 'sgra', name: 'Sagittarius A*', what: 'Black hole', kind: 'hole', as: ['mass', sgr.mass, 'Suns'], spin: 0.9, src: 'gravity2022',
      text: x => `The black hole at the centre of the Milky Way, weighed from the orbit of a star that circles it. Mercury's orbit is ${x.times('mercury', 'sgra', 2)} times as wide as its horizon.`,
      note: 'The team adds a possible shared error of about 40,000 Suns.' },
    { id: 'mercury', round: 'the Sun', name: "Mercury's orbit", what: 'Orbit round the Sun', kind: 'orbit', as: ['distance', q(0.38709927), 'AU'], src: 'jplElements',
      text: () => 'The innermost planet goes round the Sun in 88 days.' },
    { id: 'earthorbit', round: 'the Sun', name: "Earth's orbit", what: 'Orbit round the Sun', kind: 'orbit', as: ['distance', q(1), 'AU'], src: 'au',
      text: () => "The yardstick of the Solar System: one astronomical unit, AU for short. It was chosen to match Earth's distance from the Sun, which changes a little through the year, and is now a fixed number of metres." },
    { id: 'betelgeuse', name: 'Betelgeuse', what: 'Star', kind: 'star', as: ['radius', q(764, 116, 62), 'Rsun'], src: 'joyce2020',
      text: () => "A red supergiant, the orange star at Orion's shoulder. Put where the Sun is, it would swallow the orbits of Mercury, Venus, Earth and Mars.",
      note: 'It has no sharp surface and it swells and shrinks, so its size is hard to pin down. This is one recent estimate.' },
    { id: 'jupiterorbit', round: 'the Sun', name: "Jupiter's orbit", what: 'Orbit round the Sun', kind: 'orbit', as: ['distance', q(5.202887), 'AU'], src: 'jplElements',
      text: () => 'Jupiter takes nearly 12 years to go round the Sun.' },
    { id: 'vycma', name: 'VY Canis Majoris', what: 'Star', kind: 'star', as: ['radius', q(1420, 120), 'Rsun'], src: 'wittkowski2012',
      text: () => "One of the largest stars whose size has been measured. Put where the Sun is, it would reach past Jupiter's orbit." },
    { id: 'neptune', round: 'the Sun', name: "Neptune's orbit", what: 'Orbit round the Sun', kind: 'orbit', as: ['distance', q(30.06992276), 'AU'], src: 'jplElements',
      text: () => 'The outermost planet. One trip round the Sun takes it 165 years.' },
    { id: 'm87', name: 'M87*', what: 'Black hole', kind: 'hole', as: ['mass', m87.mass, 'Suns'], spin: 0.9, src: 'eht2019',
      text: x => `The black hole in the galaxy M87, the first to have its picture taken. Its horizon is ${x.times('m87', 'neptune', 2)} times as wide as Neptune's orbit.` },
    { id: 'voyager', name: 'Voyager 1', what: 'Spacecraft', kind: 'far', as: ['distance', q(172.80), 'AU'], src: 'horizons',
      text: () => 'Launched in 1977 and still flying outward: the most distant thing people have made. The distance is from the Sun at the end of 2026. In November 2026 it passed one light-day from Earth, so a radio message now takes a full day to reach it.',
      note: 'It moves about 3.6 AU farther out each year.' },
    { id: 'ton618', name: 'TON 618', what: 'Black hole', kind: 'hole', as: ['mass', q(4.07e10), 'Suns'], spin: null, src: 'ge2019',
      text: () => 'One of the heaviest black holes on record. It powers a quasar, a galaxy centre that outshines all the stars around it.',
      note: 'The mass is read from the widths of lines in its light and could be off by a factor of a few. An earlier reading of the same kind gave 66 billion Suns.' },
    { id: 'lightyear', name: 'One light-year', what: 'Unit of length', kind: 'ruler', as: ['time', q(YEAR), 's'], src: 'lightYear',
      text: x => `The distance light travels in a year, and the yardstick from here on. It is ${x.inUnit('lightyear', AU)} AU.` },
    { id: 'oort', name: 'The Oort cloud', what: 'Cloud of comets', kind: 'shell', as: ['distance', q(100000), 'AU'], inner: 2000, src: 'oort',
      text: () => 'A huge shell of icy bodies thought to surround the Sun, where the comets with the longest orbits come from. Nobody has seen it directly.',
      note: 'NASA puts its inner edge at 2,000 to 5,000 AU and its outer edge at 10,000 to 100,000 AU. The picture shows the widest of these.' },
    { id: 'proxima', name: 'Proxima Centauri', what: 'Nearest star', kind: 'far', as: ['parallax', q(768.0665, 0.0499), 'mas'], src: 'gaia',
      text: () => 'The nearest star to the Sun. Its distance comes from parallax: as Earth goes round the Sun, the star appears to shift slightly against the far background, and a nearer star shifts more.' },
    { id: 'sirius', name: 'Sirius', what: 'Star, by distance', kind: 'far', as: ['parallax', q(378.9, 1.4), 'mas'], src: 'bond2017',
      text: () => 'The brightest star in the night sky, and one of the nearest.' },
    { id: 'betelgeusefar', name: 'Distance to Betelgeuse', what: 'Star, by distance', kind: 'far', as: ['distance', q(168, 27, 15), 'pc'], src: 'joyce2020',
      text: () => 'How far away the red supergiant met earlier is. Light that arrives tonight left it centuries ago.' },
    { id: 'galcentre', name: 'Centre of the Milky Way', what: 'Distance', kind: 'far', as: ['distance', q(8277, 9), 'pc'], src: 'gravity2022',
      text: () => 'How far the Sun is from Sagittarius A*, the black hole in the middle of our galaxy. The whole Solar System circles that point.',
      note: 'The team adds a possible shared error of about 30 parsecs.' },
    { id: 'milkyway', name: 'The Milky Way', what: 'Galaxy', kind: 'galaxy', as: ['diameter', q(100000), 'ly'], src: 'nasaGalaxies',
      text: x => `Our galaxy: a flat, turning disc of stars, gas and dust. The Sun sits ${x.percent('galcentre', 'milkyway')} of the way from the centre to the rim.`,
      note: 'The disc fades out without a sharp edge, so the size is a round number. NASA says "more than 100,000 light-years".' },
    { id: 'lmc', name: 'Large Magellanic Cloud', what: 'Nearby galaxy, by distance', kind: 'far', as: ['distance', q(49.59, 0.09), 'kpc'], src: 'pietrzynski2019',
      text: () => 'A small companion of the Milky Way, visible by eye from the southern half of the Earth. Its distance is known to about 1%, and many larger distances in astronomy are built on it.',
      note: 'Plus 0.54 thousand parsecs of possible shared error.' },
    { id: 'andromeda', name: 'Andromeda galaxy', what: 'Nearby galaxy, by distance', kind: 'far', as: ['distance', q(761, 11), 'kpc'], src: 'li2021',
      text: () => 'The nearest large galaxy, and the farthest thing most people can see without a telescope.' },
    { id: 'localgroup', name: 'The Local Group', what: 'Group of galaxies', kind: 'swarm', as: ['radius', q(0.96, 0.03), 'Mpc'], src: 'karachentsev2009',
      text: () => 'The Milky Way, Andromeda and dozens of small galaxies, held together by their own gravity. The radius marks where that pull stops winning against the expansion of the universe.' },
    { id: 'virgo', name: 'M87 and the Virgo cluster', what: 'Cluster of galaxies, by distance', kind: 'far', as: ['distance', m87.D, 'Mpc'], src: 'eht2019vi',
      text: () => 'The nearest big cluster of galaxies, well over a thousand of them. The giant galaxy M87 sits near its middle, with the black hole M87* inside.' },
    { id: 'laniakea', name: 'Laniakea', what: 'Supercluster', kind: 'swarm', as: ['diameter', q(160), 'Mpc'], src: 'tully2014',
      text: () => 'The great region of galaxies, ours among them, whose motions all lead toward the same place once the expansion of space is set aside. It was mapped in 2014 and named with Hawaiian words for "immense heaven".',
      also: 'valade2024',
      note: "A rough figure. The paper assumes a faster expansion than the rest of this page, and at this page's rate it would come out about a tenth wider. A 2024 study with more galaxies leans toward Laniakea being part of a much larger region that drains toward the Shapley concentration of clusters." },
    { id: 'sound', name: 'The sound horizon', what: 'Ruler built into the universe', kind: 'ruler', as: ['distance', q(147.21, 0.23), 'Mpc'], src: 'planck2018',
      text: () => 'Sound waves spread through the hot gas of the early universe until the gas cooled and the waves froze in place. The expansion has since stretched the distance they covered a thousandfold, to this length. Galaxies today are slightly more likely to be this far apart than a little nearer or farther. Astronomers use that as a ruler to measure the expansion.',
      note: x => `Worked out here from the same recipe, the answer is ${x.soundCheck} million parsecs.` },
    { id: 'sloan', name: 'Sloan Great Wall', what: 'Wall of galaxies', kind: 'swarm', as: ['diameter', q(450), 'Mpc'], src: 'gott2005',
      text: () => 'A long chain of galaxy clusters, one of the largest structures mapped. Across the universe, galaxies are strung along walls and threads like this one, around great empty voids. That pattern is the cosmic web. The circle is as wide as the wall is long.',
      note: "The wall is about a billion light-years away. Its length is given as it would be today, after the expansion since its light left. The paper assumes a slightly faster expansion than this page, and at this page's rate the wall would come out about 5% longer." },
    { id: 'hubble', say: 'away', name: 'Hubble distance', what: 'Where the expansion reaches light speed', kind: 'ruler', as: ['worked', null, ''], worked: u => u.hubbleDistance, src: 'worked',
      text: () => 'Space is expanding, so distant galaxies move away, and the farther they are, the faster. At this distance the speed reaches the speed of light. Galaxies beyond it can still be seen, because the light arriving now set out long ago.' },
    { id: 'farthest', name: 'MoM-z14', what: 'Most distant galaxy known', kind: 'far', as: ['redshift', q(14.44, 0.02), ''], src: 'naidu2025',
      text: x => `The most distant galaxy with a confirmed distance, as of late 2026, found with the James Webb Space Telescope. We see it as it was when the universe was about ${x.early('farthest')} of its present age.` },
    { id: 'edge', name: 'Edge of the observable universe', what: 'Limit', kind: 'edge', as: ['worked', null, ''], worked: u => u.horizon(), src: 'worked',
      text: x => `The farthest place from which light, or anything else, could have reached us since the beginning. The oldest light we actually see, the cosmic microwave background, comes from ${x.inside} nearer. Before it was released the universe was a glowing fog that light could not cross.` },
  ];

  const HOW = {
    radius: t => t.as[1].v * UNIT[t.as[2]], distance: t => t.as[1].v * UNIT[t.as[2]], diameter: t => t.as[1].v * UNIT[t.as[2]] / 2,
    mass: t => 2 * G * t.as[1].v * MSUN / (C * C), parallax: t => 1000 / t.as[1].v * PC, redshift: t => U.comoving(t.as[1].v),
    time: t => C * t.as[1].v, worked: t => t.worked(U),
  };
  const THINGS = RAW.map(t => ({ ...t, solid: SOLID.includes(t.kind), r: HOW[t.as[0]](t) })).sort((p, s) => p.r - s.r);
  const byId = Object.fromEntries(THINGS.map(t => [t.id, t])), r = id => byId[id].r;
  // the pieces of the descriptions that are numbers: each is worked out from the catalogue, none is typed in
  const zStar = Cosmos.PLANCK18.published.zStar[0], zDrag = Cosmos.PLANCK18.published.zDrag[0];
  const words = {
    times: (a, b, n = 3) => count(r(a) / r(b), n),
    share: (a, b) => { const f = r(a) / r(b); return Math.abs(f - 0.25) < 0.03 ? 'about a quarter' : Math.abs(f - 0.5) < 0.05 ? 'about half' : `${count(100 * f, 2)}%`; },
    percent: (a, b) => `${count(100 * r(a) / r(b), 2)}%`,
    inUnit: (a, unit) => count(r(a) / unit, 5),
    inside: `${count(100 * (1 - U.comoving(zStar) / U.horizon()), 2)}%`,
    early: a => `${count(100 * U.age(byId[a].as[1].v) / U.age(), 1)}%`,
    soundCheck: count(U.soundHorizon(zDrag) / UNIT.Mpc, 4),
  };
  for (const t of THINGS) { t.text = t.text(words); if (typeof t.note === 'function') t.note = t.note(words); }
  THINGS.forEach((t, i) => { t.index = i; });

  // ---------- what the catalogue says about one entry ----------
  const size = t => t.solid ? 2 * t.r : t.r;                         // a thing: how wide it is. A distance: how far.
  // Light across the thing, or from there to here: the time taken by light that arrives now. Close to home that is the
  // size divided by the speed of light. Among the galaxies it is less, because space was smaller while the light was on
  // its way, and from the edge it is the age of the universe.
  const taken = new Map();
  const lightTime = t => { if (!taken.has(t.id)) taken.set(t.id, U.travel(size(t))); return taken.get(t.id); };
  // the same for any stretch of space, in words. Nothing has yet crossed a stretch longer than the distance to the edge.
  const crossing = (m, n = 2) => { const s = U.travel(m); return s === Infinity ? 'Too wide for light to have crossed yet' : `Light crosses it in ${timeText(s, n)}`; };
  // How many figures an entry's size deserves: one more than its source printed (doubling a radius can need one more),
  // at least 3 and at most 5. Sizes that come out of the expansion model get 3.
  function figures(t) {
    const [how, v] = t.as;
    if (how === 'worked' || how === 'redshift') return 3;
    if (how === 'time') return 5;
    const digits = String(v.v).replace(/^[0.]+/, '').replace('.', ''), counted = String(v.v).includes('.') ? digits.length : digits.replace(/0+$/, '').length;
    return Math.min(5, Math.max(3, counted + 1));
  }
  const sizeText = (t, n = 3) => `${lengthText(size(t), n)} ${t.solid ? 'across' : t.round ? 'from ' + t.round : t.say || (t.kind === 'ruler' ? 'long' : 'away')}`;
  const lightLabel = t => t.solid ? 'Light crosses it in' : t.kind === 'orbit' || (t.kind === 'ruler' && !t.say) ? 'Light covers it in' : 'Light from there takes';
  // the number as the source printed it
  function published(t) {
    const [how, v, unit] = t.as;
    if (how === 'worked') return null;
    if (how === 'time') return 'defined: light for 365.25 days';
    const places = x => (String(x).split('.')[1] || '').length, d = Math.max(places(v.v), places(v.plus), places(v.minus));
    const f = x => v.v >= 1e6 ? count(x, 4) : group(x.toFixed(d));
    const pm = !v.plus && !v.minus ? '' : v.plus === v.minus ? ` ± ${f(v.plus)}` : ` +${f(v.plus)} −${f(v.minus)}`;
    const name = { mass: 'Suns', parallax: 'thousandths of an arcsecond', redshift: '' }[how] ?? UNIT_NAME[unit];
    return `${how} ${f(v.v)}${pm} ${name}`.trim();
  }
  // For a black hole: the horizon without spin (the circle drawn), with the spin the black hole page uses, and the
  // dark shadow that a far-away camera would see.
  function hole(t) {
    if (t.kind !== 'hole') return null;
    const still = Kerr.facts(t.as[1].v, 0), spun = t.spin == null ? null : Kerr.facts(t.as[1].v, t.spin);
    return { mass: t.as[1].v, spin: t.spin, rs: still.rs, horizon: spun && spun.horizon, shadow: still.shadowDiameter / 2 };
  }
  // For a place known by its redshift: when its light set out, how far away it was then, how fast it recedes now.
  function distant(t) {
    if (t.as[0] !== 'redshift') return null;
    const z = t.as[1].v;
    return { z, stretch: 1 + z, lookback: U.lookback(z), ageThen: U.age(z), then: U.then(z), recession: U.recession(z) };
  }

  // ---------- the scale model ----------
  // Everyday things to shrink the universe to. Round figures.
  const EVERYDAY = [{ id: 'sand', name: 'a grain of sand', m: 0.001 }, { id: 'marble', name: 'a marble', m: 0.016 }, { id: 'football', name: 'a football', m: 0.22 }];
  // every length divided by the same number, so that thing `id` comes out `metres` wide
  function shrink(id, metres) {
    const k = metres / size(byId[id]);
    return { factor: 1 / k, of: m => m * k, light: C * k };            // light: metres per second in the model
  }
  // the speed of light in the model, per the shortest stretch of time that gives at least a millimetre
  function crawl(speed) {
    const [seconds, per] = [[1, 'second'], [60, 'minute'], [3600, 'hour'], [86400, 'day'], [YEAR, 'year']].find(([s]) => speed * s >= 1e-3) || [YEAR, 'year'];
    return `${lengthText(speed * seconds, 2)} per ${per}`;
  }

  // ---------- the edge of the observable universe, step by step ----------
  function edgeFacts() {
    const pub = Cosmos.PLANCK18.published;
    return { age: U.age(), agePublished: pub.age, hubble: U.hubbleDistance, zStar, last: U.comoving(zStar), lastThen: U.then(zStar), lastAge: U.age(zStar),
      horizon: U.horizon(), sound: U.soundHorizon(zDrag), soundPublished: pub.rDrag, H0: U.H0, Om: U.Om, OL: U.OL };
  }

  return { RSUN, UNIT, SOURCES, THINGS, byId, SOLID, count, lengthText, lengths, timeText, size, lightTime, crossing, figures, sizeText, lightLabel, published, hole, distant, EVERYDAY, shrink, crawl, edgeFacts };
});

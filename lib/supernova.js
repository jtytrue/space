// Measuring the expansion with exploding stars: how far away Type Ia supernovae are, against how much their light
// has been stretched. A summary of the measurements that keeps the team's full error budget, the fit of a universe
// to it, and what others have measured. Pure functions, no DOM. lib/kerr.js and lib/cosmos.js must be loaded first.
// Browser: <script src="../lib/supernova.js"> defines globalThis.Supernova.   Node: require('../lib/supernova.js').
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./kerr.js'), require('./cosmos.js')); else root.Supernova = factory(root.Kerr, root.Cosmos);
})(typeof globalThis !== 'undefined' ? globalThis : this, function (Kerr, Cosmos) {
  'use strict';
  const { C } = Kerr.SI, { PLANCK18 } = Cosmos;

  // ---------- where the numbers come from ----------
  // id: [citation, link]. Every link here is also on the library page; the gate checks that.
  const arxiv = id => 'https://arxiv.org/abs/' + id;
  const SOURCES = {
    hubble1929: ['Hubble 1929, PNAS 15, 168', 'https://www.pnas.org/doi/10.1073/pnas.15.3.168'],
    // Lemaitre's paper of 1927 (Annales de la Societe Scientifique de Bruxelles A47, 49) is in French. The link is to
    // its English translation of 1931, which he made himself and which leaves out his estimate of the rate.
    lemaitre1927: ['Lemaître 1927, in its English translation, MNRAS 91, 483 (1931)', 'https://doi.org/10.1093/mnras/91.5.483'],
    riess1998: ['Riess et al. 1998, AJ 116, 1009', arxiv('astro-ph/9805201')],
    perlmutter1999: ['Perlmutter et al. 1999, ApJ 517, 565', arxiv('astro-ph/9812133')],
    scolnic2022: ['Scolnic et al. 2022, ApJ 938, 113 (Pantheon+: the supernovae)', arxiv('2112.03863')],
    brout2022: ['Brout et al. 2022, ApJ 938, 110 (Pantheon+: the fit)', arxiv('2202.04077')],
    riess2022: ['Riess et al. 2022, ApJL 934, L7 (SH0ES)', arxiv('2112.04510')],
    freedman2021: ['Freedman 2021, ApJ 919, 16', arxiv('2106.15656')],
    planck2018: ['Planck Collaboration 2020, A&A 641, A6 (Planck 2018 results VI), Table 2', arxiv('1807.06209')],
    release: ['Pantheon+ and SH0ES data release', 'https://github.com/PantheonPlusSH0ES/DataRelease'],
  };
  // What others measured, as published. H0 in km/s per megaparsec; Om the share of matter in a flat universe.
  // Each is [value, minus, plus], or null where the work did not measure it.
  const MEASURED = [
    { id: 'hubble', who: 'Edwin Hubble', year: 1929, H0: [500, null, null], Om: null, src: 'hubble1929', from: '24 galaxies, the farthest 2 million parsecs away by his own distances',
      note: 'His two fits gave 465 ± 50 and 513 ± 60, and he adopted 500.' },
    { id: 'riess', who: 'High-Z Supernova Search Team', year: 1998, H0: null, Om: [0.32, 0.10, 0.10], src: 'riess1998', from: '16 distant supernovae and 34 nearby',
      note: 'From one of their two ways of reading a supernova. The other gave 0.16 ± 0.09.' },
    { id: 'perlmutter', who: 'Supernova Cosmology Project', year: 1999, H0: null, Om: [0.28, 0.08, 0.09], src: 'perlmutter1999', from: '42 distant supernovae and 18 nearby',
      note: 'They add +0.05 and −0.04 for errors that would move every supernova together.' },
    // `shared` is the further uncertainty the paper gives for errors that would move every one of its distances together
    { id: 'giants', who: 'Wendy Freedman', year: 2021, H0: [69.8, 0.6, 0.6], shared: 1.6, Om: null, src: 'freedman2021', from: 'Supernovae whose true brightness is set by red giant stars in place of Cepheids',
      note: 'A further ± 1.6 is given for errors that would move every distance together.' },
    { id: 'pantheon', who: 'Pantheon+ with SH0ES', year: 2022, H0: [73.6, 1.1, 1.1], Om: [0.334, 0.018, 0.018], supernovae: 1550, src: 'brout2022', from: '1,701 light curves of 1,550 supernovae, 42 of them in galaxies with Cepheid distances',
      note: 'The measurements this page fits.' },
    { id: 'planck', who: 'Planck satellite with galaxy surveys', year: 2018, H0: [PLANCK18.published.H0[0], PLANCK18.published.H0[1], PLANCK18.published.H0[1]], Om: [PLANCK18.published.Om[0], PLANCK18.published.Om[1], PLANCK18.published.Om[1]],
      src: 'planck2018', from: 'The pattern of warm and cool patches in the oldest light, and the spacing of galaxies', note: 'No supernovae and no distance ladder. It assumes the same kind of universe as this page.' },
  ];
  const measured = Object.fromEntries(MEASURED.map(m => [m.id, m]));

  // ---------- small linear algebra ----------
  // Symmetric positive matrices, stored row by row in one Float64Array of n x n.
  // cholesky: the lower triangle L with a = L L^T. Everything below is built on it.
  function cholesky(a, n) {
    const L = new Float64Array(n * n);
    for (let i = 0; i < n; i++) {
      const ri = i * n;
      for (let j = 0; j <= i; j++) {
        const rj = j * n;
        let s = a[ri + j];
        for (let k = 0; k < j; k++) s -= L[ri + k] * L[rj + k];
        if (i === j) { if (!(s > 0)) throw new RangeError('the matrix is not positive definite'); L[ri + i] = Math.sqrt(s); } else L[ri + j] = s / L[rj + j];
      }
    }
    return L;
  }
  // solve L x = b, and L^T x = b
  function forward(L, n, b) {
    const x = Float64Array.from(b);
    for (let i = 0; i < n; i++) { const r = i * n; let s = x[i]; for (let k = 0; k < i; k++) s -= L[r + k] * x[k]; x[i] = s / L[r + i]; }
    return x;
  }
  function backward(L, n, b) {
    const x = Float64Array.from(b);
    for (let i = n - 1; i >= 0; i--) { let s = x[i]; for (let k = i + 1; k < n; k++) s -= L[k * n + i] * x[k]; x[i] = s / L[i * n + i]; }
    return x;
  }
  function inverse(a, n) {
    const L = cholesky(a, n), out = new Float64Array(n * n);
    for (let j = 0; j < n; j++) {
      const e = new Float64Array(n); e[j] = 1;
      const col = backward(L, n, forward(L, n, e));
      for (let i = 0; i < n; i++) out[i * n + j] = col[i];
    }
    return out;
  }

  // ---------- the universes the fit tries ----------
  // Flat space with matter and a cosmological constant, and nothing else. Radiation is left out: over the distances
  // of these supernovae it changes the answer by less than a thousandth of a magnitude (the checks measure it), and
  // without it a different expansion rate moves every distance by the same factor, which keeps the fit simple.
  const universe = (H0, Om) => Cosmos.model({ H0, Om, Tcmb: 0 });
  // The fuller model for the things said about a chosen universe (its age, its edge): the same two numbers, with the
  // radiation that the temperature of the microwave background calls for.
  // Matter and radiation together cannot be more than everything, so "all matter" leaves room for the radiation.
  const full = (H0, Om) => { const most = 1 - Cosmos.model({ ...PLANCK18, H0, Om: 0.5 }).Or; return Cosmos.model({ ...PLANCK18, H0, Om: Math.min(Om, most) }); };

  // ---------- nodes ----------
  // The summary describes the supernovae by how far their brightness departs from a reference universe at a few
  // chosen redshifts (the nodes), with a straight line in ln z between one node and the next.
  // nodes(lo, hi, n): n redshifts from lo to hi in equal steps of ln z.
  const nodes = (lo, hi, n) => Array.from({ length: n }, (_, k) => k === n - 1 ? hi : lo * (hi / lo) ** (k / (n - 1)));
  // where z sits among the nodes: [index of the node below, share that the node above takes]
  function between(list, z) {
    const last = list.length - 1;
    if (!(z >= list[0] * (1 - 1e-12) && z <= list[last] * (1 + 1e-12))) throw new RangeError(`redshift ${z} is outside the nodes`);
    let lo = 0, hi = last;
    while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (list[mid] <= z) lo = mid; else hi = mid; }
    return [lo, Math.min(1, Math.max(0, Math.log(z / list[lo]) / Math.log(list[lo + 1] / list[lo])))];
  }

  // ---------- from every supernova to a summary ----------
  // rows: one per light curve, { z, seen, m, ceph }.
  //   z: redshift corrected for our motion and the galaxy's own. seen: redshift as observed. m: peak brightness, as a
  //   magnitude, after the team's corrections. ceph: for a supernova in a galaxy whose distance is known from its
  //   Cepheid stars, that distance (as a distance modulus); otherwise null.
  // cov: the team's covariance of the m, n x n, row by row. list: the nodes. ref: { H0, Om } of the reference universe.
  // The model fitted is the one in the team's own likelihood, with one change: where they put a universe's distance,
  // this puts the reference universe's plus an offset read off the nodes.
  //   in a Cepheid galaxy:  m = M + ceph                     M: the true brightness of a standard supernova
  //   anywhere else:        m = M + mu_ref(z, seen) + offset(z)
  // It is linear in M and the offsets, so least squares with the full covariance gives them and their covariance in
  // one step. Returns the offsets, their covariance with M's uncertainty folded in, M itself, and the misfit left.
  function compress(rows, cov, list, ref) {
    const n = rows.length, K = list.length, P = K + 1, base = universe(ref.H0, ref.Om);
    if (cov.length !== n * n) throw new RangeError('the covariance does not match the rows');
    const L = cholesky(cov, n);
    const y = new Float64Array(n), cols = Array.from({ length: P }, () => new Float64Array(n)), hits = new Float64Array(K);
    rows.forEach((row, i) => {
      cols[0][i] = 1;
      if (row.ceph != null) { y[i] = row.m - row.ceph; return; }
      y[i] = row.m - base.modulus(row.z, row.seen);
      const [k, t] = between(list, row.z);
      cols[1 + k][i] += 1 - t; hits[k] += 1 - t;
      if (t > 0) { cols[2 + k][i] += t; hits[k + 1] += t; }
    });
    const starved = [...hits].map((h, k) => h < 1 ? list[k] : null).filter(z => z !== null);
    if (starved.length) throw new RangeError('no supernovae near the node(s) at ' + starved.join(', '));
    // whiten: L^-1 y and L^-1 A, then ordinary least squares
    const u = forward(L, n, y), X = cols.map(c => forward(L, n, c));
    const dot = (p, q) => { let s = 0; for (let i = 0; i < n; i++) s += p[i] * q[i]; return s; };
    const F = new Float64Array(P * P), g = new Float64Array(P);
    for (let a = 0; a < P; a++) { g[a] = dot(X[a], u); for (let b = 0; b <= a; b++) F[a * P + b] = F[b * P + a] = dot(X[a], X[b]); }
    const V = inverse(F, P), theta = new Float64Array(P);
    for (let a = 0; a < P; a++) for (let b = 0; b < P; b++) theta[a] += V[a * P + b] * g[b];
    const covar = new Float64Array(K * K);
    for (let a = 0; a < K; a++) for (let b = 0; b < K; b++) covar[a * K + b] = V[(a + 1) * P + b + 1];
    return { reference: { H0: ref.H0, Om: ref.Om }, nodes: [...list], offset: [...theta.subarray(1)], cov: [...covar], weight: [...hits],
      M: theta[0], sigmaM: Math.sqrt(V[0]), chi2: dot(u, u) - g.reduce((sum, x, k) => sum + x * theta[k], 0), fitted: n, calibrators: rows.filter(r => r.ceph != null).length };
  }

  // ---------- fitting a universe to the summary ----------
  const ready = new WeakMap();
  function prepared(S) {
    if (ready.has(S)) return ready.get(S);
    const K = S.nodes.length, P = inverse(Float64Array.from(S.cov), K), ones = new Float64Array(K);
    let total = 0;
    for (let a = 0; a < K; a++) for (let b = 0; b < K; b++) { ones[a] += P[a * K + b]; total += P[a * K + b]; }
    const base = universe(S.reference.H0, S.reference.Om), near = S.nodes.map(z => base.comoving(z));
    const out = { K, P, ones, total, near, shapes: new Map() };
    ready.set(S, out);
    return out;
  }
  // How a universe with this share of matter departs from the reference at each node, in magnitudes, when both expand
  // at the reference's rate today. The rate itself then shifts every node alike: by 5 log10(reference H0 / H0).
  function shape(S, Om) {
    const p = prepared(S);
    if (!p.shapes.has(Om)) {
      if (p.shapes.size > 4000) p.shapes.clear();
      const u = universe(S.reference.H0, Om);
      p.shapes.set(Om, S.nodes.map((z, k) => 5 * Math.log10(u.comoving(z) / p.near[k])));
    }
    return p.shapes.get(Om);
  }
  const shift = (S, H0) => 5 * Math.log10(S.reference.H0 / H0);
  // what the universe (H0, Om) predicts for the offsets at the nodes
  const predicted = (S, H0, Om) => { const b = shift(S, H0); return shape(S, Om).map(s => s + b); };
  // For one share of matter: the misfit at the best expansion rate, that rate, and how sharply the rate is pinned.
  function profile(S, Om) {
    const { K, P, ones, total } = prepared(S), s = shape(S, Om);
    let quad = 0, lin = 0;
    for (let a = 0; a < K; a++) {
      const ra = S.offset[a] - s[a];
      lin += ones[a] * ra;
      for (let b = 0; b < K; b++) quad += ra * P[a * K + b] * (S.offset[b] - s[b]);
    }
    const b = lin / total;
    return { chi2: quad - lin * lin / total, H0: S.reference.H0 * 10 ** (-b / 5), b, stiffness: total };
  }
  // chi-squared of the universe (H0, Om): how badly it misses the supernovae, counted in their own uncertainties
  function chi2(S, H0, Om) { const p = profile(S, Om), d = shift(S, H0) - p.b; return p.chi2 + d * d * p.stiffness; }

  // The best universe, and how well the supernovae pin it down.
  // The uncertainties come from how fast the misfit grows away from the best point (its second derivatives there).
  function fit(S) {
    const cached = prepared(S);
    if (cached.best) return cached.best;
    const f = Om => profile(S, Om).chi2, g = (Math.sqrt(5) - 1) / 2;
    let lo = 0.02, hi = 0.98, a = hi - g * (hi - lo), b = lo + g * (hi - lo), fa = f(a), fb = f(b);
    while (hi - lo > 1e-9) {                               // golden-section search: the profile has a single dip
      if (fa < fb) { hi = b; b = a; fb = fa; a = hi - g * (hi - lo); fa = f(a); } else { lo = a; a = b; fa = fb; b = lo + g * (hi - lo); fb = f(b); }
    }
    const Om = (lo + hi) / 2, best = profile(S, Om), h = 1e-3;
    // second derivatives in (Om, b), where b is the shift that stands for the expansion rate
    const at = (dOm, db) => { const p = profile(S, Om + dOm), d = best.b + db - p.b; return p.chi2 + d * d * p.stiffness; };
    const f0 = best.chi2, hoo = (at(h, 0) - 2 * f0 + at(-h, 0)) / (h * h), hbb = 2 * best.stiffness, hob = (at(h, h) - at(h, -h) - at(-h, h) + at(-h, -h)) / (4 * h * h);
    const det = hoo * hbb - hob * hob, vOm = 2 * hbb / det, vb = 2 * hoo / det, vob = -2 * hob / det;
    const sigmaOm = Math.sqrt(vOm), sigmaH0 = best.H0 * Math.LN10 / 5 * Math.sqrt(vb);
    // b rises as H0 falls, so the sign turns round for the correlation between Om and H0
    cached.best = { H0: best.H0, Om, chi2: best.chi2, sigmaH0, sigmaOm, corr: -vob / Math.sqrt(vOm * vb) };
    return cached.best;
  }
  // how much worse than the best universe this one fits
  const worse = (S, H0, Om) => Math.max(0, chi2(S, H0, Om) - fit(S).chi2);
  // the same over a grid, for a picture: rows of Om from first to last, each a run of H0
  function grid(S, H0s, Oms) {
    const best = fit(S).chi2, out = new Float64Array(H0s.length * Oms.length);
    Oms.forEach((Om, j) => { const p = profile(S, Om); H0s.forEach((H0, i) => { const d = shift(S, H0) - p.b; out[j * H0s.length + i] = Math.max(0, p.chi2 + d * d * p.stiffness - best); }); });
    return out;
  }

  // The edge of the universes the data allow with confidence p, as a closed line of [H0, Om] points.
  // Exact along H0, because the misfit is a parabola in the logarithm of the rate; the ends in Om are found by halving.
  function contour(S, p, steps = 48) {
    const best = fit(S), L = level(p), excess = Om => profile(S, Om).chi2 - best.chi2;
    const end = (inside, outside) => { for (let i = 0; i < 44; i++) { const mid = (inside + outside) / 2; if (excess(mid) < L) inside = mid; else outside = mid; } return inside; };
    const lo = excess(0.02) < L ? 0.02 : end(best.Om, 0.02), hi = excess(0.98) < L ? 0.98 : end(best.Om, 0.98), left = [], right = [];
    for (let k = 0; k <= steps; k++) {
      const Om = (lo + hi) / 2 - (hi - lo) / 2 * Math.cos(Math.PI * k / steps), pr = profile(S, Om), w = Math.sqrt(Math.max(0, L - (pr.chi2 - best.chi2)) / pr.stiffness);
      left.push([S.reference.H0 * 10 ** (-(pr.b + w) / 5), Om]); right.push([S.reference.H0 * 10 ** (-(pr.b - w) / 5), Om]);
    }
    return left.concat(right.reverse());
  }

  // ---------- what a misfit means ----------
  // With two numbers free, a universe that is really right comes out worse than the best fit by more than d only
  // exp(-d / 2) of the time, if the errors follow a bell curve and are as large as stated, and if the true universe
  // is one of this family. So the data disfavour a universe with confidence 1 - exp(-d / 2). Those are three ifs:
  // far out in the tail none of them can be leaned on, which is why odds() below stops at the outer ring.
  const confidence = d => 1 - Math.exp(-Math.max(0, d) / 2);
  const level = p => -2 * Math.log(1 - p);                 // the misfit at which the confidence reaches p
  const SIGMAS = [0.682689492137086, 0.954499736103642, 0.997300203936740];   // the share of a bell curve within 1, 2 and 3 widths
  // how many of their combined uncertainties apart two independent measurements are
  const apart = (a, sa, b, sb) => Math.abs(a - b) / Math.hypot(sa, sb);
  // the chance that the true universe would come out worse than the best fit by d or more
  const chance = d => Math.exp(-Math.max(0, d) / 2);
  // 0: among the best two in three; 1: within 95%; 2: within 99.7%; 3: outside
  const verdict = d => SIGMAS.filter(p => d > level(p)).length;
  // "Beyond redshift 0.07, every one of the bold points sits above the line": the redshift, rounded up to hundredths,
  // of the last summary point that is NOT fainter than the yardstick says (a universe with a modulus(z), such as
  // Cosmos.coasting). Every summary point beyond it is. 0 if they all are.
  function above(S, yardstick) {
    const points = binned(S);
    for (let k = points.length - 1; k >= 0; k--) if (!(points[k].mu > yardstick.modulus(points[k].z))) return Math.ceil(100 * points[k].z) / 100;
    return 0;
  }
  const REACH = { H0: [55, 85], Om: [0.05, 1] };                        // what the page's sliders reach
  const VERDICTS = ['Among the best fits', 'An acceptable fit', 'A poor fit', 'Far from what these supernovae show'];
  // a chance in words: "61 times in 100", "12 times in 1,000". Beyond the outer ring it says only "fewer than 3 times
  // in 1,000": the smaller figures the formula gives out there are not to be trusted.
  function odds(p) {
    const rare = 1 - SIGMAS[2];
    if (p >= 0.995) return 'almost every time';
    if (p >= 0.0195) return `${Math.round(100 * p)} times in 100`;
    if (p >= rare) return `${Math.round(1000 * p)} times in 1,000`;
    return `fewer than ${Math.round(1000 * rare)} times in 1,000`;
  }
  // a large amount in words: "21 million", "1.24 billion", "13.8 billion"
  function amount(x) {
    if (x >= 999.5e6) return `${(x / 1e9).toFixed(x >= 9.995e9 ? 1 : 2)} billion`;
    if (x >= 999.5e3) return `${x < 9.95e6 ? (x / 1e6).toFixed(1) : Math.round(x / 1e6)} million`;
    return Math.round(x).toLocaleString('en-US');
  }
  const lightYears = metres => amount(metres / Cosmos.LY) + ' light-years';
  const years = seconds => amount(seconds / Kerr.SI.YEAR) + ' years';
  // a published number with its uncertainty: "73.6 ± 1.1", "0.28 +0.09 −0.08", "500"
  function quoted([value, minus, plus], digits) {
    const f = x => x.toFixed(digits);
    return minus == null ? f(value) : minus === plus ? `${f(value)} ± ${f(plus)}` : `${f(value)} +${f(plus)} −${f(minus)}`;
  }

  // ---------- for the pictures ----------
  // The speed that would stretch light by z if the stretch were an ordinary Doppler shift, in km/s: c z.
  // Close to home that is how fast the distance to a galaxy grows. Far away it is only a way of writing the stretch.
  const speed = z => z * C / 1000;
  const MLY = 1e6 * Cosmos.LY;                                // a million light-years, in metres
  // an expansion rate in km/s for each million light-years, from the usual km/s for each megaparsec
  const perMly = H0 => H0 * MLY / Cosmos.MPC;
  // Every light curve in the data file, as { name, z, seen, mu, err, ceph, fitted }.
  // mu is its distance modulus with the summary's own value for the brightness of a standard supernova (the release
  // prints it with a slightly different, fixed one), so the points and the summary are on one footing.
  // ceph: the Cepheid distance of its galaxy, or null. fitted: whether the teams' fit, and so the summary, uses it.
  const lists = new WeakMap();
  function catalogue(D) {
    if (!lists.has(D)) {
      const shift = D.fiducialM - D.summary.M;
      lists.set(D, D.names.map((name, i) => ({ name, z: D.z[i], seen: D.seen[i], mu: D.mu[i] + shift, err: D.err[i], ceph: D.ceph[i] > 0 ? D.ceph[i] : null, fitted: D.z[i] > D.cut || D.ceph[i] > 0 })));
    }
    return lists.get(D);
  }
  // a distance modulus as a distance today, in metres: the lamp distance divided by the stretch
  const today = (mu, seen) => 10 * Cosmos.PC * 10 ** (mu / 5) / (1 + seen);
  // a difference in magnitudes as "this much farther": 0.1 for 10%
  const farther = dmu => 10 ** (dmu / 5) - 1;
  // The summary as points to draw: at each node, the distance modulus the supernovae give there (seen = z), and its
  // own uncertainty. The uncertainties are tied together (the calibration moves them all at once), so they are for
  // looking at; the fit uses the whole covariance.
  function binned(S) {
    const base = universe(S.reference.H0, S.reference.Om), K = S.nodes.length;
    return S.nodes.map((z, k) => ({ z, mu: base.modulus(z) + S.offset[k], sigma: Math.sqrt(S.cov[k * K + k]), weight: S.weight ? S.weight[k] : null }));
  }

  return { SOURCES, MEASURED, measured, cholesky, forward, backward, inverse, universe, full, nodes, between, compress, shape, predicted, profile, chi2, fit, worse, grid, contour,
    confidence, level, SIGMAS, apart, chance, verdict, VERDICTS, odds, amount, lightYears, years, quoted, speed, MLY, perMly, catalogue, today, farther, binned, above, REACH };
});

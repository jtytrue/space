// Reading a detector's recording of a gravitational wave: the noise at each pitch, the instrument's own steady tones,
// cleaning, timing one detector against the other, finding the stretch where the wave stands clear, fitting a model
// wave to the recording, and turning the recording into sound.
// Pure functions, no DOM. lib/waves.js (and lib/kerr.js before it) must be loaded first.
// Browser: <script src="../lib/recording.js"> defines globalThis.Recording.   Node: require('../lib/recording.js').
// Check of this file: node tests/recording.check.js
//
// Units: a recording is a row of numbers (strain: the stretch of space, a pure number), `rate` of them a second.
// Times are in seconds, pitches in hertz, positions in a row are counted in samples from 0.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./waves.js')); else root.Recording = factory(root.Waves);
})(typeof globalThis !== 'undefined' ? globalThis : this, function (Waves) {
  'use strict';
  const PI = Math.PI;
  const isPow2 = n => n >= 2 && (n & (n - 1)) === 0;

  // ---------- which pitches a row of numbers holds: the fast Fourier transform ----------
  // In place, for a length that is a power of two. Forward: X[k] = sum x[n] e^(-2 pi i k n / N). Inverse: the same with
  // the other sign, divided by N, so that inverse(forward(x)) = x. Bin k stands for the pitch k rate / N.
  const TABLES = new Map();
  function table(n) {
    let t = TABLES.get(n);
    if (!t) { t = { cos: new Float64Array(n / 2), sin: new Float64Array(n / 2) }; for (let k = 0; k < n / 2; k++) { t.cos[k] = Math.cos(2 * PI * k / n); t.sin[k] = Math.sin(2 * PI * k / n); } TABLES.set(n, t); }
    return t;
  }
  function fft(re, im, inverse = false) {
    const n = re.length;
    if (!isPow2(n) || im.length !== n) throw new RangeError('the transform needs two rows of the same length, a power of two');
    for (let i = 1, j = 0; i < n; i++) {                              // put the numbers in bit-reversed order
      let bit = n >> 1;
      for (; j & bit; bit >>= 1) j ^= bit;
      j ^= bit;
      if (i < j) { let t = re[i]; re[i] = re[j]; re[j] = t; t = im[i]; im[i] = im[j]; im[j] = t; }
    }
    const { cos, sin } = table(n), sign = inverse ? 1 : -1;
    for (let len = 2; len <= n; len <<= 1) {
      const half = len >> 1, step = n / len;
      for (let i = 0; i < n; i += len) for (let k = 0; k < half; k++) {
        const wr = cos[k * step], wi = sign * sin[k * step], a = i + k, b = a + half, xr = re[b] * wr - im[b] * wi, xi = re[b] * wi + im[b] * wr;
        re[b] = re[a] - xr; im[b] = im[a] - xi; re[a] += xr; im[a] += xi;
      }
    }
    if (inverse) for (let i = 0; i < n; i++) { re[i] /= n; im[i] /= n; }
  }

  // ---------- the noise at each pitch ----------
  // The middle one (median) of n numbers drawn from the distribution that noise power follows comes out smaller than
  // their mean by this factor: 1 - 1/2 + 1/3 - ... + 1/n, for odd n. It tends to ln 2.
  const medianBias = n => { let s = 0; for (let k = 1; k <= n; k++) s += (k % 2 ? 1 : -1) / k; return s; };
  // The usual noise power per hertz at each pitch from 0 to rate / 2 (one-sided: for steady noise, integrated over those
  // pitches it gives the mean square of the row). The row is cut into pieces of `piece` samples, each overlapping the
  // next by half and faded in and out (a Hann window). Each piece gives one estimate; the answer is the MEDIAN of the
  // estimates at each pitch, corrected by medianBias, because a mean would be pulled up by one loud moment, such as the
  // wave itself. An odd number of pieces is used. df is the spacing of the pitches.
  // It is an estimate of what the noise usually does, not a sum of what the row holds: a steady tone, which has the
  // same power in every piece, comes out 1 / medianBias too strong (cleaner allows for that), and a loud moment is
  // left out on purpose.
  function spectrum(x, rate, piece = 16384) {
    if (!isPow2(piece) || x.length < piece) throw new RangeError('the pieces must be a power of two long and no longer than the row');
    const win = Float64Array.from({ length: piece }, (_, i) => 0.5 - 0.5 * Math.cos(2 * PI * i / piece)), norm = rate * win.reduce((s, w) => s + w * w, 0);
    let pieces = Math.floor((x.length - piece) / (piece / 2)) + 1;
    if (pieces % 2 === 0) pieces--;
    const all = [], re = new Float64Array(piece), im = new Float64Array(piece), bins = piece / 2 + 1;
    for (let p = 0; p < pieces; p++) {
      const at = p * piece / 2, one = new Float64Array(bins);
      for (let i = 0; i < piece; i++) { re[i] = x[at + i] * win[i]; im[i] = 0; }
      fft(re, im);
      for (let k = 0; k < bins; k++) one[k] = (k === 0 || k === piece / 2 ? 1 : 2) * (re[k] * re[k] + im[k] * im[k]) / norm;
      all.push(one);
    }
    const power = new Float64Array(bins), column = new Float64Array(pieces), bias = medianBias(pieces);
    for (let k = 0; k < bins; k++) { for (let p = 0; p < pieces; p++) column[p] = all[p][k]; column.sort(); power[k] = column[pieces >> 1] / bias; }
    return { power, df: rate / piece, pieces };
  }
  // The middle value of each number's neighbourhood: itself and `reach` numbers on either side (fewer at the ends).
  function runningMedian(a, reach) {
    const out = new Float64Array(a.length);
    for (let k = 0; k < a.length; k++) { const part = Float64Array.from(a.subarray(Math.max(0, k - reach), Math.min(a.length, k + reach + 1))).sort(); out[k] = part[part.length >> 1]; }
    return out;
  }

  // ---------- cleaning ----------
  // The band kept: the one the discovery paper chose for its figure 1, "35-350 Hz". Each end fades over `lowFade` and
  // `highFade` hertz, centred on the end, so half the strength is kept at exactly 35 and 350 Hz. A sharp cut-off would
  // make every sudden thing in the recording ring for a long time.
  const BAND = { low: 35, high: 350, lowFade: 4, highFade: 20 };
  const fade = (f, lo, hi) => f <= lo ? 0 : f >= hi ? 1 : 0.5 - 0.5 * Math.cos(PI * (f - lo) / (hi - lo));
  const bandGain = (f, b = BAND) => fade(f, b.low - b.lowFade / 2, b.low + b.lowFade / 2) * (1 - fade(f, b.high - b.highFade / 2, b.high + b.highFade / 2));
  // A detector hums at pitches of its own: the mains (60 Hz in the United States, and its multiples), tones that are fed
  // in on purpose to calibrate it, and the ringing of the wires the mirrors hang from. A pitch counts as such a tone
  // when its power is more than `factor` times the median power of the pitches within `reach` hertz of it. Noise alone
  // seldom does that: with 15 pieces, at about 3 pitches in a million, so at one recording's band in two hundred.
  // (Counted on made-up noise by node tests/recording.check.js --long: 43 of 12 million pitches. Fifteen separate
  // pieces and a level known beforehand would give 0.4 in a million, but the pieces overlap by half and the level
  // beside a pitch is itself an estimate.)
  const TONE = { factor: 4, reach: 6 };
  // What to multiply each pitch of the spectrum by: bandGain, and at a tone also sqrt(floor / tone), which turns the
  // tone down to the level of the noise beside it and leaves a wave passing through that pitch nearly untouched.
  // A steady tone has the same power in every piece, so the median's correction, which is right for noise, makes it
  // look 1 / medianBias too strong: it is taken back out here.
  // Returns the gain at each pitch of the spectrum, the floor, and the tones found inside the band: [from, to, times],
  // the range of pitches and how many times the floor the strongest of them stood, in strength (not power).
  // Two things a narrow cut cannot do. It needs a second or two to take hold, so within about a second of either end
  // of a row a strong tone is not fully turned down. And the long transform spreads a little of a tone that does not
  // sit exactly on one of its pitches to the pitches beside the cut: well under 1% more noise for tones as strong as
  // the real ones (tests/recording.check.js measures both).
  function cleaner(spec, band = BAND, tone = TONE) {
    const { power, df } = spec, floor = runningMedian(power, Math.round(tone.reach / df)), gain = new Float64Array(power.length), tones = [], steady = medianBias(spec.pieces || 1);
    for (let k = 0; k < power.length; k++) {
      const keep = bandGain(k * df, band), loud = power[k] > tone.factor * floor[k], times = Math.sqrt(steady * power[k] / floor[k]);
      gain[k] = keep * (loud ? 1 / times : 1);
      if (!loud || !(keep > 0)) continue;
      const last = tones[tones.length - 1];
      if (last && k * df - last[1] <= df * 1.5) { last[1] = k * df; last[2] = Math.max(last[2], times); } else tones.push([k * df, k * df, times]);
    }
    return { gain, df, floor, tones };
  }
  // The gain between the pitches of the spectrum: a straight line from one to the next.
  const gainAt = clean => f => { const u = f / clean.df, k = Math.min(clean.gain.length - 2, Math.floor(u)); return clean.gain[k] + (clean.gain[k + 1] - clean.gain[k]) * (u - k); };
  // Multiply every pitch of a row by gain(f), a number that is never negative. Nothing is moved in time by this: each
  // pitch keeps its timing and only its strength changes. The row must be a power of two long. Its first and last
  // `taper` seconds are faded first, because the transform treats the row as a loop and a jump at the seam would ring.
  function filter(x, rate, gain, taper = 0) {
    const n = x.length, re = Float64Array.from(x), im = new Float64Array(n), edge = Math.min(n >> 1, Math.round(taper * rate));
    for (let i = 0; i < edge; i++) { const w = 0.5 - 0.5 * Math.cos(PI * i / edge); re[i] *= w; re[n - 1 - i] *= w; }
    fft(re, im);
    for (let k = 0; k <= n / 2; k++) { const g = gain(k * rate / n); re[k] *= g; im[k] *= g; if (k && k < n / 2) { re[n - k] *= g; im[n - k] *= g; } }
    fft(re, im, true);
    return re;
  }
  // A whole recording cleaned: its noise spectrum, the tones found, and the cleaned row.
  function clean(x, rate, { piece = 16384, band = BAND, tone = TONE, taper = 0.5 } = {}) {
    const spec = spectrum(x, rate, piece), c = cleaner(spec, band, tone);
    return { h: filter(x, rate, gainAt(c), taper), tones: c.tones, spec, cleaner: c };
  }
  const rms = (x, from = 0, to = x.length) => { let s = 0; for (let i = from; i < to; i++) s += x[i] * x[i]; return Math.sqrt(s / (to - from)); };
  // The sample furthest from zero in x[from] ... x[to - 1]: where it is and its value.
  function tallest(x, from = 0, to = x.length) {
    let k = from;
    for (let i = from; i < to; i++) if (Math.abs(x[i]) > Math.abs(x[k])) k = i;
    return { k, v: x[k] };
  }

  // ---------- one detector against the other ----------
  // How many samples later the wave stands in row a than in row b: the shift `lag` (from -reach to reach) for which
  // a[i + lag] and sign x b[i], for i from `from` to `to - 1`, are most alike. Alike is measured by their correlation,
  // from -1 to 1. `fine` is the top of the parabola through the best shift and its two neighbours, which places the
  // delay between whole samples. sign = -1 compares a with b turned upside down. A shift at which one of the two
  // stretches is nothing but zeros has no likeness and is passed over; if that is so at every shift, lag is 0 and
  // corr is NaN.
  function delay(a, b, from, to, reach, sign = 1) {
    if (!(from - reach >= 0 && to + reach <= a.length && to <= b.length && to > from)) throw new RangeError('the stretch and its shifts must lie inside both rows');
    const corr = new Float64Array(2 * reach + 1);
    let best = -1;
    for (let lag = -reach; lag <= reach; lag++) {
      let ab = 0, aa = 0, bb = 0;
      for (let i = from; i < to; i++) { const u = a[i + lag], v = b[i]; ab += u * v; aa += u * u; bb += v * v; }
      corr[lag + reach] = aa > 0 && bb > 0 ? sign * ab / Math.sqrt(aa * bb) : -Infinity;
      if (corr[lag + reach] > (best < 0 ? -Infinity : corr[best])) best = lag + reach;
    }
    if (best < 0) return { lag: 0, fine: 0, corr: NaN, edge: true };
    const lag = best - reach, edge = best === 0 || best === 2 * reach, bend = edge ? 0 : corr[best - 1] - 2 * corr[best] + corr[best + 1];
    return { lag, fine: bend < 0 && Number.isFinite(bend) ? lag + 0.5 * (corr[best - 1] - corr[best + 1]) / bend : lag, corr: corr[best], edge };
  }
  // The two rows as one: b, and a moved `lag` samples earlier and multiplied by sign, averaged. The wave adds up; the
  // noise of two detectors does not, so it comes out weaker. Where a has no sample to give, the answer is 0.
  function together(a, b, lag, sign = 1) {
    const out = new Float64Array(b.length);
    for (let i = 0; i < b.length; i++) { const j = i + lag; out[i] = j >= 0 && j < a.length ? (b[i] + sign * a[j]) / 2 : 0; }
    return out;
  }

  // ---------- where the wave stands clear of the noise ----------
  // In a chirp every half-swing is shorter than the one before. Noise adds sign changes of its own, a millisecond or
  // two apart, wherever the wave is no taller than the noise. So walk back in time from the last sign change and keep
  // going while each half-swing is at least `ratio` times as long as the one after it. The first one that is not marks
  // where the noise breaks in. The sign change at that border is one of the noise's pair, so it is left out too. When
  // this rule was chosen, a wave of known chirp mass hidden in the same noise read 3 Suns too light with it, in the
  // middle of many tries, and about 1 Sun too heavy without it. tools/gw150914-build.js keeps the count for the
  // rule as it stands (facts.trials in the built file). Returns the sign changes of the clear run.
  const CLEAR_RATIO = 0.5;
  function clearRun(times, ratio = CLEAR_RATIO) {
    let i = times.length - 2;
    if (i < 0) return times.slice();
    while (i > 0 && times[i] - times[i - 1] >= ratio * (times[i + 1] - times[i])) i--;
    return times.slice(i > 0 ? i + 1 : 0);
  }

  // ---------- everything read off a stored recording ----------
  // The shape of a stored recording (data/gw150914.js): { rate, unit, h1: [...], l1: [...] }, two rows of whole numbers
  // that are strain in units of `unit`, taken at the same moments, with the wave somewhere in the middle.
  const READ = { before: 0.2, after: 0.03, reach: 0.015, margin: 0.5, minSwings: 6, quiet: 0.5 };
  // Steps, all from the stored numbers:
  //   1. the tallest swing of the second row (Livingston, where the wave arrived first);
  //   2. the delay of the first row (Hanford) against the second turned upside down, from `before` seconds before that
  //      swing to `after` seconds after it, trying shifts up to `reach` seconds either way;
  //   3. both rows as one (together), and its tallest swing: every time below is counted from that moment;
  //   4. the sign changes up to the one that ends the tallest swing, the clear run of them, and the straight line
  //      through the run's half-swings (weigh: null when the run is too short, or when its line does not fall, so
  //      that it gives no mass);
  //   5. the pitch at the tallest swing, from the sign changes on either side of it: the last half-swing of the run;
  //   6. the noise: the root mean square of each row more than `quiet` seconds away from the tallest swing.
  // sign = -1 says the first detector records the wave upside down compared with the second, as Hanford does.
  function read(store, { sign = -1, opts = READ } = {}) {
    const rate = store.rate, h = Float64Array.from(store.h1, v => v * store.unit), l = Float64Array.from(store.l1, v => v * store.unit), n = l.length, at = s => Math.round(s * rate);
    const edge = at(opts.margin), topL = tallest(l, edge, n - edge), d = delay(h, l, topL.k - at(opts.before), topL.k + at(opts.after), at(opts.reach), sign);
    const both = together(h, l, d.lag, sign), top = tallest(both, edge, n - edge), topH = tallest(h, edge, n - edge), t0 = -top.k / rate;
    const all = Waves.zeroCrossings(both, rate, t0), before = all.filter(t => t <= 0), next = all.find(t => t > 0), last = before[before.length - 1];
    const run = clearRun(next === undefined ? before : [...before, next]), swings = Waves.swingFrequencies(run), line = swings.length >= opts.minSwings ? Waves.weighBySwings(swings) : null;
    const quiet = x => { const a = top.k - at(opts.quiet), b = top.k + at(opts.quiet); let s = 0, m = 0; for (let i = edge; i < n - edge; i++) if (i < a || i >= b) { s += x[i] * x[i]; m++; } return Math.sqrt(s / m); };
    return {
      rate, n, h, l, both, t0, sign,
      lag: d.lag, delay: d.fine / rate, alike: d.corr,
      top: { k: top.k, strain: Math.abs(top.v) }, topH: { t: (topH.k - top.k) / rate, strain: Math.abs(topH.v) }, topL: { t: (topL.k - top.k) / rate, strain: Math.abs(topL.v) },
      crossings: all, run, swings, weigh: line && Number.isFinite(line.chirpDet) && Number.isFinite(line.tc) ? line : null,
      peakPitch: next !== undefined && last !== undefined ? 0.5 / (next - last) : NaN, around: [last, next],
      noise: { h: quiet(h), l: quiet(l), both: quiet(both) },
    };
  }

  // ---------- a model wave against the recording ----------
  // The model as the recording would hold it. Two rows of `n` numbers at `rate` a second with the model's loudest
  // moment at sample k0: c is the wave itself as seen facing the orbit, s the same wave a quarter of a swing later.
  // Any mix a c + b s is the wave at another phase and strength. Both are passed through the same band as the
  // recording. The model's first `fadeIn` seconds in the rows are faded in: a wave that starts suddenly holds every
  // pitch at once, and the band would turn that into a ringing that is not part of the model.
  // `gain`, if given, is used in place of the band: the tool that prepares a recording passes a detector's whole
  // cleaning, so that a wave it hides in the noise is treated exactly as the real one was.
  const FIT = { n: 8192, k0: 6144, fadeIn: 0.1, before: 0.2, after: 0.03, reach: 0.03 };
  function template(mod, rate, { n = FIT.n, k0 = FIT.k0, fadeIn = FIT.fadeIn, band = BAND, gain = null } = {}) {
    if (!(rate > 2 * mod.ring.f)) return null;                         // the row cannot hold this model's highest pitch
    const c = new Float64Array(n), s = new Float64Array(n), out = [], ramp = fadeIn * rate, first = Math.max(0, Math.ceil(k0 + mod.tStart * rate));
    for (let i = first; i < n; i++) {
      const t = (i - k0) / rate;
      if (t > mod.tEnd) break;
      mod.fill(t, out);
      const w = i - first < ramp ? 0.5 - 0.5 * Math.cos(PI * (i - first) / ramp) : 1;
      c[i] = w * out[2] * Math.cos(out[1]); s[i] = w * out[2] * Math.sin(out[1]);
    }
    const g = gain || (f => bandGain(f, band));
    return { c: filter(c, rate, g), s: filter(s, rate, g), k0, rate };
  }
  // The best copy of the template in the row d. The template's loudest moment is tried at every sample from
  // kd - reach to kd + reach. At each place the mix a c + b s that comes closest to d (least squares) is found, over
  // the samples from `from` before the loudest moment to `to` after it. `rho` is the correlation between d and that best
  // mix: 1 if the model accounts for every swing of the recording there, near 0 if it accounts for none.
  // Returns the best place: rho, shift (samples from kd to the model's loudest moment), a, b, and amp = hypot(a, b),
  // which is how many times taller the recording's wave is than the model's. Only places where the whole stretch
  // lies inside both rows are tried: a mix of two rows can be made to pass through any two or three samples, so a
  // stretch cut short would give a match that means nothing. Returns null when no place can be tried.
  function match(d, kd, tpl, from, to, reach) {
    let best = null;
    if (tpl.k0 - from < 0 || tpl.k0 + to >= tpl.c.length) return null;
    for (let shift = -reach; shift <= reach; shift++) {
      if (kd + shift - from < 0 || kd + shift + to >= d.length) continue;
      let cc = 0, ss = 0, cs = 0, dc = 0, ds = 0, dd = 0;
      for (let j = -from; j <= to; j++) {
        const x = d[kd + shift + j], c = tpl.c[tpl.k0 + j], s = tpl.s[tpl.k0 + j];
        cc += c * c; ss += s * s; cs += c * s; dc += x * c; ds += x * s; dd += x * x;
      }
      const det = cc * ss - cs * cs;
      if (!(det > 0 && dd > 0)) continue;
      const a = (dc * ss - ds * cs) / det, b = (ds * cc - dc * cs) / det, rho = Math.sqrt(Math.max(0, (a * dc + b * ds) / dd));
      if (!best || rho > best.rho) best = { rho, shift, a, b, amp: Math.hypot(a, b) };
    }
    return best;
  }
  // A row read between its samples, by a straight line from one to the next; 0 outside the row.
  const between = (row, u) => { const k = Math.floor(u), w = u - k, last = row.length - 1; return k < 0 || k > last ? 0 : k === last ? (w ? 0 : row[k]) : row[k] + (row[k + 1] - row[k]) * w; };
  // The model `mod` fitted to what `read` returned: the match of the two rows as one, with the times in seconds.
  // Returns null when the recording's rate cannot hold the model, or when the recording is too short around its
  // tallest swing for the stretch compared.
  function fit(rec, mod, opts = FIT) {
    const tpl = template(mod, rec.rate, opts);
    if (!tpl) return null;
    const at = s => Math.round(s * rec.rate), m = match(rec.both, rec.top.k, tpl, at(opts.before), at(opts.after), at(opts.reach));
    if (!m) return null;
    // the fitted wave at time t (seconds from the recording's tallest swing), read from the template's rows
    const wave = t => { const u = (t - m.shift / rec.rate) * rec.rate + tpl.k0; return m.a * between(tpl.c, u) + m.b * between(tpl.s, u); };
    return { rho: m.rho, shift: m.shift / rec.rate, amp: m.amp, a: m.a, b: m.b, from: -opts.before, to: opts.after, wave, tpl };
  }
  // The total mass, in steps of `step` Suns between lo and hi, at which the model fits the recording best, keeping the
  // ratio of the two masses and the distance of `like`. The match is worked out for every step: no shortcut is taken,
  // because nothing says the match has a single peak. `scan` holds every step tried: total, match, chirp mass as received.
  function bestTotal(rec, like, { lo = 40, hi = 130, step = 0.5 } = {}) {
    const share = like.m1 / (like.m1 + like.m2), steps = Math.round((hi - lo) / step), scan = [];
    let best = null;
    for (let i = 0; i <= steps; i++) {
      const total = lo + i * step, m1 = Number((total * share).toFixed(1)), m2 = Number((total * (1 - share)).toFixed(1)), mod = Waves.model({ m1, m2, D: like.D }), f = fit(rec, mod);
      if (!f) continue;
      scan.push({ total, rho: f.rho, chirpDet: mod.chirpDet });
      if (!best || f.rho > best.rho) best = { m1, m2, D: like.D, rho: f.rho, amp: f.amp, shift: f.shift, chirpDet: mod.chirpDet, totalDet: mod.totalDet };
    }
    return { ...best, scan };
  }

  // ---------- a wave given as samples: a full solution of Einstein's equations ----------
  // The shape of a stored wave (`full` in data/gw150914.js): { rate, first, unit, x: [...] }, whole numbers that are
  // strain in units of `unit`, `rate` of them a second, the first of them `first` seconds from the wave's own loudest
  // moment (before it, so negative). `total` is the total mass as received, in Suns, that the wave's times are set for.
  // The file does not hold it: lib/waves.js does, with the rest of the published numbers.
  // Einstein's equations for empty space have no scale of their own. One solution for two black holes serves any total
  // mass, with every time stretched in proportion. That is what `total` does in the functions below: asked for a total
  // other than the wave's own, they stretch its times by the ratio of the two. (The height changes in proportion too,
  // but every fit here finds the height for itself.)
  const wave = (store, total) => ({ rate: store.rate, first: store.first, total, x: Float64Array.from(store.x, v => v * store.unit) });
  // The smooth curve through four neighbours in a row, read a share w of the way from the second to the third.
  const bend = (p0, p1, p2, p3, w) => p1 + 0.5 * w * (p2 - p0 + w * (2 * p0 - 5 * p1 + 4 * p2 - p3 + w * (3 * (p1 - p2) + p3 - p0)));
  // A row read between its samples by that curve; 0 outside the row. For a wave with 16 or more samples to its fastest
  // swing, as here, it stays within a thousandth of the tallest swing of the exact in-between value.
  const cubic = (row, u) => { const k = Math.floor(u), last = row.length - 1; if (k < 0 || u > last) return 0; const at = i => row[i < 0 ? 0 : i > last ? last : i]; return bend(at(k - 1), row[k], at(k + 1), at(k + 2), u - k); };
  // Every pitch of a row a quarter of a swing later: a cosine comes out as the sine, whatever its pitch. The row must
  // be a power of two long. A steady offset and the one pitch at half the rate have no "later" and are dropped.
  function quarter(x) {
    const n = x.length, re = Float64Array.from(x), im = new Float64Array(n);
    fft(re, im);
    re[0] = im[0] = re[n / 2] = im[n / 2] = 0;
    for (let k = 1; k < n / 2; k++) { const a = re[k], b = im[k], c = re[n - k], d = im[n - k]; re[k] = b; im[k] = -a; re[n - k] = -d; im[n - k] = c; }
    fft(re, im, true);
    return re;
  }
  // The wave as the recording would hold it for a total mass of `total`: the two rows that `template` makes for the
  // page's model (c: the wave; s: the same a quarter of a swing later), `n` numbers at `rate` a second with the wave's
  // loudest moment at sample k0, its first `fadeIn` seconds faded in, passed through the band (or through `gain`).
  function sampled(wv, rate, { n = FIT.n, k0 = FIT.k0, fadeIn = FIT.fadeIn, band = BAND, gain = null, total = wv.total } = {}) {
    const c = new Float64Array(n), last = wv.x.length - 1, ramp = fadeIn * rate, scale = wv.total / total;
    let first = -1;
    for (let i = 0; i < n; i++) {
      const u = ((i - k0) / rate * scale - wv.first) * wv.rate;      // where this moment lies in the wave's own row
      if (u < 0 || u > last) continue;
      if (first < 0) first = i;
      c[i] = (i - first < ramp ? 0.5 - 0.5 * Math.cos(PI * (i - first) / ramp) : 1) * cubic(wv.x, u);
    }
    const g = gain || (f => bandGain(f, band));
    return { c: filter(c, rate, g), s: filter(quarter(c), rate, g), k0, rate };
  }
  // The pitch such a pair of rows has at sample k, from how fast the pair turns from c to s, and its strength there.
  function pitchAt(tpl, k) {
    const { c, s } = tpl, i = Math.max(1, Math.min(c.length - 2, Math.round(k)));
    let turn = Math.atan2(s[i + 1], c[i + 1]) - Math.atan2(s[i - 1], c[i - 1]);
    turn -= 2 * PI * Math.round(turn / (2 * PI));
    return { f: turn * tpl.rate / (4 * PI), strength: Math.hypot(c[i], s[i]) };
  }
  // The wave, at a total mass of `total`, fitted to what `read` returned: the same match as `fit` makes for the page's
  // model, over the same stretch of time. Returns null when the recording is too short around its tallest swing.
  function fitWave(rec, wv, { total = wv.total, opts = FIT, tpl = sampled(wv, rec.rate, { ...opts, total }) } = {}) {
    const at = s => Math.round(s * rec.rate), m = match(rec.both, rec.top.k, tpl, at(opts.before), at(opts.after), at(opts.reach));
    if (!m) return null;
    const wave = t => { const u = (t - m.shift / rec.rate) * rec.rate + tpl.k0; return m.a * between(tpl.c, u) + m.b * between(tpl.s, u); };
    return { total, rho: m.rho, shift: m.shift / rec.rate, amp: m.amp, a: m.a, b: m.b, from: -opts.before, to: opts.after, wave, tpl };
  }
  // The total mass, in steps of `step` Suns from lo to hi, at which the wave fits the recording best. Every step is
  // tried, as in bestTotal. `scan` holds each one: total, match. `made`, if given, is a Map in which the stretched
  // waves are kept from one call to the next, for a caller that weighs many recordings at the same rate.
  const SCALE = { lo: 55, hi: 100, step: 0.5 };
  function bestScale(rec, wv, { lo = SCALE.lo, hi = SCALE.hi, step = SCALE.step, made = new Map() } = {}) {
    const steps = Math.round((hi - lo) / step), scan = [];
    let best = null;
    for (let i = 0; i <= steps; i++) {
      const total = lo + i * step;
      if (!made.has(total)) made.set(total, sampled(wv, rec.rate, { total }));
      const f = fitWave(rec, wv, { total, tpl: made.get(total) });
      if (!f) continue;
      scan.push({ total, rho: f.rho });
      if (!best || f.rho > best.rho) best = { total, rho: f.rho, amp: f.amp, shift: f.shift };
    }
    return { ...best, scan };
  }
  // A recording that holds the wave and nothing else: what `fit` and `bestTotal` need of one, so that the page's model
  // can be fitted to a full solution with no noise in the way.
  function alone(wv, rate, { total = wv.total } = {}) {
    const both = sampled(wv, rate, { total }).c;
    return { rate, both, top: { k: tallest(both).k } };
  }
  // The straight line of the page's "Weigh it" through the wave as it is, with no noise and no cleaning: its sign
  // changes up to the one that ends its tallest swing, the last `count` of them (0: all; with `first`, the first
  // `count` in their place: the wave's slow end), with every time stretched for `total` and counted from the wave's
  // tallest sample. `changes` says how many sign changes there are to choose from; weigh is null for fewer than 3;
  // `top` is the tallest sample: its place in the stored row and its height as stored.
  function lineThrough(wv, { count = 0, total = wv.total, first = false } = {}) {
    const top = tallest(wv.x), scale = total / wv.total, all = Waves.zeroCrossings(wv.x, wv.rate, -top.k / wv.rate).map(t => t * scale);
    const before = all.filter(t => t <= 0), next = all.find(t => t > 0), upTo = next === undefined ? before : [...before, next];
    const run = !count ? upTo : first ? upTo.slice(0, count) : upTo.slice(-count), swings = Waves.swingFrequencies(run);
    return { run, swings, weigh: swings.length >= 2 ? Waves.weighBySwings(swings) : null, changes: upTo.length, top: { k: top.k, strain: Math.abs(top.v) } };
  }

  // ---------- the recording as sound ----------
  // Numbers between -1 and 1 for a loudspeaker that plays `out` of them a second, from the samples x[from] ... x[to - 1].
  //   plus   every pitch raised by this many hertz (0 = as recorded). The timing is unchanged. It must be a whole number
  //          of the pitch steps of the transform used, which are rate / N wide (N: the next power of two).
  // Done exactly, with the transform: the stretch is faded in and out over `fade` seconds, each pitch is moved up by
  // `plus`, and the row is filled in to `fine` times as many samples, all of them on the one smooth curve that holds no
  // pitch above half the old rate. From there to the loudspeaker's own rate a cubic through four neighbours is close
  // enough. Only the loudness is chosen: the tallest swing reaches `peak`.
  // Two things are the caller's to see to. `out` must be more than twice the highest pitch that the stretch holds,
  // plus `plus`: nothing here checks that, and a loudspeaker rate too low for a pitch plays a false one. And a steady
  // offset and the one pitch at exactly half the row's rate are dropped, which a cleaned recording does not hold anyway.
  function sound(x, rate, { from = 0, to = x.length, out = 48000, plus = 0, peak = 0.9, fade: edge = 0.02, fine = 8 } = {}) {
    const len = to - from;
    if (!(len > 8 && from >= 0 && to <= x.length)) throw new RangeError('the stretch must lie inside the row');
    let n = 2; while (n < len) n *= 2;
    const df = rate / n, move = plus / df;
    if (!(plus >= 0 && Math.abs(move - Math.round(move)) < 1e-9)) throw new RangeError(`the pitch can be raised by whole steps of ${df} Hz, not by ${plus} Hz`);
    const re = new Float64Array(n), im = new Float64Array(n), nEdge = Math.min(len >> 1, Math.round(edge * rate));
    for (let i = 0; i < len; i++) re[i] = x[from + i];
    for (let i = 0; i < nEdge; i++) { const w = 0.5 - 0.5 * Math.cos(PI * i / nEdge); re[i] *= w; re[len - 1 - i] *= w; }
    fft(re, im);
    const big = n * fine, Re = new Float64Array(big), Im = new Float64Array(big), shift = Math.round(move);
    // keep the pitches above zero only, each one moved up, at twice the strength: the real part of the result is the row
    for (let k = 1; k < n / 2; k++) { const j = k + shift; if (j < big / 2) { Re[j] = 2 * re[k] * fine; Im[j] = 2 * im[k] * fine; } }
    fft(Re, Im, true);
    const hi = rate * fine, count = Math.floor(len / rate * out), data = new Float32Array(count);
    let top = 0;
    for (let i = 0; i < count; i++) {
      const u = i * hi / out, k = Math.floor(u), v = bend(Re[Math.max(0, k - 1)], Re[k], Re[Math.min(big - 1, k + 1)], Re[Math.min(big - 1, k + 2)], u - k);
      data[i] = v; if (Math.abs(v) > top) top = Math.abs(v);
    }
    const gain = top > 0 ? peak / top : 0;
    for (let i = 0; i < count; i++) data[i] *= gain;
    return { data, rate: out, seconds: count / out, gain, plus };
  }

  return {
    fft, medianBias, spectrum, runningMedian, BAND, fade, bandGain, TONE, cleaner, gainAt, filter, clean, rms, tallest,
    delay, together, CLEAR_RATIO, clearRun, READ, read, FIT, template, match, between, fit, bestTotal,
    wave, cubic, quarter, sampled, pitchAt, fitWave, SCALE, bestScale, alone, lineThrough, sound,
  };
});

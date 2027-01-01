// The long chirp of two light stars, and how to find one in a detector's recording: the wave's pitch against time from the
// first corrections of relativity, a recording made even in loudness at every pitch, the picture of pitch against time,
// the matched filter that LIGO and Virgo search with, and the chirp as a tone.
// Pure functions, no DOM. lib/kerr.js, lib/waves.js and lib/recording.js must be loaded first.
// Browser: <script src="../lib/chirp.js"> defines globalThis.Chirp.   Node: require('../lib/chirp.js').
// Check of this file: node tests/chirp.check.js
//
// Units: masses in Suns as received (stretched by the redshift), pitches in hertz, times in seconds.
// `eta` is m1 m2 / (m1 + m2)^2: 1/4 for equal stars, less for unequal ones. The stars are taken not to spin.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./waves.js'), require('./recording.js')); else root.Chirp = factory(root.Waves, root.Recording);
})(typeof globalThis !== 'undefined' ? globalThis : this, function (Waves, Recording) {
  'use strict';
  const PI = Math.PI, EULER = 0.5772156649015329;       // Euler's constant

  const PAPERS = {
    phase: { who: 'Buonanno, Iyer, Ochsner, Pan and Sathyaprakash 2009', where: 'Physical Review D 80, 084043', title: 'Comparison of post-Newtonian templates for compact binary inspiral signals in gravitational-wave detectors', href: 'https://arxiv.org/abs/0907.0700' },
    search: { who: 'Allen, Anderson, Brady, Brown and Creighton 2012', where: 'Physical Review D 85, 122006', title: 'FINDCHIRP: an algorithm for detection of gravitational waves from inspiraling compact binaries', href: 'https://arxiv.org/abs/gr-qc/0509116' },
    data: { who: 'Abbott et al. 2021 (LIGO and Virgo)', where: 'SoftwareX 13, 100658', title: 'Open data from the first and second observing runs of Advanced LIGO and Advanced Virgo', href: 'https://arxiv.org/abs/1912.11716' },
  };

  // ---------- the wave ----------
  // The phase of the wave at each pitch: the "TaylorF2" formula, corrections up to (v/c)^7 (Buonanno et al. 2009, equation
  // 3.18). v is the speed of one star past the other as a fraction of light speed.
  function terms(eta) {
    const e2 = eta * eta, vLast = 1 / Math.sqrt(6);     // the speed at the last stable orbit: only sets a constant
    return {
      p2: 20 / 9 * (743 / 336 + 11 / 4 * eta), p3: -16 * PI, p4: 10 * (3058673 / 1016064 + 5429 / 1008 * eta + 617 / 144 * e2),
      p5: PI * (38645 / 756 - 65 / 9 * eta), vLast,
      p6: 11583231236531 / 4694215680 - 640 / 3 * PI * PI - 6848 / 21 * EULER + eta * (-15737765635 / 3048192 + 2255 / 12 * PI * PI) + 76055 / 1728 * e2 - 127825 / 1296 * e2 * eta, l6: -6848 / 21,
      p7: PI * (77096675 / 254016 + 378515 / 1512 * eta - 74045 / 756 * e2),
    };
  }
  const totalSec = (chirpDet, eta) => chirpDet / eta ** 0.6 * Waves.SUN_S;                                // the total mass as a time: G M / c^3
  function phase(chirpDet, eta, f, k = terms(eta)) {
    const v = Math.cbrt(PI * totalSec(chirpDet, eta) * f), v2 = v * v, v3 = v2 * v, v5 = v2 * v3;
    return 3 / (128 * eta * v5) * (1 + k.p2 * v2 + k.p3 * v3 + k.p4 * v2 * v2 + k.p5 * v5 * (1 + 3 * Math.log(v / k.vLast)) + (k.p6 + k.l6 * Math.log(4 * v)) * v3 * v3 + k.p7 * v5 * v2) - PI / 4;
  }
  // How long before the end the wave passes pitch f: how fast its phase changes with pitch, over 2 pi.
  function before(chirpDet, eta, f) { const d = f * 1e-4, k = terms(eta); return -(phase(chirpDet, eta, f + d, k) - phase(chirpDet, eta, f - d, k)) / (4 * PI * d); }
  // The pitch `t` seconds before the end, from fLow up to fTop.
  function pitchBefore(chirpDet, eta, t, fLow = 5, fTop = 1000) {
    let lo = Math.log(fLow), hi = Math.log(fTop);
    for (let i = 0; i < 50; i++) { const mid = (lo + hi) / 2; if (before(chirpDet, eta, Math.exp(mid)) > t) lo = mid; else hi = mid; }
    return Math.exp((lo + hi) / 2);
  }

  // ---------- the recording made ready ----------
  // Detectors are far noisier at some pitches than at others. Dividing each pitch by the usual noise there makes the row
  // "white": every pitch as loud as the next, so what stands out is not noise. `cut`: { at, half, soft } blanks a crackle:
  // nothing left within `half` seconds of `at`, fading back over `soft`. Low rumble goes first, or the cut would ring.
  // Returns the row at a slower `rate`, 1 being the usual size of its noise, and the noise at pitches `df` apart
  // (strain per root hertz, from 0 hertz up).
  const READY = { rate: 1024, piece: 16384, low: [24, 32], high: [480, 505], taper: 0.4 };
  function whiten(x, rate, { cut = null, opts = READY, seconds = 16 } = {}) {
    const calm = Recording.filter(x, rate, f => Recording.fade(f, 18, 26), 0.25), n = x.length;
    if (cut) for (let i = 0; i < n; i++) calm[i] *= Recording.fade(Math.abs(i / rate - cut.at), cut.half, cut.half + cut.soft);
    // the usual noise, from pieces that do not touch the cut
    const { piece } = opts, win = Float64Array.from({ length: piece }, (_, i) => Math.sin(PI * (i + 0.5) / piece) ** 2), norm = rate * win.reduce((s, w) => s + w * w, 0), all = [];
    for (let at = 0; at + piece <= n; at += piece / 4) {
      if (cut && at / rate < cut.at + cut.half + cut.soft && (at + piece) / rate > cut.at - cut.half - cut.soft) continue;
      const re = new Float64Array(piece), im = new Float64Array(piece); for (let i = 0; i < piece; i++) re[i] = calm[at + i] * win[i];
      Recording.fft(re, im); all.push(Float64Array.from({ length: piece / 2 + 1 }, (_, k) => 2 * (re[k] * re[k] + im[k] * im[k]) / norm));
    }
    if (all.length % 2 === 0) all.pop();
    const df = rate / piece, bias = Recording.medianBias(all.length), power = Float64Array.from({ length: Math.ceil(opts.rate / 2 / df) + 1 }, (_, k) => Float64Array.from(all, p => p[k]).sort()[all.length >> 1] / bias);
    const powerAt = f => { const u = f / df, k = Math.min(power.length - 2, Math.floor(u)); return power[k] + (power[k + 1] - power[k]) * (u - k); };
    // to the slower rate by keeping only the pitches it can hold
    const re = Float64Array.from(calm), im = new Float64Array(n), edge = Math.round(opts.taper * rate);
    for (let i = 0; i < edge; i++) { const w = Recording.fade(i, 0, edge); re[i] *= w; re[n - 1 - i] *= w; }
    Recording.fft(re, im);
    const m = n * opts.rate / rate, R = new Float64Array(m), I = new Float64Array(m);
    for (let k = 1; k < m / 2; k++) {
      const f = k * rate / n, g = Recording.fade(f, ...opts.low) * (1 - Recording.fade(f, ...opts.high)) / Math.sqrt(powerAt(f) * opts.rate / 2) * opts.rate / rate;
      R[k] = re[k] * g; I[k] = im[k] * g; R[m - k] = R[k]; I[m - k] = -I[k];
    }
    Recording.fft(R, I, true);
    return { rate: opts.rate, x: R.slice(0, seconds * opts.rate), noise: Float64Array.from(power, Math.sqrt), df, pieces: all.length };
  }

  // A stored recording (data/gw170817.js) as working rows: { rate, n, rows: { h1, l1 }, noise: { h1, l1 }, df, end }.
  // `end`: seconds from the start of the row to the published moment of the merger.
  const load = store => ({
    rate: store.rate, n: store.h1.length, end: store.end, df: store.noise.df,
    rows: { h1: Float64Array.from(store.h1, v => v * store.step), l1: Float64Array.from(store.l1, v => v * store.step) },
    noise: { h1: Float64Array.from(store.noise.h1, v => v * store.noise.unit), l1: Float64Array.from(store.noise.l1, v => v * store.noise.unit) },
  });

  // ---------- the picture: how loud each pitch is at each moment ----------
  // For each of `rows` pitches (evenly spaced in octaves) the row is kept only near that pitch, in a band 1/q of it wide,
  // and its strength read off at `cols` moments. 1 is the usual strength of the noise. Yields after each pitch.
  function* picturing(x, rate, { cols = 480, rows = 120, fMin = 30, fMax = 480, q = 60, from = 0, to = x.length / rate } = {}) {
    const n = x.length, Re = Float64Array.from(x), Im = new Float64Array(n), grid = new Float32Array(cols * rows), freqs = Float64Array.from({ length: rows }, (_, r) => fMin * (fMax / fMin) ** (r / (rows - 1)));
    Recording.fft(Re, Im);
    for (let r = 0; r < rows; r++) {
      const f = freqs[r], wide = f / q, re = new Float64Array(n), im = new Float64Array(n); let sum = 0;
      for (let k = Math.max(1, Math.floor((f - 5 * wide) * n / rate)), k1 = Math.min(n / 2 - 1, Math.ceil((f + 5 * wide) * n / rate)); k <= k1; k++) { const u = (k * rate / n - f) / wide, g = Math.exp(-0.5 * u * u); re[k] = Re[k] * g; im[k] = Im[k] * g; sum += g * g; }
      Recording.fft(re, im, true);
      const usual = Math.sqrt(2 * sum / n);             // what white noise of size 1 leaves in this band, as the root mean square of the strength below
      for (let c = 0; c < cols; c++) { const i = Math.min(n - 1, Math.max(0, Math.round((from + (to - from) * (c + 0.5) / cols) * rate))); grid[r * cols + c] = 2 * Math.hypot(re[i], im[i]) / (usual * Math.SQRT2); }
      yield { grid, cols, rows, freqs, from, to, done: r === rows - 1 };
    }
  }
  function picture(x, rate, options) { let last = null; for (const p of picturing(x, rate, options)) last = p; return last; }

  // ---------- the matched filter ----------
  // Slide the expected wave along the recording and add up how well they agree, each pitch counting by how quiet the
  // detector is there. The score is that sum in units of what noise alone usually gives (rho in the papers). It is worked
  // out at every moment at once with the Fourier transform. `band`: the pitches used. At 50 hertz a wave like this one
  // has about 14 seconds to go, and the lightest pair on the slider 15: no more than the stored row holds before the end.
  const SEARCH = { band: [50, 480], near: 0.2, apart: 0.0107 };        // near: seconds either side of the published end; apart: a little more than light needs from one detector to the other
  function searcher(rec, { eta = 0.25, opts = SEARCH } = {}) {
    const { rate, n } = rec, df = rate / n, k0 = Math.ceil(opts.band[0] / df), k1 = Math.floor(opts.band[1] / df), keys = Object.keys(rec.rows), k = terms(eta), use = {};
    for (const key of keys) {
      const re = Float64Array.from(rec.rows[key]), im = new Float64Array(n), noise = rec.noise[key], w = new Float64Array(n / 2); let sum = 0;
      Recording.fft(re, im);
      for (let i = k0; i <= k1; i++) { const f = i * df, u = f / rec.df, j = Math.floor(u), a = noise[j] + (noise[j + 1] - noise[j]) * (u - j); w[i] = f ** (-7 / 6) / a; sum += w[i] * w[i]; }
      use[key] = { re, im, w, scale: Math.sqrt(2 * n / sum) };
    }
    const re = new Float64Array(n), im = new Float64Array(n), cos = new Float64Array(n / 2), sin = new Float64Array(n / 2), at = Math.round(rec.end * rate), reach = Math.round(opts.near * rate), gap = Math.ceil(opts.apart * rate);
    // the best moment: for one detector its highest score, for two the pair of moments, no farther apart than `gap`, that is highest together
    const from = Math.max(1, at - reach), to = Math.min(n - 2, at + reach), heights = {};
    const best = keys => {
      const [a, b] = keys.map(k => heights[k]), top = { score: 0, i: from, j: from };
      for (let i = from; i <= to; i++) { if (!b) { if (a[i] > top.score) { top.score = a[i]; top.i = i; } continue; } for (let j = Math.max(1, i - gap); j <= Math.min(n - 2, i + gap); j++) { const s = a[i] * a[i] + b[j] * b[j]; if (s > top.score) { top.score = s; top.i = i; top.j = j; } } }
      return [top.i, top.j];
    };
    // one trial: a chirp mass as received
    return chirpDet => {
      for (let i = k0; i <= k1; i++) { const p = phase(chirpDet, eta, i * df, k); cos[i] = Math.cos(p); sin[i] = Math.sin(p); }
      const out = { chirpDet, eta }; const there = ['l1', 'h1'].filter(key => use[key]); let both = 0;
      for (const key of there) {
        const u = use[key], up = heights[key] = heights[key] || new Float64Array(n); re.fill(0); im.fill(0);
        for (let i = k0; i <= k1; i++) { const w = u.w[i] * u.scale; re[i] = (u.re[i] * cos[i] - u.im[i] * sin[i]) * w; im[i] = (u.im[i] * cos[i] + u.re[i] * sin[i]) * w; }
        Recording.fft(re, im, true);
        for (let i = 0; i < n; i++) up[i] = Math.hypot(re[i], im[i]);
      }
      best(there).forEach((i, k) => {
        if (k >= there.length) return; const up = heights[there[k]], score = up[i];
        // between samples: the top of the parabola through the best one and its neighbours
        const bend = up[i - 1] - 2 * score + up[i + 1], off = bend < 0 ? 0.5 * (up[i - 1] - up[i + 1]) / bend : 0;
        out[there[k]] = { score, t: (i + off) / rate - rec.end }; both += score * score;
      });
      out.both = Math.sqrt(both);
      return out;
    };
  }
  // Every chirp mass from lo to hi: yields after each one. `best`: the one with the highest score in both detectors together.
  function* scanning(rec, { lo = 1.15, hi = 1.25, step = 0.0005, eta = 0.25 } = {}) {
    const score = searcher(rec, { eta }), n = Math.round((hi - lo) / step), scan = []; let best = null;
    for (let i = 0; i <= n; i++) { const s = score(lo + i * step); scan.push(s); if (!best || s.both > best.both) best = s; yield { scan, best, done: i === n, total: n + 1 }; }
  }
  function scan(rec, options) { let last = null; for (const s of scanning(rec, options)) last = s; return last; }

  // ---------- the chirp as a tone ----------
  // Numbers for a loudspeaker: the last `seconds` of the wave up to pitch `top`, where the stars touch, growing in height
  // as such a wave does. As it is: nothing is raised or slowed. The simple formula for the pitch (lib/waves.js) is enough here.
  function tone(chirpDet, { seconds = 15, top = 1650, rate = 48000, peak = 0.9, fadeIn = 1 } = {}) {
    const left = Waves.timeToMerge(chirpDet, top), n = Math.round(seconds * rate), tail = Math.round(0.004 * rate), data = new Float32Array(n + tail), high = Waves.freqAt(chirpDet, left) ** (2 / 3);
    for (let i = 0; i < n + tail; i++) {
      const tau = Math.max(left * 0.6, left + (n - i) / rate), f = Waves.freqAt(chirpDet, tau), w = i < fadeIn * rate ? 0.5 - 0.5 * Math.cos(PI * i / (fadeIn * rate)) : i > n ? 0.5 + 0.5 * Math.cos(PI * (i - n) / tail) : 1;
      data[i] = peak * w * Math.min(1, f ** (2 / 3) / high) * Math.cos(Waves.phaseToMerge(chirpDet, f));
    }
    return { data, rate, seconds: (n + tail) / rate, from: Waves.freqAt(chirpDet, left + seconds), to: top };
  }

  return { PAPERS, terms, phase, before, pitchBefore, READY, whiten, load, picturing, picture, SEARCH, searcher, scanning, scan, tone };
});

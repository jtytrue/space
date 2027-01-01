// Reads data/neutron-merger.js, the stored crash of two neutron stars, and gives every parcel's place at any moment.
// Browser: <script src="../lib/merger-film.js"> defines globalThis.MergerFilm.   Node: require('../lib/merger-film.js').
// Check: node tests/crash.check.js film
//
// Stored are a quarter of the parcels (see tools/neutron-merger-build.js); spread() makes the other three: the mirror image
// below the plane of the orbit, and both again half a circle on. Lengths in radii of one star, times in milliseconds after
// the moment the two touch, speeds of turning in radians per millisecond.
(function (root, factory) { if (typeof module === 'object' && module.exports) module.exports = factory(); else root.MergerFilm = factory(); })(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';
  function open(D) {
    const raw = typeof atob === 'function' ? atob(D.film) : Buffer.from(D.film, 'base64').toString('binary'), n = D.stored, F = D.t.length, S = Math.asinh(D.far), X = new Float32Array(1024); for (let i = 0; i < 1024; i++) X[i] = Math.sinh((i / 511.5 - 1) * S);
    const at = new Float32Array(3 * n * F), size = new Float32Array(n * F), heat = new Float32Array(n * F), b = i => raw.charCodeAt(i);
    for (let k = 0; k < n * F; k++) { const o = 6 * k, v = (b(o) | b(o + 1) << 8 | b(o + 2) << 16 | b(o + 3) << 24) >>> 0; at[3 * k] = X[v & 1023]; at[3 * k + 1] = X[v >>> 10 & 1023]; at[3 * k + 2] = X[v >>> 20 & 1023]; size[k] = Math.exp(D.size[0] + b(o + 4) / 255 * (D.size[1] - D.size[0])); heat[k] = D.heat[0] + b(o + 5) / 255 * (D.heat[1] - D.heat[0]); }
    const ms = D.t.map(t => t * D.unit), mass = Float32Array.from(D.weight, w => w * D.heaviest), last = F - 1, spin = (D.turn[last] - D.turn[last - 4]) / (ms[last] - ms[last - 4]);
    const film = { n, parcels: 4 * n, radius: D.radius, mass, from: ms[0], to: ms[last], unit: D.unit, spin, at, size, heat, ms, turn: D.turn };
    // quarter: Float32Array of 5 numbers per stored parcel: place on the turning table, size, heating. Returns the angle of the table.
    // Between two stored moments each parcel follows a smooth curve through its places at four of them. After the last the body keeps turning as it was.
    film.quarter = (t, out) => {
      if (t >= ms[last]) t = ms[last]; if (t <= ms[0]) t = ms[0]; let k = Math.min(last - 1, Math.floor((t - ms[0]) / (ms[last] - ms[0]) * last)); while (k > 0 && ms[k] > t) k--; while (k < last - 1 && ms[k + 1] <= t) k++;
      const a = Math.max(0, k - 1), d = Math.min(last, k + 2), u = (t - ms[k]) / (ms[k + 1] - ms[k]), u2 = u * u, u3 = u2 * u, h0 = 2 * u3 - 3 * u2 + 1, h1 = 3 * u2 - 2 * u3, g0 = (u3 - 2 * u2 + u) * (ms[k + 1] - ms[k]), g1 = (u3 - u2) * (ms[k + 1] - ms[k]), ta = 1 / (ms[k + 1] - ms[a]), tb = 1 / (ms[d] - ms[k]);
      const mix = (A, B, C, E) => h0 * B + h1 * C + g0 * (C - A) * ta + g1 * (E - B) * tb;
      for (let i = 0; i < n; i++) { const A = 3 * (a * n + i), B = 3 * (k * n + i), C = B + 3 * n, E = 3 * (d * n + i), o = 5 * i; out[o] = mix(at[A], at[B], at[C], at[E]); out[o + 1] = mix(at[A + 1], at[B + 1], at[C + 1], at[E + 1]); out[o + 2] = Math.max(0, mix(at[A + 2], at[B + 2], at[C + 2], at[E + 2])); out[o + 3] = size[k * n + i] + u * (size[(k + 1) * n + i] - size[k * n + i]); out[o + 4] = heat[k * n + i] + u * (heat[(k + 1) * n + i] - heat[k * n + i]); }
      return mix(D.turn[a], D.turn[k], D.turn[k + 1], D.turn[d]);
    };
    // the middle of the first star before the touch, on the table; and how far apart the two are
    film.middle = q => { let m = 0, x = 0, y = 0; for (let i = 0; i < n; i++) { m += mass[i]; x += mass[i] * q[5 * i]; y += mass[i] * q[5 * i + 1]; } return [x / m, y / m]; };
    // When the two really touch. Zero on this clock is when two round stars would; the tide has pulled these long, so they meet a little
    // earlier: when the gas halfway between them is a twentieth as dense as in the middle of a star.
    {
      const q = new Float32Array(5 * n), dense = (x, y) => { let s = 0; for (let i = 0; i < n; i++) for (let w = -1; w < 2; w += 2) { const h = q[5 * i + 3], u = Math.hypot(w * q[5 * i] - x, w * q[5 * i + 1] - y, q[5 * i + 2]) / h; if (u < 2) s += mass[i] * (1 - u / 2) ** 4 * (2 * u + 1) / (h * h * h); } return s; };
      film.touch = 0; for (let t = 0; t > film.from; t -= 0.02) { film.quarter(t, q); if (dense(0, 0) < 0.05 * dense(...film.middle(q))) break; film.touch = t; }
    }
    // how the wave of the crash itself swings, with time in milliseconds: rows of [time, plus, cross]
    film.wave = D.wave.plus.map((p, i) => [D.unit * (D.wave.t0 + i / (D.wave.plus.length - 1) * (D.wave.t1 - D.wave.t0)), p, D.wave.cross[i]]); return film;
  }
  // what the whole set of parcels looks like from the stored quarter: calls put(x, y, z, i, which) four times per parcel. which: 0 the first star, 1 the second
  const spread = (q, n, turn, put) => { const c = Math.cos(turn), s = Math.sin(turn); for (let i = 0; i < n; i++) { const o = 5 * i, x = c * q[o] - s * q[o + 1], y = s * q[o] + c * q[o + 1], z = q[o + 2]; put(x, y, z, i, 0); put(x, y, -z, i, 0); put(-x, -y, z, i, 1); put(-x, -y, -z, i, 1); } };
  return { open, spread };
});

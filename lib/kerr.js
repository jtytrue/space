/* Kerr (spinning) black hole physics, shared by every page here and by the self-test (node tests/selftest.js).

   Units: G = c = M = 1, so the horizon of a non-spinning hole is at r = 2. The pages show lengths in "rs" (that
   horizon radius), which is 2 of these units. Spin a runs from 0 to 0.998.

   Coordinates: Kerr-Schild Cartesian [x, y, z] with the spin axis along +y. The disk lies in the plane y = 0 and gas
   orbiting with the spin moves +z -> +x -> -z -> -x. "r" is the Boyer-Lindquist radius, which on the disk plane is
   sqrt(x^2 + z^2 - a^2), not the plain distance from the centre.

   Light is traced BACKWARD in time, from the eye into the scene. A camera that hovers works in the "outgoing"
   Kerr-Schild form (form = -1, the default everywhere): that keeps such rays well behaved all the way through the
   horizon. A camera that falls in works in the "ingoing" form (form = +1), the only one of the two that covers the
   inside of the hole; see "a camera in free fall" below. To follow light FORWARD in time around a hole of spin a,
   call the outgoing functions with spin -a (time reversal flips the spin and turns one form into the other).

   No DOM access in this file. In a browser it defines window.Kerr; in Node it is module.exports. */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api; else root.Kerr = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';
  const dot3 = (u, v) => u[0] * v[0] + u[1] * v[1] + u[2] * v[2];

  // ---------- radii that matter ----------
  // sense = +1 for orbits going round with the spin (the default), -1 for orbits going against it.
  const rHorizon = a => 1 + Math.sqrt(1 - a * a);
  const R_ERGO = 2;                                                              // edge of the ergosphere on the disk plane
  const rPhoton = (a, sense = 1) => 2 * (1 + Math.cos(2 / 3 * Math.acos(-sense * a)));   // circular light orbit
  const rIsco = (a, sense = 1) => {                                              // innermost stable circular orbit
    const c = Math.cbrt(1 - a * a), z1 = 1 + c * (Math.cbrt(1 + a) + Math.cbrt(1 - a)), z2 = Math.sqrt(3 * a * a + z1 * z1);
    return 3 + z2 - sense * Math.sqrt((3 - z1) * (3 + z1 + 2 * z2));
  };
  // Angular momentum per unit energy of light on those circular orbits. Seen edge-on these are the two sides of the shadow.
  const bPhoton = (a, sense = 1) => sense * 6 * Math.cos(Math.acos(-sense * a) / 3) - a;

  // ---------- the metric at a point ----------
  // g = flat + 2 H l l, with l = [1, lx, ly, lz] as a covector. Returns helpers that act on 4-vectors [t, x, y, z].
  // The two forms differ only in the sign of the parts of l that point along r.
  function metric(pos, a, form = -1) {
    const a2 = a * a, yy = pos[1] * pos[1], w = dot3(pos, pos) - a2, disc = Math.sqrt(w * w + 4 * a2 * yy);
    const r2 = w >= 0 ? 0.5 * (w + disc) : 2 * a2 * yy / (disc - w), r = Math.sqrt(r2), ra2 = r2 + a2;   // second form: no cancellation deep inside
    const H = r * r2 / (r2 * r2 + a2 * yy);
    const L = [1, (form * r * pos[0] - a * pos[2]) / ra2, form * pos[1] / r, (form * r * pos[2] + a * pos[0]) / ra2];
    const dotL = v => L[0] * v[0] + L[1] * v[1] + L[2] * v[2] + L[3] * v[3];
    // gradient of r as a function of x, y, z (the same function in both forms)
    const gradR = [r2 * pos[0], ra2 * pos[1], r2 * pos[2]].map(v => v * r / (r2 * r2 + a2 * yy));
    return {
      r, H, L, gradR,
      // a covector turned into a vector
      raise: p => { const s = 2 * H * (-p[0] + L[1] * p[1] + L[2] * p[2] + L[3] * p[3]); return [-p[0] + s, p[1] - s * L[1], p[2] - s * L[2], p[3] - s * L[3]]; },
      g: (u, v) => -u[0] * v[0] + u[1] * v[1] + u[2] * v[2] + u[3] * v[3] + 2 * H * dotL(u) * dotL(v),   // of two vectors
      lower: v => { const s = 2 * H * dotL(v); return [-v[0] + s * L[0], v[1] + s * L[1], v[2] + s * L[2], v[3] + s * L[3]]; },
      // of two covectors: the inverse metric is flat - 2 H l l with l's index raised by the flat metric
      gInv: (p, q) => { const lp = -L[0] * p[0] + L[1] * p[1] + L[2] * p[2] + L[3] * p[3], lq = -L[0] * q[0] + L[1] * q[1] + L[2] * q[2] + L[3] * q[3];
        return -p[0] * q[0] + p[1] * q[1] + p[2] * q[2] + p[3] * q[3] - 2 * H * lp * lq; },
    };
  }

  // Frame of a camera hovering at `cam`: its 4-velocity and three unit axes (given as plain directions, made
  // orthonormal in the curved metric in the order listed), returned as covectors [t, x, y, z].
  // `slow` is how much slower its clock runs than a far-away one, which is also how much bluer it sees everything.
  function cameraFrame(cam, a, axes) {
    const m = metric(cam, a), u = [1 / Math.sqrt(1 - 2 * m.H), 0, 0, 0], es = [];
    for (const d of axes) {                                      // Gram-Schmidt in the curved metric
      let v = [0, ...d]; const cu = m.g(v, u);
      v = v.map((x, i) => x + cu * u[i]);
      for (const e of es) { const c = m.g(v, e); v = v.map((x, i) => x - c * e[i]); }
      const n = Math.sqrt(m.g(v, v)); es.push(v.map(x => x / n));
    }
    return { u: m.lower(u), axes: es.map(m.lower), slow: u[0], vecs: es };
  }
  // The same for any observer, in either form: u is its 4-velocity as a vector [t, x, y, z], and the axes are given
  // as vectors [t, x, y, z] too. Returns the covectors (u, axes) and the unit axes as vectors (vecs).
  // Each axis is cleaned twice: inside the horizon the slope of r lies almost along the observer's own time direction,
  // and one pass would leave rounding errors a hundred million times larger than they need be.
  function observerFrame(pos, a, u, axes, form = -1) {
    const m = metric(pos, a, form), es = [];
    for (const d of axes) {
      let v = d.slice();
      for (let pass = 0; pass < 2; pass++) {
        const cu = m.g(v, u); v = v.map((x, i) => x + cu * u[i]);
        for (const e of es) { const c = m.g(v, e); v = v.map((x, i) => x - c * e[i]); }
        const n = Math.sqrt(m.g(v, v)); v = v.map(x => x / n);
      }
      es.push(v);
    }
    return { u: m.lower(u), axes: es.map(m.lower), vecs: es };
  }

  // ---------- light rays ----------
  // Hamilton's equations for a light ray: state is position and covariant momentum p, pt is the conserved energy.
  // lens = 0 switches gravity off (straight lines). The black-hole page's shader has the same function in GLSL.
  // The same equations move anything in free fall: fed with a body's own momentum per unit mass they give its path,
  // with its own time as the parameter. dr is the rate of change of r along the path, dt that of the map's own time.
  function kerrD(pos, p, pt, a, lens = 1, form = -1) {
    const a2 = a * a, yy = pos[1] * pos[1], w = pos[0] ** 2 + yy + pos[2] ** 2 - a2, disc = Math.sqrt(w * w + 4 * a2 * yy);
    const r2 = Math.max(w >= 0 ? 0.5 * (w + disc) : 2 * a2 * yy / Math.max(disc - w, 1e-12), 1e-12);
    const r = Math.sqrt(r2), ra2 = r2 + a2, r4 = r2 * r2, D = Math.max(r4 + a2 * yy, 1e-12), H = lens * r * r2 / D;
    const l = [(form * r * pos[0] - a * pos[2]) / ra2, form * pos[1] / r, (form * r * pos[2] + a * pos[0]) / ra2];
    const kl = -pt + l[0] * p[0] + l[1] * p[1] + l[2] * p[2];
    const dx = p.map((v, i) => v - 2 * H * kl * l[i]);
    const gR = [r2 * pos[0], ra2 * pos[1], r2 * pos[2]].map(v => v * r / D), iD2 = 1 / (D * D);
    const gH = gR.map(v => v * r2 * (3 * a2 * yy - r4) * iD2); gH[1] -= 2 * a2 * r * r2 * pos[1] * iD2;
    const vE = [(form * r * p[0] + a * p[2]) / ra2, form * p[1] / r, (form * r * p[2] - a * p[0]) / ra2];
    const Sc = (p[0] * (form * pos[0] - 2 * r * l[0]) + p[2] * (form * pos[2] - 2 * r * l[2])) / ra2 - p[1] * l[1] / r;
    return { dx, dp: gH.map((v, i) => lens * kl * kl * v + 2 * H * kl * (vE[i] + Sc * gR[i])), r, dr: dot3(gR, dx), dt: -pt + 2 * H * kl };
  }

  // Step-size settings of the black-hole page. `steps` is the most a ray may take before it is drawn black. Only rays
  // circling the hole near the shadow's edge use it up; too small a budget draws them as shadow and makes the flat
  // edge of a fast-spinning hole several percent too big.
  const QUALITY = [
    { name: 'Low',    scale: 0.5,  step: 0.30, steps: 300 },
    { name: 'Medium', scale: 0.75, step: 0.20, steps: 400 },
    { name: 'High',   scale: 1.0,  step: 0.14, steps: 600 },
    { name: 'Ultra',  scale: 1.0,  step: 0.08, steps: 1000 },
  ];

  // A camera hovering at camM (units of M) with the given axes [forward, right, up]. focal = 0.5 / tan(fov / 2).
  function viewAt(camM, axes, focal, a, lens = true) {
    const fr = cameraFrame(camM, a, axes), [f, r, u] = axes;
    // With light bending off: straight rays in flat space, so the frame is just the plain camera axes.
    const [ef, er, eu] = lens ? fr.axes : [[0, ...f], [0, ...r], [0, ...u]], u4 = lens ? fr.u : [-1, 0, 0, 0];
    return { a, lens: lens ? 1 : 0, camM: camM.slice(), ef, er, eu, u4, focal, slow: fr.slow, blue: lens ? fr.slow : 1, vecs: fr.vecs };
  }
  // The black-hole page's orbiting camera: az, el in radians, dist in rs, fov in degrees. It always looks at the hole.
  function view({ az, el, dist, fov, a, lens = true }) {
    const ce = Math.cos(el), cam = [dist * ce * Math.sin(az), dist * Math.sin(el), dist * ce * Math.cos(az)];
    const f = cam.map(c => -c / dist);
    let r = [-f[2], 0, f[0]]; const rl = Math.hypot(r[0], r[2]); r = [r[0] / rl, 0, r[2] / rl];   // cross(f, up)
    const u = [r[1] * f[2] - r[2] * f[1], r[2] * f[0] - r[0] * f[2], r[0] * f[1] - r[1] * f[0]]; // cross(r, f)
    // forward first, so the view stays centred on the hole; lengths are doubled to go from rs to M
    return viewAt(cam.map(c => 2 * c), [f, r, u], 0.5 / Math.tan(fov * Math.PI / 360), a, lens);
  }
  // The same camera turned by `angle` radians toward its right (a rotation of its own frame, so angles stay exact).
  function turn(v, angle) {
    const c = Math.cos(angle), s = Math.sin(angle);
    return { ...v, ef: v.ef.map((x, i) => c * x + s * v.er[i]), er: v.er.map((x, i) => c * x - s * v.ef[i]) };
  }
  // The shader uniforms that follow from a view. The page adds its own display settings to these.
  function viewUniforms(v) {
    const d = diskModel(v.a);
    return {
      uCam: v.camM, uUt: -v.u4[0], uUs: v.u4.slice(1),
      uTri: [...v.er.slice(1), ...v.eu.slice(1), ...v.ef.slice(1)], uTriT: [v.er[0], v.eu[0], v.ef[0]],
      uFocal: v.focal, uLens: v.lens, uBlue: v.blue,
      uForm: v.form || -1, uFall: v.fall ? 1 : 0, uLensK: v.lensK || 1,          // a hovering camera: outgoing form, ordinary lens
      uSpin: v.a, uRplus: rHorizon(v.a), uRisco: rIsco(v.a), uRph: rPhoton(v.a),
      uPTx0: d.x0, uPTx: d.xs, uPTA: d.A, uPTnorm: d.norm,
    };
  }

  // ---- the camera's light meter ----
  // In its meter mode the shader paints each pixel with the disk's light there: log2 of the brightness, spread over
  // 28 stops from 2^-14 up and split over the red and green channels. meterStops reads one pixel back (bytes 0-255).
  // meterLevel is the meter's reading for a whole picture (RGBA bytes), taken over the pixels the disk lights (those
  // above 2^-6): level is log2 of their average brightness, which bright spots dominate; typical is log2 of their
  // median brightness, which follows the bulk of the disk; share is how much of the picture they cover. It is null
  // when the disk lights nothing.
  const meterStops = (red, green) => (red + green / 255) / 255 * 28 - 14;
  function meterLevel(px) {
    const hist = new Uint32Array(2000); let sum = 0, n = 0;       // lit pixels counted by brightness, a hundredth of a stop apart
    for (let i = 0; i < px.length; i += 4) {
      const s = meterStops(px[i], px[i + 1]);
      if (s > -6) { sum += 2 ** s; n++; hist[Math.min(1999, Math.floor(100 * (s + 6)))]++; }
    }
    if (!n) return null;
    let k = 0; for (let seen = 0; k < 1999; k++) { seen += hist[k]; if (2 * seen >= n) break; }
    return { level: Math.log2(sum / n), typical: -6 + (k + 0.5) / 100, share: 4 * n / px.length };
  }
  // The picture the meter reads, and what the camera does with the reading.
  // meterUniforms turns the scene about to be drawn into the meter's view of it, w by h pixels: no guide rings,
  // exposure 1, the cheapest quality, meter mode. It frames what is in view, or just the disk when the disk is small
  // in the view, so that a far-away disk is metered as finely as a near one. The page uses METER.rows rows, and twice
  // as many during a fall.
  // meterExposure gives the stops the camera closes down for a reading: 0 or negative. METER holds the most it lets
  // through. `level` is the average that a non-spinning hole's disk has in the page's opening view, where the
  // exposure is 1 (measured: -0.76). `typical` sits a little above that view's (measured: -2.12), which leaves
  // ordinary views alone and catches a bright disk filling the frame. Whichever is exceeded by more decides. The
  // camera never opens up beyond exposure 1: for a dimmer disk, or none, it stays there, so the stars are never
  // brighter than designed.
  const METER = { rows: 72, level: -0.75, typical: -1.8 };
  function meterUniforms(scene, w, h) {
    const fit = 0.5 * Math.hypot(...scene.uCam) / (1.3 * scene.uRout);
    return { ...scene, uFocal: Math.max(scene.uFocal, fit), uRes: [w, h], uOverlay: 0, uExposure: 1, uStep: QUALITY[0].step, uSteps: QUALITY[0].steps, uTest: 2 };
  }
  const meterExposure = reading => reading ? Math.min(0, METER.level - reading.level, METER.typical - reading.typical) : 0;

  // The light ray arriving at the camera from direction n = [right, up, forward] in its own frame (a unit vector),
  // as a backward-traced photon. bPhi, its angular momentum about the spin axis per unit energy, never changes.
  // lz is that angular momentum itself. A falling camera, once inside, also sees light whose energy pt is zero or
  // negative, for which only lz makes sense.
  function launch(v, n) {
    const P = [0, 1, 2, 3].map(i => n[0] * v.er[i] + n[1] * v.eu[i] + n[2] * v.ef[i] - v.u4[i]);
    const pos = v.camM.slice(), p = P.slice(1), pt = P[0], lz = pos[0] * p[2] - pos[2] * p[0];
    return { pos, p, pt, bPhi: lz / pt, lz, form: v.form || -1 };
  }
  // Direction for a point on the screen: sx, sy are offsets from the centre in units of the screen height, y up.
  // The ordinary lens (lensK = 1) keeps straight lines straight. A wider one (lensK > 1) lets the angle from straight
  // ahead grow as lensK * atan(distance from the centre / (lensK * focal)), which can take in the whole sky; null
  // means the point lies beyond straight behind, outside the picture.
  const screenDir = (v, sx, sy) => {
    const k = v.lensK || 1;
    if (k === 1) { const l = Math.hypot(sx, sy, v.focal); return [sx / l, sy / l, v.focal / l]; }
    const rad = Math.hypot(sx, sy), psi = k * Math.atan2(rad, k * v.focal), s = rad > 0 ? Math.sin(psi) / rad : 0;
    return psi > Math.PI ? null : [sx * s, sy * s, Math.cos(psi)];
  };
  // The lens for a view that takes in `width` degrees from the top of the screen to the bottom: ordinary up to 90,
  // then wider and wider, up to the whole sky at 360.
  const lensFor = width => { const k = Math.max(1, width / 90); return { lensK: k, focal: 0.5 / (k * Math.tan(width * Math.PI / (360 * k))) }; };

  // Radius at which trace calls a ray captured: a hair outside the horizon, where its steps would become very small.
  const rCaught = a => rHorizon(a) * 1.002 + 0.002;
  // Follow a ray until it escapes, falls through the horizon or runs out of steps. Classic 4th-order Runge-Kutta with
  // the same step rule as the shader: a fraction `frac` of the distance to the horizon, never under `hMin`, and never
  // turning the ray by more than a fifth in one step.
  //   onCross(c) is called at each crossing of the disk plane with { r, x, z, index, bend }; return true to stop there.
  //   onStep(pos, r, p, t) is called at every step with the position, its radius, the momentum and the map's time along
  //   the ray counted from its start (to draw or check a path). A ray followed back runs toward earlier times, so t falls;
  //   it means something only while the ray stays in one map, as every ray of a hovering camera does. Return true to stop there.
  // Returns { fate: 'captured' | 'escaped' | 'orbiting' | 'stopped', bend, crossings, steps, pos, p, dir }.
  // `bend` is the total change of direction along the path, in these coordinates (radians).
  //
  // A ray of a falling camera (ray.form = +1: it starts in the ingoing map) follows other rules, also the shader's:
  //   - Near the horizon each map suits light going one way only. Followed backward, light moving outward is smooth
  //     in the ingoing map, and light moving inward in the outgoing one; in the wrong map its path winds round the
  //     hole without end. So the ray is carried to the other map (otherMap) whenever it turns round. A ray that
  //     starts inside the horizon can only go outward, and comes from outside only if
  //     pt - (spin rate of the horizon) * lz > 0; otherwise it is captured at once.
  //   - A ray moving inward below `rStop` is captured: by default the closest light orbit, inside which nothing
  //     turns back. (The shader goes on down to rCaught when it has guide rings to draw there.)
  //   - Its steps are lengths, not amounts of the ray's own parameter (seen from a falling camera the two differ by
  //     the light's colour shift): `frac` of the distance to the horizon outside, of `inside` times r within it.
  //     Only motion in and out and north and south counts as length; going round the axis, where nothing changes,
  //     is limited to a quarter of a radian a step (less for `frac` below 0.05, so that fine steps stay fine).
  // For such rays `bend` skips the changes of map, and pos, p and dir are in the map named by `form` in the result.
  const FALL_INSIDE = 0.3;
  function trace(ray, a, opts = {}) {
    const { lens = 1, frac = 0.04, hMin = 0.002, maxSteps = 8000, inside = FALL_INSIDE, onCross, onStep } = opts, falling = ray.form > 0;
    let pos = ray.pos.slice(), p = ray.p.slice(), prev = null, bend = 0, crossings = 0, steps = 0, form = ray.form || -1, tm = 0;
    const pt = ray.pt, rp = rHorizon(a), rIn = rCaught(a), rEsc = opts.rEsc || Math.max(1.5 * Math.hypot(...pos), 80), rStop = opts.rStop || rPhoton(a);
    const end = fate => ({ fate, bend, crossings, steps, pos, p, dir: prev, form, t: tm });
    const at = (k, s) => [pos.map((x, j) => x + s * k.dx[j]), p.map((x, j) => x + s * k.dp[j])];
    for (; steps < maxSteps; steps++) {
      let k1 = kerrD(pos, p, pt, a, lens, form);
      if (falling) {
        if (steps === 0 && k1.r < rp && pt - a / (2 * rp) * (pos[0] * p[2] - pos[2] * p[0]) <= 0) return end('captured');
        if (k1.dr < 0 && k1.r < rStop) return end('captured');
        if (form * k1.dr < 0) { [pos, p] = otherMap(pos, p, pt, a, -form); form = -form; prev = null; k1 = kerrD(pos, p, pt, a, lens, form); }
      }
      const dl = Math.hypot(...k1.dx), dir = k1.dx.map(x => x / dl);
      if (prev) bend += Math.acos(Math.max(-1, Math.min(1, dot3(dir, prev))));
      prev = dir;
      if (onStep && onStep(pos, k1.r, p, tm) === true) return end('stopped');
      if (!falling && k1.r < rIn) return end('captured');
      if (k1.r > rEsc && dot3(pos, k1.dx) > 0) return end('escaped');
      const turnLimit = 0.2 * Math.hypot(...p) / Math.max(Math.hypot(...k1.dp), 1e-10);
      let h;
      if (falling) {
        const round = (pos[2] * k1.dx[0] - pos[0] * k1.dx[2]) / Math.sqrt(Math.max(pos[0] * pos[0] + pos[2] * pos[2], 1e-30));
        h = Math.min(frac * Math.max(k1.r - 0.9 * rp, inside * k1.r) / Math.max(Math.sqrt(Math.max(dl * dl - round * round, 0)), 1e-9), Math.min(0.25, 5 * frac) * k1.r / Math.max(Math.abs(round), 1e-9), 40, turnLimit);
      } else h = Math.min(Math.max(frac * (k1.r - 0.9 * rp), hMin), 40, turnLimit);
      const k2 = kerrD(...at(k1, h / 2), pt, a, lens, form), k3 = kerrD(...at(k2, h / 2), pt, a, lens, form), k4 = kerrD(...at(k3, h), pt, a, lens, form);
      const pn = pos.map((x, j) => x + h / 6 * (k1.dx[j] + 2 * (k2.dx[j] + k3.dx[j]) + k4.dx[j]));
      p = p.map((x, j) => x + h / 6 * (k1.dp[j] + 2 * (k2.dp[j] + k3.dp[j]) + k4.dp[j]));
      tm += h / 6 * (k1.dt + 2 * (k2.dt + k3.dt) + k4.dt);
      if ((pos[1] < 0) !== (pn[1] < 0)) {                       // same crossing test as the shader
        const t = pos[1] / (pos[1] - pn[1]), x = pos[0] + (pn[0] - pos[0]) * t, z = pos[2] + (pn[2] - pos[2]) * t;
        const stop = onCross && onCross({ r: Math.sqrt(Math.max(x * x + z * z - a * a, 0)), x, z, index: crossings, bend });
        crossings++;
        if (stop) { pos = pn; return end('stopped'); }
      }
      pos = pn;
    }
    return end('orbiting');
  }

  // ---------- light in the equator, exactly ----------
  // Light that stays in the plane y = 0 needs no tracing: its fate, its turning point and the angle it travels round the
  // hole follow from one equation. Conventions for this whole block:
  //   b      the aim (impact parameter): angular momentum about the spin axis per unit energy, as for bPhoton.
  //          b > 0 goes round with the spin, b < 0 against it.
  //   angle  how far the light travels round the centre, in radians, positive in the direction the hole turns. It is the
  //          angle of the Kerr-Schild coordinates of this file for light followed FORWARD in time. A ray traced with
  //          spin -a (see the top of the file) has b = -bPhi and its angle is that of atan2(-z, x).
  // With u = 1/r, B = b^2 - a^2 and K = (b - a)^2 the light obeys (dr/ds)^2 = P(u) = 1 - B u^2 + 2 K u^3, and turns round
  // where P = 0. For |b| above the capture edge there are two such places, u0 < u1, with the light orbit between them; for
  // |b| below it there are none.
  const EDGE_TIE = 1e-10;                                        // aims closer to the edge than this (relative) are too close to call
  // 10-point Gauss-Legendre rule on equal panels
  const GL10 = [[0.1488743389816312, 0.2955242247147529], [0.4333953941292472, 0.2692667193099963], [0.6794095682990244, 0.2190863625159820],
    [0.8650633666889845, 0.1494513491505806], [0.9739065285171717, 0.0666713443086881]];
  function gauss(f, lo, hi, panels) {
    const h = (hi - lo) / panels / 2; let sum = 0;
    for (let i = 0; i < panels; i++) { const m = lo + (2 * i + 1) * h; for (const [x, w] of GL10) sum += w * (f(m - h * x) + f(m + h * x)); }
    return sum * h;
  }
  // The pieces an angle is added up from. The substitutions (u = root -+ (gap sinh x)^2, u = um + w sinh x) take out the
  // spike of 1 / sqrt(P) near the light orbit, so the sums stay accurate right up to the edge.
  function equatorPieces(b, a) {
    const B = b * b - a * a, K = (b - a) ** 2, m = Math.sqrt(Math.max(B, 0) / 3), c = B > 0 ? K / m ** 3 : Infinity;
    const N = u => b + 2 * (a - b) * u, D = u => 1 - 2 * u + a * a * u * u;
    const around = u => a === 0 ? b : N(u) / D(u);               // d(angle)/du times sqrt(P), in the Boyer-Lindquist angle
    // What turns that angle into this file's one, for light moving outward between two u's. For inward light it is minus this.
    const drag = (lo, hi) => a === 0 ? 0 : a * gauss(u => 1 / D(u), lo, hi, 24);
    let u0, u1, u2, gap;                                         // the roots of P, and sqrt(u1 - u0) without cancellation
    if (c < 1) {
      const d = Math.atan2(Math.sqrt((1 - c) * (1 + c)), c) / 3, r = x => 2 * m * Math.cos(x), r0 = r(Math.PI / 3 - d), r1 = r(Math.PI / 3 + d);
      u0 = 1 / r0; u1 = 1 / r1; u2 = -1 / r(d); gap = Math.sqrt(2 * Math.sqrt(3) * m * Math.sin(d) / (r0 * r1));
    }
    // Boyer-Lindquist angle between u and the turning point: u0 for light outside the light orbit, u1 for light inside it
    const toTurn = (u, inner) => {
      const s = inner ? 1 : -1, uT = inner ? u1 : u0;
      return gauss(x => { const v = uT + s * (gap * Math.sinh(x)) ** 2; return 2 * around(v) / Math.sqrt(2 * K * (v - u2)); },
        0, Math.asinh(Math.sqrt(Math.max(s * (u - uT), 0)) / gap), 24);
    };
    // This file's angle straight through from lo to hi, with no turning point; way = +1 going in, -1 going out. Going in, N / sqrt(P)
    // and a cancel at the horizon, so there the difference is written in a form that has the zero of D divided out.
    const through = (lo, hi, way) => {
      const peak = B > 0 && c > 1, um = peak ? B / (3 * K) : 0, w = peak ? Math.sqrt((c - 1) * (c + 1) / B) / c : 1;
      return gauss(x => {
        const u = um + w * Math.sinh(x), q = Math.sqrt(1 - B * u * u + 2 * K * u ** 3), n = N(u);
        const rate = a === 0 ? b / q : way > 0 && n > 0 ? (b - a) * (b + a - 2 * (b - a) * u) / (q * (n + a * q)) : (n / q - way * a) / D(u);
        return rate * w * Math.cosh(x);
      }, Math.asinh((lo - um) / w), Math.asinh((hi - um) / w), 60);
    };
    return { u0, u1, toTurn, through, drag };
  }
  // What becomes of light with aim b around a hole of spin a. from = the radius it starts at (outside the ergosphere, or
  // Infinity), way = +1 if it sets off toward the hole, -1 if away from it, 0 if exactly sideways. Returns
  //   fate        'captured' | 'escaped' | 'circling' (it sits exactly on a light orbit) | 'edge' (aimed so close to the
  //               capture edge that ordinary arithmetic cannot tell which)
  //   angle       travelled from the start to infinity, or to the horizon if captured; with "to", only as far as that radius on the
  //               last leg. null if circling, on the edge, or within EDGE_TIE of the critical aim, where it grows without limit
  //   turns       |angle| in whole turns; light passing far from the hole makes half a turn
  //   deflection  for light from infinity that escapes: the total bend in radians, positive toward the hole. Otherwise null
  //   closest     the smallest radius it reaches (the horizon if captured), null on the edge
  function equatorLight(b, a, { from = Infinity, way = 1, to } = {}) {
    const sense = b > 0 ? 1 : -1, off = Math.abs(b / bPhoton(a, sense)) - 1, rc = rPhoton(a, sense), outside = from > rc, tie = Math.abs(off) < EDGE_TIE;
    let fate;
    if (way === 0) fate = Math.abs(from / rc - 1) < 1e-12 ? 'circling' : outside ? 'escaped' : 'captured';
    else if (outside === way < 0) fate = outside ? 'escaped' : 'captured';   // already past the light orbit and moving away from it
    else fate = tie ? 'edge' : (off > 0) === outside ? 'escaped' : 'captured';
    const out = { fate, angle: null, turns: null, deflection: null, closest: fate === 'edge' ? null : fate === 'captured' ? rHorizon(a) : from };
    if (fate === 'circling' || fate === 'edge') return out;
    const g = equatorPieces(b, a), u = 1 / from, escaped = fate === 'escaped', end = to !== undefined ? to : escaped ? Infinity : rHorizon(a), uEnd = 1 / end;
    if (escaped && way > 0) out.closest = 1 / g.u0;
    if (tie) return out;
    const twist = Math.atan2(a, end) - Math.atan2(a, from);      // these coordinates also turn by atan(a / r)
    if (off < 0) out.angle = (escaped ? g.through(uEnd, u, -1) : g.through(u, uEnd, 1)) + twist;
    else if (outside) out.angle = g.toTurn(uEnd) + way * g.toTurn(u) + g.drag(uEnd, u) + twist;
    else {                                                       // inside the light orbit: the last part, down to the horizon, is done by "through"
      const mid = (Math.max(u, g.u1) + uEnd) / 2;
      out.angle = g.toTurn(mid, true) - way * g.toTurn(u, true) - g.drag(u, mid) + g.through(mid, uEnd, 1) + twist;
    }
    out.turns = Math.abs(out.angle) / (2 * Math.PI);
    if (escaped && from === Infinity && end === Infinity) out.deflection = Math.abs(out.angle) - Math.PI;
    return out;
  }
  // The simple formula for the bend far from any hole, 4GM / (c^2 b), in radians. It knows nothing of spin or capture.
  const bendFarOut = b => 4 / Math.abs(b);

  // What the black-hole page's click probe reports for the ray from direction n: the disk crossing that supplies most
  // of what is on screen there, or the ray's fate if the disk is switched off or too faint to see at that spot.
  // The disk is partly see-through, as in the shader, so a ray can cross it more than once. rout = outer edge, units of M.
  function probe(v, n, { disk = true, rout = 26 } = {}) {
    const a = v.a, isco = rIsco(a), ray = launch(v, n), hits = [];
    const sstep = (e0, e1, x) => { const t = Math.max(0, Math.min(1, (x - e0) / (e1 - e0))); return t * t * (3 - 2 * t); };
    let trans = 1;
    const res = trace(ray, a, { lens: v.lens, onCross: c => {
      if (!disk || !(c.r > isco && c.r < rout)) return false;
      const alpha = 0.85 * sstep(isco, isco * 1.17, c.r) * (1 - sstep(rout * 0.5, rout, c.r));   // the shader's average opacity
      hits.push({ r: c.r, w: trans * alpha, crossings: c.index, bend: c.bend });
      trans *= 1 - alpha;
      return trans < 0.05;                                       // nothing behind this can show through
    } });
    const fate = res.fate === 'stopped' ? 'disk' : res.fate, best = hits.reduce((b, h) => (!b || h.w > b.w ? h : b), null);
    return best && (best.w >= 0.15 || fate === 'disk') ? { fate: 'disk', ...best, bPhi: ray.bPhi, a, isco }
      : { fate, bend: res.bend, crossings: res.crossings, faint: hits.length > 0 };
  }

  // ---------- a camera in free fall ----------
  // The hovering camera of the pages works in the outgoing form, the falling one in the ingoing form: two maps of the
  // same space. A point at radius r of the outgoing map sits, in the ingoing map, turned about the spin axis by
  // twist(r, a) (positive = the way the hole spins), and its clock is set differently by an amount that depends on r.
  // Both differences grow without limit at the horizon, which is why neither map alone serves both cameras.
  // toIngoing carries a point outside the horizon, and vectors [t, x, y, z] at it, from the outgoing map to the other.
  const twist = (r, a) => { if (!a) return 0; const rp = rHorizon(a); return a / (rp - 1) * Math.log((r - rp) / (r + rp - 2)) + 2 * Math.atan2(a, r); };
  function toIngoing(pos, a, vecs = []) {
    const m = metric(pos, a), r = m.r, delta = r * r - 2 * r + a * a, A = twist(r, a), c = Math.cos(A), s = Math.sin(A);
    const dA = 2 * a / delta - 2 * a / (r * r + a * a), dT = 4 * r / delta;   // how fast the twist and the clock setting change with r
    const rot = v => [v[0] * c + v[2] * s, v[1], v[2] * c - v[0] * s];
    return { pos: rot(pos), vecs: vecs.map(v => { const dr = dot3(m.gradR, v.slice(1)); return [v[0] + dT * dr, ...rot([v[1] + dA * dr * pos[2], v[2], v[3] - dA * dr * pos[0]])]; }) };
  }

  // A ray (position, momentum covector p, energy pt) carried to the other map: to = +1 for the ingoing one, -1 for
  // the outgoing one. Only outside the horizon. The momentum changes by a multiple of the slope of r that grows
  // like 1 / (distance to the horizon): that is each map's way of being unusable there for half of all rays.
  function otherMap(pos, p, pt, a, to) {
    const r = metric(pos, a, -to), R = r.r, delta = R * R - 2 * R + a * a, lz = pos[0] * p[2] - pos[2] * p[0];
    const kick = -to * ((4 * R * pt - 2 * a * lz) / delta + 2 * a * lz / (R * R + a * a)), A = to * twist(R, a), c = Math.cos(A), s = Math.sin(A);
    const rot = v => [v[0] * c + v[2] * s, v[1], v[2] * c - v[0] * s];
    return [rot(pos), rot(p.map((x, i) => x + kick * r.gradR[i]))];
  }

  // 4-velocity (a vector [t, x, y, z] of the ingoing map) with which a fall starts at `pos`:
  //   'rest'  a camera hovering there lets go (nothing can hover inside the ergosphere, so not from there);
  //   'rain'  a camera that fell from rest very far away, with no sideways motion, passes that place.
  // The second has a closed form: as a covector it is [-1, -c * (gradient of r)], c = b / (1 + b), b^2 = 2r / (r^2 + a^2).
  function fallStart(pos, a, start = 'rest') {
    const m = metric(pos, a, 1);
    if (start !== 'rain') return [1 / Math.sqrt(1 - 2 * m.H), 0, 0, 0];
    const b = Math.sqrt(2 * m.r / (m.r * m.r + a * a)), c = b / (1 + b);
    return m.raise([-1, ...m.gradR.map(g => -c * g)]);
  }
  // The whole fall from there. Returns { a, pt, samples, rEnd, tauEnd, move }: samples are points of the path in
  // order, each { tau, pos, p, r, k }, with tau the camera's own time since the start, pos its place, p the space
  // part of its momentum per unit mass (a covector) and k = kerrD there; pt is the time part, which never changes.
  // move(s, h) is the point an own time h after the point s. The path stops 2% of the way down from the outer
  // horizon to the inner one (at r = 0.04 without spin, where that is the centre): the exact solution carries on
  // below the inner horizon, but nobody expects the inside of a real hole to look like that.
  function fallPath(pos, u, a, frac = 0.01) {
    const rp = rHorizon(a), rEnd = 2 - rp + 0.04 * (rp - 1), cov = metric(pos, a, 1).lower(u), pt = cov[0];
    const rate = (x, p) => kerrD(x, p, pt, a, 1, 1);
    const point = (tau, x, p) => { const k = rate(x, p); return { tau, pos: x, p, r: k.r, k }; };
    const move = (s, h) => {                                      // one Runge-Kutta step
      const at = (k, c) => [s.pos.map((x, j) => x + c * k.dx[j]), s.p.map((x, j) => x + c * k.dp[j])];
      const k1 = s.k, k2 = rate(...at(k1, h / 2)), k3 = rate(...at(k2, h / 2)), k4 = rate(...at(k3, h));
      return point(s.tau + h, s.pos.map((x, j) => x + h / 6 * (k1.dx[j] + 2 * (k2.dx[j] + k3.dx[j]) + k4.dx[j])),
        s.p.map((x, j) => x + h / 6 * (k1.dp[j] + 2 * (k2.dp[j] + k3.dp[j]) + k4.dp[j])));
    };
    const samples = [point(0, pos.slice(), cov.slice(1))];
    for (let i = 0; i < 100000; i++) {
      const s = samples[samples.length - 1]; if (!(s.r > rEnd * (1 + 1e-12))) break;
      // a step moves the camera by the fraction `frac` of its radius, or by as much as free fall from rest there would
      let h = frac * s.r / Math.max(Math.hypot(...s.k.dx), Math.sqrt(2 / s.r)), n = move(s, h);
      if (n.r < rEnd) { let lo = 0; for (let j = 0; j < 60; j++) { const mid = (lo + h) / 2; if (move(s, mid).r > rEnd) lo = mid; else h = mid; } n = move(s, lo); n.r = rEnd; }
      samples.push(n);
    }
    return { a, pt, samples, rEnd, tauEnd: samples[samples.length - 1].tau, move };
  }
  // The point of a path at radius r, which only shrinks along a fall.
  function fallAt(path, r) {
    const S = path.samples; let lo = 0, hi = S.length - 1;
    if (!(r < S[0].r)) return S[0];
    if (!(r > S[hi].r)) return S[hi];
    while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (S[mid].r > r) lo = mid; else hi = mid; }
    let h0 = 0, h1 = S[hi].tau - S[lo].tau, s = S[lo];
    for (let i = 0; i < 50; i++) { const h = (h0 + h1) / 2; s = path.move(S[lo], h); if (s.r > r) h0 = h; else h1 = h; }
    return s;
  }
  // The point of a path an own time tau after its start.
  function fallAtTime(path, tau) {
    const S = path.samples; let lo = 0, hi = S.length - 1;
    if (!(tau > 0)) return S[0];
    if (!(tau < S[hi].tau)) return S[hi];
    while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (S[mid].tau <= tau) lo = mid; else hi = mid; }
    return path.move(S[lo], tau - S[lo].tau);
  }
  // The falling camera's 4-velocity and the three directions it can always tell apart, as unit vectors at right
  // angles to each other in its own frame: toward the hole (down the slope of r), toward north (the spin axis), and
  // round the hole the way it spins. Returned like observerFrame, in that order.
  function fallFrame(s, pt, a) {
    const m = metric(s.pos, a, 1), y = s.pos[1] / m.r, raw = m.raise([pt, ...s.p]), len = Math.sqrt(-m.g(raw, raw));
    return observerFrame(s.pos, a, raw.map(x => x / len),      // the path keeps this length to about 1e-8; the frame wants it exact
      [m.raise([0, ...m.gradR.map(g => -g)]), m.raise([0, -y * m.gradR[0], 1 - y * m.gradR[1], -y * m.gradR[2]]), [0, s.pos[2], 0, -s.pos[0]]], 1);
  }
  // Start a fall from the place of a hovering view v (see view above). With 'rest' the hovering camera simply lets
  // go: at that moment the picture is exactly the hovering one. With 'rain' a camera that has fallen from rest very
  // far away passes that place, looking straight at the hole.
  // The result is a path (see fallPath) that also carries: look, the camera's axes [forward, right, up] in terms of
  // the three directions of fallFrame, kept all the way down; and ref, the colour shift its exposure is counted from.
  function fallFrom(v, start = 'rest', frac) {
    const moved = toIngoing(v.camM, v.a, v.vecs), path = fallPath(moved.pos, fallStart(moved.pos, v.a, start), v.a, frac);
    path.start = start; path.ref = start === 'rest' ? v.slow : 1; path.look = [[1, 0, 0], [0, 0, 1], [0, 1, 0]];
    if (start === 'rest') { const m = metric(moved.pos, v.a, 1), tr = fallFrame(path.samples[0], path.pt, v.a).vecs; path.look = moved.vecs.map(h => tr.map(t => m.g(h, t))); }
    return path;
  }
  // The view from the point s of a path. width = how many degrees the picture takes in from top to bottom (see
  // lensFor); yaw and pitch (radians) turn the camera to its right and upward from the direction it started with.
  // The result works wherever a hovering view does (viewUniforms, launch, screenDir, probe).
  function fallView(path, s, { width = 55, yaw = 0, pitch = 0 } = {}) {
    const fr = fallFrame(s, path.pt, path.a), B = path.look || [[1, 0, 0], [0, 0, 1], [0, 1, 0]], cy = Math.cos(yaw), sy = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch);
    const own = [[cp * cy, cp * sy, sp], [-sy, cy, 0], [-sp * cy, -sp * sy, cp]];       // [forward, right, up] in terms of the starting ones
    const mix = own.map(row => [0, 1, 2].map(j => row[0] * B[0][j] + row[1] * B[1][j] + row[2] * B[2][j]));
    const comb = list => mix.map(w => [0, 1, 2, 3].map(i => w[0] * list[0][i] + w[1] * list[1][i] + w[2] * list[2][i]));
    const [ef, er, eu] = comb(fr.axes);
    return { a: path.a, lens: 1, form: 1, fall: true, camM: s.pos.slice(), ef, er, eu, u4: fr.u, ...lensFor(width), blue: path.ref, vecs: comb(fr.vecs) };
  }
  // How fast the falling camera passes someone hovering at the same spot, as a fraction of light speed. null where
  // nothing can hover: inside the ergosphere.
  function fallSpeed(path, s) {
    const f = 1 - 2 * metric(s.pos, path.a, 1).H; if (!(f > 0)) return null;
    return Math.sqrt(Math.max(0, 1 - f / (path.pt * path.pt)));
  }
  // The outline of the black region ahead, as the view v of a falling camera has it: n directions [right, up, forward]
  // (unit vectors) in order round it. Exact, outside the horizon and inside, with no ray traced. The outline is light
  // that circled the hole at one constant radius rc before it came away. That radius fixes the light's angular momentum
  // L and its Carter constant Q (per unit energy), and these fix its direction wherever the camera is. With spin, rc
  // runs over the orbits that swing as far north and south as the camera is; without, it is 3 and L^2 + Q is 27.
  function fallOutline(v, n = 64) {
    const a = v.a, x = v.camM, m = metric(x, a, 1), r = m.r, cos = x[1] / r, sin2 = Math.max(1 - cos * cos, 1e-12), sin = Math.sqrt(sin2), D = r * r - 2 * r + a * a;
    // the camera's axes as rates of change of the map's time, of r, of the angle from the north and of the angle round the axis
    const axes = v.vecs.map(e => { const dr = dot3(m.gradR, e.slice(1)); return [e[0], dr, (cos * dr - e[2]) / (r * sin), (x[2] * e[1] - x[0] * e[3]) / (r * r + a * a) / sin2 + a * dr / (r * r + a * a)]; });
    const from = (L, Q, out, south) => {                          // where that light comes from; out and south = its motion outward and southward
      const A = 2 * r - a * L, kr = out < 0 ? (Q + (L - a) ** 2 - 2 * A - D) / (A - out) : (A + out) / D;      // two ways of writing one number: neither divides by zero on the horizon
      const [f, right, up] = axes.map(e => e[0] - kr * e[1] - south * e[2] - L * e[3]), s = Math.hypot(f, right, up);
      return [right / s, up / s, f / s];
    };
    const turns = Array.from({ length: n }, (_, i) => 2 * Math.PI * i / n);
    if (!a) return turns.map(t => { const L = Math.sqrt(27) * Math.cos(t) * sin, south = Math.sqrt(27) * Math.sin(t); return from(L, 27 - L * L, (r - 3) * Math.sqrt(r * (r + 6)), south); });
    const of = rc => [-(rc ** 3 - 3 * rc * rc + a * a * (rc + 1)) / (a * (rc - 1)), rc ** 3 * (4 * a * a - rc * (rc - 3) ** 2) / (a * (rc - 1)) ** 2];
    const south2 = rc => { const [L, Q] = of(rc); return Q + cos * cos * (a * a - L * L / sin2); };          // the square of its motion southward here: below 0 where it does not come this far
    const halve = (good, bad, ok) => { for (let i = 0; i < 50; i++) { const mid = (good + bad) / 2; if (ok(mid)) good = mid; else bad = mid; } return good; };
    const near = rPhoton(a), far = rPhoton(a, -1), polar = halve(near, far, rc => of(rc)[0] > 0), r1 = halve(polar, near, rc => south2(rc) >= 0), r2 = halve(polar, far, rc => south2(rc) >= 0);
    return turns.map(t => {                                       // closer together toward the two ends, where the outline turns sharply for a camera deep inside
      const rc = (r1 + r2 - (r2 - r1) * Math.sin(Math.PI / 2 * Math.cos(t))) / 2, [L, Q] = of(rc);
      return from(L, Q, (r - rc) * Math.sqrt(Math.max(r * r + 2 * rc * r + 3 * rc * rc + a * a - L * L - Q, 0)), Math.sign(Math.sin(t)) * Math.sqrt(Math.max(south2(rc), 0)));
    });
  }
  // How large such an outline is: the radius of the round disc that covers as much. Through a lens that takes in width
  // degrees, as much of the picture (1 = half the picture's height); without a width, as much of the sky (radians).
  function outlineSize(outline, width) {
    const k = width ? lensFor(width).lensK : 0, flat = far => k ? Math.tan(Math.min(far / k, 1.57)) : 2 * Math.sin(far / 2);       // the second is the flat map that keeps areas
    const at = outline.map(([x, y, z]) => { const s = Math.hypot(x, y), q = flat(Math.atan2(s, z)) / Math.max(s, 1e-12); return [x * q, y * q]; });
    const area = at.reduce((sum, [x, y], i) => { const [u, w] = at[(i || at.length) - 1]; return sum + (u * y - x * w) / 2; }, 0), round = Math.sqrt(Math.abs(area) / Math.PI);
    return k ? round / Math.tan(width * Math.PI / 360 / k) : 2 * Math.asin(Math.min(round / 2, 1));
  }
  // The lens of a falling camera that opens up as the black disc ahead grows: how many degrees it takes in from the top
  // of the picture to the bottom. now and first = the outlines here and where the fall began, fov = the lens as chosen
  // and began = as chosen when the fall began, shape = the picture's width over its height, f = how much of the film of
  // the fall has run, 0 to 1. It depends on nothing else, so that a place of the fall always looks the same. It is worked
  // out from the size the disc is to have in the picture (a radius, 1 = half the picture's height), so that the disc
  // grows there whenever it grows in the sky:
  //   - While the disc is small the lens stays as chosen. It begins to open once the disc has 30% of the picture's
  //     height, or what it had at the start if that is more. So the picture does not change as a fall begins, and the
  //     lens adds nothing to the shrinking just after, which is real: the camera picks up speed.
  //   - From there the lens takes over more and more of the disc's growth, but never all of it. The disc has 80% of the
  //     height by the time half the sky is black, or a third of the way from its start to the edge if it began above 70%.
  //   - A picture taller than wide goes by its width and a little more instead, unless the disc is wider at the start.
  //     With spin the disc lies to one side of straight ahead, and what counts is how far it reaches there.
  //   - A disc that has more than 90% of the height at the start leaves no sky to see it against. Then the lens opens
  //     over the first part of the film; from very close, to what it would be here in a fall from far away. The lens
  //     the fall began with settles this: a wider choice on the way then never gives a narrower lens.
  //   - It stops short of showing what is straight behind twice, in the corners of the picture.
  function fallLens(now, first, fov, shape, f = 1, began = fov) {
    const ease = x => x < 1 ? x * x * (3 - 2 * x) : 1, k = lensFor(fov).lensK, round = size => k * Math.atan(size * Math.tan(fov * Math.PI / 360 / k));     // round: the angle in the sky of a round disc of that size, through the lens as chosen
    const aside = Math.max(...first.map(([x, , z]) => Math.abs(x) / Math.sqrt((1 + z) / 2))) / (2 * Math.sin(outlineSize(first) / 2));     // how far to the side the disc reaches, over what a round one straight ahead would
    const start = outlineSize(first, fov), narrow = Math.min(1, 1.15 * shape / aside), over = Math.max(0, Math.min(1, (outlineSize(first, began) - 0.9) / 0.3)), begin = Math.min(start, 0.9 ** (1 - over) * (0.3 * narrow) ** over);
    const side = Math.max(narrow, Math.min(1, begin / 0.8)), size = Math.max(begin, 0.3 * side), end = Math.max(0.8 * side, (2 * size + side) / 3);     // the size where the lens begins to open, and that with half the sky black
    // With t = log(black part of the sky / that where the lens begins to open), the log of the size grows at the rate n
    // at first, as it would through the lens as chosen, then ever more slowly, and at the rate p from t = d on.
    const sky = outlineSize(first) * round(size) / round(start), x = 2 * round(size) / k, n = x / Math.sin(x), room = Math.log(end / size), d = room / n, p = room / 2 / (Math.log(Math.PI / 2 / sky) - d / 2);
    const most = 0.95 * 90 * Math.PI / Math.atan(Math.hypot(1, shape)), near = 0.75 * most;
    const wide = outline => {
      const grown = Math.log(outlineSize(outline, fov) / size), h = ease(grown / 0.5); if (!(grown > 0)) return fov;
      const t = Math.max(0, (1 - h) * grown / n + h * Math.log(outlineSize(outline) / sky)), u = Math.min(1, t / d), want = size * Math.exp(p * t + (n - p) * d * u * (1 - u / 2));     // t: at first as the lens as chosen shows the growth, so that nothing changes suddenly
      let less = fov, more = 360; for (let i = 0; i < 20; i++) { const mid = (less + more) / 2; if (outlineSize(outline, mid) > want) less = mid; else more = mid; }
      return less < near ? less : near + (most - near) * Math.tanh((less - near) / (most - near));
    };
    const part = ease(f / 0.15);
    return part < 1 ? Math.max(fov, wide(now) * (fov / wide(first)) ** (1 - part)) : wide(now);
  }
  // Angular radius (radians) of the black disc straight ahead of a 'rain' camera at radius r of a hole without spin.
  // Exact, outside the horizon and inside: 5.196 / r far away, 42.1 degrees at the horizon, 90 degrees at the centre.
  // tan(half of it) = [r + (3 - r) s] / [sqrt(27) (1 + sqrt(2/r))] with s = sqrt(1 + 6/r), written here so that nothing cancels.
  const rainDisc = r => { const s = Math.sqrt(1 + 6 / r); return 2 * Math.atan(2 * Math.sqrt(3) * (2 + s) / (r * (1 + s) ** 2 * (1 + Math.sqrt(2 / r)))); };

  // ---------- gas on circular orbits in the disk ----------
  const diskOmega = (r, a) => 1 / (r ** 1.5 + a);                                // angular velocity seen from far away
  // Frequency ratio (seen / emitted) for light from that gas reaching a far-away observer at rest: Doppler, gravity and
  // frame dragging in one. bPhi > 0 means the light left the gas in its direction of travel.
  const diskShift = (r, a, bPhi) => Math.sqrt(Math.max(r * r * (r - 3) + 2 * a * r ** 1.5, 1e-9)) / Math.max(r ** 1.5 + a - bPhi, 1e-9);
  // Orbital speed as a fraction of light speed, measured on the spot by an observer with zero angular momentum: one
  // who is carried round by the dragging of space but otherwise stays put. (Nobody can hover still inside the ergosphere,
  // where the inner disk of a fast-spinning hole lies, so this is the standard choice.)
  const diskSpeed = (r, a) => (r * r - 2 * a * Math.sqrt(r) + a * a) / (Math.sqrt(r * r - 2 * r + a * a) * (r ** 1.5 + a));
  // Energy and angular momentum of an orbiting particle, per unit mass.
  const orbitEnergy = (r, a) => (1 - 2 / r + a / r ** 1.5) / Math.sqrt(1 - 3 / r + 2 * a / r ** 1.5);
  const orbitAngMom = (r, a) => Math.sqrt(r) * (1 - 2 * a / r ** 1.5 + a * a / (r * r)) / Math.sqrt(1 - 3 / r + 2 * a / r ** 1.5);
  // Fraction of infalling mass turned into light by the time gas reaches the inner edge.
  const efficiency = a => 1 - orbitEnergy(rIsco(a), a);

  // Thin-disk brightness (Page & Thorne 1974): energy radiated per unit area from each face, for unit accretion rate.
  // x = sqrt(r); xs are the three roots of x^3 - 3x + 2a = 0. The shader evaluates the same expression, without its
  // 3/(8 pi) factor, from x0, xs and A, and multiplies by norm.
  // Brightness is quoted in units of the brightest ring of a NON-spinning hole fed at the same rate (bright, temp, norm
  // and peak below). Spin then adds a hotter, far brighter inner part and brightens the rest by less and less further
  // out: at spin 0.998 a ring at 13 M is 2.8 times brighter than without spin, at 48 M 1.4 times, at 1000 M 1.05.
  const diskCache = new Map();
  function diskModel(a) {
    if (diskCache.has(a)) return diskCache.get(a);
    const x0 = Math.sqrt(rIsco(a)), th = Math.acos(a) / 3;
    const xs = [2 * Math.cos(th - Math.PI / 3), 2 * Math.cos(th + Math.PI / 3), -2 * Math.cos(th)];
    // Weights of the three log terms. Page & Thorne write them as 3 (xi - a)^2 / (xi (xi - xj)(xi - xk)); because each
    // xi is a root of the cubic, that is exactly (xi - a) / 2, which has no 0/0 at a = 0.
    const A = xs.map(xi => (xi - a) / 2);
    const flux = r => {
      const x = Math.sqrt(r), dx = x - x0; if (!(dx > 0)) return 0;
      // Near the inner edge these terms cancel almost completely (the sum goes as dx squared). Each log is taken as
      // log(1 + small), which keeps every term accurate, so the sum is good to about 1e-16 / dx.
      let br = dx - 1.5 * a * Math.log1p(dx / x0);
      for (let i = 0; i < 3; i++) br -= A[i] * Math.log1p(dx / (x0 - xs[i]));
      // the cubic x^3 - 3x + 2a, written as the product of its factors
      return Math.max(0, 3 / (8 * Math.PI) * br / (x ** 4 * (x - xs[0]) * (x - xs[1]) * (x - xs[2])));
    };
    // the flux has a single peak a little outside the inner edge: golden-section search
    let lo = x0 * x0, hi = 3 * lo + 6; const k = (Math.sqrt(5) - 1) / 2;
    for (let i = 0; i < 70; i++) { const m1 = hi - k * (hi - lo), m2 = lo + k * (hi - lo); if (flux(m1) < flux(m2)) lo = m1; else hi = m2; }
    const rPeak = (lo + hi) / 2, fluxPeak = flux(rPeak);
    const unit = a === 0 ? fluxPeak : diskModel(0).fluxPeak;      // the non-spinning disk's brightest ring
    const d = { x0, xs, A, flux, rPeak, fluxPeak, norm: 3 / (8 * Math.PI) / unit, peak: fluxPeak / unit,
      bright: r => flux(r) / unit,                 // energy radiated per unit area, in that unit
      temp: r => (flux(r) / unit) ** 0.25 };       // gas temperature, in units of that ring's temperature
    if (diskCache.size > 2000) diskCache.clear();
    diskCache.set(a, d);
    return d;
  }

  // ---------- real-world numbers ----------
  // MSUN goes with G. What is measured, to ten digits, is the product G x mass of the Sun, and the IAU fixed a nominal value
  // for it in 2015: 1.3271244e20 m^3/s^2. G alone is known to five digits, so the kilograms are that nominal product divided
  // by this G, to six digits. lib/waves.js types the same number for the merger page, and tests/waves.check.js holds the two together.
  const SI = { G: 6.6743e-11, C: 2.99792458e8, MSUN: 1.98841e30, MEARTH: 5.9722e24, HBAR: 1.054571817e-34, KB: 1.380649e-23,
    MP: 1.67262192369e-27, SIGMA_T: 6.6524587321e-29, SIGMA_SB: 5.670374419e-8, AU: 1.495978707e11, YEAR: 3.15576e7, GRAVITY: 9.80665, LSUN: 3.828e26 };
  // Facts about a hole of mSun solar masses and spin a, in SI units. Entries marked "non-spinning" ignore the spin.
  function facts(mSun, a) {
    const { G, C, MSUN, HBAR, KB, MP, SIGMA_T, SIGMA_SB, GRAVITY } = SI;
    const M = mSun * MSUN, rs = 2 * G * M / C ** 2, rg = rs / 2, rp = rHorizon(a), isco = rIsco(a), root = Math.sqrt(1 - a * a);
    const eddington = 4 * Math.PI * G * M * MP * C / SIGMA_T, eff = efficiency(a);
    return {
      M, rs, rg,                                                   // rg = GM/c^2, the length unit of the spin formulas
      horizon: rp * rg,
      shadowDiameter: 3 * Math.sqrt(3) * rs,                       // non-spinning
      photonOrbit: rPhoton(a) * rg,
      isco: isco * rg,
      iscoPeriod: 2 * Math.PI * (isco ** 1.5 + a) * rg / C,
      lightCrossing: 2 * rp * rg / C,
      density: M / (4 / 3 * Math.PI * rs ** 3),                    // non-spinning
      tidalG: 2 * G * M * 2 / rs ** 3 / GRAVITY,                   // non-spinning; across a 2 m body at the horizon, in g
      hawking: HBAR * C ** 3 / (8 * Math.PI * G * M * KB) * 2 * root / (1 + root),
      evaporation: 5120 * Math.PI * G ** 2 * M ** 3 / (HBAR * C ** 4),   // non-spinning
      horizonPeriod: a > 0 ? 2 * Math.PI * (2 * rp / a) * rg / C : Infinity,   // one turn of the horizon itself
      spinEnergy: 1 - Math.sqrt(rp / 2),                           // share of the mass that is rotational energy
      efficiency: eff,
      eddington,                                                   // brightest steady glow gravity can hold together, W
      eddingtonRate: eddington / (eff * C * C),                    // mass fed in per second to shine that brightly, kg/s
      // hottest ring of a thin disk fed at that rate, K: its flux is (flux for unit feeding rate) x (power fed in) / rg^2
      diskPeakTemp: (diskModel(a).fluxPeak * (eddington / eff) / (rg * rg) / SIGMA_SB) ** 0.25,
    };
  }

  // ---------- something thrown in ----------
  // A glowing ball, let go or thrown by someone who hovers where it waits, and watched from a camera that hovers too.
  // Every position, time and 4-velocity that leaves this section is the hovering camera's (outgoing) map's. In that map
  // nothing ever reaches the horizon: the ball's own clock stops short of the reading at which it crosses, which is what
  // such a camera sees. The numbers: a ball held out in front of the camera waits 'share' of the way to the horizon that the
  // hole would have without spin, and is drawn with radius 'radius' (GM/c², far larger than anything one could throw, so
  // that it shows), or 'small' x its distance from the camera if that is less; for one that waits beside the hole, further
  // off, those two are 'big' and 'wide'; the picture reads its path from a list with one entry per 'dt' of the map's time, at
  // most 'samples' of them, 'width' to a row; the path is followed for 'tMax' at most, or until the light it sends away
  // arrives at under 'fade' of its frequency, by when it is far too dim to draw; 'temp' is its colour temperature at rest.
  const BALL = { share: 0.25, radius: 0.25, small: 0.08, big: 0.5, wide: 0.0115, dt: 0.25, width: 1024, samples: 16384, tMax: 3000, fade: 0.02, temp: 9000 };

  // t(ingoing map) - t(outgoing map) at radius r outside the horizon, up to a constant: the two maps set their clocks
  // differently by an amount that depends on r alone. Its slope is the 4r/Delta that toIngoing() applies to vectors.
  function clockGap(r, a) {
    const rp = rHorizon(a), rm = a * a / rp;
    return 4 / (rp - rm) * (rp * Math.log(Math.abs(r - rp)) - (rm > 0 ? rm * Math.log(Math.abs(r - rm)) : 0));
  }
  // The reverse of toIngoing: a point of the ingoing map outside the horizon, and vectors [t, x, y, z] at it, as the
  // outgoing map has them. (The rate of change of r along a vector is the same number in both maps.)
  function toOutgoing(pos, a, vecs = []) {
    const m = metric(pos, a, 1), r = m.r, delta = r * r - 2 * r + a * a, A = twist(r, a), c = Math.cos(A), s = Math.sin(A);
    const dA = 2 * a / delta - 2 * a / (r * r + a * a), dT = 4 * r / delta;
    const back = v => [v[0] * c - v[2] * s, v[1], v[2] * c + v[0] * s], out = back(pos);
    return { pos: out, vecs: vecs.map(v => { const dr = dot3(m.gradR, v.slice(1)), w = back(v.slice(1)); return [v[0] - dT * dr, w[0] - dA * dr * out[2], w[1], w[2] + dA * dr * out[0]]; }) };
  }

  // The thrower hovers where the ball waits, and measures with a frame of their own there: vecs[0] points straight at the
  // hole, vecs[1] at right angles to that, the way that goes round the hole clockwise as the camera of view v sees it.
  // (For a place on the camera's own line of sight that has no meaning, and it is the camera's right.) With it come the
  // camera's directions forward (f), right (rt) and up, of which the last two span the plane that faces the camera.
  const cross3 = (p, q) => [p[1] * q[2] - p[2] * q[1], p[2] * q[0] - p[0] * q[2], p[0] * q[1] - p[1] * q[0]];
  function throwFrame(v, pos) {
    const cam = v.camM, d = Math.hypot(...cam), f = cam.map(c => -c / d);
    let rt = [-f[2], 0, f[0]]; const rl = Math.hypot(rt[0], rt[2]); rt = rl > 1e-9 ? [rt[0] / rl, 0, rt[2] / rl] : [1, 0, 0];
    const l = Math.hypot(...pos), inward = pos.map(c => -c / l), w = cross3(inward, f), wl = Math.hypot(...w), round = wl > 1e-9 ? w.map(c => c / wl) : rt;
    return { ...cameraFrame(pos, v.a, [inward, round, cross3(round, inward)]), f, rt, up: cross3(rt, f) };
  }
  // The throw, for a hovering camera with view v. The ball waits at the place 'at' (throwSpot finds one for a point of the
  // screen), or else 'ahead' in front of the camera on the line to the hole's centre; it has to be outside the ergosphere,
  // where someone can hover and hold it. The thrower gives it 'speed', a fraction of light's as they measure it, in the
  // direction 'aim': the angle in radians from straight at the hole, turned the way throwFrame says. Returns where it
  // starts, its 4-velocity U = [t, x, y, z] and that of the hand that held it (still).
  function throwStart(v, { speed = 0.3, aim = 0, ahead = null, at = null } = {}) {
    const cam = v.camM, d = Math.hypot(...cam);
    if (at) ahead = Math.hypot(at[0] - cam[0], at[1] - cam[1], at[2] - cam[2]); else if (ahead === null) ahead = BALL.share * (d - 2);
    const pos = at ? at.slice() : cam.map(c => c - ahead * c / d), fr = throwFrame(v, pos);
    const g = 1 / Math.sqrt(1 - speed * speed), ca = Math.cos(aim), sa = Math.sin(aim);
    const U = fr.vecs[0].map((x, i) => g * ((i ? 0 : fr.slow) + speed * (ca * x + sa * fr.vecs[1][i])));
    // far off, a ball beside the hole is drawn larger than one held out in front of the camera, so that it can be seen and grabbed
    return { a: v.a, pos, U, still: [fr.slow, 0, 0, 0], ahead, speed, aim, radius: at ? Math.min(BALL.big, BALL.wide * ahead) : Math.min(BALL.radius, BALL.small * ahead) };
  }
  // Where a ball has to wait to be seen at a point of the screen (sx, sy as for screenDir), if it is to be as far off as the
  // hole: on the plane through the hole's centre that faces the camera. It is found by following the light that arrives
  // at that point back to the plane, so the bending of light is in it. If that place is nearer to the hole than 'least' or
  // further than 'most' (radii), or the hole swallows that light first, the nearest point that will do is taken on the
  // line through that point from the middle of the screen; null if there is none. Returns
  //   sx, sy, pos, r  the point of the screen, the place and its radius
  //   aimOf(dx, dy)   the aim, for throwStart, of a throw that sets off across the screen in the direction (dx, dy), y up
  //   arrowOf(aim)    the reverse: the direction on the screen, as a unit vector [dx, dy], in which such a throw sets off
  function throwSpot(v, sx, sy, { least = 0, most = Infinity, frac = 0.04 } = {}) {
    const cam = v.camM, d = Math.hypot(...cam), f = cam.map(c => -c / d), eps = 1e-3;
    const find = (x, y) => {
      const n = screenDir(v, x, y); let was = null, hit = null; if (!n) return null;
      trace(launch(v, n), v.a, { frac, lens: v.lens, rEsc: 20 * d, onStep: p => {
        const s = dot3(p, f); if (was && s >= 0) { const w = was.s / (was.s - s); hit = was.p.map((c, i) => c + w * (p[i] - c)); return true; }
        was = { s, p };
      } });
      return hit;
    };
    const l = Math.hypot(sx, sy), ux = l > 1e-9 ? sx / l : 0, uy = l > 1e-9 ? sy / l : 1, far = q => { const p = find(q * ux, q * uy); return p ? metric(p, v.a).r : 0; };
    const r0 = far(l);
    if (!(r0 >= least && r0 <= most && r0 > 0)) {
      let lo = l, hi = l;                                          // the radius grows with the distance from the middle: too near at lo, not at hi
      if (r0 > most) { lo = 0; while (hi - lo > 5e-5) { const q = (lo + hi) / 2; if (far(q) > most) hi = q; else lo = q; } hi = lo; }
      else {
        for (hi = Math.max(1.25 * l, 0.02); far(hi) < Math.max(least, 1e-9); hi *= 1.25) { lo = hi; if (!(hi < 100)) return null; }
        while (hi - lo > 5e-5 * Math.max(1, hi)) { const q = (lo + hi) / 2; if (far(q) < Math.max(least, 1e-9)) lo = q; else hi = q; }
      }
      sx = hi * ux; sy = hi * uy;
    }
    const pos = find(sx, sy); if (!pos) return null;
    // how the place moves with the point of the screen, along right and up: from a point on either side, or on one side if the hole swallows the light at the other
    const slope = (dx, dy) => { const p = find(sx + dx, sy + dy), q = find(sx - dx, sy - dy); return p || q ? pos.map((c, i) => ((p ? p[i] : c) - (q ? q[i] : c)) / (p && q ? 2 * eps : eps)) : null; };
    const px = slope(eps, 0), py = slope(0, eps); if (!px || !py) return null;
    const m = metric(pos, v.a), fr = throwFrame(v, pos), { rt, up } = fr;
    const J = [dot3(px, rt), dot3(py, rt), dot3(px, up), dot3(py, up)], det = J[0] * J[3] - J[1] * J[2];
    return { sx, sy, pos, r: m.r,
      aimOf: (dx, dy) => { const X = J[0] * dx + J[1] * dy, Y = J[2] * dx + J[3] * dy, w = [0, ...rt.map((c, i) => X * c + Y * up[i])]; return Math.atan2(m.g(w, fr.vecs[1]), m.g(w, fr.vecs[0])); },
      arrowOf: aim => { const w = [1, 2, 3].map(i => Math.cos(aim) * fr.vecs[0][i] + Math.sin(aim) * fr.vecs[1][i]), X = dot3(w, rt), Y = dot3(w, up), q = [(J[3] * X - J[1] * Y) / det, (J[0] * Y - J[2] * X) / det], l = Math.hypot(...q); return q.map(c => c / l); } };
  }

  // Its path from then on: free fall, worked out by the ball's own clock in the ingoing map, which stays usable where
  // things fall in, and handed back as the hovering camera's map has it. Steps are short enough that the map's time moves
  // by at most dtMax in one. The list ends when the ball's light has faded, when it has left for good, or at tMax. A ball
  // with the energy to leave counts as gone for good once it is moving outward further out than four times its starting
  // radius, than 60, and than 'reach' (for a picture that follows it further out than that).
  //   nodes: [{ t, tau, pos, U, r, dr, fade }]   the map's time since the throw, the ball's own time, its place, its
  //          4-velocity [t, x, y, z], its radius and how fast that changes, and the frequency at which its light leaves
  //          for far away along the outward direction, as a share of the frequency sent
  //   fate: 'falls in' | 'escapes' | 'in flight'      tauH: its own time when it crosses the horizon (null if it does not)
  //   energy: its energy for each unit of rest energy, as counted far away (1 or more: it can leave for good)
  //   tEnd, tauEnd: the map's time and the ball's own at the list's end;  rMax: the largest radius on the list
  function throwPath(start, { frac = 0.01, dtMax = 0.2, tMax = BALL.tMax, fade = BALL.fade, reach = 0 } = {}) {
    const a = start.a, rp = rHorizon(a);
    const moved = toIngoing(start.pos, a, [start.U]), m0 = metric(moved.pos, a, 1), cov = m0.lower(moved.vecs[0]), pt = cov[0];
    const gap0 = clockGap(m0.r, a), rFar = Math.max(4 * m0.r, 60, reach);
    const raw = (tau, tIn, x, p) => ({ tau, tIn, x, p, k: kerrD(x, p, pt, a, 1, 1) });
    const step = (s, h) => {
      const at = (k, c) => [s.x.map((v, j) => v + c * k.dx[j]), s.p.map((v, j) => v + c * k.dp[j])];
      const k1 = s.k, k2 = kerrD(...at(k1, h / 2), pt, a, 1, 1), k3 = kerrD(...at(k2, h / 2), pt, a, 1, 1), k4 = kerrD(...at(k3, h), pt, a, 1, 1);
      const w = f => h / 6 * (f(k1) + 2 * (f(k2) + f(k3)) + f(k4));
      return raw(s.tau + h, s.tIn + w(k => k.dt), s.x.map((v, j) => v + w(k => k.dx[j])), s.p.map((v, j) => v + w(k => k.dp[j])));
    };
    const pace = s => frac * s.k.r / Math.max(Math.hypot(...s.k.dx), Math.sqrt(2 / s.k.r));
    const seen = s => {                                          // the same moment as the hovering camera's map has it
      const o = toOutgoing(s.x, a, [[s.k.dt, ...s.k.dx]]), U = o.vecs[0], L = metric(o.pos, a).L;
      return { t: s.tIn - (clockGap(s.k.r, a) - gap0), tau: s.tau, pos: o.pos, U, r: s.k.r, dr: s.k.dr, fade: 1 / (U[0] + L[1] * U[1] + L[2] * U[2] + L[3] * U[3]) };
    };
    let s = raw(0, 0, moved.pos, cov.slice(1)), n = seen(s), fate = 'in flight', tauH = null; const nodes = [n];
    for (let i = 0; i < 100000; i++) {
      if (n.fade < fade) { fate = 'falls in'; break; }
      if (n.r > rFar && n.dr > 0 && -pt >= 1) { fate = 'escapes'; break; }
      if (n.t >= tMax) break;
      s = step(s, Math.min(pace(s), dtMax / n.U[0])); n = seen(s); nodes.push(n);
    }
    // Its light is too faint from here on, but the ball itself goes on, and meets the horizon at a finite reading of its own clock.
    for (let i = 0; fate === 'falls in' && tauH === null && i < 100000; i++) {
      const h = pace(s), next = step(s, h);
      if (next.k.r <= rp) { let lo = 0, hi = h; for (let j = 0; j < 60; j++) { const mid = (lo + hi) / 2; if (step(s, mid).k.r > rp) lo = mid; else hi = mid; } tauH = s.tau + hi; }
      s = next;
    }
    return { a, start, radius: start.radius, energy: -pt, fate, tauH, nodes, tEnd: n.t, tauEnd: n.tau, rMax: nodes.reduce((m, q) => Math.max(m, q.r), 0) };
  }

  // The ball at the moment t of the map's time, counted from the throw: its place, its own clock and its 4-velocity.
  // Before the throw it is held where it starts (held: true); after the list's end there is nothing to show: null.
  function throwAt(path, t) {
    const N = path.nodes, st = path.start;
    if (!(t > 0)) return { t, tau: 0, pos: st.pos, U: st.still, held: true };
    if (!(t <= path.tEnd)) return null;
    let lo = 0, hi = N.length - 1;
    while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (N[mid].t <= t) lo = mid; else hi = mid; }
    const A = N[lo], B = N[hi], w = B.t - A.t, s = (t - A.t) / w, s2 = s * s, s3 = s2 * s;
    // a cubic through both ends with the right slopes there: the slopes are the velocities for each unit of the map's time
    const H = [2 * s3 - 3 * s2 + 1, (s3 - 2 * s2 + s) * w, 3 * s2 - 2 * s3, (s3 - s2) * w];
    const D = [(6 * s2 - 6 * s) / w, 3 * s2 - 4 * s + 1, (6 * s - 6 * s2) / w, 3 * s2 - 2 * s];
    const fit = (ya, da, yb, db) => [H[0] * ya + H[1] * da + H[2] * yb + H[3] * db, D[0] * ya + D[1] * da + D[2] * yb + D[3] * db];
    const tau = fit(A.tau, 1 / A.U[0], B.tau, 1 / B.U[0]), ut = 1 / tau[1], pos = [], U = [ut];
    for (let i = 0; i < 3; i++) { const c = fit(A.pos[i], A.U[i + 1] / A.U[0], B.pos[i], B.U[i + 1] / B.U[0]); pos.push(c[0]); U.push(c[1] * ut); }
    return { t, tau: tau[0], pos, U, held: false };
  }

  // The same path as the list the picture reads: for every dt of the map's time, the place (x, y, z) and the ball's own
  // clock, as 32-bit numbers in rows of BALL.width. The picture joins neighbouring entries with straight lines.
  function throwTable(path, dt = BALL.dt) {
    if (path.tEnd / dt > BALL.samples - 1) dt = path.tEnd / (BALL.samples - 1.5);
    const n = Math.max(2, Math.floor(path.tEnd / dt) + 1), rows = Math.ceil(n / BALL.width), data = new Float32Array(4 * BALL.width * rows);
    for (let k = 0; k < n; k++) { const b = throwAt(path, k * dt) || throwAt(path, path.tEnd); data.set([b.pos[0], b.pos[1], b.pos[2], b.tau], 4 * k); }
    return { data, n, dt, width: BALL.width, rows };
  }

  // What a hovering camera (view v) sees of the ball at the moment t of the map's time. Light takes time to arrive, so
  // the camera sees an earlier moment of the flight. This finds the ray, followed back from the camera, that passes
  // through the place where the ball was when the ray was there:
  //   n      its direction on the screen, [right, up, forward]
  //   te     the moment the light left (wait: how long ago), tau: the ball's own clock then, pos and r: where it was
  //   shift  the light's frequency at the camera over the frequency the ball sent; far: the same for someone far away
  //   speed  how fast it was passing someone hovering at that place (null inside the ergosphere, where nobody hovers)
  //   cross  the radius of every place where that light went through the plane of the disk on its way to the camera,
  //          nearest the camera first (empty: nothing of the disk can be in front of the ball)
  // 'near' is the n found for a nearby moment, to start from; without it the start is a straight line to where the ball
  // was. The search stops once the ray passes within 'tol' of the ball's centre; one that comes within 'ok' and no nearer
  // counts as well. null when no such ray is found from that start. That does not mean there is nothing to see: light may still
  // reach the camera by a way round the hole that this search, which starts from a straight line, does not find.
  function throwSeen(v, path, t, { near = null, frac = 0.04, tol = 1e-7, ok = 1e-4 } = {}) {
    const a = v.a, cam = v.camM, rEsc = Math.max(1.5 * Math.hypot(...cam), 80, 1.05 * path.rMax);
    const off = (x, b) => [x[0] - b[0], x[1] - b[1], x[2] - b[2]];
    const unit3 = x => { const l = Math.hypot(...x); return x.map(c => c / l); };
    const perp = x => unit3(Math.abs(x[1]) < 0.9 ? [-x[2], 0, x[0]] : [0, x[2], -x[1]]);        // any unit vector at right angles to x
    const cross = (p, q) => [p[1] * q[2] - p[2] * q[1], p[2] * q[0] - p[0] * q[2], p[0] * q[1] - p[1] * q[0]];
    // The nearest that the ray from direction n comes to the ball, each taken at the same moment of the map's time.
    // Between two of the ray's points both are taken to move in straight lines. The ball's path has a corner at the
    // throw (held, then moving), so where the throw falls between two points one more point is put in at that moment.
    const pass = n => {
      const X = [], P = [], Tm = [], ray = launch(v, n); let best = null, x0 = null;
      trace(ray, a, { frac, lens: v.lens, rEsc, onStep: (x, r, p, tm) => {
        const j = X.length - 1;
        if (j >= 0 && t + Tm[j] > 0 && t + tm < 0) { const s = (t + Tm[j]) / (Tm[j] - tm); X.push(X[j].map((c, i) => c + s * (x[i] - c))); P.push(P[j].map((c, i) => c + s * (p[i] - c))); Tm.push(-t); }
        X.push(x); P.push(p); Tm.push(tm);
      } });
      for (let j = 0; j < X.length; j++) {
        const b = throwAt(path, t + Tm[j]), x1 = b && off(X[j], b.pos);
        if (x0 && x1) {
          const d = off(x1, x0), dd = dot3(d, d), s = dd > 0 ? Math.min(1, Math.max(0, -dot3(x0, d) / dd)) : 0, xi = x0.map((c, i) => c + s * d[i]), q = dot3(xi, xi);
          if (!best || q < best.q) best = { q, xi, d, ray, X, Tm, at: Tm[j - 1] + s * (Tm[j] - Tm[j - 1]), p: P[j - 1].map((c, i) => c + s * (P[j][i] - c)) };
        }
        x0 = x1;
      }
      return best;
    };
    let n = near;
    if (!n) {                                                    // straight lines, and light that takes as long as its distance
      let b = throwAt(path, Math.min(t, path.tEnd));
      for (let i = 0; i < 4 && b; i++) b = throwAt(path, t - Math.hypot(...off(b.pos, cam)));
      if (!b) return null;
      const d = off(b.pos, cam); n = unit3([dot3(d, v.vecs[1].slice(1)), dot3(d, v.vecs[2].slice(1)), dot3(d, v.vecs[0].slice(1))]);
    }
    let p0 = pass(n); if (!p0) return null;
    // Newton's method on the two ways the ray can be turned, against the two ways it can miss
    for (let it = 0; it < 12 && p0.q > tol * tol; it++) {
      const e1 = perp(n), e2 = cross(n, e1), dir = unit3(p0.d), E1 = perp(dir), E2 = cross(dir, E1), eps = 1e-4;
      const miss = p => [dot3(p.xi, E1), dot3(p.xi, E2)], F = miss(p0);
      const pa = pass(unit3(n.map((c, i) => c + eps * e1[i]))), pb = pass(unit3(n.map((c, i) => c + eps * e2[i]))); if (!pa || !pb) return null;
      const Fa = miss(pa), Fb = miss(pb), J = [(Fa[0] - F[0]) / eps, (Fb[0] - F[0]) / eps, (Fa[1] - F[1]) / eps, (Fb[1] - F[1]) / eps], det = J[0] * J[3] - J[1] * J[2];
      if (!(Math.abs(det) > 1e-14)) return null;
      let da = -(F[0] * J[3] - F[1] * J[1]) / det, db = -(J[0] * F[1] - J[2] * F[0]) / det, next = null;
      const big = Math.hypot(da, db); if (big > 0.2) { da *= 0.2 / big; db *= 0.2 / big; }
      for (let k = 0; k < 4 && !next; k++, da /= 2, db /= 2) { const m = unit3(n.map((c, i) => c + da * e1[i] + db * e2[i])), pm = pass(m); if (pm && pm.q < p0.q) { next = pm; n = m; } }
      if (!next) break;
      p0 = next;
    }
    if (!(p0.q < ok * ok)) return null;
    const te = t + p0.at, b = throwAt(path, te); if (!b) return null;
    const m = metric(b.pos, a), still = 1 - 2 * m.H, gamma = path.energy / Math.sqrt(Math.max(still, 1e-300));
    const sent = p0.ray.pt * b.U[0] + dot3(p0.p, b.U.slice(1));   // the light's frequency as the ball measures it, in the ray's units
    const planes = [];                                             // the plane of the disk, between the camera and the ball (the shader's own test)
    for (let j = 1; j < p0.X.length && p0.Tm[j - 1] > p0.at; j++) {
      const A = p0.X[j - 1], B = p0.X[j]; if ((A[1] < 0) === (B[1] < 0)) continue;
      const s = A[1] / (A[1] - B[1]), x = A[0] + s * (B[0] - A[0]), z = A[2] + s * (B[2] - A[2]);
      if (p0.Tm[j - 1] + s * (p0.Tm[j] - p0.Tm[j - 1]) > p0.at) planes.push(Math.sqrt(Math.max(x * x + z * z - a * a, 0)));
    }
    return { n, te, wait: -p0.at, tau: b.tau, held: b.held, pos: b.pos, r: m.r, shift: p0.ray.pt * v.blue / sent, far: p0.ray.pt / sent,
      speed: b.held ? 0 : still > 0 ? Math.sqrt(Math.max(1 - 1 / (gamma * gamma), 0)) : null, miss: Math.sqrt(p0.q), cross: planes };
  }

  return { rHorizon, R_ERGO, rPhoton, rIsco, bPhoton, metric, cameraFrame, kerrD, QUALITY, viewAt, view, turn, viewUniforms, meterStops, meterLevel, METER, meterUniforms, meterExposure, launch, screenDir, lensFor, rCaught, trace, equatorLight, bendFarOut, probe,
    observerFrame, twist, toIngoing, otherMap, BALL, clockGap, toOutgoing, throwStart, throwSpot, throwPath, throwAt, throwTable, throwSeen, fallStart, fallPath, fallAt, fallAtTime, fallFrame, fallFrom, fallView, fallSpeed, fallOutline, outlineSize, fallLens, rainDisc,
    diskOmega, diskShift, diskSpeed, orbitEnergy, orbitAngMom, efficiency, diskModel, SI, facts };
});

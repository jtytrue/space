// Draws a galaxy from lib/galaxy.js on a canvas (WebGL2): the glow of its stars, the dust that hides part of it, and the particles.
// Browser: <script src="../lib/galaxy-view.js"> defines globalThis.GalaxyView.
//
//   const v = GalaxyView.create(canvas);        null when this device cannot do it (GalaxyView.why says why)
//   v.size(width, height, ratio)                in CSS pixels, and how many real pixels go into one
//   v.look({ az, el, dist })                    turned by az, seen from el above the disk's plane, from a distance in kpc
//   v.draw(s, { gas })                          one picture of the run s; gas: show the gas instead of the starlight
//   v.where(x, y, z)                            where a place is on the canvas, for a label
//   v.back = () => …                            called when the picture must be drawn again because the graphics driver was reset
//
// HOW. The particles are laid on a map of the disk: old stars, places where stars form, gas. Every pixel then sends a ray through a
// flat cloud that has this map as its ground plan, thin for gas and thicker for old stars. Light is added up on the way, and dust,
// which goes with the gas, takes away part of what comes from behind it, blue more than red. So the dark lane of a disk seen from
// the side is not painted on. On top come points: a particle stands for millions of Suns, so it is drawn as several fine dots, spread a
// little along its way round (g.copies says how many). Where particles are few, their glow is spread wider, so that single ones do not
// show as blobs. How bright and how blue is a choice for the eye. The picture is seen from the side where the galaxy turns clockwise,
// as the Milky Way is usually drawn. A run may also bring its own ground plan (s.picture, see Galaxy.real).
(function (root, factory) { if (typeof module === 'object' && module.exports) module.exports = factory(); else root.GalaxyView = factory(); })(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';
  const HEAD = '#version 300 es\nprecision highp float; precision highp int; precision highp sampler2D;\n', SIZE = 128;
  const S = {
    cloud: [HEAD + 'layout(location=0) in vec2 corner; out vec2 at; void main() { at = corner; gl_Position = vec4(corner, 0., 1.); }', HEAD + `
      in vec2 at; out vec4 o; uniform sampler2D map; uniform mat3 turn; uniform vec3 eye; uniform vec2 focal; uniform float half_, only, bulge, ball;
      const float TOP = 2.4; const vec3 OLD = vec3(1., .74, .46), YOUNG = vec3(.42, .64, 1.), BLOCK = vec3(.72, 1., 1.35);
      float grit(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(.06711056, .00583715)))); }
      void main() {
        vec3 d = normalize(vec3(at / focal, -1.) * turn), lit = vec3(0.); float z = abs(d.z) < 1e-5 ? 1e-5 : d.z, a = (-TOP - eye.z) / z, b = (TOP - eye.z) / z, near = max(0., min(a, b)), far = max(a, b);
        float u = dot(eye.xy, d.xy), v = dot(d.xy, d.xy) + 1e-9, w = u * u - v * (dot(eye.xy, eye.xy) - half_ * half_); vec3 open = vec3(1.), mid = vec3(1.);
        if (w > 0.) { w = sqrt(w); near = max(near, (-u - w) / v); far = min(far, (-u + w) / v);
          const int N = 60; float h = (far - near) / float(N), t = near + h * grit(gl_FragCoord.xy), plane = -eye.z / z;
          if (h > 0.) for (int i = 0; i < N; i++, t += h) { vec3 p = eye + d * t; vec4 m = texture(map, .5 + .5 * p.xy / half_); m *= 1. - smoothstep(.86, 1., length(p.xy) / half_); float e = abs(p.z); m *= 1. - smoothstep(.9, TOP, e);      // thins out to nothing before the cloud ends: no edge in the picture
            vec3 glow = mix(OLD * m.r * exp(-e / .32) / .64 + YOUNG * m.g * 5. * exp(-e / .12) / .24, vec3(.35, .55, 1.) * m.b * 6. * exp(-e / .12) / .24, only);
            vec3 pass = exp(-BLOCK * m.b * 4.5 * (1. - only) * exp(-e / .09) / .18 * h); lit += open * glow * h; open *= pass; if (t < plane) mid = open; } }
        // the round bulge: half of it in front of the disk's plane, half behind
        vec3 q = cross(eye, d); float s = 1. + dot(q, q) / (ball * ball); lit += (1. - only) * OLD * bulge / (3.14159 * ball * ball * s * s) * .5 * (1. + open);
        o = vec4(lit, open.g); }`],
    dots: [HEAD + `layout(location=1) in vec4 p; uniform mat3 turn; uniform vec3 eye; uniform vec2 focal; uniform sampler2D cloud; uniform float grain, much, only, spread; out vec3 c;
      float luck(float n) { uint a = uint(gl_VertexID) * 1664525u + uint(gl_InstanceID) * 22695477u + uint(n) * 1013904223u; a = (a ^ (a >> 15u)) * 739982445u; a = (a ^ (a >> 12u)) * 695872825u; return float((a ^ (a >> 15u)) >> 8u) / 16777216. * 2. - 1.; }
      void main() { bool sky = p.w < -5.; vec3 q = p.xyz; if (gl_InstanceID > 0) { if (sky) { gl_Position = vec4(2., 2., 0., 1.); gl_PointSize = 1.; c = vec3(0.); return; }
          float r = length(q.xy), on = spread * (luck(1.) + luck(2.)) * (.15 + .09 * r), out_ = spread * (luck(3.) + luck(4.)) * (.12 + .035 * r), t = on / max(r, .3); q.xy = mat2(cos(t), sin(t), -sin(t), cos(t)) * q.xy * (1. + out_ / max(r, .3)); q.z += spread * (luck(5.) + luck(6.)) * .05;
          if (p.w > 19.) { float h = luck(1.), a = 3.14159 * luck(2.); q = length(p.xyz) * vec3(sqrt(1. - h * h) * vec2(cos(a), sin(a)), h); } }      // the bulge is round: its copies go anywhere at the same distance
        vec3 v = turn * (sky ? q : q - eye); if (v.z > -.01) { gl_Position = vec4(2., 2., 0., 1.); gl_PointSize = 1.; c = vec3(0.); return; } vec2 s = v.xy * focal / -v.z; gl_Position = vec4(s, 0., 1.);
        float behind = sky || q.z * eye.z < 0. ? textureLod(cloud, .5 + .5 * s, 0.).a : 1.; float age = p.w;      // age in billions of years; -1 falling gas, -2 gas in the disk, 20 a star of the bulge, below -5 a star of the background
        if (sky) { float k = -p.w - 6.; c = vec3(1., .93, .86) * k; gl_PointSize = grain * (1. + k); }
        else if (age < -1.5) { c = mix(vec3(.05, .06, .12), vec3(.3, .5, 1.), only) * much; gl_PointSize = grain; }
        else if (age < -.5) { c = vec3(.34, .36, .8) * .55 * much; gl_PointSize = grain * 1.15; }
        else { float y = exp(-age / .45); c = mix(mix(vec3(1., .66, .38), vec3(1., .86, .7), exp(-age / 3.)) * .42, vec3(.5, .72, 1.) * 1.9, y) * much * (1. - .93 * only); gl_PointSize = grain * (1. + .9 * y * (1. - only)); }
        c *= behind; }`,
    HEAD + 'in vec3 c; out vec4 o; void main() { vec2 q = 2. * gl_PointCoord - 1.; o = vec4(c * max(0., 1. - dot(q, q)), 0.); }'],
    last: [HEAD + 'layout(location=0) in vec2 corner; out vec2 uv; void main() { uv = .5 + .5 * corner; gl_Position = vec4(corner, 0., 1.); }',
      HEAD + `in vec2 uv; out vec4 o; uniform sampler2D cloud, dots; uniform float shine; void main() { vec3 c = texture(cloud, uv).rgb * shine + texture(dots, uv).rgb; float l = dot(c, vec3(.3, .5, .2)), k = log(1. + 2.6 * l) / (1. + log(1. + 2.6 * l)) * 1.25 / max(l, 1e-5);
        c *= k; c = mix(c, vec3(dot(c, vec3(.33))), smoothstep(.75, 1.25, k * l) * .45); o = vec4(pow(clamp(c, 0., 1.), vec3(.8)) + (fract(52.98 * fract(dot(gl_FragCoord.xy, vec2(.0671, .00584)))) - .5) / 255. + vec3(.012, .014, .022), 1.); }`]
  };
  let why = '';
  function create(canvas, { cap = 42000, stars = 700 } = {}) {
    const gl = canvas.getContext('webgl2', { alpha: false, antialias: false, depth: false, stencil: false, powerPreference: 'high-performance' });
    if (!gl) { why = 'This browser has no WebGL2.'; return null; }
    if (!(gl.getExtension('EXT_color_buffer_float') || gl.getExtension('EXT_color_buffer_half_float')) && !gl.isContextLost()) { why = 'The graphics of this device cannot add up light finely enough.'; return null; }
    const g = { gl, w: 1, h: 1, css: [1, 1], lost: false, share: 0.5 }, P = {}, dots = new Float32Array(4 * (cap + stars)), map = new Float32Array(4 * SIZE * SIZE), soft = new Float32Array(4 * SIZE * SIZE); const wide = new Float32Array(4 * SIZE * SIZE), line = new Float32Array(SIZE); let T = {}, vaoScreen, vaoDots, dotBuf, mapTex, ownTex = null, own = null, cam = { eye: [0, 0, 1], turn: new Float32Array(9), focal: [1, 1] };
    canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); g.lost = true; });
    canvas.addEventListener('webglcontextrestored', () => { g.lost = false; T = {}; setUp(); if (g.asked) g.size(...g.asked); if (g.back) g.back(); });
    function setUp() {
      gl.getExtension('EXT_color_buffer_float') || gl.getExtension('EXT_color_buffer_half_float');
      for (const name in S) { const p = gl.createProgram(); S[name].forEach((text, i) => { const s = gl.createShader(i ? gl.FRAGMENT_SHADER : gl.VERTEX_SHADER); gl.shaderSource(s, text); gl.compileShader(s); gl.attachShader(p, s); }); gl.linkProgram(p);
        if (!gl.getProgramParameter(p, gl.LINK_STATUS) && !gl.isContextLost()) throw new Error(`${name}: ${gl.getProgramInfoLog(p)} ${gl.getAttachedShaders(p).map(s => gl.getShaderInfoLog(s)).join(' ')}`);
        const u = {}, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS) || 0; for (let i = 0; i < n; i++) { const k = gl.getActiveUniform(p, i).name; u[k] = gl.getUniformLocation(p, k); } P[name] = { p, u }; }
      const buffer = (data, use) => { const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, data, use); return b; };
      vaoScreen = gl.createVertexArray(); gl.bindVertexArray(vaoScreen); buffer(new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
      vaoDots = gl.createVertexArray(); gl.bindVertexArray(vaoDots); dotBuf = buffer(dots.byteLength, gl.DYNAMIC_DRAW); gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 4, gl.FLOAT, false, 0, 0); gl.bindVertexArray(null);
      mapTex = texture(SIZE, SIZE); ownTex = own = null; gl.disable(gl.DEPTH_TEST); gl.disable(gl.CULL_FACE);
    }
    function texture(w, h) { const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, w, h, 0, gl.RGBA, gl.FLOAT, null); for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v); return t; }
    function target(w, h) { const t = texture(w, h), fb = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0); if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE && !gl.isContextLost()) throw new Error('this device cannot draw into a picture with fine steps of light'); return { t, fb, w, h }; }
    g.size = (w, h, ratio = 1) => { g.asked = [w, h, ratio]; const W = Math.max(2, Math.round(w * ratio)), H = Math.max(2, Math.round(h * ratio)); g.css = [w, h]; if (canvas.width === W && canvas.height === H && T.dots) return; canvas.width = g.w = W; canvas.height = g.h = H; g.ratio = ratio;
      for (const k in T) { gl.deleteTexture(T[k].t); gl.deleteFramebuffer(T[k].fb); } const k = Math.min(1, Math.max(g.share, 0.8 / ratio)); T = { dots: target(W, H), cloud: target(Math.max(2, Math.round(W * k)), Math.max(2, Math.round(H * k))) }; };
    g.look = ({ az = 0, el = 0.9, dist = 40, fov = 40 }) => { const ca = Math.cos(az), sa = Math.sin(az), ce = Math.cos(el), se = Math.sin(el), back = [ce * ca, ce * sa, se], right = [-sa, ca, 0], up = [-se * ca, -se * sa, ce]; for (let i = 0; i < 3; i++) { cam.turn[3 * i] = right[i]; cam.turn[3 * i + 1] = up[i]; cam.turn[3 * i + 2] = back[i]; }
      cam.eye = back.map(v => dist * v); const f = 1 / Math.tan(fov * Math.PI / 360), a = g.w / g.h; cam.focal = a > 1 ? [f / a, f] : [f, f * a]; cam.dist = dist; };
    g.where = (x, y, z = 0) => { const p = [x - cam.eye[0], y - cam.eye[1], z - cam.eye[2]], t = cam.turn, v = [0, 1, 2].map(i => t[i] * p[0] + t[i + 3] * p[1] + t[i + 6] * p[2]); return { x: g.css[0] * 0.5 * (1 + cam.focal[0] * v[0] / -v[2]), y: g.css[1] * 0.5 * (1 - cam.focal[1] * v[1] / -v[2]), front: v[2] < 0 }; };
    g.across = () => 2 * cam.dist / cam.focal[1] / g.css[1];                                   // kpc in one CSS pixel, at the centre

    // the background: the same few faint stars each time
    { let a = 7; const r = () => { a = Math.imul(a ^ (a >>> 15), 0x2c1b3c6d) + 0x6D2B79F5 | 0; return ((a ^ (a >>> 13)) >>> 0) / 4294967296; }; for (let i = 0; i < stars; i++) { const z = 2 * r() - 1, q = 2 * Math.PI * r(), h = Math.sqrt(1 - z * z); dots.set([h * Math.cos(q), h * Math.sin(q), z, -6 - Math.min(1, 0.06 * (r() + 0.02) ** -0.6)], 4 * i); } }
    g.copies = s => (s.picture ? 1 : Math.max(1, Math.min(12, Math.round(120000 / s.N))));
    function blur(a, c, r) { for (let pass = 0; pass < 2; pass++) for (const [step, next] of [[4, 4 * SIZE], [4 * SIZE, 4]]) for (let k = 0; k < SIZE; k++) { let sum = 0; const o = k * next + c; for (let i = 0; i < r; i++) sum += a[o + i * step]; for (let i = 0; i < SIZE; i++) { if (i + r < SIZE) sum += a[o + (i + r) * step]; if (i > r) sum -= a[o + (i - r - 1) * step]; line[i] = sum / (2 * r + 1); } for (let i = 0; i < SIZE; i++) a[o + i * step] = line[i]; } }
    function lay(s) {                                                                            // the ground plan: hundreds of Suns per square parsec
      const { half, N, nd, x, y, z, state, born, unit, t } = s, cell = 2 * half / SIZE, k = unit / (cell * cell * 1e8); map.fill(0); let n = stars;
      for (let i = 0; i < N; i++) { const q = state[i]; if (q === 0 || q === 4) continue; if (n < stars + cap) { const o = 4 * n++; dots[o] = x[i]; dots[o + 1] = -y[i]; dots[o + 2] = z[i]; dots[o + 3] = q === 1 ? -1 : q === 2 ? -2 : q === 5 ? 20 : Math.max(0, t - born[i]) / 1000; }
        if (s.picture || i >= nd || q === 1) continue; const a = (x[i] + half) / cell - 0.5, b = (half - y[i]) / cell - 0.5; if (!(a >= 1 && b >= 1 && a < SIZE - 2 && b < SIZE - 2)) continue; const ix = a | 0, iy = b | 0, u = a - ix, v = b - iy, j = 4 * (iy * SIZE + ix) + (q === 2 ? 2 : 0); map[j] += k * (1 - u) * (1 - v); map[j + 4] += k * u * (1 - v); map[j + 4 * SIZE] += k * (1 - u) * v; map[j + 4 * SIZE + 4] += k * u * v; }
      if (s.picture) return n;
      // a few thousand particles stand for a smooth cloud, so the plan is smoothed: a little everywhere, and over a wide patch where particles are few
      wide.set(map); blur(wide, 0, 4); blur(wide, 2, 5);
      for (let pass = 0; pass < (N < 15000 ? 3 : 2); pass++) { soft.fill(0); for (let y = 1; y < SIZE - 1; y++) for (let x = 1; x < SIZE - 1; x++) { const o = 4 * (y * SIZE + x), r = 4 * SIZE; for (let c = 0; c < 3; c += 2) soft[o + c] = 0.25 * map[o + c] + 0.125 * (map[o + c - 4] + map[o + c + 4] + map[o + c - r] + map[o + c + r]) + 0.0625 * (map[o + c - r - 4] + map[o + c - r + 4] + map[o + c + r - 4] + map[o + c + r + 4]); } map.set(soft); }
      for (let o = 0; o < map.length; o += 4) { const a = wide[o], b = wide[o + 2], k = a * a / (a * a + 0.5), h = b * b / (b * b + 0.06); map[o] = a + k * (map[o] - a); map[o + 2] = b + h * (map[o + 2] - b); }
      for (let o = 0; o < map.length; o += 4) map[o + 1] = map[o + 2] * map[o + 2] / (map[o + 2] + 0.14);      // where gas is dense, stars form
      return n;
    }
    g.draw = (s, { gas = false } = {}) => {
      if (g.lost || gl.isContextLost() || !T.dots) return false; const n = s ? lay(s) : stars, use = name => { const { p, u } = P[name]; gl.useProgram(p); if (u.turn) { gl.uniformMatrix3fv(u.turn, false, cam.turn); gl.uniform3fv(u.eye, cam.eye); gl.uniform2fv(u.focal, cam.focal); } if (u.only) gl.uniform1f(u.only, gas ? 1 : 0); return u; };
      const tex = (unit, at, t) => { gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, t); gl.uniform1i(at, unit); }, into = t => { gl.bindFramebuffer(gl.FRAMEBUFFER, t ? t.fb : null); gl.viewport(0, 0, t ? t.w : g.w, t ? t.h : g.h); };
      const many = s ? g.copies(s) : 1, pic = s && s.picture; gl.activeTexture(gl.TEXTURE0); if (pic && own !== pic) { if (ownTex) gl.deleteTexture(ownTex); ownTex = texture(pic.size, pic.size); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, pic.size, pic.size, gl.RGBA, gl.FLOAT, pic.data); own = pic; }
      gl.bindTexture(gl.TEXTURE_2D, mapTex); if (s && !pic) gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, SIZE, SIZE, gl.RGBA, gl.FLOAT, map); gl.bindBuffer(gl.ARRAY_BUFFER, dotBuf); gl.bufferSubData(gl.ARRAY_BUFFER, 0, dots, 0, 4 * n);
      gl.disable(gl.BLEND); gl.bindVertexArray(vaoScreen); into(T.cloud); { const u = use('cloud'); tex(0, u.map, pic ? ownTex : mapTex); gl.uniform1f(u.half_, s ? s.half : 1); gl.uniform1f(u.ball, s ? s.p.bulgeSize : 1); gl.uniform1f(u.bulge, s ? s.count[5] / Math.max(1, s.nb) * s.p.bulge / 1e8 : 0); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); }
      into(T.dots); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); { const u = use('dots'); tex(0, u.cloud, T.cloud.t); gl.uniform1f(u.grain, 1.6 * Math.max(1, g.ratio)); gl.uniform1f(u.spread, 1); gl.uniform1f(u.much, s ? 0.62 * Math.sqrt(20000 / s.N / many) : 0); gl.bindVertexArray(vaoDots); gl.drawArraysInstanced(gl.POINTS, 0, n, many); }
      gl.disable(gl.BLEND); gl.bindVertexArray(vaoScreen); into(null); { const u = use('last'); tex(0, u.cloud, T.cloud.t); tex(1, u.dots, T.dots.t); gl.uniform1f(u.shine, 0.16); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); } gl.bindVertexArray(null); return true;
    };
    try { setUp(); g.size(canvas.clientWidth || 300, canvas.clientHeight || 200, 1); } catch (e) { why = e.message; return null; }
    return g;
  }
  return { create, get why() { return why; }, SHADERS: S };
});

// Draws glowing gas on a canvas (WebGL2): stars made of parcels from lib/gas.js, black holes, the cloud of a kilonova, jets, lines.
// It only draws what it is given. What the gas does comes from lib/crash.js, how it shines from lib/kilonova.js.
// Browser: <script src="../lib/glow.js"> defines globalThis.Glow.
//
//   const g = Glow.create(canvas);              null when this device cannot do it (Glow.why says why)
//   g.size(width, height, ratio)                in CSS pixels, and how many real pixels go into one
//   g.look({ at, az, el, dist, fov })           where the camera looks from: turned by az about z, raised by el, at a distance
//   g.draw({ gas, holes, cloud, beams, lines, shine })   one picture
//   g.where(x, y, z)                            where a place in space is on the canvas, for a label: { x, y, front }
//   g.back = () => …                            called when the picture must be drawn again because the graphics driver was reset
//
// HOW GAS IS DRAWN. Every parcel is spread out as in the simulation, and what matters on a line of sight is how much gas lies on
// it: much gas is opaque and shows only its front, little gas is seen through. So per pixel three sums are taken over all
// parcels: how much gas; how much, with the front counting far more than the back; and the colour, weighted in the same way.
// Nothing has to be sorted, and nothing pops when parcels change places. The sums are kept in half-precision numbers, which end at
// 65,504: so the front may count at most exp(4.2) times (see tanh below), and a star may be some 300 times too thick to see through.
(function (root, factory) { if (typeof module === 'object' && module.exports) module.exports = factory(); else root.Glow = factory(); })(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';
  const HEAD = '#version 300 es\nprecision highp float; precision highp int; precision highp sampler2D; precision highp sampler3D;\n';
  const CORNER = 'layout(location=0) in vec2 corner;', SCREEN = HEAD + CORNER + 'out vec2 uv; void main() { uv = 0.5 + 0.5 * corner; gl_Position = vec4(corner, 0., 1.); }';
  const CAMERA = 'uniform mat3 turn; uniform vec3 eye; uniform vec2 focal; uniform vec2 pixel;';      // turn: world to camera; pixel: size of one pixel, where the picture is 2 wide and 2 high
  const HOLES = 'uniform vec4 hole[2]; float open(vec3 p) { float s = 1.; for (int i = 0; i < 2; i++) if (hole[i].w > 0. && p.z < hole[i].z) { vec3 d = normalize(p); float b = length(cross(hole[i].xyz, d)); s *= smoothstep(hole[i].w * .97, hole[i].w * 1.03, b); } return s; }';      // hidden behind a hole?
  const S = {
    // the stars of the background; light from behind a hole is bent round it (the brighter of the two images of a point lens)
    stars: [HEAD + CORNER + 'layout(location=1) in vec4 star; layout(location=2) in vec3 tint;' + CAMERA + `uniform vec4 lens; uniform float grain; out vec2 q; out vec3 c;
      void main() { vec3 d = turn * star.xyz; float gain = 1.; if (lens.w > 0.) { float a = acos(clamp(dot(d, lens.xyz), -1., 1.)); if (a < 1.2) { float s = sqrt(a * a + 4. * lens.w), b = .5 * (a + s); vec3 side = normalize(d - lens.xyz * dot(d, lens.xyz)); d = lens.xyz * cos(b) + side * sin(b); gain = min(6., b / s * b / max(a, 1e-3)); } }
      q = corner; float big = grain * (1. + .55 * star.w); c = tint * star.w * gain; gl_Position = d.z < -.02 ? vec4(d.xy * focal / -d.z + corner * pixel * big, 0., 1.) : vec4(2., 2., 0., 1.); }`,
    HEAD + 'in vec2 q; in vec3 c; out vec4 o; void main() { float r = dot(q, q); o = vec4(c * exp(-5. * r) * (1. - r * r) * step(r, 1.), 0.); }'],
    gas: [HEAD + CORNER + 'layout(location=1) in vec4 at; layout(location=2) in vec4 col;' + CAMERA + `uniform vec2 front; uniform float least; out vec2 q; out vec3 v; flat out vec4 c; flat out vec2 w;
      void main() { vec3 p = turn * (at.xyz - eye); float far = -p.z, r = 2. * at.w, small = least * far * max(pixel.x / focal.x, pixel.y / focal.y); if (at.w <= 0. || far < .02 * r + 1e-6) { gl_Position = vec4(2., 2., 0., 1.); return; }
      float R = max(r, small); q = corner; v = p + vec3(corner * R, 0.); c = vec4(col.rgb, col.a * (r / R) * (r / R)); float z = clamp((p.z + front.x) * front.y, -24., 24.); w = vec2(exp(4.2 * tanh(z / 4.2)), z / 8.); gl_Position = vec4(v.xy * focal, 0., far); }`,
    HEAD + HOLES + 'in vec2 q; in vec3 v; flat in vec4 c; flat in vec2 w; layout(location=0) out vec4 a; layout(location=1) out vec4 b; void main() { float s = 1. - dot(q, q); if (s <= 0.) discard; float t = c.a * s * s * s * s * s * s * open(v); a = vec4(c.rgb * t * w.x, t * w.x); b = vec4(t, t * w.x * w.y, 0., 0.); }'],
    lay: [SCREEN, HEAD + `in vec2 uv; uniform sampler2D a, b; uniform float edge, steep, thin; uniform vec2 px; uniform vec3 dusk; out vec4 o;
      float front(vec2 p, float z) { float k = texture(a, p).a; return k > 1e-6 ? texture(b, p).g / k : z; }
      void main() { vec4 p = texture(a, uv); float t = texture(b, uv).r, k = t / (t + thin + 1e-9); t *= k * k; float cover = 1. - exp(-t); if (cover < .0005) { o = vec4(0.); return; } cover *= cover / (cover + .006); vec3 c = p.rgb / max(p.a, 1e-7); float z = front(uv, 0.);
        vec2 s = vec2(front(uv + vec2(px.x, 0.), z) - front(uv - vec2(px.x, 0.), z), front(uv + vec2(0., px.y), z) - front(uv - vec2(0., px.y), z)) * steep;
        float slant = pow(1. + dot(s, s), -.42), deep = (1. - exp(-t / edge)) * mix(1., slant, cover); o = vec4(c * mix(dusk, vec3(1.), deep) * cover, cover); }`],      // where we look at the gas at a slant we see only its cooler outside: the rim of a star is dimmer and redder. The faintest gas fades to nothing: cut off, it would end in a line
    lay2: [SCREEN, HEAD + 'in vec2 uv; uniform sampler2D a; uniform float much; out vec4 o; void main() { o = texture(a, uv) * much; }'],
    disc: [HEAD + CORNER + CAMERA + 'uniform vec4 body; out vec2 q; void main() { vec3 p = body.xyz; q = corner * 1.6; gl_Position = p.z < 0. ? vec4((p.xy + corner * 1.6 * body.w) * focal, 0., -p.z) : vec4(2., 2., 0., 1.); }',
    HEAD + 'in vec2 q; uniform vec4 rim; uniform float soft; out vec4 o; void main() { float r = length(q), k = 1. - smoothstep(1. - soft, 1. + soft, r), g = exp(-pow((r - 1.) / max(.035, soft), 2.)) + .16 * exp(-max(0., r - 1.) * 7.) * step(1., r); o = vec4(rim.rgb * g * rim.a, k); }'],
    // The cloud of a kilonova: everything flies straight out, so the picture only grows and thins. A fast outer part, and a slower one inside
    // it that reaches farther at the belt than at the poles. thick: how opaque each is from its middle to its edge. Lengths in units of the outer edge.
    // Beyond each edge a little of the gas runs ahead, thinner and thinner, in streaks that point outwards; it ends at 1.6 times the edge
    cloud: [SCREEN, HEAD + `in vec2 uv; uniform mat3 turn; uniform vec3 eye; uniform vec2 focal; uniform float radius, clump; uniform vec2 thick, inner; uniform vec3 fast, slow, belt; uniform sampler3D noise; uniform sampler2D grit; out vec4 o;
      bool cut(vec3 e, vec3 d, vec3 k, out vec2 t) { e /= k; d /= k; float a = dot(d, d), b = dot(e, d), q = b * b - a * (dot(e, e) - 1.); if (q <= 0.) return false; q = sqrt(q); t = vec2(max(0., (-b - q) / a), (-b + q) / a); return t.y > 0.; }
      vec3 sum = vec3(0.); float through = 1.; float ahead(float r, float ray) { return (.34 * ray * ray * exp(-10. * max(0., r - .88)) + .03 * ray * exp(-5. * max(0., r - .88))) * smoothstep(1.6, 1.3, r); }
      void walk(vec3 e, vec3 d, float from, float to, int n, float bend, float jump) {
        float last = from; vec3 k = vec3(inner.xx, inner.y);
        for (int i = 0; i < n; i++) { float f = (float(i) + jump) / float(n), t = from + (to - from) * f * mix(1., f, bend), step = t - last; last = t; vec3 p = e + d * t; float r = length(p); vec3 dir = p / max(r, 1e-4);
          float big = texture(noise, p * .8 + .5).r, fine = texture(noise, dir * .7 + r * .3).g, ray = texture(noise, dir * 1.7 + .11).g, soft = texture(noise, dir * .42 + .27).r, lump = max(.12, 1. + clump * (2.4 * big + 1.4 * fine - 1.9)), R = r / (.985 + .03 * (soft - .5)), s = length(p / k) / (1. - .10 * (fine - .5) - .10 * (soft - .5)), up = smoothstep(.25, .85, abs(dir.z) + .25 * (big - .5)), slant = max(0., -dot(dir, d));
          ray *= ray; float A = thick.x * ahead(R, ray), B = thick.y * ahead(s, ray); if (R < 1.) A += thick.x * 1.875 * (1. - R * R) * (1. - R * R) * lump; if (s < 1.) B += thick.y * 1.875 * (1. - s * s) * (1. - s * s) * lump; float x = (A + B) * step; if (x <= 0.) continue;
          vec3 c = (A * fast * mix(.72, 1., up) + B * mix(belt, slow, up)) / (A + B) * (.72 + .56 * fine) * mix(vec3(.60, .47, .40), vec3(1.), pow(slant, .7)); float a = 1. - exp(-x); sum += through * a * c; through *= 1. - a; if (through < .003) return; }
      }
      void main() {
        vec3 d = normalize(vec3((2. * uv - 1.) / focal, -1.) * turn), e = eye / radius; vec2 T, t, u; if (!cut(e, d, vec3(1.6), T)) { o = vec4(0.); return; } float jump = texelFetch(grit, ivec2(gl_FragCoord.xy) & 63, 0).r;
        if (!cut(e, d, vec3(1.), t)) { walk(e, d, T.x, T.y, 18, 0., jump); o = vec4(sum, 1. - through); return; } walk(e, d, T.x, t.x, 9, 0., jump);
        if (thick.y > 0. && cut(e, d, vec3(inner.xx, inner.y), u)) { walk(e, d, t.x, u.x, 14, 1., jump); if (through > .003) walk(e, d, u.x, u.y, 18, 1., jump); if (through > .003) walk(e, d, u.y, t.y, 6, 0., jump); } else walk(e, d, t.x, t.y, 22, min(1., thick.x * .1), jump);
        if (through > .003) walk(e, d, t.y, T.y, 5, 0., jump);
        o = vec4(sum, 1. - through); }`],
    // a beam: brightest along its middle, fading towards its far end, round at both ends. q: how far aside, how far along, how wide it is there. All three grow evenly
    // over the whole shape, so its two triangles agree; the share of the width does not, and would put a kink where they meet
    beam: [HEAD + CORNER + CAMERA + 'uniform vec3 from, to; uniform vec2 wide; out vec3 q; void main() { vec3 a = turn * (from - eye), b = turn * (to - eye); a.z = min(a.z, -1e-4); b.z = min(b.z, -1e-4); vec2 A = a.xy * focal / -a.z, B = b.xy * focal / -b.z, asp = vec2(focal.y / focal.x, 1.), u = (B - A) * asp; float L = length(u); u = L > 1e-5 ? u / L : vec2(0., 1.); vec2 n = vec2(-u.y, u.x); float k = .5 + .5 * corner.y, w = mix(wide.x * focal.y / -a.z, wide.y * focal.y / -b.z, k); w = max(w, 2.5 * pixel.y); q = vec3(corner.x * w, k, w); gl_Position = vec4(mix(A, B, k) + (n * corner.x * w + u * (k - .5) * w * .6) / asp, 0., 1.); }',
    HEAD + 'in vec3 q; uniform vec4 tint; out vec4 o; void main() { float x = q.x / q.z, r = min(1., x * x), y = min(1., q.y * (1. + .5 * r)), a = (exp(-26. * r) + .30 * exp(-4.5 * r)) * (1. - r * r) * smoothstep(0., .2, q.y - .14 * r) * pow(1. - y, 1.3) * 1.6 * tint.a; o = vec4(tint.rgb * a, 0.); }'],
    line: [HEAD + CORNER + 'layout(location=1) in vec4 a; layout(location=2) in vec4 b; layout(location=3) in vec4 tint;' + CAMERA + 'uniform vec2 thick; out vec2 q; flat out vec4 c; out float along; void main() { vec3 p = turn * (a.xyz - eye), r = turn * (b.xyz - eye); if (p.z > -1e-4 || r.z > -1e-4) { gl_Position = vec4(2., 2., 0., 1.); return; } vec2 P = p.xy * focal / -p.z, R = r.xy * focal / -r.z, d = (R - P) / pixel; float L = length(d); d = L > 1e-4 ? d / L : vec2(1., 0.); vec2 n = vec2(-d.y, d.x); float k = .5 + .5 * corner.x; q = vec2(corner.x, corner.y); c = tint; along = mix(a.w, b.w, k); gl_Position = vec4(mix(P, R, k) + (n * corner.y * thick.x + d * corner.x * .5) * pixel, 0., 1.); }',
    HEAD + 'in vec2 q; flat in vec4 c; in float along; uniform vec2 thick; out vec4 o; void main() { float a = (1. - smoothstep(.35, 1., abs(q.y))) * c.a; if (thick.y > 0. && fract(along * thick.y) > .55) a = 0.; o = vec4(c.rgb * a, 0.); }'],
    down: [SCREEN, HEAD + 'in vec2 uv; uniform sampler2D a; uniform vec2 px; uniform float first; out vec4 o; void main() { vec3 s = vec3(0.); float w = 0.; for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { float k = float((2 - abs(x)) * (2 - abs(y))); vec3 c = min(texture(a, uv + vec2(x, y) * px).rgb, 60.); if (first > 0.) k /= 1. + max(c.r, max(c.g, c.b)); s += k * c; w += k; } o = vec4(s / w, 1.); }'],      // first: no single bright pixel may flicker the whole glow
    up: [SCREEN, HEAD + 'in vec2 uv; uniform sampler2D a; uniform vec2 px; uniform float much; out vec4 o; void main() { vec3 s = vec3(0.); for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) s += float((2 - abs(x)) * (2 - abs(y))) * texture(a, uv + vec2(x, y) * px).rgb; o = vec4(s / 16. * much, 1.); }'],
    last: [SCREEN, HEAD + `in vec2 uv; uniform sampler2D a, glow, grit; uniform float shine, haze; out vec4 o;
      void main() { vec3 c = (texture(a, uv).rgb + haze * texture(glow, uv).rgb) * shine; float l = max(c.r, max(c.g, c.b)), m = 1. - exp(-l); c = l > 1e-6 ? c / l * m : vec3(0.); c = mix(c, vec3(m), .75 * smoothstep(1.2, 9., l)); c = mix(12.92 * c, 1.055 * pow(max(c, 1e-5), vec3(1. / 2.4)) - .055, step(.0031308, c)); o = vec4(c + (texelFetch(grit, ivec2(gl_FragCoord.xy) & 63, 0).r - .5) / 255., 1.); }`],      // bright light keeps its hue until it is very bright, as on film; and a grain too fine to see, against bands
  };
  let why = '';
  function random(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

  function create(canvas, { cap = 9000, stars = 1600 } = {}) {
    const gl = canvas.getContext('webgl2', { alpha: false, antialias: false, depth: false, stencil: false, powerPreference: 'high-performance' });
    if (!gl) { why = 'This browser has no WebGL2.'; return null; }
    const able = () => gl.getExtension('EXT_color_buffer_float') || gl.getExtension('EXT_color_buffer_half_float');      // to be asked for again after a reset of the graphics driver
    if (!able() && !gl.isContextLost()) { why = 'The graphics of this device cannot add up light finely enough.'; return null; }
    const g = { gl, w: 1, h: 1, gasShare: 0.5, lost: gl.isContextLost() }, P = {};      // lost while it was being set up: then all of that is done when the graphics are back
    canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); g.lost = true; });
    canvas.addEventListener('webglcontextrestored', () => { g.lost = false; T = {}; setUp(); if (g.asked) g.size(...g.asked); if (g.back) g.back(); });      // g.back: what the page wants done then

    let corner, gasBuf, starBuf, lineBuf, vaoScreen, vaoGas, vaoStars, vaoLine, noise, grit; const gas = new Float32Array(8 * cap), lineCap = 4000, line = new Float32Array(12 * lineCap);
    function program(name) {
      const [vs, fs] = S[name], p = gl.createProgram(); for (const [kind, text] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) { const s = gl.createShader(kind); gl.shaderSource(s, text); gl.compileShader(s); gl.attachShader(p, s); s.name = name; }
      gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS) && !gl.isContextLost()) throw new Error(`${name}: ${gl.getProgramInfoLog(p)} ${gl.getAttachedShaders(p).map(s => gl.getShaderInfoLog(s)).join(' ')}`);
      const u = {}, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS) || 0; for (let i = 0; i < n; i++) { const a = gl.getActiveUniform(p, i), k = a.name.replace('[0]', ''); u[k] = gl.getUniformLocation(p, a.name); } P[name] = { p, u };
    }
    function buffer(data, use) { const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, data, use || gl.STATIC_DRAW); return b; }
    function array(...parts) { const v = gl.createVertexArray(); gl.bindVertexArray(v); gl.bindBuffer(gl.ARRAY_BUFFER, corner); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0); for (const [b, at, n, stride, off] of parts) { gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.enableVertexAttribArray(at); gl.vertexAttribPointer(at, n, gl.FLOAT, false, 4 * stride, 4 * off); gl.vertexAttribDivisor(at, 1); } gl.bindVertexArray(null); return v; }
    function setUp() {
      able();
      for (const k in S) program(k); corner = buffer(new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1])); gasBuf = buffer(gas.byteLength, gl.DYNAMIC_DRAW); lineBuf = buffer(line.byteLength, gl.DYNAMIC_DRAW);
      // the background: stars at random places; few bright and many faint, as in the sky; colours from orange to blue
      const r = random(11), sky = new Float32Array(7 * stars); for (let i = 0; i < stars; i++) { const z = 2 * r() - 1, a = 2 * Math.PI * r(), s = Math.sqrt(1 - z * z), f = Math.min(3, 0.09 * r() ** -0.62), t = r(); sky.set([s * Math.cos(a), s * Math.sin(a), z, f, 1 - 0.32 * t * t, 0.86 - 0.06 * Math.abs(t - 0.5), 0.7 + 0.42 * t], 7 * i); } starBuf = buffer(sky);
      vaoScreen = array(); vaoGas = array([gasBuf, 1, 4, 8, 0], [gasBuf, 2, 4, 8, 4]); vaoStars = array([starBuf, 1, 4, 7, 0], [starBuf, 2, 3, 7, 4]); vaoLine = array([lineBuf, 1, 4, 12, 0], [lineBuf, 2, 4, 12, 4], [lineBuf, 3, 4, 12, 8]);
      // cloudy noise that repeats without a seam, in two finenesses; and a small tile of evenly spread random numbers
      const n = 40, vol = new Uint8Array(2 * n ** 3), rr = random(5), grid = m => Float32Array.from({ length: m ** 3 }, rr), smooth = t => t * t * (3 - 2 * t), at = (A, m, x, y, z) => { x *= m; y *= m; z *= m; const X = Math.floor(x), Y = Math.floor(y), Z = Math.floor(z), u = smooth(x - X), v = smooth(y - Y), w = smooth(z - Z), q = (i, j, k) => A[((X + i) % m) + m * (((Y + j) % m) + m * ((Z + k) % m))]; let s = 0; for (let k = 0; k < 2; k++) for (let j = 0; j < 2; j++) for (let i = 0; i < 2; i++) s += q(i, j, k) * (i ? u : 1 - u) * (j ? v : 1 - v) * (k ? w : 1 - w); return s; };
      const g4 = grid(4), g8 = grid(8), g16 = grid(16); for (let k = 0, o = 0; k < n; k++) for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const x = i / n, y = j / n, z = k / n, a = at(g4, 4, x, y, z), b = at(g8, 8, x, y, z), c = at(g16, 16, x, y, z); vol[o++] = 255 * Math.min(1, Math.max(0, 1.7 * (0.5 * a + 0.32 * b + 0.18 * c) - 0.35)); vol[o++] = 255 * Math.min(1, Math.max(0, 1.7 * (0.2 * a + 0.4 * b + 0.4 * c) - 0.35)); }
      gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1); noise = gl.createTexture(); gl.bindTexture(gl.TEXTURE_3D, noise); gl.texImage3D(gl.TEXTURE_3D, 0, gl.RG8, n, n, n, 0, gl.RG, gl.UNSIGNED_BYTE, vol); for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.REPEAT], [gl.TEXTURE_WRAP_T, gl.REPEAT], [gl.TEXTURE_WRAP_R, gl.REPEAT]]) gl.texParameteri(gl.TEXTURE_3D, k, v);
      const tile = new Uint8Array(64 * 64); for (let y = 0; y < 64; y++) for (let x = 0; x < 64; x++) tile[64 * y + x] = 256 * ((52.9829189 * ((0.06711056 * x + 0.00583715 * y) % 1)) % 1); grit = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, grit); gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, 64, 64, 0, gl.RED, gl.UNSIGNED_BYTE, tile); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
      gl.disable(gl.DEPTH_TEST); gl.disable(gl.CULL_FACE);
    }

    // ---- the pictures drawn into, before the last one ----
    let T = {}; const drop = t => { if (t) { t.tex.forEach(x => gl.deleteTexture(x)); gl.deleteFramebuffer(t.fb); } };
    function target(w, h, n = 1) { const fb = gl.createFramebuffer(), tex = []; gl.bindFramebuffer(gl.FRAMEBUFFER, fb); for (let i = 0; i < n; i++) { const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, w, h, 0, gl.RGBA, gl.HALF_FLOAT, null); for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0 + i, gl.TEXTURE_2D, t, 0); tex.push(t); } if (n > 1) gl.drawBuffers([gl.COLOR_ATTACHMENT0, gl.COLOR_ATTACHMENT1]); if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE && !gl.isContextLost()) throw new Error('this device cannot draw into a picture with fine steps of light'); return { fb, tex, w, h }; }
    g.size = (w, h, ratio = 1) => {
      g.asked = [w, h, ratio]; const W = Math.max(2, Math.round(w * ratio)), H = Math.max(2, Math.round(h * ratio)); if (g.css && g.css[0] === w && g.css[1] === h && canvas.width === W && canvas.height === H && T.scene) return; g.css = [w, h]; canvas.width = g.w = W; canvas.height = g.h = H; g.ratio = ratio;
      drop(T.scene); drop(T.gas); drop(T.cloud); (T.glow || []).forEach(drop); const k = Math.min(1, Math.max(g.gasShare, 0.9 / ratio)); T = { scene: target(W, H), gas: target(Math.max(2, Math.round(W * k)), Math.max(2, Math.round(H * k)), 2), cloud: target(Math.max(2, Math.round(W * k)), Math.max(2, Math.round(H * k))), glow: [] };
      for (let i = 0, x = W >> 1, y = H >> 1; i < 6 && Math.min(x, y) > 4; i++, x >>= 1, y >>= 1) T.glow.push(target(x, y));
    };

    // ---- the camera ----
    const cam = { turn: new Float32Array(9), eye: [0, 0, 0], focal: [1, 1], dist: 1 };
    g.look = ({ at = [0, 0, 0], az = 0, el = 0.5, dist = 5, fov = 40 }) => {
      const ca = Math.cos(az), sa = Math.sin(az), ce = Math.cos(el), se = Math.sin(el), back = [ce * ca, ce * sa, se], right = [-sa, ca, 0], up = [-se * ca, -se * sa, ce]; for (let i = 0; i < 3; i++) { cam.turn[3 * i] = right[i]; cam.turn[3 * i + 1] = up[i]; cam.turn[3 * i + 2] = back[i]; }
      cam.eye = at.map((v, i) => v + dist * back[i]); const f = 1 / Math.tan(fov * Math.PI / 360), a = g.w / g.h; cam.focal = a > 1 ? [f / a, f] : [f, f * a]; cam.dist = dist; cam.back = back; cam.right = right; cam.up = up; return cam;       // fov is across the shorter side
    };
    const view = p => { const x = p[0] - cam.eye[0], y = p[1] - cam.eye[1], z = p[2] - cam.eye[2], t = cam.turn; return [t[0] * x + t[3] * y + t[6] * z, t[1] * x + t[4] * y + t[7] * z, t[2] * x + t[5] * y + t[8] * z]; };
    g.where = (x, y, z) => { const p = view([x, y, z]), front = p[2] < 0; return { x: g.css[0] * 0.5 * (1 + cam.focal[0] * p[0] / -p[2]), y: g.css[1] * 0.5 * (1 - cam.focal[1] * p[1] / -p[2]), front, far: -p[2] }; };
    g.across = far => 2 * far / cam.focal[1] / g.css[1];                                // how much space one CSS pixel covers, at a distance
    g.camera = cam;

    // ---- drawing ----
    const use = name => { const { p, u } = P[name]; gl.useProgram(p); if (u.turn) gl.uniformMatrix3fv(u.turn, false, cam.turn); if (u.eye) gl.uniform3fv(u.eye, cam.eye); if (u.focal) gl.uniform2fv(u.focal, cam.focal); if (u.pixel) gl.uniform2f(u.pixel, 2 / g.w, 2 / g.h); return u; };
    const into = t => { gl.bindFramebuffer(gl.FRAMEBUFFER, t ? t.fb : null); gl.viewport(0, 0, t ? t.w : g.w, t ? t.h : g.h); }, tex = (unit, loc, t, kind = gl.TEXTURE_2D) => { gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(kind, t); gl.uniform1i(loc, unit); }, quad = (v, n) => { gl.bindVertexArray(v); if (n === undefined) gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); else gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, n); };
    const over = () => { gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); }, plus = () => { gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); };
    // gas: { n, fill(array) → how many }: 8 numbers a parcel: x, y, z, size h, red, green, blue, how opaque its middle is
    // holes: [{ x, y, z, r, rim: [r, g, b, much], bends }]   cloud: { at, radius, thick: [outer, inner], inner: [belt, pole], fast, slow, belt, clump, much }   beams: [{ from, to, wide: [a, b], tint: [r, g, b, much] }]
    // lines: [{ points: [[x, y, z]…], tint: [r, g, b, a], dash }]   shine: exposure   haze: how much glow   sky: brightness of the stars
    // front: [distance, sharpness] of the gas that hides what is behind it   edge: how much gas it takes until a body has its full light; with less it
    // is darker, by the factors of `dusk`, which makes a star look round   thin: gas with less than about this much in the line of sight is left out: the edges get sharper
    g.draw = ({ gas: A = null, holes = [], cloud = null, beams = [], lines = [], shine = 1, haze = 0.09, sky = 1, front = null, edge = 3, thin = 0, dusk = [0.5, 0.38, 0.3] } = {}) => {
      if (g.lost || gl.isContextLost() || !T.scene) return false; const eyes = holes.map(h => [...view([h.x, h.y, h.z]), h.r]);
      let n = 0; if (A) { n = Math.min(cap, A.fill(gas)); if (n) { gl.bindBuffer(gl.ARRAY_BUFFER, gasBuf); gl.bufferSubData(gl.ARRAY_BUFFER, 0, gas, 0, 8 * n); } }
      if (n) {
        into(T.gas); gl.disable(gl.BLEND); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); plus(); const u = use('gas'), h = new Float32Array(8); eyes.slice(0, 2).forEach((e, i) => h.set(e, 4 * i)); gl.uniform4fv(u.hole, h); gl.uniform2f(u.front, front ? front[0] : cam.dist, front ? front[1] : 3); gl.uniform1f(u.least, 1.3); gl.uniform2f(u.pixel, 2 / T.gas.w, 2 / T.gas.h); quad(vaoGas, n);
      }
      if (cloud && cloud.much > 0) { into(T.cloud); gl.disable(gl.BLEND); const u = use('cloud'), e = cam.eye.map((v, i) => v - (cloud.at ? cloud.at[i] : 0)); gl.uniform3fv(u.eye, e); gl.uniform1f(u.radius, cloud.radius); gl.uniform1f(u.clump, cloud.clump); gl.uniform2fv(u.thick, cloud.thick); gl.uniform2fv(u.inner, cloud.inner); gl.uniform3fv(u.fast, cloud.fast); gl.uniform3fv(u.slow, cloud.slow); gl.uniform3fv(u.belt, cloud.belt); tex(0, u.noise, noise, gl.TEXTURE_3D); tex(1, u.grit, grit); quad(vaoScreen); }
      into(T.scene); gl.disable(gl.BLEND); gl.clearColor(0.0011, 0.0013, 0.0022, 1); gl.clear(gl.COLOR_BUFFER_BIT);
      if (sky > 0) { plus(); const u = use('stars'), b = holes.findIndex(h => h.bends); if (b >= 0) { const e = eyes[b], r = Math.hypot(e[0], e[1], e[2]); gl.uniform4f(u.lens, e[0] / r, e[1] / r, e[2] / r, 2 * holes[b].bends / r); } else gl.uniform4f(u.lens, 0, 0, -1, 0); gl.uniform1f(u.grain, 1.5 * Math.max(1, g.ratio) ); gl.enable(gl.BLEND); gl.blendColor(sky, sky, sky, 1); gl.blendFunc(gl.CONSTANT_COLOR, gl.ONE); quad(vaoStars, stars); }
      holes.forEach((h, i) => { over(); const u = use('disc'), px = h.r * cam.focal[1] / Math.max(1e-6, -eyes[i][2]) * g.h / 2; gl.uniform4fv(u.body, eyes[i]); gl.uniform4fv(u.rim, h.rim || [0, 0, 0, 0]); gl.uniform1f(u.soft, Math.min(0.5, 1.2 / Math.max(px, 0.5))); quad(vaoScreen); });
      const lay = (t, name, set) => { over(); const u = use(name); tex(0, u.a, t.tex[0]); if (set) set(u); quad(vaoScreen); };
      const drawLines = back => { let m = 0; const sets = []; for (const L of lines) if (!!L.back === back) { const at = m; let run = 0; for (let i = 1; i < L.points.length && m < lineCap; i++) { const p = L.points[i - 1], q = L.points[i], d = Math.hypot(q[0] - p[0], q[1] - p[1], (q[2] || 0) - (p[2] || 0)), f = L.fade ? L.fade(i / (L.points.length - 1)) : 1; line.set([p[0], p[1], p[2] || 0, run, q[0], q[1], q[2] || 0, run + d, L.tint[0], L.tint[1], L.tint[2], L.tint[3] * f], 12 * m++); run += d; } sets.push([at, m - at, L]); }
        if (!m) return; gl.bindBuffer(gl.ARRAY_BUFFER, lineBuf); plus(); const u = use('line'); for (const [at, k, L] of sets) if (k > 0) { gl.bufferSubData(gl.ARRAY_BUFFER, 0, line, 12 * at, 12 * k); gl.uniform2f(u.thick, (L.wide || 1.6) * g.ratio, L.dash || 0); quad(vaoLine, k); } };
      drawLines(true);
      for (const b of beams) if (b.back) beam(b);
      if (n) lay(T.gas, 'lay', u => { tex(1, u.b, T.gas.tex[1]); gl.uniform1f(u.edge, edge); gl.uniform1f(u.thin, thin); gl.uniform3fv(u.dusk, dusk); gl.uniform2f(u.px, 1.5 / T.gas.w, 1.5 / T.gas.h); gl.uniform1f(u.steep, 8 * T.gas.h * cam.focal[1] / (6 * cam.dist * (front ? front[1] : 3))); });
      if (cloud && cloud.much > 0) { const u = use('lay2'); over(); tex(0, u.a, T.cloud.tex[0]); gl.uniform1f(u.much, cloud.much); quad(vaoScreen); }
      for (const b of beams) if (!b.back) beam(b);
      drawLines(false);
      // the glow around bright things: the picture, shrunk again and again, and added up on the way back
      gl.disable(gl.BLEND); { const u = use('down'); T.glow.forEach((t, i) => { const s = i ? T.glow[i - 1] : T.scene; into(t); tex(0, u.a, s.tex[0]); gl.uniform2f(u.px, 1 / s.w, 1 / s.h); gl.uniform1f(u.first, i ? 0 : 1); quad(vaoScreen); }); }
      plus(); { const u = use('up'); for (let i = T.glow.length - 1; i > 0; i--) { into(T.glow[i - 1]); tex(0, u.a, T.glow[i].tex[0]); gl.uniform2f(u.px, 1 / T.glow[i].w, 1 / T.glow[i].h); gl.uniform1f(u.much, 0.95); quad(vaoScreen); } }
      into(null); gl.disable(gl.BLEND); { const u = use('last'); tex(0, u.a, T.scene.tex[0]); tex(1, u.glow, (T.glow[0] || T.scene).tex[0]); tex(2, u.grit, grit); gl.uniform1f(u.shine, shine); gl.uniform1f(u.haze, haze); quad(vaoScreen); } gl.bindVertexArray(null); return true;
    };
    function beam(b) { plus(); const u = use('beam'); gl.uniform3fv(u.from, b.from); gl.uniform3fv(u.to, b.to); gl.uniform2fv(u.wide, b.wide); gl.uniform4fv(u.tint, b.tint); quad(vaoScreen); }
    try { setUp(); g.size(canvas.clientWidth || 300, canvas.clientHeight || 200, 1); } catch (e) { why = e.message; return null; }
    return g;
  }
  return { create, get why() { return why; }, SHADERS: S };
});

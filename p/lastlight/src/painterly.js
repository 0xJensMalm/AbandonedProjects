// The painterly pass (WebGL): the finished frame is repainted by one fragment shader so it reads like
// an inked, coloured page rather than flat vector shapes:
//   wobble     lines and edges shift a pixel or two, like a hand-inked line
//   pigment    soft blotches of value, finer mottling, a slow warm/cool drift
//   pooling    edges between colours darken a little, like watercolour drying
//   hatching   pen lines in the darks, crossed in the deepest shade
//   paper      fine grain and faint fibre
// The noise is sampled in world metres through the ground plane, so the texture stays on the world
// when the camera pans. Returns null when WebGL is not available: the plain frame is shown instead.
const VS = 'attribute vec2 p; varying vec2 uv; void main(){ uv = p * 0.5 + 0.5; gl_Position = vec4(p, 0.0, 1.0); }';
const FS = `precision highp float;
varying vec2 uv;
uniform sampler2D tex;
uniform vec2 res;      // device px
uniform float dpr, k;  // pixel ratio, strength 0..1
uniform vec3 g0, g1;   // the inverse ground transform: world = g0.xy * x + g1.xy * y + (g0.z, g1.z), css px
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }
float fbm(vec2 p) { float v = 0.0, a = 0.5; for (int i = 0; i < 4; i++) { v += a * noise(p); p *= 2.03; a *= 0.5; } return v; }
vec3 at(vec2 u) { return texture2D(tex, u).rgb; }
float lum(vec3 c) { return dot(c, vec3(0.299, 0.587, 0.114)); }
void main() {
  vec2 css = vec2(gl_FragCoord.x, res.y - gl_FragCoord.y) / dpr;
  vec2 w = vec2(dot(g0.xy, css) + g0.z, dot(g1.xy, css) + g1.z) / 40.0; // metres on the ground
  vec2 wob = vec2(noise(w * 2.6), noise(w * 2.6 + 19.7)) - 0.5;
  vec2 u = uv + wob * (2.6 * dpr / res) * k;
  vec3 col = at(u);
  float big = fbm(w * 0.28), small = fbm(w * 1.9 + 7.0), tint = fbm(w * 0.12 + 3.0);
  col *= mix(1.0, 0.92 + 0.16 * big, k);
  col += (small - 0.5) * 0.06 * k;
  col = mix(col, col * mix(vec3(0.96, 0.99, 1.05), vec3(1.05, 1.0, 0.93), tint), 0.55 * k);
  vec2 px = 1.6 * dpr / res;
  float e = abs(lum(at(u + vec2(px.x, 0.0))) - lum(at(u - vec2(px.x, 0.0)))) + abs(lum(at(u + vec2(0.0, px.y))) - lum(at(u - vec2(0.0, px.y))));
  col *= 1.0 - clamp(e * 0.8, 0.0, 0.2) * k;
  float L = lum(col), jit = noise(css * 0.15) * 0.35;
  float h1 = smoothstep(0.62, 0.5, abs(fract((css.x + css.y) / 4.5 + jit) - 0.5) * 2.0);
  float h2 = smoothstep(0.62, 0.5, abs(fract((css.x - css.y) / 5.0 + jit) - 0.5) * 2.0);
  col *= 1.0 - (smoothstep(0.42, 0.26, L) * h1 * 0.14 + smoothstep(0.26, 0.14, L) * h2 * 0.12) * k;
  float grain = hash(floor(gl_FragCoord.xy)) - 0.5, fibre = noise(css * vec2(0.9, 0.08)) - 0.5;
  col += (grain * 0.03 + fibre * 0.02) * k;
  gl_FragColor = vec4(col, 1.0);
}`;

export function createPainterly(src, out) {
  const gl = out.getContext('webgl', { premultipliedAlpha: false, antialias: false });
  if (!gl) return null;
  const sh = (type, code) => { const o = gl.createShader(type); gl.shaderSource(o, code); gl.compileShader(o); if (!gl.getShaderParameter(o, gl.COMPILE_STATUS)) { console.warn(gl.getShaderInfoLog(o)); return null; } return o; };
  const v = sh(gl.VERTEX_SHADER, VS), f = sh(gl.FRAGMENT_SHADER, FS);
  if (!v || !f) return null;
  const prog = gl.createProgram(); gl.attachShader(prog, v); gl.attachShader(prog, f); gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return null;
  gl.useProgram(prog);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
  const loc = gl.getAttribLocation(prog, 'p'); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
  gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
  for (const [p, val] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, p, val);
  const U = Object.fromEntries(['tex', 'res', 'dpr', 'k', 'g0', 'g1'].map((n) => [n, gl.getUniformLocation(prog, n)]));
  return {
    // m: the ground transform (world → css px) of the frame being painted
    draw(m, k, dpr) {
      if (out.width !== src.width || out.height !== src.height) { out.width = src.width; out.height = src.height; }
      gl.viewport(0, 0, out.width, out.height);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, src);
      const [a, b, c, d, e, f2] = m, det = a * d - b * c; // invert [[a c e],[b d f]]
      const ia = d / det, ib = -b / det, ic = -c / det, id = a / det;
      gl.uniform1i(U.tex, 0); gl.uniform2f(U.res, out.width, out.height); gl.uniform1f(U.dpr, dpr); gl.uniform1f(U.k, k);
      gl.uniform3f(U.g0, ia, ic, -(ia * e + ic * f2)); gl.uniform3f(U.g1, ib, id, -(ib * e + id * f2));
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    },
  };
}

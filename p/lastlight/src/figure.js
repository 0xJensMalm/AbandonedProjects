// People, drawn as in a graphic novel (character-sheet.html, style A): a smooth body of tapered limbs blended
// together (signed distance fields), raymarched in a shader, with hard light and shadow, spot blacks, hatching,
// and ink on the contour and the creases. One skeleton (pose) moves it: idle, walk, carry, and work with a tool
// (chop, hammer, dig, fish). The skeleton is plain maths and runs headless; the shader needs WebGL 2 and draws
// each person into a shared offscreen canvas that stand.js copies into the scene. Without WebGL 2 stand.js keeps
// the old box figure.

// ---------------------------------------------------------------- vectors
const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const mul = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const len = (a) => Math.hypot(a[0], a[1], a[2]);
const norm = (a) => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const rotY = (v, a) => [v[0] * Math.cos(a) + v[2] * Math.sin(a), v[1], -v[0] * Math.sin(a) + v[2] * Math.cos(a)];
const rotZ = (v, a) => [v[0] * Math.cos(a) - v[1] * Math.sin(a), v[0] * Math.sin(a) + v[1] * Math.cos(a), v[2]];
const ease = (x) => x * x * (3 - 2 * x);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

// two-bone reach: from a towards target, bending towards pole; returns [middle joint, end]
export function ik(a, target, l1, l2, pole) {
  const d = sub(target, a), dl = len(d), dir = mul(d, 1 / (dl || 1)), dist = clamp(dl, 0.05, l1 + l2 - 0.001);
  const x = (l1 * l1 + dist * dist - l2 * l2) / (2 * dist), h = Math.sqrt(Math.max(0, l1 * l1 - x * x));
  const pp = norm(sub(pole, mul(dir, dot(pole, dir))));
  return [add(add(a, mul(dir, x)), mul(pp, h)), add(a, mul(dir, dist))];
}

// ---------------------------------------------------------------- the skeleton
// Metres; x forward, y left, z up. Graphic-novel proportions: a bigger head, sturdy limbs.
export const BUILD = { headR: 0.135, k: 1.28, sw: 0.23, hw: 0.11, th: 0.41, sh: 0.4, ua: 0.27, fa: 0.25, torso: 0.38 };
export const PX_PER_M = 38; // world pixels to the metre (the old figure stood about 67 px)

// Swings: a tool raised and brought down, from up to down, over a cycle. len: how far along the handle the head is.
const SWINGS = {
  chop: { T: 1.6, len: 0.68, dn: [[0.25, -0.02, 0.85], [0.61, 0, -0.79]], up: [[-0.05, -0.12, 1.75], [-0.55, -0.05, 0.6]], lean: [0.35, -0.12], twist: [0.15, -0.25], drop: 0.05, feet: [[0.18, 0.17, 0.07], [-0.12, -0.16, 0.07]] },
  hammer: { T: 0.75, len: 0.3, dn: [[0.38, -0.08, 0.72], [0.7, 0, -0.7]], up: [[0.22, -0.14, 1.2], [-0.1, 0, 1]], lean: [0.45, 0.3], twist: [0.05, -0.1], drop: 0.12, feet: [[0.12, 0.15, 0.07], [-0.08, -0.15, 0.07]], one: true },
  dig: { T: 1.4, len: 0.95, dn: [[0.3, -0.04, 0.78], [0.25, 0, -0.97]], up: [[0.22, -0.04, 1.08], [0.45, 0, -0.9]], lean: [0.35, 0.15], twist: [0.05, 0.1], drop: 0.06, feet: [[0.1, 0.16, 0.07], [-0.1, -0.15, 0.07]] },
};
SWINGS.work = SWINGS.hammer; // working with his hands: the hammer's motion, nothing in them
// tool ids for the shader: 0 none, 1 axe, 2 hammer, 3 shovel, 4 rod
export const TOOL_OF = { chop: 1, hammer: 2, dig: 3, fish: 4, work: 0 };

// Joints. Indices: 0 pelvis 1 chest 2 neck 3 head | 4-6 left shoulder, elbow, hand | 7-9 right | 10-12 left hip,
// knee, ankle | 13-15 right | 16-17 toes | 18-19 tool handle ends | 20 chest forward | 21 head forward | 22 crate
// | 23 tool blade direction | 24 chest up
export function pose(anim, t, P = BUILD) {
  const base = P.th + P.sh + 0.07 + 0.04 - 0.015;
  let pel = [0, 0, base], lean = 0.04, twist = 0, look = 0, feet, hands = null, pole = 'hang', tool = null, crate = false;
  if (anim === 'walk' || anim === 'carry') {
    const cyc = anim === 'carry' ? 1.05 : 0.9, ph = (t / cyc) * Math.PI * 2;
    const foot = (psi, side) => [0.27 * Math.sin(psi), side * 0.1, 0.07 + 0.1 * Math.pow(Math.max(0, Math.cos(psi)), 1.5)];
    feet = [foot(ph, 1), foot(ph + Math.PI, -1)];
    pel = [0, 0.018 * Math.sin(ph), base - 0.035 * Math.sin(ph) ** 2];
    lean = anim === 'carry' ? -0.05 : 0.1; twist = 0.12 * Math.sin(ph);
    if (anim === 'walk') hands = (sh, side) => add(sh, [0.22 * Math.sin(ph + (side > 0 ? Math.PI : 0)), side * 0.06, -(P.ua + P.fa) * 0.9]);
    else { crate = true; pole = 'carry'; }
  } else if (SWINGS[anim]) { // wind up, strike, a little recoil
    const S = SWINGS[anim], s = (t % S.T) / S.T;
    let k;
    if (s < 0.62) k = ease(s / 0.62);
    else if (s < 0.74) k = 1 - ((s - 0.62) / 0.12) ** 2;
    else k = 0.07 * Math.sin(((s - 0.74) / 0.26) * Math.PI);
    const grip = mix(S.dn[0], S.up[0], k), dir = norm(mix(norm(S.dn[1]), norm(S.up[1]), k));
    tool = { grip, dir, len: S.len, one: S.one, id: TOOL_OF[anim] };
    lean = S.lean[0] + (S.lean[1] - S.lean[0]) * k; twist = S.twist[0] + (S.twist[1] - S.twist[0]) * k;
    pel = [0, 0, base - S.drop * (1 - k)];
    feet = S.feet; pole = 'chop';
  } else if (anim === 'fish') { // the rod held out over the water, the tip nodding
    const bob = Math.sin(t * 1.3) * 0.04;
    tool = { grip: [0.32, -0.04, 1.05], dir: norm([0.75, 0, 0.55 + bob]), len: 1.7, id: TOOL_OF.fish };
    lean = 0.08; feet = [[0.05, 0.13, 0.07], [-0.05, -0.13, 0.07]]; pole = 'chop';
    pel = [0, 0, base - 0.015];
  } else { // idle: breathing, a slow weight shift, looking round now and then
    const br = Math.sin(t * Math.PI * 2 * 0.25), sway = Math.sin(t * Math.PI * 2 * 0.11);
    pel = [0, 0.025 * sway, base - 0.02 + 0.004 * br];
    twist = 0.05 * sway; look = 0.45 * Math.sin(t * 0.45) * Math.max(0, Math.sin(t * 0.21 + 1));
    feet = [[0.02, 0.12, 0.07], [-0.03, -0.12, 0.07]];
    hands = (sh, side) => add(sh, [0.04, side * 0.05, -(P.ua + P.fa) * 0.93 + 0.006 * br]);
  }
  const up = rotZ(rotY([0, 0, 1], lean), twist), fw = rotZ(rotY([1, 0, 0], lean), twist), lf = cross(up, fw);
  const chest = add(pel, mul(up, P.torso)), neck = add(pel, mul(up, P.torso + 0.13));
  const head = add(add(neck, mul(up, 0.03 + P.headR)), mul(fw, 0.015));
  const headFwd = norm(rotZ([fw[0], fw[1], 0], look));
  const shL = add(add(chest, mul(lf, P.sw)), mul(up, 0.04)), shR = add(add(chest, mul(lf, -P.sw)), mul(up, 0.04));
  const fp = rotZ([1, 0, 0], -twist * 0.4), lp = rotZ([0, 1, 0], -twist * 0.4);
  const hipL = add(add(pel, mul(lp, P.hw)), [0, 0, -0.04]), hipR = add(add(pel, mul(lp, -P.hw)), [0, 0, -0.04]);
  const [knL, ftL] = ik(hipL, feet[0], P.th, P.sh, add(fp, [0, 0.1, 0]));
  const [knR, ftR] = ik(hipR, feet[1], P.th, P.sh, add(fp, [0, -0.1, 0]));
  const toeL = add(add(ftL, mul(fp, 0.15)), [0, 0, -0.045]), toeR = add(add(ftR, mul(fp, 0.15)), [0, 0, -0.045]);
  let crateC = [0, 0, -9], tA = [0, 0, -9], tB = [0, 0, -9.1], blade = [1, 0, 0], tL, tR;
  if (tool) {
    tR = tool.grip; tL = tool.one ? add(shL, [0.05, 0.08, -(P.ua + P.fa) * 0.85]) : add(tool.grip, mul(tool.dir, 0.16));
    tA = add(tool.grip, mul(tool.dir, -0.04)); tB = add(tool.grip, mul(tool.dir, tool.len));
    blade = norm([tool.dir[2], 0, -tool.dir[0]]);
  } else if (crate) {
    crateC = add(add(chest, mul(fw, 0.3)), [0, 0, -0.14]);
    tL = add(add(crateC, mul(lf, 0.2)), mul(fw, -0.04)); tR = add(add(crateC, mul(lf, -0.2)), mul(fw, -0.04));
  } else { tL = hands(shL, 1); tR = hands(shR, -1); }
  const POLE = { hang: (s) => [-0.6, s * 0.5, -0.5], chop: (s) => [-0.2, s * 0.8, -0.6], carry: (s) => [-0.3, s * 0.9, -0.3] }[pole];
  const [elL, haL] = ik(shL, tL, P.ua, P.fa, POLE(1)), [elR, haR] = ik(shR, tR, P.ua, P.fa, POLE(-1));
  return {
    J: [pel, chest, neck, head, shL, elL, haL, shR, elR, haR, hipL, knL, ftL, hipR, knR, ftR, toeL, toeR, tA, tB, fw, headFwd, crateC, blade, up],
    tool: tool ? tool.id : 0, crate,
  };
}

// ---------------------------------------------------------------- the shader
const VS = `#version 300 es
in vec2 pos; void main() { gl_Position = vec4(pos, 0., 1.); }`;
const FS = `#version 300 es
precision highp float;
out vec4 o;
uniform vec2 uRes; uniform float uMpp, uLine, uHatch; uniform vec3 uR, uU, uF, uT, uL;
uniform vec3 J[25]; uniform vec3 uCol[11];
uniform float uHeadR, uK, uTool, uCrate, uPack, uHat;
const vec3 INK = vec3(0.165, 0.149, 0.133);

float smin(float a, float b, float k) { float h = clamp(.5 + .5 * (b - a) / k, 0., 1.); return mix(b, a, h) - k * h * (1. - h); }
float sdCap(vec3 p, vec3 a, vec3 b, float r) { vec3 pa = p - a, ba = b - a; float h = clamp(dot(pa, ba) / dot(ba, ba), 0., 1.); return length(pa - ba * h) - r; }
float sdRC(vec3 p, vec3 a, vec3 b, float r1, float r2) {
  vec3 ba = b - a; float l2 = dot(ba, ba); float rr = r1 - r2; float a2 = l2 - rr * rr; float il2 = 1. / l2;
  vec3 pa = p - a; float y = dot(pa, ba); float z = y - l2; vec3 xv = pa * l2 - ba * y; float x2 = dot(xv, xv);
  float y2 = y * y * l2; float z2 = z * z * l2; float k = sign(rr) * rr * rr * x2;
  if (sign(z) * a2 * z2 > k) return sqrt(x2 + z2) * il2 - r2;
  if (sign(y) * a2 * y2 < k) return sqrt(x2 + y2) * il2 - r1;
  return (sqrt(x2 * a2 * il2) + y * rr) * il2 - r1;
}
float sdRBox(vec3 p, vec3 b, float r) { vec3 q = abs(p) - b; return length(max(q, 0.)) + min(max(q.x, max(q.y, q.z)), 0.) - r; }
vec2 opU(vec2 a, vec2 b) { return a.x < b.x ? a : b; }
vec2 sopU(vec2 a, vec2 b, float k) { return vec2(smin(a.x, b.x, k), a.x < b.x ? a.y : b.y); }

// materials: 0 coat 1 trousers 2 boots 3 skin 4 hat or hair 5 pack 6 wood 7 metal 8 crate 9 (spare) 10 bedroll
vec2 map(vec3 p) {
  vec3 fw = J[20], uc = J[24], lf = normalize(cross(uc, fw)), up = vec3(0, 0, 1);
  float k = uK;
  vec3 ps = p + fw * dot(p - J[1], fw) * 0.35;
  float torso = sdRC(ps, J[0] - uc * 0.06, J[1], 0.155 * k, 0.175 * k) / 1.35;
  float coat = smin(torso, sdCap(p, J[4], J[7], 0.075 * k), 0.07);
  coat = smin(coat, sdRC(p, J[1] + uc * 0.05, J[2], 0.1 * k, 0.065), 0.03);
  coat = smin(coat, sdRC(p, J[4], J[5], 0.068 * k, 0.058 * k), 0.05);
  coat = smin(coat, sdRC(p, J[7], J[8], 0.068 * k, 0.058 * k), 0.05);
  coat = smin(coat, sdRC(p, J[5], J[6], 0.058 * k, 0.046 * k), 0.02);
  coat = smin(coat, sdRC(p, J[8], J[9], 0.058 * k, 0.046 * k), 0.02);
  vec2 r = vec2(coat, 0.);
  r = sopU(r, vec2(min(length(p - J[6]) - 0.05 * k, length(p - J[9]) - 0.05 * k), 3.), 0.015);
  float legs = sdCap(p, J[10], J[13], 0.1 * k);
  legs = smin(legs, sdRC(p, J[10], J[11], 0.09 * k, 0.07 * k), 0.03);
  legs = smin(legs, sdRC(p, J[13], J[14], 0.09 * k, 0.07 * k), 0.03);
  legs = smin(legs, sdRC(p, J[11], J[12], 0.07 * k, 0.055 * k), 0.02);
  legs = smin(legs, sdRC(p, J[14], J[15], 0.07 * k, 0.055 * k), 0.02);
  r = sopU(r, vec2(legs, 1.), 0.04);
  r = sopU(r, vec2(min(sdRC(p, J[12] + up * 0.03, J[16], 0.064 * k, 0.05 * k), sdRC(p, J[15] + up * 0.03, J[17], 0.064 * k, 0.05 * k)), 2.), 0.015);
  float hd = length(p - J[3]) - uHeadR;
  hd = smin(hd, length(p - (J[3] + J[21] * uHeadR * 0.93 - uc * 0.015)) - 0.024 * uHeadR / 0.11, 0.02);
  r = sopU(r, vec2(hd, 3.), 0.03);
  // a cap, or hair: over the crown, higher at the brow
  float cap = max(length(p - J[3] - uc * 0.012) - uHeadR * mix(1.04, 1.08, uHat), -(dot(p - J[3], uc) + mix(0.025, 0.005, uHat) - dot(p - J[3], J[21]) * 0.3));
  r = opU(r, vec2(cap, 4.));
  if (uPack > .5) {
    vec3 bc = J[1] - fw * (0.19 * k) - uc * 0.1, q = p - bc;
    r = opU(r, vec2(sdRBox(vec3(dot(q, fw), dot(q, lf), dot(q, uc)), vec3(0.06, 0.12, 0.15) * k, 0.04), 5.));
    vec3 rc = bc + uc * (0.2 * k);
    r = opU(r, vec2(sdCap(p, rc + lf * 0.15 * k, rc - lf * 0.15 * k, 0.055 * k), 10.));
  }
  if (uTool > .5) {
    float rad = uTool > 3.5 ? 0.009 : 0.016;
    r = opU(r, vec2(sdCap(p, J[18], J[19], rad), 6.));
    vec3 hdir = normalize(J[19] - J[18]), nrm = normalize(cross(hdir, J[23]));
    if (uTool < 1.5) { // axe: a flat blade
      vec3 pa = p + nrm * dot(p - J[19], nrm) * 2.5;
      r = opU(r, vec2(sdRC(pa, J[19] - J[23] * 0.035, J[19] + J[23] * 0.1, 0.032, 0.014) / 2.5, 7.));
    } else if (uTool < 2.5) { // hammer: a short iron head across the handle
      r = opU(r, vec2(sdRC(p, J[19] - J[23] * 0.05, J[19] + J[23] * 0.06, 0.028, 0.024), 7.));
    } else if (uTool < 3.5) { // shovel: a flat blade on the end
      vec3 pa = p + nrm * dot(p - J[19], nrm) * 4.;
      r = opU(r, vec2(sdRC(pa, J[19] - hdir * 0.02, J[19] + hdir * 0.17, 0.075, 0.06) / 4., 7.));
    }
  }
  if (uCrate > .5) { vec3 c = p - J[22]; r = opU(r, vec2(sdRBox(vec3(dot(c, fw), dot(c, lf), c.z), vec3(0.15, 0.2, 0.12), 0.012), 8.)); }
  return r;
}
vec3 normalAt(vec3 p) {
  const vec2 e = vec2(1, -1) * 0.0008;
  return normalize(e.xyy * map(p + e.xyy).x + e.yyx * map(p + e.yyx).x + e.yxy * map(p + e.yxy).x + e.xxx * map(p + e.xxx).x);
}
float softShadow(vec3 p, vec3 l) {
  float res = 1., s = 0.02;
  for (int i = 0; i < 24; i++) { float h = map(p + l * s).x; res = min(res, 9. * h / s); s += clamp(h, 0.015, 0.18); if (res < 0.01 || s > 2.) break; }
  return clamp(res, 0., 1.);
}

void main() {
  vec2 px = (gl_FragCoord.xy - uRes * 0.5) * uMpp;
  vec3 ro = uT + uR * px.x + uU * px.y - uF * 3., rd = uF;
  float t = 0., minD = 1e9, mat = -1.; bool hit = false;
  for (int i = 0; i < 96; i++) {
    vec2 h = map(ro + rd * t);
    if (t > 1.2) minD = min(minD, h.x);
    if (h.x < 0.0008) { hit = true; mat = h.y; break; }
    t += h.x * 0.85;
    if (t > 6.) break;
  }
  float th = hit ? t : 10.;
  float matEdge = hit ? step(0.5, abs(dFdx(mat)) + abs(dFdy(mat))) : 0.;
  float depEdge = step(uMpp * 7., abs(dFdx(th)) + abs(dFdy(th)));
  vec2 fc = gl_FragCoord.xy;
  if (!hit) { if (minD < uMpp * uLine) { o = vec4(INK, 1.); return; } o = vec4(0); return; }
  vec3 p = ro + rd * t, n = normalAt(p);
  int mi = int(mat + 0.5);
  vec3 c = uCol[0];
  for (int i = 0; i < 11; i++) if (i == mi) c = uCol[i];
  float diff = dot(n, uL), sh = softShadow(p + n * 0.004, uL);
  float l = diff * mix(0.35, 1., sh);
  float lit = smoothstep(0.06, 0.1, l);
  vec3 col = mix(c * vec3(0.55, 0.53, 0.66), c * 1.04, lit);
  float deep = smoothstep(-0.25, -0.45, diff);
  col = mix(col, INK * 1.3, deep * 0.7);
  float hatch = step(0.62, fract((fc.x + fc.y) * uHatch)) * (1. - lit) * (1. - deep);
  col = mix(col, INK, hatch * 0.4);
  col = mix(col, INK, max(matEdge, depEdge));
  o = vec4(col, 1.);
}`;

const hex = (h) => { if (h[0] === '#') return [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255); const m = h.match(/\d+/g); return m.slice(0, 3).map((v) => +v / 255); };

// One shared WebGL 2 canvas; render(person) draws into its lower-left corner and says where.
export function createFigures() {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 256;
  const gl = canvas.getContext('webgl2', { premultipliedAlpha: true, antialias: false, preserveDrawingBuffer: true });
  if (!gl) return null;
  let U;
  try {
    const sh = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s)); return s; };
    const prog = gl.createProgram();
    gl.attachShader(prog, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, FS)); gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(prog));
    gl.useProgram(prog);
    const buf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    const loc = gl.getAttribLocation(prog, 'pos'); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    U = {};
    for (const n of ['uRes', 'uMpp', 'uLine', 'uHatch', 'uR', 'uU', 'uF', 'uT', 'uL', 'J', 'uCol', 'uHeadR', 'uK', 'uTool', 'uCrate', 'uPack', 'uHat']) U[n] = gl.getUniformLocation(prog, n);
  } catch (e) { console.warn('figures: falling back to the box figure', e); return null; }

  const MAX_PPM = 120; // the render's pixels to the metre at most; drawn scaled up past that (zoomed in close)
  // p: { x, y, facing, anim, t, colors: { coat, trousers, boots, skin, hat, pack }, pack, hat }
  // cam: { yaw, pitch, s, dpr }; L: the light (world, towards the sun); lineW: the ink line in screen pixels
  function render(p, cam, L, lineW) {
    const ppm = PX_PER_M * cam.s * cam.dpr, rppm = Math.min(ppm, MAX_PPM), f = ppm / rppm;
    const w = Math.ceil(2.6 * rppm), h = Math.ceil(3.0 * rppm);
    if (canvas.width < w || canvas.height < h) { canvas.width = Math.max(canvas.width, w); canvas.height = Math.max(canvas.height, h); }
    const ps = pose(p.anim, p.t);
    // the skeleton's local frame into the world's (x east, y south, z up), facing where he faces
    const c = Math.cos(p.facing || 0), s = Math.sin(p.facing || 0), toW = (v) => [v[0] * c + v[1] * s, v[0] * s - v[1] * c, v[2]];
    const J = ps.J.map(toW);
    // the camera, as stand.js projects: screen right, screen up, and the view direction (into the screen)
    const sy = Math.sin(cam.yaw), cy = Math.cos(cam.yaw), sp = Math.sin(cam.pitch), cp = Math.cos(cam.pitch);
    const R = [cy, -sy, 0], Up = [-sy * sp, -cy * sp, cp], F = [-sy * cp, -cy * cp, -sp];
    gl.viewport(0, 0, w, h);
    gl.enable(gl.SCISSOR_TEST); gl.scissor(0, 0, w, h);
    gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
    gl.uniform2f(U.uRes, w, h); gl.uniform1f(U.uMpp, 1 / rppm);
    gl.uniform1f(U.uLine, Math.max(1, lineW / f)); gl.uniform1f(U.uHatch, 1 / Math.max(3, 2.2 * cam.dpr));
    gl.uniform3fv(U.uR, R); gl.uniform3fv(U.uU, Up); gl.uniform3fv(U.uF, F); gl.uniform3fv(U.uT, [0, 0, 0.95]); gl.uniform3fv(U.uL, L);
    gl.uniform3fv(U.J, new Float32Array(J.flat()));
    const col = p.colors;
    gl.uniform3fv(U.uCol, new Float32Array([col.coat, col.trousers, col.boots, col.skin, col.hat, col.pack, '#7a5434', '#8d9599', '#9c7a48', '#7a5a3c', '#5c6a72'].flatMap(hex)));
    gl.uniform1f(U.uHeadR, BUILD.headR); gl.uniform1f(U.uK, BUILD.k);
    gl.uniform1f(U.uTool, ps.tool); gl.uniform1f(U.uCrate, ps.crate ? 1 : 0); gl.uniform1f(U.uPack, p.pack ? 1 : 0); gl.uniform1f(U.uHat, p.hat ? 1 : 0);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    gl.disable(gl.SCISSOR_TEST);
    // where it sits: the canvas's lower-left w×h; its centre is the point 0.95 m above his feet
    return { canvas, sx: 0, sy: canvas.height - h, w, h, f, cz: 0.95 * PX_PER_M };
  }
  return { render };
}

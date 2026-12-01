// Owns WebGL, pixel drawing, camera and visual randomness.
// G is read-only here; HELM and scene carry presentation state, not voyage progress.
import {
  coastDistance,
  clamp,
  atPort,
  lineGround,
  daylightAt,
  speciesOf,
} from "./model.js";
import { ROUTE, WEATHER } from "./content/world.js";
import { VS, FS } from "./shaders.js";

export function createRenderer({
  G,
  P,
  DEV,
  HELM,
  scene,
  glc,
  ovc,
  helmElement,
  getViewClock,
  onLocatorBeep,
}) {
  const FG = [236, 230, 214],
    BG = [8, 8, 10];
  // ---------- setup ----------

  const gl = glc.getContext("webgl2", { antialias: false });

  if (!gl) throw new Error("WebGL2 is not available in this browser.");

  function sh(type, src) {
    const s = gl.createShader(type);
    gl.shaderSource(s, src);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS))
      throw new Error(gl.getShaderInfoLog(s));
    return s;
  }
  let prog;
  try {
    prog = gl.createProgram();
    gl.attachShader(prog, sh(gl.VERTEX_SHADER, VS));
    gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, FS));
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS))
      throw new Error(gl.getProgramInfoLog(prog));
  } catch (e) {
    throw new Error("Shader error: " + e.message);
  }
  gl.useProgram(prog);
  const vb = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, vb);
  gl.bufferData(
    gl.ARRAY_BUFFER,
    new Float32Array([-1, -1, 3, -1, -1, 3]),
    gl.STATIC_DRAW,
  );
  const loc = gl.getAttribLocation(prog, "p");
  gl.enableVertexAttribArray(loc);
  gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
  const U = {};
  [
    "uGrainSize",
    "uDitherStrength",
    "uHaze",
    "uRes",
    "uTime",
    "uStorm",
    "uFlash",
    "uFoam",
    "uFrame",
    "uExpo",
    "uMode",
    "uCamPos",
    "uCamF",
    "uCamR",
    "uCamU",
    "uFg",
    "uBg",
    "uL1a",
    "uL1b",
    "uLOn",
    "uGlow",
    "uSun",
    "uRain",
    "uDay",
    "uDusk",
    "uClear",
    "uMoon",
  ].forEach((n) => (U[n] = gl.getUniformLocation(prog, n)));
  U.uSet = gl.getUniformLocation(prog, "uSet");
  for (const name of ["uBeacon", "uBeaconDir", "uHull"])
    U[name] = gl.getUniformLocation(prog, name);
  U.uPal = gl.getUniformLocation(prog, "uPal[0]");
  U.uIsl = gl.getUniformLocation(prog, "uIsl[0]");
  gl.uniform3f(U.uFg, FG[0] / 255, FG[1] / 255, FG[2] / 255);
  gl.uniform3f(U.uBg, BG[0] / 255, BG[1] / 255, BG[2] / 255);

  const ctx = ovc.getContext("2d");
  let W = 0,
    H = 0,
    img,
    buf,
    hitMask,
    maskOn = false;
  const pack = (c) => (255 << 24) | (c[2] << 16) | (c[1] << 8) | c[0];
  const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
  let FGc = pack(FG),
    BGc = pack(BG);
  // Five daylight colours per material. Night uses the original FG/BG pair in the shader.
  const DAY_PALETTE = [
    ["#101918", "#303d39", "#606d63", "#a6ad99", "#ece6d6"], // water
    ["#1a2523", "#3e4d47", "#748276", "#a9b09d", "#ece6d6"], // sky
    ["#263236", "#485051", "#727873", "#a5a99a", "#d8d7c2"], // rock
    ["#1b2b29", "#344a40", "#526557", "#809080", "#b3bba1"], // vegetation
  ];
  gl.uniform3fv(
    U.uPal,
    new Float32Array(
      DAY_PALETTE.flatMap((r) => r.flatMap((h) => hex(h).map((x) => x / 255))),
    ),
  );

  function drawRescueHelicopter() {
    if (
      !G.recovery ||
      G.recovery.kind === "fuel" ||
      !scene.recoveryVisual ||
      !pose
    )
      return;
    const t = scene.recoveryVisual.elapsed;
    if (t > 8) return;
    const settle = clamp(t / 2.5, 0, 1),
      leave = clamp((t - 6) / 2, 0, 1);
    const x = pose.cx - 12 + (1 - settle) * W * 0.55 - leave * W * 0.6,
      y = Math.max(35, pose.cy - 61) - leave * 18;
    const body = pack([174, 169, 135]),
      red = pack([161, 77, 49]);
    for (let dy = -4; dy <= 4; dy++)
      line(x - 13 + Math.abs(dy), y + dy, x + 10 - Math.abs(dy), y + dy, body);
    line(x - 13, y, x - 27, y - 3, body);
    line(x - 27, y - 3, x - 27, y - 9, body);
    line(x - 31, y - 5, x - 23, y - 5, body);
    line(x - 5, y + 1, x + 8, y + 1, red, 2);
    line(x + 3, y - 3, x + 8, y - 3, BGc);
    line(x - 3, y - 6, x - 3, y - 9, body);
    const rotor = 8 + 15 * Math.abs(Math.sin(scene.now * 39));
    line(x - 3 - rotor, y - 9, x - 3 + rotor, y - 9, FGc);
    line(x - 11, y + 8, x + 10, y + 8, body);
    line(x - 7, y + 4, x - 7, y + 8, body);
    line(x + 5, y + 4, x + 5, y + 8, body);
    if (t > 2.5 && t < 6) {
      const progress = (t - 2.5) / 3.5,
        hoistY = pose.cy - 8 - (pose.cy - 8 - y - 8) * progress;
      line(x, y + 7, x, hoistY, FGc, 2);
      line(x - 1, hoistY - 3, x + 1, hoistY, FGc);
      line(x - 2, hoistY + 2, x + 2, hoistY + 2, FGc);
    }
  }
  function drawApproachMarker() {
    if (!G.approach) return;
    const x = boat.x - boat.face * G.approach.offset * 0.28,
      z = boat.z - 2,
      p = project([x, wh(x, z) + 0.12, z]);
    if (!p) return;
    const color = pack([221, 208, 159]);
    line(p[0] - 4, p[1], p[0] + 4, p[1], color);
    line(p[0], p[1], p[0], p[1] - 11, color);
    line(p[0] - 3, p[1] - 10, p[0] + 3, p[1] - 10, color);
    line(p[0] - 3, p[1] - 8, p[0] + 3, p[1] - 8, color);
    if (scene.now % 2.6 < 0.3) {
      px(p[0], p[1] - 12, FGc);
      line(p[0] - 2, p[1] + 3, p[0] + 2, p[1] + 3, color);
      onLocatorBeep();
    }
  }
  function drawLandingFish() {
    const age = scene.now - HELM.fishAt;
    if (age < 0 || age > 1.7 || !pose) return;
    const t = age / 1.7,
      x = pose.cx - boat.face * (9 + 20 * t),
      y = pose.cy - 9 - 18 * Math.sin(t * Math.PI),
      color = pack(hex(speciesOf(HELM.fishId).color));
    for (let dx = -4; dx <= 4; dx++)
      for (let dy = -2; dy <= 2; dy++)
        if (Math.abs(dx) / 5 + Math.abs(dy) / 3 < 1.2)
          px(x + dx, y + dy, color);
    px(x + 3, y - 1, BGc);
    line(x - 4, y, x - 7, y - 2, color);
    line(x - 4, y, x - 7, y + 2, color);
  }
  function resize() {
    const seaHeight = Math.max(
      140,
      innerHeight - helmElement.getBoundingClientRect().height - 16,
    );
    document.documentElement.style.setProperty(
      "--sea-height",
      seaHeight + "px",
    );
    W = Math.max(64, Math.ceil(innerWidth / P.px));
    H = Math.max(64, Math.ceil(seaHeight / P.px));
    glc.width = ovc.width = W;
    glc.height = ovc.height = H;
    gl.viewport(0, 0, W, H);
    img = ctx.createImageData(W, H);
    buf = new Uint32Array(img.data.buffer);
    hitMask = new Uint8Array(W * H);
    if (ready) {
      for (let i = 0; i < MAXR; i++) spawn(i, true);
      redraw();
    }
  }
  let ready = false;
  // ---------- wave function mirrored from the shader ----------
  const waveAmp = () => HELM.liveWaves;
  const rainAmt = () =>
    scene.skyWeather === "clear" ? 0 : WEATHER[scene.weatherName].rain;
  function wh(x, z) {
    let h = 0,
      amp = 0.85 * waveAmp(),
      k = 0.28;
    for (let i = 0; i < 7; i++) {
      const ang = 1.5708 + Math.sin(i * 2.39) * 0.9;
      const ph =
        (Math.cos(ang) * x + Math.sin(ang) * z) * k -
        scene.now * Math.sqrt(9.8 * k) * 0.6 +
        i * 1.3;
      h += amp * Math.exp(Math.sin(ph) - 1);
      amp *= 0.6;
      k *= 1.42;
    }
    return h + HELM.crest * Math.exp(-Math.pow((x - HELM.front) / 3, 2));
  }

  // ---------- local boat presentation; route position lives exclusively in G ----------
  const boat = {
    x: 4,
    z: -22,
    vx: 0,
    vz: 0,
    face: 1,
    y: 0,
    slope: 0,
    init: false,
  };
  const spot1 = [boat.x + 9, 0, boat.z + 1.2];
  function updateBoat(dt) {
    if (G.destination !== null)
      boat.face = G.approach
        ? G.approach.direction
        : G.destination > G.position
          ? 1
          : -1;
    boat.vx = boat.face * G.speed * 0.42;
    boat.vz = 0;
    if (!DEV.holdTime && !G.recovery) boat.x += boat.vx * dt;
  }

  // ---------- camera ----------
  const cam = { pos: [0, 6, 0], F: [0, 0, -1], R: [1, 0, 0], U: [0, 1, 0] };
  const camT = { x: boat.x, y: 6, z: boat.z + 22 };
  let yaw = 0,
    pitch = -0.14;
  function updateCam(t, dt, harbourOffset = 0) {
    const tgt = boat,
      dist = 22,
      ty = 6;
    const k = 1 - Math.exp(-dt * 2.5);
    // lead the target by its velocity so a fast vehicle doesn't run off the edge
    camT.x += (tgt.x + harbourOffset + tgt.vx * 0.35 - camT.x) * k;
    camT.z += (tgt.z + tgt.vz * 0.35 + dist - camT.z) * k;
    camT.y += (ty - camT.y) * k;
    const sw = P.fixedCamera ? 0 : 1;
    // aim at the vehicle: centred left-right, a little below the middle so the horizon stays in view
    const aim = Math.atan2((P.fixedCamera ? 0 : tgt.y) - camT.y, dist);
    const tyaw = sw * 0.02 * Math.sin(t * 0.13);
    const tp =
      aim * 0.5 -
      0.07 +
      sw * (0.015 * Math.sin(t * 0.7) + HELM.impact * 0.012 * Math.sin(t * 37));
    const lookK = 1 - Math.exp(-dt * 3.7);
    // Fixed framing follows the route, but never follows hull heave or impact.
    if (P.fixedCamera) {
      yaw = 0;
      pitch = tp;
    } else {
      yaw += (tyaw - yaw) * lookK;
      pitch += (tp - pitch) * lookK;
    }
    cam.pos = [camT.x, camT.y + sw * 0.3 * Math.sin(t * 0.8), camT.z];
    const cp = Math.cos(pitch);
    const F = [Math.sin(yaw) * cp, Math.sin(pitch), -Math.cos(yaw) * cp];
    let R = [-F[2], 0, F[0]];
    const rl = Math.hypot(R[0], R[2]);
    R = [R[0] / rl, 0, R[2] / rl];
    const Uv = [
      R[1] * F[2] - R[2] * F[1],
      R[2] * F[0] - R[0] * F[2],
      R[0] * F[1] - R[1] * F[0],
    ];
    cam.F = F;
    cam.R = R;
    cam.U = Uv;
  }
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  function project(p) {
    const v = [p[0] - cam.pos[0], p[1] - cam.pos[1], p[2] - cam.pos[2]];
    const z = dot(v, cam.F);
    if (z < 0.1) return null;
    return [
      W / 2 + ((dot(v, cam.R) * 1.5) / z) * H,
      H / 2 - ((dot(v, cam.U) * 1.5) / z) * H,
      z,
    ];
  }

  // ---------- pixel drawing ----------
  function px(x, y, c) {
    x |= 0;
    y |= 0;
    if (x < 0 || y < 0 || x >= W || y >= H) return;
    buf[y * W + x] = c;
    if (maskOn) hitMask[y * W + x] = 1; // vehicles mark where rain can land
  }
  function bres(x0, y0, x1, y1, fn, stride = 1) {
    x0 = Math.round(x0);
    y0 = Math.round(y0);
    x1 = Math.round(x1);
    y1 = Math.round(y1);
    const dx = Math.abs(x1 - x0),
      dy = -Math.abs(y1 - y0),
      sx = x0 < x1 ? 1 : -1,
      sy = y0 < y1 ? 1 : -1;
    let e = dx + dy,
      i = 0;
    for (;;) {
      if (i++ % stride === 0) fn(x0, y0);
      if (x0 === x1 && y0 === y1) break;
      const e2 = 2 * e;
      if (e2 >= dy) {
        e += dy;
        x0 += sx;
      }
      if (e2 <= dx) {
        e += dx;
        y0 += sy;
      }
    }
  }
  const line = (x0, y0, x1, y1, c, stride = 1) =>
    bres(x0, y0, x1, y1, (x, y) => px(x, y, c), stride);

  // Sprite grid in local coordinates (x right, y up). 1 = foreground, 2 = background (cutouts / outline).
  class Grid {
    constructor(x0, y0, x1, y1) {
      this.x0 = x0;
      this.y1 = y1;
      this.w = x1 - x0 + 1;
      this.h = y1 - y0 + 1;
      this.d = new Uint8Array(this.w * this.h);
      this.R =
        Math.ceil(
          Math.max(
            Math.hypot(x0, y0),
            Math.hypot(x1, y0),
            Math.hypot(x0, y1),
            Math.hypot(x1, y1),
          ),
        ) + 1;
    }
    clear() {
      this.d.fill(0);
    }
    set(x, y, v) {
      x = x - this.x0;
      y = this.y1 - y;
      if (x < 0 || y < 0 || x >= this.w || y >= this.h) return;
      this.d[y * this.w + x] = v;
    }
    get(x, y) {
      x = x - this.x0;
      y = this.y1 - y;
      if (x < 0 || y < 0 || x >= this.w || y >= this.h) return 0;
      return this.d[y * this.w + x];
    }
    line(x0, y0, x1, y1, v = 1, stride = 1) {
      bres(x0, y0, x1, y1, (x, y) => this.set(x, y, v), stride);
    }
    rect(x0, y0, x1, y1, v = 1) {
      for (let y = y0; y <= y1; y++)
        for (let x = x0; x <= x1; x++) this.set(x, y, v);
    }
    outline() {
      const src = this.d.slice();
      for (let y = 0; y < this.h; y++)
        for (let x = 0; x < this.w; x++) {
          if (src[y * this.w + x]) continue;
          let hit = false;
          for (let j = -1; j <= 1 && !hit; j++)
            for (let i = -1; i <= 1; i++) {
              const xx = x + i,
                yy = y + j;
              if (
                xx >= 0 &&
                yy >= 0 &&
                xx < this.w &&
                yy < this.h &&
                src[yy * this.w + xx] === 1
              ) {
                hit = true;
                break;
              }
            }
          if (hit) this.d[y * this.w + x] = 2;
        }
    }
  }
  // Nearest-neighbour rotated blit. At angle 0 the sprite lands pixel for pixel.
  function blit(g, cx, cy, ang, flip, clip, cmap) {
    cx = Math.round(cx);
    cy = Math.round(cy);
    const c = Math.cos(ang),
      s = Math.sin(ang),
      R = g.R;
    for (let dy = -R; dy <= R; dy++) {
      const Y = -dy;
      for (let dx = -R; dx <= R; dx++) {
        let lx = dx * c + Y * s;
        const ly = -dx * s + Y * c;
        if (flip) lx = -lx;
        const ix = Math.round(lx),
          v = g.get(ix, Math.round(ly));
        if (!v || (clip && clip(ix, ly, dx, dy))) continue;
        px(cx + dx, cy + dy, cmap ? cmap[v] : v === 1 ? FGc : BGc);
      }
    }
  }
  // forward transform of a sprite point to the screen, matching blit()
  const xf = (cx, cy, ang, flip) => (lx, ly) => {
    if (flip) lx = -lx;
    const c = Math.cos(ang),
      s = Math.sin(ang);
    return [
      Math.round(cx) + lx * c - ly * s,
      Math.round(cy) - (lx * s + ly * c),
    ];
  };

  // ---------- fishing boat (original sprite, bow right, y = 0 is the waterline) ----------
  const boatG = new Grid(-31, -4, 31, 28);
  (function buildBoat() {
    const g = boatG;
    // hull with a raised bow
    for (let x = -26; x <= 29; x++) {
      const top = x <= 20 ? 4 : 4 + Math.round(((x - 20) * 3) / 9);
      const bot =
        x < -24
          ? -1
          : x <= 18
            ? -2
            : Math.min(top, -2 + Math.round(((x - 18) * 9) / 11));
      for (let y = bot; y <= top; y++) g.set(x, y, 1);
    }
    for (let x = -26; x <= 29; x++)
      for (let y = -2; y <= 0; y++)
        if (g.get(x, y) === 1 && (x + y) & 1) g.set(x, y, 2); // dark bottom paint
    for (let x = -25; x <= 22; x++) if (g.get(x, 2) === 1) g.set(x, 2, 2); // rub rail
    // bulwark rail
    for (let x = -25; x <= 19; x += 2) g.set(x, 7, 1);
    for (let x = -25; x <= 19; x += 5) {
      g.set(x, 5, 1);
      g.set(x, 6, 1);
    }
    // wheelhouse with windows, roof, radar and the floodlight housing
    g.rect(4, 5, 16, 13, 1);
    g.rect(6, 10, 7, 12, 2);
    g.rect(9, 10, 10, 12, 2);
    g.rect(12, 10, 13, 12, 2);
    g.rect(15, 10, 15, 12, 2);
    g.rect(5, 5, 6, 8, 2);
    g.line(3, 14, 17, 14, 1);
    g.line(8, 15, 8, 16, 1);
    g.line(6, 17, 11, 17, 1);
    g.rect(16, 15, 18, 16, 1);
    // mast, crossbar, boom to the stern, forestay
    g.line(0, 5, 0, 25, 1);
    g.line(-3, 21, 3, 21, 1);
    g.line(0, 19, -22, 9, 1);
    g.line(0, 25, 28, 8, 1);
    // stern gantry and backstay
    g.line(-25, 5, -23, 15, 1);
    g.line(-21, 5, -23, 15, 1);
    g.line(-24, 15, -22, 15, 1);
    g.line(0, 24, -23, 15, 1);
    // net drum
    g.rect(-19, 5, -15, 8, 1);
    g.line(-18, 7, -16, 7, 2);
    // a deckhand
    g.line(-11, 5, -9, 8, 1);
    g.line(-7, 5, -9, 8, 1);
    g.line(-9, 8, -9, 12, 1);
    g.line(-9, 11, -12, 9, 1);
    g.line(-9, 11, -6, 10, 1);
    for (const [a, b] of [
      [-1, -2],
      [0, -2],
      [1, -2],
      [-2, -1],
      [2, -1],
      [-2, 0],
      [2, 0],
      [-2, 1],
      [2, 1],
      [-1, 2],
      [0, 2],
      [1, 2],
    ])
      g.set(-9 + a, 14 + b, 1);
    g.outline();
  })();
  const LAMP = [18, 16],
    MASTTOP = [0, 26];

  // Seven stations follow the hull's footprint instead of bridging only bow and stern.
  function hullSupport(x, z, halfLength, face, waterHeight) {
    const weights = [1, 2, 3, 4, 3, 2, 1];
    let height = 0,
      moment = 0,
      inertia = 0,
      total = 0;
    for (let i = 0; i < 7; i++) {
      const u = (i - 3) / 3,
        w = weights[i],
        sx = x + face * u * halfLength;
      const h = 0.75 * waterHeight(sx, z) + 0.25 * waterHeight(sx, z + 0.25);
      height += h * w;
      moment += u * h * w;
      inertia += u * u * w;
      total += w;
    }
    return {
      height: height / total,
      slope: clamp(
        (2 * moment) / inertia,
        -halfLength * 1.05,
        halfLength * 1.05,
      ),
    };
  }
  let pose = null,
    hullWaterY = null;
  function boatPose(dt) {
    const c0 = project([boat.x, boat.y, boat.z]);
    if (!c0) {
      pose = null;
      return;
    }
    const s = (1.5 * H) / c0[2],
      hw = 25 / s,
      support = hullSupport(boat.x, boat.z, hw, boat.face, wh);
    const draft = 1.25 / s,
      targetY = support.height - draft;
    const targetSlope =
      support.slope + Math.abs(G.speed) * 0.008 - HELM.impact * 0.12;
    if (!boat.init) {
      boat.y = targetY;
      boat.slope = targetSlope;
      boat.init = true;
    }
    // Settle promptly into a falling sea; retain weight when a crest lifts the hull.
    if (dt > 0) {
      boat.y +=
        (targetY - boat.y) * (1 - Math.exp(-dt * (targetY < boat.y ? 11 : 6)));
      boat.slope += (targetSlope - boat.slope) * (1 - Math.exp(-dt * 6));
    }
    boat.y = Math.min(boat.y, targetY + 0.65 / s);
    const W3 = (lx, ly = 0) => [
      boat.x + (boat.face * lx) / s,
      boat.y + (boat.slope * lx) / 50 + ly / s,
      boat.z,
    ];
    const A = project(W3(-25)),
      B = project(W3(25)),
      C = project(W3(0));
    if (!A || !B || !C) {
      pose = null;
      return;
    }
    const [L, R] = boat.face > 0 ? [A, B] : [B, A],
      ang = Math.atan2(-(R[1] - L[1]), R[0] - L[0]);
    const wl = new Float32Array(63);
    for (let lx = -31; lx <= 31; lx++)
      wl[lx + 31] =
        (wh(boat.x + (boat.face * lx) / s, boat.z + 0.25) -
          (boat.y + (boat.slope * lx) / 50)) *
        s;
    // Project the near-side sea into screen space. The sprite and visible water now share a cutout.
    if (!hullWaterY || hullWaterY.length !== W)
      hullWaterY = new Float32Array(W);
    hullWaterY.fill(Infinity);
    let previous = null;
    for (let lx = -35; lx <= 35; lx += 0.5) {
      const x = boat.x + (boat.face * lx) / s,
        z = boat.z + 0.25,
        p = project([x, wh(x, z), z]);
      if (previous && p) {
        const lo = Math.max(0, Math.ceil(Math.min(previous[0], p[0]))),
          hi = Math.min(W - 1, Math.floor(Math.max(previous[0], p[0])));
        for (let col = lo; col <= hi; col++) {
          const t = (col - previous[0]) / (p[0] - previous[0] || 1);
          hullWaterY[col] = previous[1] + (p[1] - previous[1]) * t;
        }
      }
      previous = p;
    }
    pose = {
      s,
      W3,
      cx: C[0],
      cy: C[1],
      z: C[2],
      ang,
      flip: boat.face < 0,
      wl,
      waterY: hullWaterY,
      halfLength: hw,
    };
  }
  function drawBoat(t) {
    const { cx, cy, ang, flip, wl, waterY } = pose;
    blit(boatG, cx, cy, ang, flip, (lx, ly, dx, dy) => {
      const column = Math.round(cx) + dx,
        water = waterY[column];
      return Number.isFinite(water)
        ? Math.round(cy) + dy >= water
        : ly < (wl[lx + 31] ?? -Infinity);
    });
    const T = xf(cx, cy, ang, flip);
    const contact = pack(
      scene.lightState.day > 0.5
        ? scene.skyWeather === "clear"
          ? [18, 60, 71]
          : [29, 45, 42]
        : [8, 13, 14],
    );
    for (let lx = -25; lx <= 24; lx++) {
      const w = wl[lx + 31];
      if (w < -3 || w > 5 || !boatG.get(lx, Math.ceil(w) + 1)) continue;
      const p = T(lx, w),
        column = Math.round(p[0]),
        surface = waterY[column];
      if (!Number.isFinite(surface)) continue;
      px(column, Math.ceil(surface), contact);
      // A broken lip follows actual wave contact; no per-frame random sparkle.
      if (
        (Math.abs(G.speed) > 0.7 || waveAmp() > 0.5) &&
        Math.sin(lx * 2.13 + t * 0.85) > 0.55
      )
        px(column, Math.ceil(surface) + 1, FGc);
    }
    if (scene.lightState.day < 0.65) {
      // masthead light (night only)
      const m = T(MASTTOP[0], MASTTOP[1]);
      px(m[0], m[1], FGc);
      px(m[0] - 1, m[1], FGc);
      px(m[0] + 1, m[1], FGc);
      px(m[0], m[1] - 1, FGc);
    }
    if (P.blight && scene.lightState.day < 0.65) {
      const l = T(LAMP[0] + 1, LAMP[1]);
      for (let a = -1; a <= 1; a++)
        for (let b = -1; b <= 1; b++) px(l[0] + a, l[1] + b, FGc);
    }
  }

  // ---------- world-space particles: spray (ballistic) and foam (rides the surface) ----------
  const parts = [],
    MAXP = 1600;
  function emitN(n, fn) {
    const c = Math.floor(n) + (Math.random() < n % 1 ? 1 : 0);
    for (let i = 0; i < c && parts.length < MAXP; i++)
      parts.push({ ...fn(), grain: Math.random() });
  }
  const rnd = Math.random;
  function emitBowSplash(amount) {
    const bow = pose
      ? pose.W3(26, 1)
      : [boat.x + boat.face * 3, boat.y, boat.z];
    emitN(amount, () => ({
      type: 0,
      x: bow[0] + (rnd() - 0.5) * 0.5,
      y: Math.max(bow[1], wh(bow[0], bow[2])) + 0.12,
      z: bow[2] + (rnd() - 0.5) * 0.8,
      vx: boat.face * (0.6 + rnd() * 3),
      vy: 2 + rnd() * 4,
      vz: (rnd() - 0.5) * 5,
      life: 2.3,
      max: 2.3,
    }));
  }
  function emitAll(dt) {
    if (HELM.crest > 0.15) {
      const energy = HELM.crest / 2.7;
      emitN(dt * (95 + 130 * energy), () => {
        const x = HELM.front + (rnd() - 0.5) * 1.5,
          z = boat.z - 20 + rnd() * 37;
        return {
          type: 0,
          x,
          y: wh(x, z) + 0.08,
          z,
          vx: boat.face * (-0.6 - rnd()) + P.wind * 0.5,
          vy: 0.4 + rnd() * (1.5 + energy),
          vz: (rnd() - 0.5) * 2,
          life: 0.8 + rnd() * 0.6,
          max: 1.4,
        };
      });
      emitN(dt * 100 * energy, () => {
        const x = HELM.front + (rnd() - 0.5) * 2,
          z = boat.z - 20 + rnd() * 37;
        return {
          type: 1,
          x,
          y: wh(x, z),
          z,
          vx: boat.face * -0.5,
          vz: rnd() - 0.5,
          life: 1.8,
          max: 1.8,
        };
      });
    }
    if (pose) {
      const s = pose.s,
        stern = boat.x - (boat.face * 26) / s,
        bow = boat.x + (boat.face * 28) / s;
      const speed = Math.abs(boat.vx) + Math.abs(boat.vz) * 0.5;
      emitN(speed * dt * 40, () => ({
        type: 1,
        x: stern + (rnd() - 0.5) * 0.3,
        y: 0,
        z: boat.z + (rnd() - 0.5) * 0.4,
        vx: boat.vx * 0.1,
        vz: (rnd() < 0.5 ? -1 : 1) * (0.3 + rnd() * 0.8),
        life: 2.5 + rnd() * 1.5,
        max: 4,
      }));
      if (Math.abs(boat.vx) > 1.2)
        emitN((Math.abs(boat.vx) - 1.2) * dt * 30, () => ({
          type: 0,
          x: bow,
          y: wh(bow, boat.z),
          z: boat.z + (rnd() - 0.5) * 0.5,
          vx: boat.vx * 0.6 + rnd() - 0.5,
          vy: 1.5 + rnd() * 2.5,
          vz: (rnd() - 0.5) * 3,
          life: 2,
          max: 2,
        }));
      const bowSub = wh(bow, boat.z) - (boat.y + (boat.slope * 28) / 50); // a crest hitting the bow
      if (bowSub > 0.15)
        emitN(bowSub * dt * 120, () => ({
          type: 0,
          x: bow,
          y: wh(bow, boat.z),
          z: boat.z + (rnd() - 0.5) * 0.6,
          vx: boat.face * (0.5 + rnd()) + boat.vx * 0.4,
          vy: 1 + rnd() * 2,
          vz: (rnd() - 0.5) * 2.5,
          life: 2,
          max: 2,
        }));
    }
  }

  function updateParts(dt) {
    for (let i = parts.length - 1; i >= 0; i--) {
      const q = parts[i];
      q.life -= dt;
      if (q.life <= 0) {
        parts[i] = parts[parts.length - 1];
        parts.pop();
        continue;
      }
      q.x += q.vx * dt;
      q.z += q.vz * dt;
      if (q.type === 0) {
        q.vy -= 9.8 * dt;
        q.y += q.vy * dt;
        if (q.vy < 0) {
          const h = wh(q.x, q.z);
          if (q.y < h) {
            q.type = 1;
            q.life = q.max = 0.6 + rnd() * 1.2;
            q.vx *= 0.1;
            q.vz *= 0.1;
          }
        }
      } else {
        const f = Math.exp(-dt * 0.8);
        q.vx *= f;
        q.vz *= f;
        q.y = wh(q.x, q.z);
      }
    }
  }
  function drawParts(type) {
    for (const q of parts) {
      if (q.type !== type) continue;
      if (type === 1 && q.grain > q.life / q.max) continue;
      const s = project([q.x, q.y, q.z]);
      if (!s) continue;
      px(s[0], s[1], FGc);
      if (type === 0 && s[2] < 25 && q.grain < 0.5) px(s[0], s[1] + 1, FGc);
    }
  }

  // ---------- Harbour lighthouse and coastal scenery ----------
  // The harbour headland recedes with route distance and returns on the homeward leg.
  const ISLANDS = [
    { x: 18, z: -120, R: 26, H: 4.8 },
    { x: -38, z: -165, R: 13, H: 3.2 },
  ];
  const lighthouse = {
    x: 0,
    y: 0,
    z: 0,
    base: 0,
    power: 0,
    dx: 0,
    dz: 1,
    visibility: 1,
  };
  function updateScenery() {
    const coastal = coastDistance(G),
      travel = coastal / ROUTE.length;
    ISLANDS[0].x = boat.x + 24 - coastal * 8;
    ISLANDS[0].z = boat.z - 90 - coastal * 35;
    ISLANDS[1].x = boat.x - 44 - travel * 40;
    gl.uniform4fv(
      U.uIsl,
      new Float32Array(ISLANDS.flatMap((i) => [i.x, i.z, i.R, i.H])),
    );
    const head = ISLANDS[0];
    lighthouse.x = head.x - 5;
    lighthouse.z = head.z;
    lighthouse.base = head.H * (1 - 25 / (head.R * head.R));
    lighthouse.y = lighthouse.base + 6.25;
    const fade = clamp((10 - coastal) / 6, 0, 1);
    lighthouse.visibility = fade * fade * (3 - 2 * fade);
    lighthouse.power =
      Math.pow(1 - scene.lightState.day, 1.8) * lighthouse.visibility;
    const angle = scene.now * 0.24 - 0.3;
    lighthouse.dx = Math.sin(angle);
    lighthouse.dz = Math.cos(angle);
    gl.uniform4f(
      U.uBeacon,
      lighthouse.x,
      lighthouse.y,
      lighthouse.z,
      lighthouse.power,
    );
    gl.uniform2f(U.uBeaconDir, lighthouse.dx, lighthouse.dz);
  }
  function drawLighthouse() {
    if (lighthouse.visibility <= 0) return;
    const h = lighthouse,
      day = scene.lightState.day;
    const vx = cam.pos[0] - h.x,
      vz = cam.pos[2] - h.z;
    const alignment = Math.abs((vx * h.dx + vz * h.dz) / Math.hypot(vx, vz));
    const flare = clamp((alignment - 0.975) / 0.023, 0, 1) * h.power;
    const stone = pack(day > 0.5 ? [222, 219, 198] : [117, 127, 124]),
      shade = pack(day > 0.5 ? [91, 112, 110] : [36, 48, 49]);
    const band = pack(day > 0.5 ? [141, 79, 60] : [59, 49, 43]),
      roof = pack([36, 46, 43]);
    const projectLocal = (x, y) => project([h.x + x, h.base + y, h.z]);
    function face(points, color) {
      const p = points.map((q) => projectLocal(q[0], q[1]));
      if (p.some((q) => !q)) return;
      const low = Math.max(0, Math.ceil(Math.min(...p.map((q) => q[1])))),
        high = Math.min(H - 1, Math.floor(Math.max(...p.map((q) => q[1]))));
      for (let y = low; y <= high; y++) {
        const hits = [];
        for (let i = 0; i < p.length; i++) {
          const a = p[i],
            b = p[(i + 1) % p.length];
          if ((a[1] <= y && b[1] > y) || (b[1] <= y && a[1] > y))
            hits.push(a[0] + ((y - a[1]) * (b[0] - a[0])) / (b[1] - a[1]));
        }
        hits.sort((a, b) => a - b);
        for (let i = 0; i + 1 < hits.length; i += 2)
          line(hits[i], y, hits[i + 1], y, color);
      }
    }
    // Tapered masonry, a painted band, gallery, lantern and a pitched cap.
    face(
      [
        [-1.05, 0],
        [1.05, 0],
        [0.62, 5.7],
        [-0.62, 5.7],
      ],
      stone,
    );
    face(
      [
        [0.3, 0],
        [1.05, 0],
        [0.62, 5.7],
        [0.18, 5.7],
      ],
      shade,
    );
    face(
      [
        [-0.85, 2.4],
        [0.85, 2.4],
        [0.76, 3.6],
        [-0.76, 3.6],
      ],
      band,
    );
    face(
      [
        [-0.27, 0],
        [0.27, 0],
        [0.27, 1],
        [-0.27, 1],
      ],
      roof,
    );
    face(
      [
        [-0.15, 4.35],
        [0.15, 4.35],
        [0.15, 4.9],
        [-0.15, 4.9],
      ],
      roof,
    );
    face(
      [
        [-0.94, 5.55],
        [0.94, 5.55],
        [0.94, 5.8],
        [-0.94, 5.8],
      ],
      shade,
    );
    face(
      [
        [-0.56, 5.8],
        [0.56, 5.8],
        [0.56, 6.7],
        [-0.56, 6.7],
      ],
      h.power > 0.1
        ? pack([226 + 29 * flare, 199 + 43 * flare, 123 + 75 * flare])
        : pack([96, 141, 149]),
    );
    face(
      [
        [-0.85, 6.75],
        [0.85, 6.75],
        [0, 7.4],
      ],
      roof,
    );
    for (const x of [-0.59, 0, 0.59]) {
      const a = projectLocal(x, 5.8),
        b = projectLocal(x, 6.7);
      if (a && b) line(a[0], a[1], b[0], b[1], roof);
    }
    const lamp = project([h.x, h.y, h.z]);
    if (lamp && h.power > 0.05) {
      const glow = pack([246, 227, 167]);
      px(lamp[0], lamp[1], glow);
      if (alignment > 0.98) {
        line(lamp[0] - 2, lamp[1], lamp[0] + 2, lamp[1], glow);
        line(lamp[0], lamp[1] - 1, lamp[0], lamp[1] + 1, glow);
      }
    }
  }

  // ---------- Henningsvær quay: pixel scenery, extending beyond the left edge ----------
  function harbourPresence(position) {
    const t = clamp(position / 0.65, 0, 1);
    return 1 - t * t * (3 - 2 * t);
  }
  function harbourCameraOffset() {
    const berth = Math.max(38, W * 0.18),
      depth = 22 * Math.cos(pitch) - 6 * Math.sin(pitch);
    return (
      (((W / 2 - berth) * depth) / (1.5 * H)) *
      harbourPresence(coastDistance(G))
    );
  }
  function drawHarbour() {
    const presence = harbourPresence(coastDistance(G));
    if (presence <= 0 || !pose) return;
    const datum = project([boat.x, 0, boat.z]);
    if (!datum) return;
    const end = Math.round(
      Math.max(38, W * 0.18) + 39 - (1 - presence) * (W * 0.6 + 90),
    );
    if (end < -5) return;
    const deck = Math.round(datum[1] - 15),
      day = scene.lightState.day;
    const flash = scene.skyWeather === "overcast" ? flashValue() * 0.45 : 0;
    const tint = (dark, light) =>
      pack(
        dark.map((v, i) =>
          Math.round(v + (light[i] - v) * clamp(day + flash, 0, 1)),
        ),
      );
    const ink = tint([6, 12, 15], [23, 35, 35]),
      timber = tint([31, 37, 36], [104, 105, 81]);
    const edge = tint([73, 82, 75], [166, 160, 122]),
      wood = tint([19, 28, 29], [70, 77, 64]);
    const red = tint([38, 28, 29], [121, 66, 52]),
      redLit = tint([53, 40, 37], [157, 88, 64]);
    const roof = tint([17, 26, 31], [59, 79, 81]),
      snow = tint([91, 105, 104], [185, 195, 181]);
    const glass = day < 0.55 ? pack([205, 165, 88]) : pack([88, 127, 133]);
    // Stable stipple and plank marks use local pixel coordinates, never random frame noise.
    function rect(x, y, w, h, color, grain) {
      for (let iy = Math.max(0, Math.ceil(y)); iy < Math.min(H, y + h); iy++)
        for (let ix = Math.max(0, Math.ceil(x)); ix < Math.min(W, x + w); ix++)
          px(
            ix,
            iy,
            grain && (((ix - end) * 3 + iy * 5) & 7) === 0 ? grain : color,
          );
    }
    function house(x, width, height) {
      const base = deck - 3,
        top = base - height,
        peak = top - 15;
      rect(x, top, width, height, red, redLit);
      for (let xx = x + 3; xx < x + width; xx += 5)
        line(xx, top, xx, base, wood, 2);
      for (let yy = peak; yy <= top; yy++) {
        const half = ((yy - peak) / (top - peak)) * (width / 2 + 4);
        line(x + width / 2 - half, yy, x + width / 2 + half, yy, roof);
      }
      line(x - 4, top, x + width / 2, peak, snow);
      line(x + width / 2, peak, x + width + 4, top, edge);
      rect(x + width - 13, peak - 4, 4, 9, wood);
      line(x + width - 14, peak - 4, x + width - 9, peak - 4, edge);
      rect(x + width / 2 - 5, base - 18, 10, 18, ink);
      line(x + width / 2 - 5, base - 18, x + width / 2 + 5, base - 18, edge);
      for (const wx of [x + 6, x + width - 15]) {
        rect(wx - 1, top + 9, 10, 12, edge);
        rect(wx, top + 10, 8, 10, glass);
        line(wx + 4, top + 10, wx + 4, top + 19, ink);
        line(wx, top + 15, wx + 7, top + 15, ink);
      }
      line(x, base, x + width, base, ink);
    }
    house(end - 186, 40, 47);
    house(end - 140, 53, 39);
    // Quayside hoist, with a braced mast, jib, cable and hanging hook.
    const mast = end - 68,
      foot = deck - 2,
      head = foot - 68,
      tip = mast + 53;
    rect(mast - 4, head, 8, 68, wood, edge);
    line(mast - 3, head, mast - 3, foot, edge);
    for (let y = head + 4; y < foot - 6; y += 12) {
      line(mast - 3, y, mast + 3, y + 10, edge);
      line(mast + 3, y, mast - 3, y + 10, timber);
    }
    line(mast - 12, foot, mast + 10, foot, edge);
    line(mast, head + 4, tip, head + 20, edge);
    line(mast, head + 11, tip, head + 24, timber);
    line(mast, head + 4, tip, head + 24, wood);
    line(mast, head + 4, mast - 18, head + 18, edge);
    rect(mast - 23, head + 17, 11, 7, wood, edge);
    line(tip, head + 21, tip, head + 49, edge);
    line(tip, head + 49, tip + 2, head + 53, edge);
    line(tip + 2, head + 53, tip - 2, head + 55, edge);
    px(tip - 3, head + 52, edge);
    rect(mast - 9, foot - 15, 14, 12, wood);
    rect(mast - 6, foot - 13, 6, 5, glass);
    // Timber deck and its water-cut pilings sit behind the hull.
    rect(end - 340, deck, 340, 6, timber, edge);
    for (let x = end - 336; x < end; x += 9)
      line(x, deck, x - 4, deck + 5, wood);
    rect(end - 340, deck + 6, 340, 5, wood, timber);
    line(end - 340, deck + 6, end, deck + 6, edge);
    for (let x = end - 8; x > end - 340; x -= 26) {
      const wx = boat.x + (x - pose.cx) / pose.s,
        water = project([wx, wh(wx, boat.z + 0.1), boat.z + 0.1]);
      const bottom = Math.round(water ? water[1] : deck + 15);
      rect(x - 2, deck + 7, 5, Math.max(0, bottom - deck - 7), wood, edge);
      line(x - 3, bottom, x + 3, bottom, ink);
    }
    for (const x of [end - 12, end - 74, end - 126]) {
      rect(x - 2, deck - 4, 4, 5, ink);
      line(x - 4, deck - 4, x + 3, deck - 4, edge);
    }
    // A couple of fish boxes and rubber fenders complete the working berth.
    rect(end - 117, deck - 11, 15, 10, wood, edge);
    line(end - 117, deck - 7, end - 102, deck - 7, timber);
    for (const x of [end - 19, end - 48]) {
      rect(x - 2, deck + 7, 5, 7, ink);
      px(x, deck + 8, timber);
    }
    if (atPort(G)) {
      const stern = pose.W3(-23, 5),
        bow = pose.W3(25, 6),
        a = project(stern),
        b = project(bow);
      if (a) line(a[0], a[1], end - 74, deck - 3, timber);
      if (b) line(b[0], b[1], end - 12, deck - 3, timber);
    }
  }

  function drawFishingGear() {
    for (const gear of G.lines) {
      const ground = lineGround(gear);
      if (!ground || Math.abs(G.position - ground.position) > 0.7) continue;
      const offset = G.approach
          ? -boat.face * G.approach.offset * 0.28
          : (ground.position - G.position) * 35,
        color = pack([225, 181, 104]),
        bright = pack([255, 230, 156]),
        rope = pack([126, 159, 139]);
      const ends = [
        { x: boat.x - 4 + offset, z: boat.z - 5 },
        { x: boat.x + 4 + offset, z: boat.z - 11 },
      ];
      let previous = null;
      for (let i = 0; i <= 26; i++) {
        const t = i / 26,
          x = ends[0].x + (ends[1].x - ends[0].x) * t,
          z = ends[0].z + (ends[1].z - ends[0].z) * t,
          p = project([x, wh(x, z) + 0.06, z]);
        if (previous && p && i % 3 !== 0)
          line(previous[0], previous[1], p[0], p[1], rope);
        previous = p;
      }
      ends.forEach((b, index) => {
        const p = project([b.x, wh(b.x, b.z) + 0.14, b.z]);
        if (!p) return;
        line(p[0] - 3, p[1], p[0] + 3, p[1], color);
        line(p[0] - 2, p[1] - 1, p[0] + 2, p[1] - 1, color);
        line(p[0], p[1] - 1, p[0], p[1] - 9, FGc);
        line(p[0] + 1, p[1] - 8, p[0] + 5, p[1] - 8, color);
        line(p[0] + 1, p[1] - 7, p[0] + 4, p[1] - 7, color);
        line(p[0] + 1, p[1] - 6, p[0] + 3, p[1] - 6, color);
        const blink = (scene.now + index * 0.12) % 2.6 < 0.32;
        if (blink) {
          px(p[0], p[1] - 10, bright);
          px(p[0] - 1, p[1] - 9, bright);
          px(p[0] + 1, p[1] - 9, bright);
          line(p[0] - 1, p[1] + 3, p[0] + 1, p[1] + 3, color);
          px(p[0], p[1] + 5, color);
          onLocatorBeep();
        }
        if (index === 0) {
          const digit =
            gear.id === 1
              ? ["010", "110", "010", "010", "111"]
              : ["111", "001", "111", "100", "111"];
          digit.forEach((row, y) =>
            [...row].forEach((bit, x) => {
              if (bit === "1") px(p[0] - 7 + x, p[1] - 7 + y, bright);
            }),
          );
        }
      });
      if (G.work?.lineId === gear.id && pose) {
        const p = project([
            ends[0].x,
            wh(ends[0].x, ends[0].z) + 0.2,
            ends[0].z,
          ]),
          stern = project(pose.W3(-23, 4));
        if (p && stern) {
          line(stern[0], stern[1], p[0], p[1], color, 2);
          if (G.work.kind === "hauling") {
            const t = (scene.now * 0.7) % 1,
              x = p[0] + (stern[0] - p[0]) * t,
              y = p[1] + (stern[1] - p[1]) * t;
            line(x - 2, y, x + 2, y, FGc);
            px(x - 2, y - 1, FGc);
            px(x + 1, y + 1, FGc);
            const splash = Math.sin(scene.now * 8);
            if (splash > 0.35) {
              px(p[0] - 4, p[1] - 2, FGc);
              px(p[0] + 3, p[1] - 1, FGc);
            }
          }
        }
      }
    }
  }

  // ---------- rain ----------
  const MAXR = 2000;
  const rx = new Float32Array(MAXR),
    ry = new Float32Array(MAXR),
    rz = new Float32Array(MAXR),
    re = new Float32Array(MAXR);
  const splashes = [];
  let horizonY = 0;
  function spawn(i, anywhere) {
    rz[i] = Math.random();
    const margin = Math.max(
      12,
      (Math.abs(P.wind * P.windScale) *
        0.6 *
        6 *
        WEATHER[scene.weatherName].streak *
        P.rainLength *
        H) /
        240 +
        2,
    );
    rx[i] = Math.random() * (W + 2 * margin) - margin;
    ry[i] = anywhere ? Math.random() * H : -Math.random() * H * 0.3 - 10;
    re[i] =
      horizonY +
      (H - horizonY) * (0.1 + 1.0 * rz[i]) +
      (Math.random() - 0.5) * 20;
  }
  for (let i = 0; i < MAXR; i++) spawn(i, true);
  function segDist(x, y, ax, ay, bx, by) {
    const dx = bx - ax,
      dy = by - ay,
      l2 = dx * dx + dy * dy || 1;
    const u = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / l2));
    return [Math.hypot(x - (ax + u * dx), y - (ay + u * dy)), u];
  }
  function sweepHit(x0, y0, x1, y1) {
    const steps = Math.max(1, Math.ceil(Math.abs(y1 - y0)));
    for (let s = 0; s <= steps; s++) {
      const x = (x0 + ((x1 - x0) * s) / steps) | 0,
        y = (y0 + ((y1 - y0) * s) / steps) | 0;
      if (x >= 0 && y >= 0 && x < W && y < H && hitMask[y * W + x])
        return [x, y - 1];
    }
    return null;
  }
  // a drop bursting on a hull, roof or rotor: a small crown plus droplets thrown up and sideways
  const drips = [];
  function splashOn(x, y, z, vx) {
    const sc = H / 240;
    splashes.push([x, y, 0.06]);
    const n = 2 + (Math.random() < z ? 2 : 0);
    for (let k = 0; k < n && drips.length < 700; k++)
      drips.push({
        x,
        y,
        vx: (Math.random() - 0.5) * 70 * sc + vx * 0.15,
        vy: -(25 + Math.random() * 55) * sc,
        life: 0.12 + Math.random() * 0.22,
      });
  }
  function drawDrips(dt) {
    const g = (420 * H) / 240;
    for (let i = drips.length - 1; i >= 0; i--) {
      const d = drips[i];
      d.life -= dt;
      if (d.life <= 0) {
        drips[i] = drips[drips.length - 1];
        drips.pop();
        continue;
      }
      d.vy += g * dt;
      d.x += d.vx * dt;
      d.y += d.vy * dt;
      px(d.x, d.y, FGc);
    }
  }
  function drawRain(dt, near, beams) {
    const n = Math.min(MAXR, (rainAmt() * P.rainDensity) | 0),
      sc = H / 240,
      rc = FGc;
    for (let i = 0; i < n; i++) {
      const z = rz[i];
      if (z >= 0.48 !== near) continue;
      const spd = (120 + 300 * z) * sc,
        vx = P.wind * P.windScale * spd * 0.6,
        len =
          (1.5 + 4.5 * z) *
          sc *
          WEATHER[scene.weatherName].streak *
          P.rainLength;
      const margin = Math.max(12, Math.abs(vx / spd) * len + 2),
        span = W + 2 * margin;
      const nextX = rx[i] + vx * dt;
      if (nextX > W + margin || nextX < -margin)
        rx[i] = ((((nextX + margin) % span) + span) % span) - margin - vx * dt;
      const x0 = rx[i],
        y0 = ry[i];
      rx[i] += vx * dt;
      ry[i] += spd * dt;
      // Near rain is in front of the vessel; only the hull-depth band lands on it.
      if (z >= 0.48 && z < 0.56) {
        const hit = sweepHit(x0, y0, rx[i], ry[i]);
        if (hit) {
          splashOn(hit[0], hit[1], z, vx);
          spawn(i, false);
          continue;
        }
      }
      if (ry[i] > re[i]) {
        if (re[i] < H && re[i] > horizonY) splashes.push([rx[i], re[i], 0.08]);
        spawn(i, false);
        continue;
      }
      let stride = z < 0.3 ? 2 : 1;
      if (stride > 1)
        for (const b of beams) {
          const [d, u] = segDist(rx[i], ry[i], b[0], b[1], b[2], b[3]);
          if (d < 2 + u * 18 * sc) {
            stride = 1;
            break;
          }
        }
      line(rx[i], ry[i], rx[i] - (vx / spd) * len, ry[i] - len, rc, stride);
    }
  }

  // ---------- lightning ----------
  let strikeT = -99,
    bolt = null,
    nextStrike = 4;
  function strike() {
    strikeT = scene.now;
    const pts = [];
    let x = W * (0.15 + Math.random() * 0.7),
      y = 0;
    const end = horizonY + 2;
    while (y < end) {
      pts.push([x, y]);
      x += (Math.random() - 0.5) * 14;
      y += 3 + Math.random() * 7;
    }
    pts.push([x, end]);
    bolt = pts;
    nextStrike = scene.now + 6 + Math.random() * 9;
  }
  function flashValue() {
    const ts = scene.now - strikeT;
    if (ts < 0 || ts > 1.2) return 0;
    const f = ts < 0.07 ? 1 : ts < 0.13 ? 0.25 : 0.85;
    return f * Math.exp(-ts * 4.5);
  }

  function drawFrame(dt) {
    scene.lightState = daylightAt(getViewClock());
    const t = scene.now,
      night = 1 - scene.lightState.day;
    updateScenery();
    const sunAngle = ((scene.lightState.hour - 6) / 24) * Math.PI * 2;
    const sun = [Math.cos(sunAngle) * 0.1, Math.sin(sunAngle) * 0.55, -1],
      sl = Math.hypot(...sun);
    gl.uniform3fv(
      U.uSun,
      sun.map((x) => x / sl),
    );
    const moon = [-0.04, 0.068, -1],
      ml = Math.hypot(...moon);
    gl.uniform3fv(
      U.uMoon,
      moon.map((x) => x / ml),
    );
    gl.uniform1f(U.uClear, scene.skyWeather === "clear" ? 1 : 0);
    gl.uniform1f(U.uDay, scene.lightState.day);
    gl.uniform1f(U.uDusk, scene.lightState.dusk);
    FGc = pack(FG);
    BGc = pack(BG);
    const hz = project([
      cam.pos[0] + cam.F[0] * 1e4,
      0,
      cam.pos[2] + cam.F[2] * 1e4,
    ]);
    horizonY = hz ? clamp(hz[1], 0, H) : 0;
    boatPose(dt);
    if (dt > 0) {
      emitAll(dt);
      updateParts(dt);
    }
    if (
      scene.skyWeather === "overcast" &&
      WEATHER[scene.weatherName].level >= 4 &&
      t > nextStrike &&
      dt > 0
    )
      strike();
    const flash = scene.skyWeather === "overcast" ? flashValue() : 0;
    const lampW = pose
      ? pose.W3(LAMP[0], LAMP[1])
      : [boat.x, boat.y + 1, boat.z];
    const st = [boat.x + boat.face * 9, boat.z + 1.2],
      k = dt > 0 ? 1 - Math.exp(-dt * 4) : 1;
    spot1[0] += (st[0] - spot1[0]) * k;
    spot1[2] += (st[1] - spot1[2]) * k;
    spot1[1] = wh(spot1[0], spot1[2]);
    gl.uniform2f(U.uSet, HELM.front, HELM.crest);
    gl.uniform2f(U.uRes, W, H);
    gl.uniform1f(U.uTime, t);
    gl.uniform1f(U.uStorm, waveAmp());
    gl.uniform1f(U.uRain, Math.min(1, rainAmt() / 1000));
    gl.uniform1f(U.uFlash, flash);
    gl.uniform1f(U.uFoam, P.foam ? 1 : 0);
    gl.uniform1f(U.uFrame, scene.frame);
    gl.uniform1f(U.uExpo, P.expo);
    gl.uniform1i(U.uMode, P.mode);
    gl.uniform1f(U.uGrainSize, P.grainSize);
    gl.uniform1f(U.uDitherStrength, P.ditherStrength);
    gl.uniform1f(U.uHaze, P.haze);
    gl.uniform3fv(U.uCamPos, cam.pos);
    gl.uniform3fv(U.uCamF, cam.F);
    gl.uniform3fv(U.uCamR, cam.R);
    gl.uniform3fv(U.uCamU, cam.U);

    gl.uniform3fv(U.uL1a, lampW);
    gl.uniform3fv(U.uL1b, spot1);
    gl.uniform2f(U.uLOn, 0, P.blight ? 1 : 0);
    gl.uniform3f(U.uGlow, boat.x, P.blight ? 1 : 0.3, boat.z);
    gl.uniform4f(U.uHull, boat.x, boat.z, pose ? pose.halfLength : 1, 0.35);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    buf.fill(0);
    const beams = [];
    if (P.blight && night > 0.35) {
      const a = project(lampW),
        b = project(spot1);
      if (a && b) beams.push([a[0], a[1], b[0], b[1]]);
    }
    if (bolt && scene.now - strikeT < 0.2 && scene.skyWeather === "overcast")
      for (let i = 1; i < bolt.length; i++)
        line(bolt[i - 1][0], bolt[i - 1][1], bolt[i][0], bolt[i][1], FGc);
    drawLighthouse();
    drawRain(dt, false, beams);
    drawParts(1);
    drawFishingGear();
    drawApproachMarker();
    hitMask.fill(0);
    maskOn = true;
    drawHarbour();
    if (pose) drawBoat(t);
    maskOn = false;
    drawParts(0);
    drawLandingFish();
    drawRescueHelicopter();
    drawRain(dt, true, beams);
    drawDrips(dt);
    for (let i = splashes.length - 1; i >= 0; i--) {
      const s = splashes[i];
      s[2] -= dt;
      if (s[2] <= 0) {
        splashes.splice(i, 1);
        continue;
      }
      px(s[0] - 1, s[1], FGc);
      px(s[0] + 1, s[1], FGc);
      px(s[0], s[1] - 1, FGc);
    }
    ctx.putImageData(img, 0, 0);
  }
  function redraw() {
    if (ready) drawFrame(0);
  }
  function resetBoat() {
    boat.x = 4;
    boat.z = -22;
    boat.init = false;
    boat.vx = 0;
    boat.vz = 0;
    camT.x = boat.x;
    camT.z = boat.z + 22;
  }
  function splash(amount, severity = 0) {
    emitBowSplash(amount);
    if (severity)
      emitN(100 * severity, () => ({
        type: 0,
        x: boat.x + boat.face * 3,
        y: boat.y + 0.4,
        z: boat.z,
        vx: boat.face * (1 + rnd() * 2),
        vy: 2 + rnd() * 4,
        vz: (rnd() - 0.5) * 4,
        life: 2,
        max: 2,
      }));
  }
  resize();
  return {
    resize,
    redraw,
    strike,
    resetBoat,
    splash,
    get size() {
      return { width: W, height: H };
    },
    setFilter(filter) {
      glc.style.filter = ovc.style.filter = filter;
    },
    resetLightning() {
      strikeT = -99;
      bolt = null;
    },
    refreshCamera() {
      updateCam(scene.now, 0);
    },
    swellFront(phase) {
      return boat.x + boat.face * (40 - phase * 5);
    },
    start() {
      ready = true;
      boat.y = wh(boat.x, boat.z);
      camT.x = boat.x + harbourCameraOffset();
      updateCam(0, 1, harbourCameraOffset());
      drawFrame(0);
      for (let i = 0; i < MAXR; i++) spawn(i, true);
    },
    draw(dt) {
      updateBoat(dt);
      updateCam(scene.now, dt, harbourCameraOffset());
      drawFrame(dt);
    },
  };
}

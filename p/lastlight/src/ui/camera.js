// The camera: a tilted bird's eye that can turn. World px (x east, y south, z up) are projected
// orthographically:
//   screen x = centre.x + s * (cos(yaw)·dx − sin(yaw)·dy)
//   screen y = centre.y + s * (sin(pitch)·(sin(yaw)·dx + cos(yaw)·dy) − cos(pitch)·z)
// with dx, dy measured from the point the camera looks at (cx, cy). Pitch 90° is straight down.
// Anything lying on the ground (z = 0) is a plain 2D transform of the world, `cam.m`, so ground
// drawing code keeps working with ctx.setTransform; upright things go through toScreen / depth.
import { WORLD, CLEARING } from '../terrain.js';
import { clamp } from '../ink.js';

const TOP = 74;
const PREFS = 'clearing.view';
const deg = Math.PI / 180;

export function createCamera(canvas, onResize) {
  const saved = (() => { try { return JSON.parse(localStorage.getItem(PREFS)) || {}; } catch (e) { return {}; } })();
  const cam = {
    s: 1, cx: CLEARING.x, cy: CLEARING.y, dpr: 1,
    yaw: saved.yaw ?? 0, pitch: saved.pitch ?? 55 * deg, // the look of the world: tilt and turn
    sun: saved.sun ?? null, // shading light bearing in radians, or null to follow the time of day
    paint: saved.paint ?? 0.75, // strength of the painterly pass, 0..1
    m: [1, 0, 0, 1, 0, 0], // ground (z = 0) to screen, css px
    rev: 0, // bumps whenever yaw, pitch or the sun bearing change (sprite caches key on it)
  };
  const savePrefs = () => { try { localStorage.setItem(PREFS, JSON.stringify({ yaw: cam.yaw, pitch: cam.pitch, sun: cam.sun, paint: cam.paint })); } catch (e) { /* storage blocked */ } };
  const centre = () => ({ x: innerWidth / 2, y: TOP + (innerHeight - TOP) / 2 });

  function update() {
    const c = Math.cos(cam.yaw), s = Math.sin(cam.yaw), sp = Math.sin(cam.pitch), C = centre();
    cam.m = [cam.s * c, cam.s * sp * s, -cam.s * s, cam.s * sp * c, C.x - cam.s * (c * cam.cx - s * cam.cy), C.y - cam.s * sp * (s * cam.cx + c * cam.cy)];
  }
  const toScreen = (x, y, z = 0) => { const m = cam.m; return { x: m[0] * x + m[2] * y + m[4], y: m[1] * x + m[3] * y + m[5] - z * cam.s * Math.cos(cam.pitch) }; };
  // how near the camera a point is (bigger is nearer): what is drawn later
  const depth = (x, y, z = 0) => (Math.sin(cam.yaw) * x + Math.cos(cam.yaw) * y) * Math.cos(cam.pitch) + z * Math.sin(cam.pitch);
  function groundAt(X, Y) {
    const C = centre(), c = Math.cos(cam.yaw), s = Math.sin(cam.yaw);
    const xr = (X - C.x) / cam.s, yr = (Y - C.y) / (cam.s * Math.sin(cam.pitch));
    return { x: cam.cx + c * xr + s * yr, y: cam.cy - s * xr + c * yr };
  }
  const toWorld = (e) => groundAt(e.clientX, e.clientY);

  // ---------- moving the camera ----------
  const held = new Set();
  let turning = false;
  const typing = (e) => e?.closest?.('input, textarea, select, [contenteditable]:not([contenteditable="false"])');
  addEventListener('keydown', (e) => {
    const key = e.key.toLowerCase();
    if (!'wasdqe'.includes(key) || key.length !== 1 || typing(e.target) || e.metaKey || e.ctrlKey || e.altKey) return;
    held.add(key); e.preventDefault();
  });
  addEventListener('keyup', (e) => held.delete(e.key.toLowerCase()));
  addEventListener('blur', () => held.clear());
  document.addEventListener('visibilitychange', () => { if (document.hidden) held.clear(); });
  document.addEventListener('focusin', (e) => { if (typing(e.target)) held.clear(); });
  // pan by a screen distance (drag the world along with the pointer)
  function panBy(dX, dY) {
    const c = Math.cos(cam.yaw), s = Math.sin(cam.yaw);
    const xr = -dX / cam.s, yr = -dY / (cam.s * Math.sin(cam.pitch));
    cam.cx += c * xr + s * yr; cam.cy += -s * xr + c * yr;
    clampCam();
  }
  function panKeyboard(dt) {
    if (typing(document.activeElement)) { held.clear(); return false; }
    const x = Number(held.has('d')) - Number(held.has('a')), y = Number(held.has('s')) - Number(held.has('w')), l = Math.hypot(x, y);
    const turn = Number(held.has('e')) - Number(held.has('q')); // Q and E turn the view about the centre of the screen
    if (turn) { cam.yaw = Math.atan2(Math.sin(cam.yaw + turn * 1.5 * dt), Math.cos(cam.yaw + turn * 1.5 * dt)); cam.rev++; if (!l) clampCam(); turning = true; } else if (turning) { turning = false; savePrefs(); }
    if (!l) return !!turn;
    panBy((-x / l) * 520 * dt, (-y / l) * 520 * dt); // constant screen speed
    return true;
  }
  const minScale = () => Math.min(innerWidth / WORLD.w, (innerHeight - TOP - 8) / (WORLD.h * Math.sin(cam.pitch))) * 0.95;
  function clampCam() {
    cam.s = clamp(cam.s, minScale(), 3.2);
    cam.cx = clamp(cam.cx, 0, WORLD.w); cam.cy = clamp(cam.cy, 0, WORLD.h);
    update();
  }
  // Home view: the compound clearing, zoomed to show the clearing and some forest.
  function fit() {
    const availH = innerHeight - TOP - 8;
    cam.s = Math.min(innerWidth / 1700, availH / (1100 * Math.sin(cam.pitch)));
    cam.cx = CLEARING.x; cam.cy = CLEARING.y;
    clampCam();
  }
  function focus(x, y) { cam.cx = x; cam.cy = y; clampCam(); }
  function zoomAt(X, Y, k) {
    const before = groundAt(X, Y);
    cam.s = clamp(cam.s * k, minScale(), 3.2);
    update();
    const after = groundAt(X, Y);
    cam.cx += before.x - after.x; cam.cy += before.y - after.y;
    clampCam();
  }
  // the look: tilt (pitch), turn (yaw) about the centre of the screen, and the sun's bearing
  function setLook({ pitch, yaw, sun, paint } = {}) {
    if (pitch != null) cam.pitch = clamp(pitch, 28 * deg, 90 * deg);
    if (yaw != null) cam.yaw = Math.atan2(Math.sin(yaw), Math.cos(yaw));
    if (sun !== undefined) cam.sun = sun;
    if (paint != null) cam.paint = clamp(paint, 0, 1);
    cam.rev++;
    savePrefs();
    clampCam();
  }
  // the world rectangle that can show up on screen (tall things below the bottom edge reach up into view)
  function view() {
    const tall = 200 * Math.cos(cam.pitch) * cam.s;
    const pts = [[0, 0], [innerWidth, 0], [0, innerHeight + tall], [innerWidth, innerHeight + tall]].map(([X, Y]) => groundAt(X, Y));
    const xs = pts.map((p) => p.x), ys = pts.map((p) => p.y);
    const x = Math.min(...xs), y = Math.min(...ys);
    return { x, y, w: Math.max(...xs) - x, h: Math.max(...ys) - y };
  }
  function resize() {
    cam.dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(innerWidth * cam.dpr);
    canvas.height = Math.round(innerHeight * cam.dpr);
    onResize(canvas.width, canvas.height);
    fit();
  }
  addEventListener('resize', resize);
  canvas.addEventListener('wheel', (e) => { e.preventDefault(); zoomAt(e.clientX, e.clientY, Math.exp(-e.deltaY * 0.0012)); }, { passive: false });
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  update();
  return { cam, fit, resize, toWorld, toScreen, depth, groundAt, clampCam, view, panKeyboard, panBy, focus, setLook, update };
}

// What the road can see and hear of the clearing. Four parts, each 0..1:
//   noise  felling, salvage, hammering, the turbine's hum: builds up while it happens, fades over hours
//   smoke  the fire burning in daylight: a column over the trees
//   light  lit windows after dark
//   word   word of easy pickings: what strangers say after a good night here
// Exposure decides how often someone comes, and who (strangers.js). Headless.
import { key, unkey, tileOf, roomAt, power } from './world.js';
import { hourOf } from './clock.js';
import { isFire } from './types.js';

export const NOISE = { chop: 0.006, salvage: 0.005, fix: 0.004, craft: 0.003, construct: 0.003, repair: 0.003, dig: 0.002, till: 0.001 }; // per minute of work
const HUM = 0.00015; // the turbine, per minute while it makes power
const NOISE_HALF = 8 * 60, SMOKE_HALF = 6 * 60; // minutes for each to halve
const SMOKE_RATE = 1 / 240; // four hours of daytime fire fills the sky
export const WEIGHTS = { noise: 0.25, smoke: 0.15, light: 0.3, word: 0.3 };

const state = (w) => (w.exposure ||= { noise: 0, smoke: 0 });
export function addNoise(w, amount) { const e = state(w); e.noise = Math.min(1, e.noise + amount); }

export function exposureTick(w, dt) {
  const e = state(w);
  e.noise *= Math.pow(0.5, dt / NOISE_HALF);
  e.smoke *= Math.pow(0.5, dt / SMOKE_HALF);
  if (power(w).genW > 0) e.noise = Math.min(1, e.noise + HUM * dt);
  const h = hourOf(w.clock.min);
  const fire = w.objects.some((o) => isFire(o) && o.lit);
  if (fire && h >= 6 && h < 20) e.smoke = Math.min(1, e.smoke + SMOKE_RATE * dt);
}

// Windows that show light: a window cell next to a room with a lit lamp (or a fire burning, a little).
export function litWindows(w) {
  const lit = new Set(w.power.lit || []);
  const glowing = new Map(); // room id -> strength
  for (const o of w.objects) {
    const lamp = o.type === 'lamp' && lit.has(o.id), fire = isFire(o) && o.lit;
    if (!lamp && !fire) continue;
    const room = roomAt(w, ...tileOf(o.x, o.y));
    if (room) glowing.set(room.id, Math.max(glowing.get(room.id) || 0, lamp ? 1 : 0.4));
  }
  let n = 0;
  if (!glowing.size) return 0;
  for (const [k, c] of w.cells) {
    if (c.kind !== 'window' || c.bp) continue;
    const [x, y] = unkey(k);
    let best = 0;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const room = w.derived.rooms.find((r) => r.tiles.has(key(x + dx, y + dy)));
      if (room) best = Math.max(best, glowing.get(room.id) || 0);
    }
    n += best;
  }
  return n;
}

export function exposure(w) {
  const e = state(w);
  const windows = w.power.dark ? litWindows(w) : 0;
  const parts = { noise: e.noise, smoke: e.smoke, light: Math.min(1, windows / 4), word: Math.min(1, (w.night.rep || 0) / 3) };
  const total = Math.round(100 * Object.entries(WEIGHTS).reduce((a, [k, v]) => a + v * parts[k], 0));
  return { ...parts, windows, total };
}

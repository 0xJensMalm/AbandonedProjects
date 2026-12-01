// Seasons, temperature and spoilage. One temperature per room (not per tile):
//   outdoors   follows the season, the time of day and the weather
//   rooms      drift towards outdoors (walls and roof slow it down) and are warmed by a lit fireplace
//   the cellar holds steady and cool all year
// Food rots faster the warmer it is, and not at all when frozen. Headless.
import { TYPES, isFire } from './types.js';
import { ITEMS } from './items.js';
import { rng } from './rng.js';
import { hourOf, dayOf } from './clock.js';
import { tileOf, roomAt, logEvent, holders } from './world.js';
import { remove as invRemove } from './inventory.js';

export const SEASONS = ['Spring', 'Summer', 'Autumn', 'Winter'];
export const DAYS_PER_SEASON = 7;
const MEAN = [9, 19, 8, -5]; // °C, daily mean in the middle of each season
export const START_DAY = 3; // day 1 is the 4th day of spring: mild, with summer coming

const NOMINAL = { cloud: 0.25, rain: 0 }; // the weather nobody can know yet: a little cloud, no rain
const smooth = (t) => t * t * (3 - 2 * t);
const mod = (a, n) => ((a % n) + n) % n;

export function season(min) {
  const day = dayOf(min) + START_DAY;
  const i = mod(Math.floor((day - 1) / DAYS_PER_SEASON), 4);
  return { i, name: SEASONS[i], day: mod(day - 1, DAYS_PER_SEASON) + 1 };
}

// The seasonal mean, eased from one season's midpoint to the next.
export function seasonalMean(min) {
  const t = (min / 1440 + START_DAY) / DAYS_PER_SEASON - 0.5;
  const s0 = Math.floor(t), f = t - s0;
  return MEAN[mod(s0, 4)] + (MEAN[mod(s0 + 1, 4)] - MEAN[mod(s0, 4)]) * smooth(f);
}

export function outdoorTemp(w, min = w.clock.min, wx = w.weather || NOMINAL) {
  const h = hourOf(min);
  const swing = 6 * (1 - 0.5 * wx.cloud) * Math.cos(((h - 15) / 24) * Math.PI * 2); // warmest at 15:00, coldest before dawn
  const noise = (rng((w.seed || 1) * 7919 + dayOf(min))() - 0.5) * 6; // a warm day, a cold day
  return seasonalMean(min) + swing + noise - 2 * wx.rain;
}

// ---------- the outlook ----------
// What lies ahead, read from the same model the world runs on (so the radio never lies). Weather days
// ahead is unknown, so the outlook assumes a little cloud and no rain.
export const FROST = -1; // °C: below this, young plants die (food.js)
// The coldest of the small hours after day `d` (a night belongs to the evening it starts on).
export function nightLow(w, d) {
  let low = Infinity;
  for (let h = 1; h <= 7; h++) low = Math.min(low, outdoorTemp(w, d * 1440 + h * 60, NOMINAL));
  return low;
}
// The first frost night from a day on (today by default): 0 = that night, 1 = the next… (null if none within the horizon)
export function frostIn(w, horizon = 28, from = dayOf(w.clock.min)) {
  for (let n = 0; n <= horizon; n++) if (nightLow(w, from + n) <= FROST) return n;
  return null;
}
// Whole days until the next season starts (the calendar, which Elias knows).
export function nextSeason(w) {
  const se = season(w.clock.min);
  return { name: SEASONS[(se.i + 1) % 4], days: DAYS_PER_SEASON - se.day + 1 };
}
// Days until winter (0 while it is winter).
export function winterIn(w) {
  const se = season(w.clock.min);
  return se.i === 3 ? 0 : (2 - se.i) * DAYS_PER_SEASON + DAYS_PER_SEASON - se.day + 1;
}

export const cellarTemp = (w) => 3 + 0.2 * seasonalMean(w.clock.min);

// Where something sits, how warm is it there?
export function tempAt(w, o) {
  if (o.type === 'cellar') return cellarTemp(w);
  const room = roomAt(w, ...tileOf(o.x, o.y));
  if (room && w.temps && w.temps[room.id] != null) return w.temps[room.id];
  return outdoorTemp(w);
}
export const roomTemp = (w, room) => (w.temps && w.temps[room.id] != null ? w.temps[room.id] : outdoorTemp(w));

// ---------- per-tick ----------
const LEAK = 0.3; // per hour: how fast a plank room drifts towards the outside
const FIRE_HEAT = 3.6 * 80; // °C·tiles per hour: a fire lifts an 80-tile room by about 12 °C
const LOG_MIN = 90; // minutes one piece of wood burns in the open (types.js: fire.logMin per kind; the stove's closed box burns slower)

export function climateTick(w, dt) {
  const out = outdoorTemp(w);
  w.temps ||= {};
  const dh = dt / 60;
  const d = w.derived;
  const fires = new Map();
  for (const f of w.objects) {
    if (!isFire(f) || f.bp) continue;
    const room = roomAt(w, ...tileOf(f.x, f.y));
    fireTick(w, f, room, dt);
    if (f.lit && room) fires.set(room.id, (fires.get(room.id) || 0) + TYPES[f.type].fire.heat);
  }
  const live = new Set();
  for (const room of d.rooms) {
    live.add(room.id);
    const t = w.temps[room.id] ?? out + 6; // a lived-in house starts a little warmer than outside
    const heat = ((fires.get(room.id) || 0) * FIRE_HEAT) / room.tiles.size;
    w.temps[room.id] = t + (out - t) * Math.min(1, LEAK * dh) + heat * dh;
  }
  for (const k of Object.keys(w.temps)) if (!live.has(k)) delete w.temps[k];
  w.outdoor = out;
  w.lowest = Math.min(w.lowest ?? out, out);
  spoilTick(w, dt);
}

// A fire burns while there is wood; it is lit when the room is cold (or cool in the evening and night).
function fireTick(w, f, room, dt) {
  const t = room ? w.temps[room.id] ?? w.outdoor ?? 10 : w.outdoor ?? 10;
  const h = hourOf(w.clock.min);
  const want = t < 10 || (t < 17 && (h >= 17 || h < 8));
  f.burn = f.burn || 0;
  const wood = f.inv ? f.inv.items.filter((s) => s.id === 'wood').reduce((a, s) => a + s.qty, 0) : 0;
  if (want && f.burn <= 0 && wood > 0) { invRemove(f.inv, 'wood', 1); f.burn += TYPES[f.type].fire.logMin || LOG_MIN; if (!f.lit) logEvent(w, 'The fire was lit', 'fire'); f.lit = true; }
  if (!want && f.burn <= 0) f.lit = false;
  if (f.lit) {
    f.burn -= dt;
    if (f.burn <= 0 && !(wood > 0 && want)) { f.burn = 0; if (want) logEvent(w, 'The fire went out: no wood', 'fire'); f.lit = false; }
  }
}

// ---------- spoilage ----------
const ROT_AT_20 = { grain: 0.01, jars: 0.004, fish: 0.02, berries: 0.35, rawfish: 0.6, potatoes: 0.03, beans: 0.02, turnips: 0.05, watercress: 0.55 }; // freshness lost per day at 20 °C
export const rotRate = (id, temp) => (temp <= 0 ? 0 : (ROT_AT_20[id] ?? 0.02) * Math.pow(temp / 20, 1.2));
// days until a stack is spoiled where it is now (Infinity when frozen)
export function spoilDays(w, holder, s) {
  const r = rotRate(s.id, tempAt(w, holder));
  return r > 0 ? (s.fresh ?? 1) / r : Infinity;
}

function spoilTick(w, dt) {
  w.rotAcc = (w.rotAcc || 0) + dt;
  if (w.rotAcc < 30) return; // twice an hour is plenty
  const days = w.rotAcc / 1440;
  w.rotAcc = 0;
  for (const o of holders(w)) {
    if (!o.inv || !o.inv.items.length) continue;
    const t = tempAt(w, o);
    for (const s of [...o.inv.items]) {
      if (ITEMS[s.id].cat !== 'food') continue;
      s.fresh = (s.fresh ?? 1) - rotRate(s.id, t) * days;
      if (s.fresh <= 0) {
        o.inv.items.splice(o.inv.items.indexOf(s), 1);
        logEvent(w, `${ITEMS[s.id].name} rotted (${Math.round(s.qty * 10) / 10} ${ITEMS[s.id].unit || ''}) in the ${o.type === 'pawn' ? 'backpack' : TYPES[o.type].name.toLowerCase()}`, 'rot');
      }
    }
    o.inv.rev++;
  }
}
export const fresher = (s) => Math.round((s.fresh ?? 1) * 100);

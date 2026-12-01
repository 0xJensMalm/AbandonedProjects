// Growing and gathering food: garden plots (till, sow, water, grow, harvest), fish traps in the stream,
// and berries on the bushes. Headless; the survivor's jobs for these live in sim.js.
import { TYPES } from './types.js';
import { TILE, inWater, GW, GH } from './terrain.js';
import { key, unkey, built, logEvent, tileOf } from './world.js';
import { add as invAdd } from './inventory.js';
import { outdoorTemp, season, FROST } from './climate.js';
import { soilAt, dampFloor } from './soil.js';
import { say } from './dialogue.js';

// water: the moisture a crop is happy in [low, high] in its bed. Too dry hurts and kills (you can water);
// too wet only slows it and costs a little health (you can't stop the rain). soil: the ground it suits, as
// soil wetness [low, high] and the fertility it wants (soilFit). feeds: what a harvest does to the soil's
// fertility (beans put some back, so rotate with them). Days are warm days at full health on good ground.
export const CROPS = {
  potato: { name: 'Potatoes', label: 'Potato field', seed: 'seedpotato', days: 8, water: [0.22, 0.8], soil: { wet: [0.3, 0.65], fert: 0.45 }, feeds: -0.2, yield: [['potatoes', 3], ['seedpotato', 1]], desc: 'Slow and reliable. Keeps for months somewhere cool. Likes ordinary, well-fed ground; sulks in wet.' },
  bean: { name: 'Beans', label: 'Bean field', seed: 'beanseed', days: 6, water: [0.2, 0.85], soil: { wet: [0.25, 0.75], fert: 0.25 }, feeds: 0.15, yield: [['beans', 1.2], ['beanseed', 2]], desc: 'Fast, easy on poor ground, and the dried beans keep well. Puts strength back into the soil.' },
  turnip: { name: 'Turnips', label: 'Turnip field', seed: 'turnipseed', days: 4, water: [0.2, 0.85], soil: { wet: [0.25, 0.75], fert: 0.35 }, feeds: -0.12, yield: [['turnips', 1.4], ['turnipseed', 1]], desc: 'Small and quick, for when food runs short.' },
  cress: { one: true, name: 'Watercress', label: 'Watercress bed', seed: 'cressseed', days: 3, water: [0.5, 1.01], soil: { wet: [0.75, 1], fert: 0.3 }, feeds: -0.08, yield: [['watercress', 0.8], ['cressseed', 1]], desc: 'Fast greens for the stream edge or the bog. Spoils in a day or two: eat it or lose it.' },
  flax: { one: true, name: 'Flax', label: 'Flax field', seed: 'flaxseed', days: 10, water: [0.45, 1.01], soil: { wet: [0.6, 0.95], fert: 0.55 }, feeds: -0.2, yield: [['flax', 2], ['flaxseed', 2]], desc: 'Not food. Wants wet, rich ground; the stalks become cloth at the workbench.' },
};
export const CROP_IDS = Object.keys(CROPS);
export const STAGES = ['Sown', 'Sprouting', 'Leafing', 'Flowering', 'Ripening', 'Ready'];
export const stageOf = (g) => (g >= 1 ? 5 : Math.min(4, Math.floor(g * 5)));
const DRY_PER_DAY = 0.55; // moisture lost per day on middling ground on a mild day (more when hot and sunny)
const HURT = 35, HURT_HARD = 45, MEND = 25; // plant health a day: lost while a cause holds (more the worse it is), regained without one
const WET_HURT = 10, WET_FLOOR = 60; // too wet is gentle: a slow loss that stops at 60
const DIES_BELOW = 20;
const WEEDS_PER_DAY = 0.15; // weeds creep in: a bed left alone is choked in about a week
export const WEED_AT = 0.35; // when the grower goes out with the hoe

// How well a crop suits the ground: 1 = just right, down to about 0.2. It sets how fast it grows and how much
// it gives. The soil's wetness is the land's (soil.js); fertility is what the bed has left.
export function soilFit(crop, soil, fert = soil.fert) {
  const S = CROPS[crop].soil, [lo, hi] = S.wet;
  const off = soil.wet < lo ? lo - soil.wet : soil.wet > hi ? soil.wet - hi : 0;
  const wet = Math.max(0.2, 1 - off * 2.5);
  const feed = fert >= S.fert ? 1 : 0.45 + 0.55 * (fert / S.fert);
  return wet * feed;
}
export const fitWord = (f) => (f >= 0.85 ? 'good' : f >= 0.6 ? 'fair' : 'poor');
// why a crop doesn't suit the ground, in a few words (or '')
export function fitWhy(crop, soil, fert = soil.fert) {
  const S = CROPS[crop].soil, out = [];
  if (soil.wet < S.wet[0] - 0.05) out.push('too dry');
  if (soil.wet > S.wet[1] + 0.05) out.push('too wet');
  if (fert < S.fert - 0.05) out.push('too poor');
  return out.join(', ');
}

// plot = { field, crop (growing, or planned; null until chosen), state: 'bp' | 'tilled' | 'sown', growth 0..1,
//          water 0..1, fert 0..1, health 0..100, weeds 0..1, cause }
// w.fields = { id: { crop } }: what each field is to grow; a field is the area dragged out in one go.
export const plotAt = (w, tx, ty) => w.soil && w.soil.get(key(tx, ty));
// fill in what older saves and hand-made plots lack
export function plotReady(p, tx, ty) {
  if (p.fert == null) p.fert = soilAt(tx, ty).fert;
  if (p.health == null) p.health = 100;
  if (p.weeds == null) p.weeds = 0;
  return p;
}

export function canPlot(w, tx, ty) {
  if (tx < 0 || ty < 0 || tx >= GW || ty >= GH) return { ok: false, reason: 'Out of bounds' };
  const k = key(tx, ty), c = { x: tx * TILE + 10, y: ty * TILE + 10 };
  if (w.cells.has(k)) return { ok: false, reason: 'A wall is here' };
  if (w.floors.has(k)) return { ok: false, reason: 'Not on a floor' };
  if (inWater(c.x, c.y, 8)) return { ok: false, reason: 'In the water' };
  if (w.soil && w.soil.has(k)) return { ok: false, reason: 'Already a field' };
  for (const o of w.objects) {
    const T = TYPES[o.type];
    if (T.solidR && Math.hypot(o.x - c.x, o.y - c.y) < o.r * T.solidR + 8) return { ok: false, reason: 'A plant is in the way' };
    if (!T.free && T.solid !== false && !T.dynamic) {
      const fw = (o.rot % 2 ? T.size[1] : T.size[0]) * TILE, fh = (o.rot % 2 ? T.size[0] : T.size[1]) * TILE;
      if (Math.abs(o.x - c.x) < fw / 2 + 10 && Math.abs(o.y - c.y) < fh / 2 + 10) return { ok: false, reason: 'Something is in the way' };
    }
  }
  return { ok: true };
}

const newField = (w, crop) => { w.fields ||= {}; const id = `f${(w.fieldSeq = (w.fieldSeq || 0) + 1)}`; w.fields[id] = { crop: crop || null }; return id; };
// One bed. Without a field it joins a touching field growing the same crop, or starts its own (tests, older code).
export function addPlot(w, tx, ty, crop, instant, field = null) {
  w.soil ||= new Map();
  ensureFields(w);
  if (!field) {
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const q = plotAt(w, tx + dx, ty + dy); if (q && q.field && q.crop === crop) { field = q.field; break; } }
    field ||= newField(w, crop);
  }
  const soil = soilAt(tx, ty);
  w.soil.set(key(tx, ty), { field, crop: crop || null, state: instant ? 'tilled' : 'bp', growth: 0, water: Math.max(0.5, dampFloor(soil.wet)), fert: soil.fert, health: 100, weeds: 0 });
  w.touch();
}
// A field dragged out from one corner to the other: every bed that can go there, marked for tilling, no crop yet.
export function addField(w, x0, y0, x1, y1, instant = false) {
  const [ax, bx] = [Math.min(x0, x1), Math.max(x0, x1)], [ay, by] = [Math.min(y0, y1), Math.max(y0, y1)];
  const ok = [];
  for (let ty = ay; ty <= by; ty++) for (let tx = ax; tx <= bx; tx++) if (canPlot(w, tx, ty).ok) ok.push([tx, ty]);
  if (!ok.length) return null;
  const id = newField(w, null);
  for (const [tx, ty] of ok) addPlot(w, tx, ty, null, instant, id);
  return { id, beds: ok.length, skipped: (bx - ax + 1) * (by - ay + 1) - ok.length };
}
// Choose what a field grows. Beds already growing keep their crop until harvested; the rest take the new one.
export function setFieldCrop(w, id, crop) {
  ensureFields(w);
  if (!w.fields[id]) return false;
  w.fields[id].crop = crop;
  for (const p of w.soil.values()) if (p.field === id && p.state !== 'sown') p.crop = crop;
  w.touch();
  return true;
}
export function removePlot(w, tx, ty) { w.soil.delete(key(tx, ty)); w.touch(); }
export function removeField(w, id) { for (const [k, p] of [...w.soil]) if (p.field === id) w.soil.delete(k); delete w.fields[id]; w.touch(); }
// Older saves and hand-made plots have no field: group touching beds of one crop into one.
function ensureFields(w) {
  if (!w.soil) return;
  w.fields ||= {};
  for (const [k0, p0] of w.soil) {
    if (p0.field && w.fields[p0.field]) continue;
    const id = p0.field || newField(w, p0.crop);
    w.fields[id] ||= { crop: p0.crop || null };
    const stack = [k0];
    p0.field = id;
    while (stack.length) {
      const [tx, ty] = unkey(stack.pop());
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nk = key(tx + dx, ty + dy), q = w.soil.get(nk);
        if (q && !q.field && q.crop === p0.crop) { q.field = id; stack.push(nk); }
      }
    }
  }
}

// What is wrong with a plant, worst first: { cause, sev 0..1 } or null. One cause at a time, so it can be named.
export const CAUSES = {
// say(name, one): one is true for a crop named in the singular ("the watercress is")
  thirst: { word: 'thirsty', glyph: 'water', say: (c, one) => `The ${c} ${one ? 'is' : 'are'} thirsty. ${one ? 'It needs' : 'They need'} water.` },
  drown: { word: 'too wet', glyph: 'rain', say: (c, one) => `The ${c} ${one ? 'is' : 'are'} sodden. ${one ? 'It' : 'They'} will live, but slowly.` },
  hungry: { word: 'in worn-out soil', glyph: 'shovel', say: (c) => `The soil under the ${c} is worn out. Beans would put something back.` },
  weeds: { word: 'choked by weeds', glyph: 'leaf', say: (c) => `Weeds are choking the ${c}.` },
  beaten: { word: 'beaten down by the rain', glyph: 'rain', say: (c, one) => `The rain flattened the young ${c}. ${one ? 'It' : 'They'} may come back.` },
};
export function plotTrouble(p, wx = null) {
  const [lo, hi] = CROPS[p.crop].water;
  const cand = [
    ['thirst', p.water < lo ? Math.min(1, (lo - p.water) / Math.max(0.2, lo)) : 0],
    ['drown', hi < 1 && p.water > hi ? Math.min(1, (p.water - hi) / (1 - hi)) * 0.5 : 0], // weighed lower: too wet is the lesser trouble
    ['hungry', p.fert < 0.2 ? (0.2 - p.fert) / 0.2 : 0],
    ['weeds', p.weeds > 0.5 ? Math.min(1, (p.weeds - 0.5) * 2) : 0],
    ['beaten', wx && wx.rain > 0.8 && p.growth < 0.25 ? 0.6 : 0], // a downpour on seedlings
  ].filter(([, v]) => v > 0).sort((a, b) => b[1] - a[1]);
  return cand.length ? { cause: cand[0][0], sev: cand[0][1] } : null;
}

// The day's weather on the beds: heat and sun dry them faster, clouds slower, rain waters them. And the light:
// a clear day grows more than an overcast one.
export function weatherOnBeds(w) {
  const wx = w.weather || { rain: 0, cloud: 0.25 }, t = outdoorTemp(w);
  const heat = Math.max(0.3, Math.min(1.8, 0.45 + (t - 5) / 18));
  return { t, dry: heat * (1 - 0.45 * (wx.cloud ?? 0.25)) * (wx.rain > 0.05 ? 0.2 : 1), rain: wx.rain || 0, light: 1.1 - 0.25 * (wx.cloud ?? 0.25) };
}
export function weatherWords(w) {
  const b = weatherOnBeds(w), wx = w.weather || {};
  if (wx.rain > 0.8) return 'Heavy rain: the beds are soaking it up, and seedlings take a beating.';
  if (wx.rain > 0.05) return 'Rain: watering the beds for you.';
  if (b.t < 5) return 'Too cold to grow today.';
  if (b.dry > 1.1) return 'Warm and sunny: growing well, drying out fast.';
  if (b.light < 0.95) return 'Overcast: slower growth, the beds stay damp.';
  return 'Mild: a good growing day.';
}

const growthPerDay = (w, p, tx, ty, b = weatherOnBeds(w)) => {
  if (b.t < 5 || p.water <= 0.05) return 0;
  const warm = Math.min(1, (b.t - 5) / 12); // best from about 17 °C
  const well = 0.4 + 0.6 * p.health / 100; // a sick plant grows slowly
  const fit = 0.45 + 0.6 * soilFit(p.crop, soilAt(tx, ty), p.fert); // the wrong ground slows it
  const [, hi] = CROPS[p.crop].water, soggy = hi < 1 && p.water > hi ? 0.8 : 1;
  return (warm * Math.min(1, p.water * 2) * well * fit * soggy * b.light) / CROPS[p.crop].days;
};
// what a harvest gives now, each item scaled by health and how well the ground suits it (seed back is not scaled)
export function harvestOf(p, tx = null, ty = null) {
  const fit = tx == null ? Math.min(1, 0.4 + p.fert) : soilFit(p.crop, soilAt(tx, ty), p.fert);
  const k = Math.max(0.25, Math.pow(p.health / 100, 0.7) * (0.45 + 0.65 * fit));
  return CROPS[p.crop].yield.map(([id, q], i) => [id, i === 0 ? Math.round(q * k * 10) / 10 : q]);
}

export function foodTick(w, dt) {
  const days = dt / 1440;
  const wx = w.weather || { rain: 0 };
  if (w.soil) {
    ensureFields(w);
    const b = weatherOnBeds(w);
    const died = new Map(), ripe = new Set(); // one line in the log per crop and cause, not one per tile
    for (const [k, p] of w.soil) {
      if (p.state === 'bp') continue;
      const [tx, ty] = unkey(k), soil = soilAt(tx, ty);
      plotReady(p, tx, ty);
      const floor = dampFloor(soil.wet);
      p.water = Math.max(floor, Math.min(1, p.water - DRY_PER_DAY * b.dry * (1.3 - soil.wet) * days + b.rain * 2.5 * days));
      if (p.state !== 'sown') { p.fert = Math.min(soil.fert, p.fert + 0.02 * days); p.weeds = Math.min(1, p.weeds + WEEDS_PER_DAY * 0.5 * days); continue; } // fallow ground mends
      if (b.t < FROST && p.growth < 0.6) { p.state = 'tilled'; p.growth = 0; died.set(`${p.crop}|frost`, 1); continue; }
      p.weeds = Math.min(1, p.weeds + WEEDS_PER_DAY * days);
      const tr = plotTrouble(p, wx);
      p.cause = tr ? tr.cause : null;
      if (!tr) p.health = Math.min(100, p.health + MEND * days);
      else if (tr.cause === 'drown') p.health = Math.max(Math.min(p.health, WET_FLOOR), p.health - WET_HURT * days); // gentle, and never fatal
      else p.health -= (HURT + HURT_HARD * tr.sev) * days;
      if (p.health < DIES_BELOW) { const c = tr ? tr.cause : 'thirst'; Object.assign(p, { state: 'tilled', growth: 0, health: 100, cause: null }); died.set(`${p.crop}|${c}`, (died.get(`${p.crop}|${c}`) || 0) + 1); continue; }
      const before = p.growth;
      p.growth = Math.min(1, p.growth + growthPerDay(w, p, tx, ty, b) * days);
      if (before < 1 && p.growth >= 1) ripe.add(p.crop);
    }
    for (const [ck, n] of died) {
      const [crop, cause] = ck.split('|'), name = CROPS[crop].name.toLowerCase();
      logEvent(w, cause === 'frost' ? `Frost killed ${n > 1 ? `${n} beds of ` : 'a bed of '}${name}` : `${n > 1 ? `${n} beds of ` : 'A bed of '}${name} died (${CAUSES[cause].word})`, 'farm');
    }
    for (const crop of ripe) logEvent(w, `${CROPS[crop].name} ${CROPS[crop].one ? 'is' : 'are'} ready to harvest`, 'farm');
    gardenThoughts(w);
  }
  // fish traps fill slowly (hardly at all in winter); bushes grow berries back
  const s = season(w.clock.min).i;
  for (const o of w.objects) {
    if (o.type === 'fishtrap' && !o.bp) {
      o.fishAcc = (o.fishAcc || 0) + (dt / 60) * (s === 3 ? 0.02 : 0.12); // about one fish every eight hours
      while (o.fishAcc >= 1) { o.fishAcc -= 1; invAdd(o.inv, 'rawfish', 1); }
    }
    if (o.type === 'bush' && !o.berries && o.berryAt && w.clock.min >= o.berryAt && s !== 3) { o.berries = true; o.berryAt = null; }
  }
}

// ---------- fields ----------
// A field is the beds dragged out together (DAYTIME.md A1). Health is read per field (decision 1): the plants'
// average, and the cause most of the struggling ones share.
export function fieldsOf(w) {
  if (!w.soil) return [];
  ensureFields(w);
  const by = new Map();
  for (const [k, p] of w.soil) { const [tx, ty] = unkey(k); if (!by.has(p.field)) by.set(p.field, []); by.get(p.field).push({ k, tx, ty, p: plotReady(p, tx, ty) }); }
  return [...by].map(([id, tiles]) => summarise(w, id, tiles));
}
export const fieldAt = (w, k) => { const p = w.soil && w.soil.get(k); if (!p) return null; ensureFields(w); return fieldsOf(w).find((f) => f.id === p.field) || null; };
function summarise(w, id, tiles) {
  const crop = (w.fields[id] && w.fields[id].crop) || null;
  const sown = tiles.filter((t) => t.p.state === 'sown'), n = sown.length;
  const avg = (list, f) => (list.length ? list.reduce((a, t) => a + f(t), 0) / list.length : null);
  const votes = {};
  for (const t of sown) if (t.p.cause && t.p.health < 90) votes[t.p.cause] = (votes[t.p.cause] || 0) + 1;
  const cause = Object.keys(votes).sort((a, b) => votes[b] - votes[a])[0] || null;
  const growing = sown.length ? sown[0].p.crop : crop;
  const growth = avg(sown, (t) => t.p.growth);
  const soil = { wet: avg(tiles, (t) => soilAt(t.tx, t.ty).wet), fert: avg(tiles, (t) => soilAt(t.tx, t.ty).fert) };
  const kinds = {};
  for (const t of tiles) { const k = soilAt(t.tx, t.ty).kind; kinds[k] = (kinds[k] || 0) + 1; }
  const fitOf = (c) => avg(tiles, (t) => soilFit(c, soilAt(t.tx, t.ty), t.p.fert));
  return {
    id, key: tiles.map((t) => t.k).sort()[0], crop, growing, tiles, sown: n,
    health: n ? Math.round(avg(sown, (t) => t.p.health)) : null, cause, growth,
    stage: n ? stageOf(growth) : null,
    fert: avg(tiles, (t) => t.p.fert), water: avg(tiles, (t) => t.p.water), weeds: avg(tiles, (t) => t.p.weeds),
    soil, soilKind: Object.keys(kinds).sort((a, b) => kinds[b] - kinds[a])[0],
    fits: Object.fromEntries(CROP_IDS.map((c) => [c, fitOf(c)])), fit: growing ? fitOf(growing) : null,
    ready: sown.filter((t) => t.p.growth >= 1).length,
    expect: n ? Math.round(sown.reduce((a, t) => a + harvestOf(t.p, t.tx, t.ty)[0][1], 0) * 10) / 10 : 0, expectId: growing ? CROPS[growing].yield[0][0] : null,
    daysLeft: n ? Math.max(1, Math.ceil((1 - growth) * CROPS[growing].days / Math.max(0.3, 0.45 + 0.6 * fitOf(growing)))) : null,
    marked: tiles.filter((t) => t.p.state === 'bp').length, bare: tiles.filter((t) => t.p.state === 'tilled').length,
  };
}
export const healthWord = (h) => (h == null ? '' : h >= 85 ? 'thriving' : h >= 65 ? 'doing fine' : h >= 40 ? 'struggling' : 'dying');

// Elias says it once when a field starts to struggle (a thought in passing, not a pause), at most once a day
// for the same field and cause.
function gardenThoughts(w) {
  const hour = Math.floor(w.clock.min / 60);
  if (w.gardenCheck === hour) return;
  w.gardenCheck = hour;
  const said = (w.gardenSaid ||= {}), day = Math.floor(w.clock.min / 1440);
  for (const f of fieldsOf(w)) {
    if (!f.cause || f.health == null || f.health >= 70) continue;
    const id = `${f.id}|${f.cause}`;
    if (said[id] != null && said[id] >= day) continue;
    said[id] = day;
    say(w, { kind: 'thought', title: 'The garden', pause: false, lines: [{ who: 'elias', text: CAUSES[f.cause].say(CROPS[f.growing].name.toLowerCase(), !!CROPS[f.growing].one), thought: true }] });
  }
}

export const plotsOf = (w) => (w.soil ? [...w.soil].map(([k, p]) => { const [tx, ty] = unkey(k); return { k, tx, ty, p }; }) : []);
export { built, tileOf };

// Dev-only action. Keep ordinary growth, water and harvest rules unchanged.
export function advancePlantStage(w,tx,ty) {
  const p=plotAt(w,tx,ty);
  if(!p || p.state!=='sown' || p.growth>=1)return false;
  p.growth=Math.min(1,(Math.floor(p.growth*4)+1)/4);
  if(p.growth===1)logEvent(w,`${CROPS[p.crop].name} are ready to harvest`, 'farm');
  w.touch();return true;
}

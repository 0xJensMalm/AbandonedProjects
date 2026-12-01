import { LOCK_COST } from './security.js';
import { tripReadiness, depart, tripTick, tripPaused, TRIP_WATER } from './trips.js';
// The survivor simulation, RimWorld-style: needs (rest, food), work types with priorities 1–4,
// jobs made of small steps ("toils"), and forced orders from the player that jump the queue.
// Headless: reads and writes the world, never the DOM.
import { TYPES, CELL_COST, CELL_REPAIR, BUILD_MIN, isFire } from './types.js';
import { ITEMS, FOOD } from './items.js';
import { add as invAdd, remove as invRemove, count as invCount, foodDays, accepts, hasRoom, isEmpty, bestTool, transfer, makeInv } from './inventory.js';
import { TILE, stream } from './terrain.js';
import {
  key, unkey, tileOf, rectOf, built, fell, canAfford, stored, costText, logEvent, removeObject, dropItems, finishObjectBuild, fx,
} from './world.js';
import { hourOf, isNight } from './clock.js';
import { findPath, ringAround, passable } from './path.js';
import { powerTick, nightTick, beginNight, endNight } from './night.js';
import { setInvestigate, encounterOpen } from './strangers.js';
import { addNoise, NOISE } from './exposure.js';
import { climateTick, tempAt, outdoorTemp } from './climate.js';
import { warmthOf, speedOf, wearTick } from './wear.js';
import { foodTick, CROPS, plotAt, plotsOf, harvestOf, plotReady, WEED_AT } from './food.js';
import { radioTick } from './radio.js';
import { notebookTick } from './notebook.js';
import { tradersTick, waiting, traderState, meet } from './traders.js';
import { RECIPES, MADE_COND, billsOf, madeName } from './crafting.js';

export const WORKTYPES = [
  { id: 'construct', label: 'Construct' },
  { id: 'repair', label: 'Repair' },
  { id: 'salvage', label: 'Salvage' },
  { id: 'craft', label: 'Craft' },
  { id: 'haulwater', label: 'Haul water' },
  { id: 'cutwood', label: 'Cut wood' },
  { id: 'grow', label: 'Grow' },
  { id: 'gather', label: 'Gather' },
  { id: 'haul', label: 'Haul' },
];
const DEFAULT_WORK = { construct: 2, repair: 3, salvage: 2, craft: 3, haulwater: 2, cutwood: 2, grow: 2, gather: 3, haul: 3 };
const SALVAGE_MIN = 60; // one batch of parts
export const SPEED = 2.8 * TILE; // px per game minute: about 4.5 tiles a real second at 1×, RimWorld's pace (was 2.4, see FEEL.md A2)
const PER_H = 1 / 60;
const REST_DRAIN = 1 / 17, REST_GAIN = 1 / 7, FOOD_DRAIN = 1 / 16; // per game hour
const THIRST_DRAIN = 1 / 9, THIRST_DRAIN_ASLEEP = 1 / 20; // thirst empties in about 9 waking hours
const DRINK_L = 2; // litres from empty to full
const FOOD_PER_DAY = 24 * FOOD_DRAIN; // need units a day of food covers
const FISH_CAST = 0.125; // four casts an hour, so a fish an hour half the time, as before (T3; FEEL.md A3)
const BEAT_MIN = 15; // long work shows a beat this often (FEEL.md A3): a swing, a cast, a piece coming loose
const COLLAPSE_MIN = 4 * 60; // how long he lies where he fell
const REPAIR_THRESHOLD = 50, WATER_THRESHOLD = 50;

export const pawns = (w) => w.objects.filter((o) => o.type === 'pawn');

export function ensurePawn(p) {
  if (p.needs) { if (!p.worn) p.worn = {}; if (p.needs.thirst == null) p.needs.thirst = 0.8; for (const [k, v] of Object.entries(DEFAULT_WORK)) if (p.work[k] == null) p.work[k] = v; return p; }
  Object.assign(p, {
    needs: { rest: 0.85, food: 0.75, thirst: 0.8 }, health: 1, work: { ...DEFAULT_WORK }, queue: [], job: null,
    path: null, carry: null, asleep: false, facing: 0, activity: 'Idle', cool: {}, worn: p.worn || {},
  });
  return p;
}

// ---------- targets ----------
export function resolveTarget(w, k) {
  if (!k) return null;
  const i = k.indexOf(':'), kind = k.slice(0, i), id = k.slice(i + 1);
  if (kind === 'obj') { const o = w.objects.find((q) => q.id === id); return o ? { kind, o, rect: rectOf(o), name: TYPES[o.type].name } : null; }
  if (kind === 'cell' || kind === 'floor') {
    const c = (kind === 'cell' ? w.cells : w.floors).get(id);
    if (!c) return null;
    const [tx, ty] = unkey(id);
    return { kind, c, tx, ty, rect: { x: tx * TILE, y: ty * TILE, w: TILE, h: TILE }, name: kind === 'floor' ? 'floor' : c.pending || c.kind };
  }
  if (kind === 'tile') { const [tx, ty] = unkey(id); return { kind, tx, ty, rect: { x: tx * TILE, y: ty * TILE, w: TILE, h: TILE }, name: 'spot' }; }
  if (kind === 'cable') { const c = w.cables && w.cables.get(id); if (!c) return null; const [tx, ty] = unkey(id); return { kind, c, tx, ty, rect: { x: tx * TILE, y: ty * TILE, w: TILE, h: TILE }, name: 'cable' }; }
  if (kind === 'plot') { const [tx, ty] = unkey(id); const pl = plotAt(w, tx, ty); return pl ? { kind, tx, ty, c: pl, rect: { x: tx * TILE, y: ty * TILE, w: TILE, h: TILE }, name: 'plot' } : null; }
  return null;
}
const dist = (p, x, y) => Math.hypot(p.x - x, p.y - y);
const center = (R) => ({ x: R.x + R.w / 2, y: R.y + R.h / 2 });
function nearest(p, list, pos) {
  let best = null, bd = Infinity;
  for (const it of list) { const c = pos(it); const d = dist(p, c.x, c.y); if (d < bd) { bd = d; best = it; } }
  return best;
}

// ---------- goals for "go there" ----------
const adjacent = (R) => ringAround(R, 1);
function treeGoals(o) {
  const [tx, ty] = tileOf(o.x, o.y);
  const out = [];
  for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) if (Math.abs(dx) + Math.abs(dy) >= 1) out.push([tx + dx, ty + dy]);
  return out;
}
function bankGoals(w, near) {
  const out = [];
  for (const s of stream) {
    if (Math.abs(s.y - near.y) > 420) continue;
    for (const sgn of [1, -1]) {
      const [tx, ty] = tileOf(s.x + sgn * (s.hw + 12), s.y);
      if (passable(w, tx, ty)) out.push([tx, ty]);
    }
  }
  return out;
}
function tilesIn(R) {
  const [x0, y0] = tileOf(R.x + 1, R.y + 1), [x1, y1] = tileOf(R.x + R.w - 1, R.y + R.h - 1);
  const out = [];
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) out.push([x, y]);
  return out;
}

// ---------- toils ----------
const move = (goals, label, into = false) => ({ t: 'move', goals, label, into }); // into: may step onto a blocked goal (a bed)
// use: the kind of tool that helps ('chop', 'build', 'dig'); needs: a tool name if the job is impossible without it
// beat: (w, p, job, k) called every BEAT_MIN of a long job, for jobs whose outcome comes in pieces (casts, salvage)
const work = (min, label, done, use = null, needs = null, beat = null) => ({ t: 'work', min, label, done, use, needs, beat });
const gain = (w, x, y, id, n) => fx(w, { kind: 'gain', x, y, id, n });
// Fetch materials into the survivor's pack: walk to whatever holds them, take, repeat until there is enough.
const fetch = (cost) => (Object.values(cost).some((v) => v > 0) ? [{ t: 'store', cost }] : []);
const missing = (p, cost) => Object.fromEntries(Object.entries(cost).map(([k, v]) => [k, Math.max(0, v - invCount(p.inv, k))]).filter(([, v]) => v > 0));
const useUp = (p, cost) => { for (const [k, v] of Object.entries(cost)) invRemove(p.inv, k, v); };

// ---------- job builders ----------
export const JOBS = {
  lockDoor: (tk) => ({
    kind: 'lock', target: tk, label: 'Fit a proper door lock', work: 'construct',
    toils: [...fetch(LOCK_COST), move(w => adjacent(resolveTarget(w,tk).rect), 'Carrying the lock parts'), work(45, 'Fitting a door lock', (w,p) => {
      const c=resolveTarget(w,tk)?.c;
      if(!c || c.kind!=='door' || c.bp || c.locked) return;
      if(Object.keys(missing(p,LOCK_COST)).length) return;
      useUp(p,LOCK_COST); p.carry=null; c.locked=true; w.touch();
      logEvent(w,`${p.name} fitted a proper door lock. He keeps the key.`, 'work');
    }, 'build')],
  }),
  trip: (w) => {
    const r=tripReadiness(w), cairn=w.objects.find(o=>o.type==='cairn');
    if(r.reason || !cairn) return null;
    const water=r.water, food=r.food;
    return {kind:'trip',target:`obj:${cairn.id}`,label:'Prepare for the abandoned bus',toils:[
      ...fetch(food),
      ...(r.p.tripWater>=TRIP_WATER ? [] : [move(()=>adjacent(rectOf(water)),'Filling water for the road'),work(5,'Filling a travel flask',(w,p)=>{
        if(!w.objects.includes(water) || water.water<TRIP_WATER) return;
        water.water-=TRIP_WATER;p.tripWater=TRIP_WATER;
      })]),
      move(()=>adjacent(rectOf(cairn)),'Walking to the trailhead'),
      work(1,'Checking the pack',(w,p)=>{p.tripFood=food;if(!depart(w,p)) {delete p.tripFood;(w.notices ||= []).push('Trip postponed: check the route card, provisions and locks.');}}),
    ]};
  },
  chop: (o) => ({
    kind: 'chop', target: `obj:${o.id}`, label: `Fell the ${TYPES[o.type].name.toLowerCase()}`, work: 'cutwood',
    toils: [move(() => treeGoals(o), 'Walking to the tree'), work(o.type === 'tree' ? 30 : 12, `Felling a ${o.type}`, (w, p, job, tool) => {
      const n = fell(w, o, tool ? ITEMS[tool.id].tool.wood || 0 : 0);
      fx(w, { kind: 'fell', x: o.x, y: o.y, type: o.type });
      gain(w, o.x, o.y, 'wood', n);
      logEvent(w, `${p.name} felled a ${o.type} (+${n} wood)`, 'work');
    }, 'chop')],
  }),
  repair: (tk, cost, name) => ({
    kind: 'repair', target: tk, label: `Repair the ${name.toLowerCase()}`, work: 'repair',
    toils: [...fetch(cost), move((w) => adjacent(resolveTarget(w, tk).rect), `Carrying ${costText(cost)}`), work(40, `Repairing the ${name.toLowerCase()}`, (w, p) => {
      const t = resolveTarget(w, tk);
      const thing = t.o || t.c;
      thing.cond = Math.min(100, (thing.cond ?? 50) + 50);
      useUp(p, cost);
      p.carry = null;
      logEvent(w, `${p.name} repaired the ${name.toLowerCase()} (${Math.round(thing.cond)}%)`, 'work');
    }, 'build')],
  }),
  // Something broken that does nothing until fixed (o.fix): fetch what it needs, then the work.
  fix: (o) => ({
    kind: 'fix', target: `obj:${o.id}`, label: o.fix.label, work: 'repair',
    toils: [...fetch(o.fix.cost), move((w) => adjacent(rectOf(o)), `Carrying ${costText(o.fix.cost)}`), work(o.fix.min || 60, `${o.fix.label}`, (w, p) => {
      if (!o.fix) return;
      useUp(p, o.fix.cost);
      p.carry = null;
      logEvent(w, `${p.name}: ${o.fix.label.toLowerCase()}, done`, 'work');
      delete o.fix;
      w.touch();
    }, 'build')],
  }),
  // Make the bench's next thing: fetch what it takes, work at the bench, leave the result beside it.
  craft: (bench, bill) => {
    const R = RECIPES[bill.recipe];
    return {
      kind: 'craft', target: `obj:${bench.id}`, label: `Make a ${madeName(bill.recipe).toLowerCase()}`, work: 'craft',
      toils: [...fetch(R.cost), move((w) => adjacent(rectOf(bench)), `Carrying ${costText(R.cost)}`), work(R.min, `Making a ${madeName(bill.recipe).toLowerCase()}`, (w, p) => {
        const i = billsOf(bench).indexOf(bill);
        useUp(p, R.cost);
        p.carry = null;
        dropItems(w, R.makes, 1, p.x, p.y, ITEMS[R.makes].cond != null ? { cond: MADE_COND } : {});
        logEvent(w, `${p.name} made a ${madeName(bill.recipe).toLowerCase()} at the workbench`, 'work');
        if (i >= 0) { bill.qty -= 1; if (bill.qty <= 0) bench.bills.splice(i, 1); }
      }, 'build')],
    };
  },
  // Strip a wreck or a ruin for parts, one batch at a time. A wreck keeps what comes out of it in its own store
  // (its card opens on it, and haulers empty it into storage); a ruin drops the parts on the ground beside it.
  salvage: (o) => {
    // the batch comes out piece by piece, one at each beat and the rest at the end; stopped halfway, what is
    // left stays in the wreck for next time
    const piece = (w, p, job, left) => {
      const batch = o.salvage && o.salvage[0];
      if (!batch || !batch.length) return;
      const R = rectOf(o), S = TYPES[o.type].storage;
      if (S && !o.inv) o.inv = makeInv(...S.grid); // a car from an older save
      for (const [id, q] of batch.splice(0, Math.ceil(batch.length / left))) {
        const rest = o.inv ? invAdd(o.inv, id, q) : q;
        if (rest > 0) dropItems(w, id, rest, R.x + R.w + 10, R.y + R.h / 2);
        (job.got ||= []).push([id, q]);
        gain(w, R.x + R.w / 2, R.y + R.h / 2, id, q);
      }
    };
    const beats = Math.floor((SALVAGE_MIN - 0.001) / BEAT_MIN);
    return {
      kind: 'salvage', target: `obj:${o.id}`, label: `Salvage the ${TYPES[o.type].name.toLowerCase()}`, work: 'salvage',
      toils: [move((w) => adjacent(rectOf(o)), `Walking to the ${TYPES[o.type].name.toLowerCase()}`), work(SALVAGE_MIN, `Salvaging the ${TYPES[o.type].name.toLowerCase()}`, (w, p, job) => {
        if (!o.salvage || !o.salvage.length) return;
        piece(w, p, job, 1);
        o.salvage.shift();
        const got = job.got || [];
        if (o.inv) (w.moments ||= []).push({ kind: 'salvaged', id: o.id }); // the screen opens its card
        logEvent(w, `${p.name} salvaged ${got.map(([id, q]) => `${ITEMS[id].stack > 1 ? `${q} ` : ''}${ITEMS[id].name.toLowerCase()}`).join(', ') || 'the last scraps'} from the ${TYPES[o.type].name.toLowerCase()}`, 'work');
        if (!o.salvage.length && o.type === 'rubble') removeObject(w, o);
        w.touch();
      }, 'build', null, (w, p, job, k) => piece(w, p, job, beats - k + 2))],
    };
  },
  construct: (tk, cost, mins, name, dig = false) => ({
    kind: 'construct', target: tk, label: `Build the ${name}`, work: 'construct',
    toils: [...fetch(cost), move((w) => adjacent(resolveTarget(w, tk).rect), `Carrying ${costText(cost)}`), work(mins, dig ? `Digging the ${name}` : `Building the ${name}`, (w, p) => {
      const t = resolveTarget(w, tk);
      if (t.o) finishObjectBuild(w,t.o);
      else if (t.c.pending) { t.c.kind = t.c.pending; delete t.c.pending; } else delete t.c.bp;
      useUp(p, cost);
      p.carry = null;
      w.touch();
    }, dig ? 'dig' : 'build', dig ? 'shovel' : null)],
  }),
  water: (o) => ({
    kind: 'water', target: `obj:${o.id}`, label: 'Haul water to the barrel', work: 'haulwater',
    toils: [
      move((w, p) => bankGoals(w, o), 'Walking to the stream'),
      work(6, 'Filling a bucket', (w, p) => { p.carry = { kind: 'water', l: 20 }; }),
      move(() => adjacent(rectOf(o)), 'Carrying water'),
      work(3, 'Pouring water', (w, p) => { o.water = Math.min(100, (o.water || 0) + 20); p.carry = null; }),
    ],
  }),
  // a drink from a barrel (it costs water) or, if there is none, from the stream
  drink: (o) => ({
    kind: 'drink', target: `obj:${o.id}`, label: 'Drink', need: true,
    toils: [move(() => adjacent(rectOf(o)), 'Going for a drink'), work(5, 'Drinking', (w, p) => {
      const want = (1 - p.needs.thirst) * DRINK_L, got = Math.min(want, o.water || 0);
      o.water = Math.round(((o.water || 0) - got) * 10) / 10;
      p.needs.thirst = Math.min(1, p.needs.thirst + got / DRINK_L);
      logEvent(w, `${p.name} drank (${got.toFixed(1)} L)`, 'need');
    })],
  }),
  drinkStream: () => ({
    kind: 'drink', label: 'Drink from the stream', need: true,
    toils: [move((w, p) => bankGoals(w, p), 'Going down to the stream'), work(8, 'Drinking from the stream', (w, p) => {
      p.needs.thirst = 1;
      logEvent(w, `${p.name} drank from the stream`, 'need');
    })],
  }),
  eatPack: () => ({
    kind: 'eat', label: 'Eat from the pack', need: true,
    toils: [work(20, 'Eating from the pack', (w, p) => eatFrom(w, p, p))],
  }),
  eat: (o) => ({
    kind: 'eat', target: `obj:${o.id}`, label: 'Eat', need: true,
    toils: [move(() => adjacent(rectOf(o)), 'Going to eat'), work(20, 'Eating', (w, p) => eatFrom(w, p, o))],
  }),
  sleep: (o) => ({
    kind: 'sleep', target: `obj:${o.id}`, label: 'Sleep', need: true,
    toils: [move(() => tilesIn(rectOf(o)), 'Going to bed', true), { t: 'sleep' }],
  }),
  // pick up a loose pile (as much as fits in the pack) and put it away
  haul: (pile, box) => ({
    kind: 'haul', target: `obj:${box.id}`, label: 'Haul to storage', work: 'haul',
    toils: [
      move(() => adjacent(rectOf(pile)), 'Walking to the pile'),
      work(2, 'Picking up', (w, p) => {
        if (!w.objects.includes(pile)) return;
        for (const st of [...pile.inv.items]) { const left = invAdd(p.inv, st.id, st.qty); invRemove(pile.inv, st.id, st.qty - left); }
        if (isEmpty(pile.inv) && pile.type === 'pile') removeObject(w, pile);
        p.carry = { kind: 'load' };
      }),
      move(() => adjacent(rectOf(box)), 'Carrying it to storage'),
      work(2, 'Putting it away', (w, p) => { unload(p, box); p.carry = null; }),
    ],
  }),
  // put away what the survivor is carrying (not tools)
  stash: (box) => ({
    kind: 'stash', target: `obj:${box.id}`, label: 'Put things away', work: 'haul',
    toils: [move(() => adjacent(rectOf(box)), 'Carrying things to storage'), work(2, 'Putting things away', (w, p) => unload(p, box))],
  }),
  // move a stack between the survivor's pack and a container they first walk to
  // pending: what the UI shows as a ghost in the destination grid until it is done
  transfer: (box, id, qty, dir, x = null, y = null) => ({
    kind: 'transfer', target: `obj:${box.id}`, label: `${dir === 'take' ? 'Take' : 'Put away'} ${ITEMS[id].name.toLowerCase()}`,
    pending: { box: box.id, id, qty, dir, x, y },
    toils: [move(() => adjacent(rectOf(box)), `Walking to the ${TYPES[box.type].name.toLowerCase()}`), work(1, 'Moving things', (w, p) => {
      const [src, dst] = dir === 'take' ? [box.inv, p.inv] : [p.inv, box.inv];
      const i = src.items.findIndex((st) => st.id === id);
      if (i >= 0 && !transfer(src, i, dst, x, y)) (w.notices ||= []).push(`No room for the ${ITEMS[id].name.toLowerCase()}`);
    })],
  }),
  dig: (o) => ({
    kind: 'dig', target: `obj:${o.id}`, label: 'Dig out the stump',
    toils: [move(() => treeGoals(o), 'Walking to the stump'), work(25, 'Digging out the stump', (w, p) => {
      removeObject(w, o);
      dropItems(w, 'wood', 2, o.x, o.y);
      logEvent(w, `${p.name} dug out a stump (+2 wood)`, 'work');
    }, 'dig', 'shovel')],
  }),
  // tools and clothes are only picked up when you say so
  pickup: (holder, id) => ({
    kind: 'pickup', target: `obj:${holder.id}`, label: `Pick up the ${ITEMS[id].name.toLowerCase()}`,
    toils: [move(() => adjacent(rectOf(holder)), `Walking to the ${ITEMS[id].name.toLowerCase()}`), work(1, `Picking up the ${ITEMS[id].name.toLowerCase()}`, (w, p) => {
      const i = holder.inv.items.findIndex((st) => st.id === id);
      if (i < 0) return;
      if (!transfer(holder.inv, i, p.inv)) { (w.notices ||= []).push(`${p.name}'s backpack is full`); return; }
      logEvent(w, `${p.name} picked up the ${ITEMS[id].name.toLowerCase()}`, 'work');
      if (holder.type === 'pile' && isEmpty(holder.inv)) removeObject(w, holder);
    })],
  }),
  investigate: (at) => {
    const [tx, ty] = tileOf(at.x, at.y);
    const goals = [];
    for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) goals.push([tx + dx, ty + dy]);
    return { kind: 'investigate', label: 'See what that was', need: true, forced: true, toils: [move(() => goals, 'Hurrying out to look'), work(10, 'Looking around in the dark', () => {})] };
  },
  refuel: (fire) => ({
    kind: 'refuel', target: `obj:${fire.id}`, label: 'Bring firewood', work: 'haul',
    toils: [...fetch({ wood: 8 }), move(() => adjacent(rectOf(fire)), 'Carrying firewood'), work(2, 'Stacking wood by the fire', (w, p) => {
      const n = invRemove(p.inv, 'wood', Math.min(8, invCount(p.inv, 'wood')));
      const left = invAdd(fire.inv, 'wood', n);
      if (left) invAdd(p.inv, 'wood', left);
      p.carry = null;
    })],
  }),
  fish: (goals) => ({
    kind: 'fish', label: 'Fish in the stream', work: 'gather',
    toils: [move((w, p) => (goals ? goals(w, p) : bankGoals(w, p)), 'Walking to the water'), work(60, 'Fishing', (w, p, job) => {
      cast(w, p, job);
      if (!job.caught) logEvent(w, `Nothing bit for ${p.name}`, 'work');
    }, 'fish', 'fishing rod', (w, p, job) => cast(w, p, job))],
  }),
  berries: (bush) => ({
    kind: 'berries', target: `obj:${bush.id}`, label: 'Pick berries', work: 'gather',
    toils: [move(() => treeGoals(bush), 'Walking to the bush'), work(15, 'Picking berries', (w, p) => {
      if (!bush.berries) return;
      const left = invAdd(p.inv, 'berries', 1.5);
      if (left) dropItems(w, 'berries', left, p.x, p.y);
      gain(w, bush.x, bush.y, 'berries', 1.5);
      bush.berries = false;
      bush.berryAt = w.clock.min + 4 * 1440;
      logEvent(w, `${p.name} picked berries`, 'work');
    })],
  }),
  till: (tx, ty) => JOBS.tillBeds([{ tx, ty }]),
  // turn the sod of a few beds with the shovel, one after the other (a field has to be worked before sowing)
  tillBeds: (beds) => ({
    kind: 'till', target: `plot:${beds[0].tx},${beds[0].ty}`, label: 'Till the field', work: 'grow',
    toils: beds.flatMap(({ tx, ty }) => [move(() => adjacent({ x: tx * TILE, y: ty * TILE, w: TILE, h: TILE }), 'Walking to the field'), work(15, 'Turning the soil', (w) => { const pl = plotAt(w, tx, ty); if (pl && pl.state === 'bp') Object.assign(pl, { state: 'tilled', weeds: 0 }); }, 'dig', 'shovel')]),
  }),
  sow: (tx, ty, crop) => ({
    kind: 'sow', target: `plot:${tx},${ty}`, label: `Sow ${CROPS[crop].name.toLowerCase()}`, work: 'grow',
    toils: [...fetch({ [CROPS[crop].seed]: 1 }), move(() => adjacent({ x: tx * TILE, y: ty * TILE, w: TILE, h: TILE }), 'Walking to the plot'), work(5, 'Sowing', (w, p) => {
      const pl = plotAt(w, tx, ty);
      if (!pl || pl.state !== 'tilled') return;
      invRemove(p.inv, CROPS[crop].seed, 1);
      Object.assign(pl, { state: 'sown', growth: 0, dry: 0, health: 100, weeds: 0, cause: null });
      p.carry = null;
    })],
  }),
  // fill a bucket (barrel or stream), then water a row of plots
  waterPlots: (w, plots) => {
    const first = plots[0];
    const barrel = nearest({ x: first.tx * TILE, y: first.ty * TILE }, w.objects.filter((o) => TYPES[o.type].water && !o.bp && (o.water || 0) >= 10), (o) => o);
    const fill = barrel
      ? [move(() => adjacent(rectOf(barrel)), 'Going to the barrel'), work(3, 'Filling a bucket', (ww, p) => { barrel.water -= 10; p.carry = { kind: 'water', l: 10 }; })]
      : [move((ww, p) => bankGoals(ww, p), 'Walking to the stream'), work(4, 'Filling a bucket', (ww, p) => { p.carry = { kind: 'water', l: 10 }; })];
    // a bucket brings the bed up to what suits it, never to flooding (DAYTIME.md A4)
    const each = plots.flatMap(({ tx, ty }) => [move(() => adjacent({ x: tx * TILE, y: ty * TILE, w: TILE, h: TILE }), 'Carrying water'), work(2, 'Watering', (ww) => { const pl = plotAt(ww, tx, ty); if (pl) pl.water = Math.max(pl.water, Math.min(0.8, CROPS[pl.crop].water[1] - 0.05)); })]);
    return { kind: 'waterplots', target: `plot:${first.tx},${first.ty}`, label: 'Water the garden', work: 'grow', toils: [...fill, ...each, work(0.5, 'Done watering', (ww, p) => { p.carry = null; })] };
  },
  harvest: (tx, ty) => ({
    kind: 'harvest', target: `plot:${tx},${ty}`, label: 'Harvest', work: 'grow',
    toils: [move(() => adjacent({ x: tx * TILE, y: ty * TILE, w: TILE, h: TILE }), 'Walking to the plot'), work(12, 'Harvesting', (w, p) => {
      const pl = plotAt(w, tx, ty);
      if (!pl || pl.growth < 1) return;
      plotReady(pl, tx, ty);
      for (const [id, q] of harvestOf(pl, tx, ty)) { const left = invAdd(p.inv, id, q); if (left) dropItems(w, id, left, p.x, p.y); gain(w, (tx + 0.5) * TILE, (ty + 0.5) * TILE, id, q); }
      logEvent(w, `${p.name} harvested ${CROPS[pl.crop].name.toLowerCase()}`, 'work');
      const next = w.fields && w.fields[pl.field] ? w.fields[pl.field].crop : pl.crop; // the field may have been given a new crop meanwhile
      Object.assign(pl, { state: 'tilled', growth: 0, dry: 0, health: 100, cause: null, fert: Math.max(0, Math.min(1, pl.fert + CROPS[pl.crop].feeds)), crop: next });
    })],
  }),
  // hoe the weeds out of a few beds
  weed: (plots) => ({
    kind: 'weed', target: `plot:${plots[0].tx},${plots[0].ty}`, label: 'Weed the garden', work: 'grow',
    toils: plots.flatMap(({ tx, ty }) => [move(() => adjacent({ x: tx * TILE, y: ty * TILE, w: TILE, h: TILE }), 'Walking to the beds'), work(4, 'Weeding', (w) => { const pl = plotAt(w, tx, ty); if (pl) pl.weeds = 0; }, 'dig')]),
  }),
  // out to the trader by the cabin: walk over, then the conversation opens (traders.js)
  meetTrader: (t) => ({
    kind: 'meet', target: `obj:${t.id}`, label: `Meet ${t.name}`, need: true,
    toils: [move(() => adjacent(rectOf(t)), `Going out to meet ${t.name}`), work(1, 'Saying hello', (w) => meet(w, t.tid))],
  }),
  goto: (tx, ty) => ({ kind: 'goto', target: `tile:${tx},${ty}`, label: 'Go here', toils: [move(() => [[tx, ty]], 'Walking')] }),
  wander: (w, p) => {
    const [tx, ty] = tileOf(p.x, p.y);
    const goals = [];
    for (let i = 0; i < 12; i++) { const x = tx + Math.round((w.rand() - 0.5) * 12), y = ty + Math.round((w.rand() - 0.5) * 12); if (passable(w, x, y)) goals.push([x, y]); }
    return { kind: 'wander', label: 'Wandering', toils: [move(() => (goals.length ? goals.slice(0, 1) : [[tx, ty]]), 'Wandering'), work(10 + w.rand() * 15, 'Taking a breather', () => {})] };
  },
};

// one cast of the line: a fish now and then, each one landing as it is caught
function cast(w, p, job) {
  fx(w, { kind: 'cast', id: p.id, x: p.x, y: p.y, facing: p.facing });
  if (w.rand() >= FISH_CAST) return;
  const left = invAdd(p.inv, 'rawfish', 1);
  if (left) dropItems(w, 'rawfish', 1, p.x, p.y);
  job.caught = (job.caught || 0) + 1;
  gain(w, p.x, p.y, 'rawfish', 1);
  logEvent(w, `${p.name} caught a fish`, 'work');
}

function unload(p, box) {
  for (const st of [...p.inv.items]) {
    if (ITEMS[st.id].cat === 'tool' || ITEMS[st.id].cat === 'wear' || !accepts(box.inv, st.id)) continue;
    const left = invAdd(box.inv, st.id, st.qty);
    invRemove(p.inv, st.id, st.qty - left);
  }
}

function eatFrom(w, p, o) {
  let days = (1 - p.needs.food) / FOOD_PER_DAY;
  let ate = 0;
  for (const k of Object.keys(FOOD)) {
    const have = invCount(o.inv, k);
    if (days <= 0 || !have) continue;
    const take = Math.min(have, days / FOOD[k].day);
    invRemove(o.inv, k, take);
    days -= take * FOOD[k].day;
    ate += take * FOOD[k].day;
  }
  p.needs.food = Math.min(1, p.needs.food + ate * FOOD_PER_DAY);
  logEvent(w, `${p.name} ate (${ate.toFixed(2)} days of food)`, 'need');
}

// ---------- what needs doing ----------
const repairCost = (t) => (t.o ? TYPES[t.o.type].repair : CELL_REPAIR[t.c.kind]);
function repairables(w) {
  const out = [];
  for (const o of w.objects) if (TYPES[o.type].repair && !o.bp) out.push({ tk: `obj:${o.id}`, cond: o.cond ?? 100, pos: o, name: TYPES[o.type].name });
  for (const [k, c] of w.cells) {
    if (!built(c) || !CELL_REPAIR[c.kind]) continue;
    const [x, y] = unkey(k);
    out.push({ tk: `cell:${k}`, cond: c.cond ?? 100, pos: { x: x * TILE + 10, y: y * TILE + 10 }, name: c.kind === 'wall' ? 'wall section' : c.kind });
  }
  return out;
}
function blueprints(w) {
  const out = [];
  for (const o of w.objects) if (o.bp) out.push({ tk: `obj:${o.id}`, cost: TYPES[o.type].cost || {}, mins: TYPES[o.type].buildMin || BUILD_MIN.object, name: TYPES[o.type].name.toLowerCase(), pos: o, dig: !!TYPES[o.type].dig });
  for (const [k, c] of w.cells) {
    if (!c.bp && !c.pending) continue;
    const kind = c.pending || c.kind, [x, y] = unkey(k);
    out.push({ tk: `cell:${k}`, cost: CELL_COST[kind], mins: BUILD_MIN[kind], name: kind, pos: { x: x * TILE + 10, y: y * TILE + 10 } });
  }
  for (const [k, c] of w.cables || []) {
    if (!c.bp) continue;
    const [x, y] = unkey(k);
    out.push({ tk: `cable:${k}`, cost: CELL_COST.cable, mins: BUILD_MIN.cable, name: 'cable', pos: { x: x * TILE + 10, y: y * TILE + 10 } });
  }
  for (const [k, f] of w.floors) {
    if (!f.bp) continue;
    const [x, y] = unkey(k);
    out.push({ tk: `floor:${k}`, cost: CELL_COST.floor, mins: BUILD_MIN.floor, name: 'floor', pos: { x: x * TILE + 10, y: y * TILE + 10 } });
  }
  return out;
}
const storage = (w) => w.objects.filter((o) => TYPES[o.type].storage && !TYPES[o.type].storage.loose && !TYPES[o.type].storage.fuel && !o.bp);
const woodIn = (o) => invCount(o.inv, 'wood');
const foodStores = (w) => w.objects.filter((o) => o.inv && o.type !== 'pawn' && !o.bp && foodDays(o.inv) > 0.05);
const haulable = (inv) => inv.items.filter((s) => ITEMS[s.id].cat !== 'tool');
const takesAny = (box, inv) => haulable(inv).some((s) => hasRoom(box.inv, s.id)); // takes it and has room for it: a full box is no place to haul to
const beds = (w) => w.objects.filter((o) => o.type === 'bed' && !o.bp);
const cooled = (p, tk, w) => (p.cool[tk] || 0) > w.clock.min;

const GIVERS = {
  construct: (w, p) => {
    const b = nearest(p, blueprints(w).filter((b) => !cooled(p, b.tk, w) && canAfford(w, b.cost)), (b) => b.pos);
    return b && JOBS.construct(b.tk, b.cost, b.mins, b.name, b.dig);
  },
  repair: (w, p) => {
    const broken = nearest(p, w.objects.filter((o) => o.fix && o.mark && !o.bp && !cooled(p, `obj:${o.id}`, w) && canAfford(w, o.fix.cost)), (o) => o);
    if (broken) return JOBS.fix(broken);
    const r = nearest(p, repairables(w).filter((r) => r.cond < REPAIR_THRESHOLD && !cooled(p, r.tk, w)), (r) => r.pos);
    if (!r) return null;
    const cost = repairCost(resolveTarget(w, r.tk));
    return canAfford(w, cost) ? JOBS.repair(r.tk, cost, r.name) : null;
  },
  salvage: (w, p) => {
    const o = nearest(p, w.objects.filter((q) => TYPES[q.type].salvage && q.mark && q.salvage && q.salvage.length && !cooled(p, `obj:${q.id}`, w)), (q) => q);
    return o && JOBS.salvage(o);
  },
  craft: (w, p) => {
    for (const bench of w.objects.filter((o) => o.type === 'workbench' && !o.bp && o.bills && o.bills.length && !cooled(p, `obj:${o.id}`, w))) {
      const bill = bench.bills.find((b) => canAfford(w, RECIPES[b.recipe].cost));
      if (bill) return JOBS.craft(bench, bill);
    }
    return null;
  },
  haulwater: (w, p) => {
    const b = nearest(p, w.objects.filter((o) => TYPES[o.type].water && !o.bp && (o.water || 0) < WATER_THRESHOLD && !cooled(p, `obj:${o.id}`, w)), (o) => o);
    return b && JOBS.water(b);
  },
  cutwood: (w, p) => {
    const marked = w.objects.filter((o) => o.chop && !cooled(p, `obj:${o.id}`, w));
    if (!marked.length && stored(w, 'wood') >= w.settings.woodTarget) return null;
    const pool = marked.length ? marked : w.objects.filter((o) => o.type === 'tree' && !cooled(p, `obj:${o.id}`, w));
    const t = nearest(p, pool, (o) => o);
    return t && JOBS.chop(t);
  },
  grow: (w, p) => {
    const plots = plotsOf(w).filter((x) => !cooled(p, `plot:${x.k}`, w));
    const near = (list) => list.sort((a, b) => dist(p, a.tx * TILE, a.ty * TILE) - dist(p, b.tx * TILE, b.ty * TILE));
    const ripe = near(plots.filter((x) => x.p.state === 'sown' && x.p.growth >= 1))[0];
    if (ripe) return JOBS.harvest(ripe.tx, ripe.ty);
    const dry = near(plots.filter((x) => x.p.state === 'sown' && x.p.water < CROPS[x.p.crop].water[0] + 0.13));
    if (dry.length) return JOBS.waterPlots(w, dry.slice(0, 6));
    const weedy = near(plots.filter((x) => x.p.state === 'sown' && (x.p.weeds || 0) >= WEED_AT));
    if (weedy.length) return JOBS.weed(weedy.slice(0, 6));
    const bare = near(plots.filter((x) => x.p.state === 'tilled' && x.p.crop && stored(w, CROPS[x.p.crop].seed) > 0))[0];
    if (bare) return JOBS.sow(bare.tx, bare.ty, bare.p.crop);
    const untilled = near(plots.filter((x) => x.p.state === 'bp'));
    if (untilled.length && bestTool(p.inv, 'dig')) return JOBS.tillBeds(untilled.slice(0, 4));
    return null;
  },
  gather: (w, p) => {
    const bush = nearest(p, w.objects.filter((o) => o.type === 'bush' && o.berries && dist(p, o.x, o.y) < 1100 && !cooled(p, `obj:${o.id}`, w)), (o) => o);
    if (bush && stored(w, 'berries') < 6) return JOBS.berries(bush);
    // fishing by hand is a chore you order (right-click the stream); fish traps are the automation (PLAYTEST.md T3)
    return null;
  },
  haul: (w, p) => {
    const fire = nearest(p, w.objects.filter((o) => isFire(o) && !o.bp && woodIn(o) < 6 && !cooled(p, `obj:${o.id}`, w)), (o) => o);
    if (fire && canAfford(w, { wood: 8 })) return JOBS.refuel(fire);
    if (haulable(p.inv).length) {
      const box = nearest(p, storage(w).filter((b) => takesAny(b, p.inv) && !cooled(p, `obj:${b.id}`, w)), (o) => o);
      if (box) return JOBS.stash(box);
    }
    const piles = w.objects.filter((o) => TYPES[o.type].storage?.loose && !o.bp && !isEmpty(o.inv) && haulable(o.inv).length && !cooled(p, `obj:${o.id}`, w));
    for (const pile of piles.sort((a, b) => dist(p, a.x, a.y) - dist(p, b.x, b.y))) {
      const box = nearest(pile, storage(w).filter((b) => takesAny(b, pile.inv)), (o) => o);
      if (box) return JOBS.haul(pile, box);
    }
    return null;
  },
};

// ---------- the brain ----------
const waterSources = (w) => w.objects.filter((o) => TYPES[o.type].water && !o.bp && (o.water || 0) >= 0.5);
function drinkJob(w, p) {
  const b = nearest(p, waterSources(w), (o) => o);
  return b ? JOBS.drink(b) : JOBS.drinkStream();
}

// a meal: from the nearest store, or from his own pack when that is all there is (or the store is far)
const PACK_RATHER = 15 * TILE;
function eatJob(w, p) {
  const f = nearest(p, foodStores(w), (o) => o), pack = foodDays(p.inv) > 0.05;
  if (pack && (!f || dist(p, f.x, f.y) > PACK_RATHER)) return JOBS.eatPack();
  return f ? JOBS.eat(f) : null;
}
const canEat = (w, p) => foodStores(w).length > 0 || foodDays(p.inv) > 0.05;

function think(w, p) {
  if (p.queue.length) return start(w, p, p.queue.shift());
  const h = hourOf(w.clock.min);
  const bed = nearest(p, beds(w), (o) => o);
  if (bed && (p.needs.rest < 0.15 || (isNight(h) && p.needs.rest < 0.98))) {
    // a drink and a bite before lying down, unless he is dropping where he stands
    if (p.needs.rest >= 0.04) {
      if (p.needs.thirst < 0.6) return start(w, p, drinkJob(w, p));
      if (p.needs.food < 0.5) { const meal = eatJob(w, p); if (meal) return start(w, p, meal); }
    }
    return start(w, p, JOBS.sleep(bed));
  }
  if (p.needs.thirst < 0.35) return start(w, p, drinkJob(w, p));
  if (p.needs.food < 0.3) { const meal = eatJob(w, p); if (meal) return start(w, p, meal); }
  { const tr = waiting(w); if (tr && !traderState(w, tr.tid).met) return start(w, p, JOBS.meetTrader(tr)); } // someone came to trade: he goes out to her
  for (let pr = 1; pr <= 4; pr++) {
    for (const wt of WORKTYPES) {
      if (p.work[wt.id] !== pr) continue;
      const job = GIVERS[wt.id](w, p);
      if (job) return start(w, p, job);
    }
  }
  start(w, p, JOBS.wander(w, p));
}

function start(w, p, job) {
  p.job = { ...job, toils: [...job.toils], i: 0, progress: 0, template: job }; // a fresh copy: toils may grow while running
  p.path = null;
  p.equipped = null;
  p.progress = null;
}

function wearTool(w, p, tool) {
  tool.cond = Math.max(0, Math.round(((tool.cond ?? 100) - ITEMS[tool.id].tool.wear) * 10) / 10);
  p.inv.rev++;
  if (tool.cond <= 0) {
    p.inv.items.splice(p.inv.items.indexOf(tool), 1);
    p.equipped = null;
    logEvent(w, `${p.name}'s ${ITEMS[tool.id].name.toLowerCase()} broke`, 'fail');
    (w.notices ||= []).push(`${p.name}'s ${ITEMS[tool.id].name.toLowerCase()} broke`);
  }
}

function fail(w, p, reason) {
  const job = p.job;
  p.carry = null; // anything fetched stays in the pack and is put away later
  if (job) {
    if (job.target) p.cool[job.target] = w.clock.min + 60;
    if (reason) {
      logEvent(w, `${p.name} could not ${job.label.toLowerCase()}: ${reason}`, 'fail');
      if (job.forced) fx(w, { kind: 'bark', id: p.id, text: shortReason(reason), bad: true }); // he says so (FEEL.md A4)
    }
  }
  p.job = null;
  p.path = null;
  p.asleep = false;
}

// The player's orders. Shift-queue appends; otherwise the current job is dropped.
export function order(w, p, job, { queue = false } = {}) {
  if (!job) return;
  ensurePawn(p);
  job.forced = true;
  // queue behind other orders, but never behind something he chose himself
  if (queue && ((p.job && p.job.forced) || p.queue.length)) { p.queue.push(job); answer(w, p, job, true); return; }
  if (p.job) fail(w, p, null);
  p.queue = queue ? p.queue : [];
  p.asleep = false;
  start(w, p, job);
  answer(w, p, job, false);
}

// An order answers at once (FEEL.md A4): a chalk ring on the target, a word from him, and he turns to it.
const BARKS = ['Right.', 'On it.', 'Aye.', 'Going.'], LATER = ['After that.', 'Then that.'];
function answer(w, p, job, queued) {
  const t = job.target && resolveTarget(w, job.target);
  if (t && t.rect) {
    const c = center(t.rect);
    if (!queued) p.facing = Math.atan2(c.y - p.y, c.x - p.x);
    fx(w, { kind: 'order', x: c.x, y: c.y, r: Math.max(t.rect.w, t.rect.h) / 2 });
  }
  const list = queued ? LATER : BARKS;
  fx(w, { kind: 'bark', id: p.id, text: list[Math.floor(w.clock.min * 7) % list.length] }); // not w.rand: words are presentation
}
// what he says when he can't (instead of a toast)
const shortReason = (r) => {
  const m = /^needs an? (.+?) in the backpack$/.exec(r);
  if (m) return `No ${m[1]}.`;
  if (r === 'no way to get there') return "Can't get there.";
  if (r === 'it is gone') return "It's gone.";
  if (r === 'the pack is full') return 'My pack is full.';
  if (r.startsWith('not enough ')) return `Not enough ${r.slice(11)}.`;
  return `Can't: ${r}.`;
};
export function cancelQueued(p, i) { p.queue.splice(i, 1); }
// Reorder the survivor's orders: bring a queued one forward, or start it now (the current order waits its turn).
export function moveQueued(p, i, by) {
  const j = i + by;
  if (j < 0 || j >= p.queue.length) return;
  [p.queue[i], p.queue[j]] = [p.queue[j], p.queue[i]];
}
export function doNow(w, p, i) {
  const next = p.queue.splice(i, 1)[0];
  if (!next) return;
  if (p.job && p.job.forced && p.job.template) p.queue.unshift(p.job.template); // put the current order back at the front
  p.carry = null;
  p.asleep = false;
  start(w, p, next);
}
// Is the survivor close enough to reach into this object without walking?
export function within(p, o, tiles = 1.6) {
  const R = rectOf(o);
  const nx = Math.max(R.x, Math.min(p.x, R.x + R.w)), ny = Math.max(R.y, Math.min(p.y, R.y + R.h));
  return Math.hypot(p.x - nx, p.y - ny) <= tiles * TILE;
}
// The player stops what he is doing: he drops it, and a marked salvage or fix stays unmarked until ordered again.
export function cancelCurrent(w, p) {
  if (!p.job) return;
  const t = p.job.target && resolveTarget(w, p.job.target);
  if (t && t.o && t.o.mark) delete t.o.mark;
  fail(w, p, null);
}

// ---------- per-tick ----------
function stepToil(w, p, dt) {
  const job = p.job;
  const toil = job.toils[job.i];
  if (!toil) { p.job = null; return; }
  const next = () => { job.i++; job.progress = 0; p.path = null; };
  p.progress = toil.t === 'work' && toil.min >= 3 ? Math.min(1, job.progress / toil.min) : null;
  if (job.target && !job.target.startsWith('tile:') && !resolveTarget(w, job.target)) return fail(w, p, 'it is gone');
  switch (toil.t) {
    case 'move': {
      p.activity = toil.label;
      if (!p.path) {
        const goals = (toil.goals(w, p, job) || []).filter(([x, y]) => toil.into || passable(w, x, y));
        const path = goals.length ? findPath(w, p.x, p.y, goals) : null;
        if (!path) return fail(w, p, 'no way to get there');
        p.path = path;
      }
      let left = SPEED * speedOf(p) * dt;
      while (left > 0 && p.path.length) {
        const n = p.path[0], d = dist(p, n.x, n.y);
        p.facing = Math.atan2(n.y - p.y, n.x - p.x);
        if (d <= left) { p.x = n.x; p.y = n.y; p.path.shift(); left -= d; } else { p.x += ((n.x - p.x) / d) * left; p.y += ((n.y - p.y) / d) * left; left = 0; }
      }
      if (!p.path.length) next();
      return;
    }
    case 'store': {
      const need = missing(p, toil.cost);
      if (!Object.keys(need).length) { p.carry = { kind: 'materials' }; return next(); }
      const src = nearest(p, w.objects.filter((o) => o.inv && o.type !== 'pawn' && !o.bp && Object.keys(need).some((k) => invCount(o.inv, k) > 0)), (o) => o);
      if (!src) return fail(w, p, `not enough ${costText(need)}`);
      job.toils.splice(job.i + 1, 0, move(() => adjacent(rectOf(src)), `Fetching ${costText(need)}`), { t: 'take', src: src.id, cost: toil.cost }, { t: 'store', cost: toil.cost });
      return next();
    }
    case 'take': {
      const src = w.objects.find((o) => o.id === toil.src);
      const need = missing(p, toil.cost);
      if (src) {
        for (const [k, v] of Object.entries(need)) {
          const got = invRemove(src.inv, k, Math.min(v, invCount(src.inv, k)));
          const left = invAdd(p.inv, k, got);
          if (left > 0) { invAdd(src.inv, k, left); return fail(w, p, 'the pack is full'); }
        }
      }
      p.carry = { kind: 'materials' };
      return next();
    }
    case 'work': {
      p.activity = toil.label;
      let speed = 1, tool = null;
      if (toil.use) {
        tool = bestTool(p.inv, toil.use);
        if (!tool && toil.needs) return fail(w, p, `needs a ${toil.needs} in the backpack`);
        p.equipped = tool ? tool.id : null; // the right tool, straight from the pack
        if (tool) speed = ITEMS[tool.id].tool.speed;
      }
      const before = job.progress;
      job.progress += dt * speed;
      if (toil.min >= BEAT_MIN) { // something happens every beat of a long job
        const k0 = Math.floor(before / BEAT_MIN), k1 = Math.floor(Math.min(job.progress, toil.min - 0.001) / BEAT_MIN);
        for (let k = k0 + 1; k <= k1; k++) {
          fx(w, { kind: 'beat', job: job.kind, id: p.id, x: p.x, y: p.y, facing: p.facing, tool: p.equipped });
          if (toil.beat) toil.beat(w, p, job, k);
        }
      }
      if (NOISE[job.kind]) addNoise(w, NOISE[job.kind] * dt); // sound carries up here
      if (job.progress >= toil.min) { toil.done(w, p, job, tool); if (tool) wearTool(w, p, tool); next(); }
      return;
    }
    case 'sleep': {
      const bed = resolveTarget(w, job.target).o;
      const R = rectOf(bed);
      { const hh = hourOf(w.clock.min); if (!p.asleep && (hh >= 19 || hh < 6)) beginNight(w, p); } // going to bed for the night
      p.asleep = true;
      p.activity = 'Sleeping';
      p.x = R.x + R.w / 2;
      p.y = R.y + Math.min(24, R.h / 2);
      const h = hourOf(w.clock.min);
      if (p.needs.thirst < 0.08) { p.asleep = false; logEvent(w, `${p.name} woke thirsty`, 'need'); next(); return; } // up for a drink, then back to bed
      if (p.needs.rest >= 0.999 && !isNight(h)) { p.asleep = false; logEvent(w, `${p.name} woke up`, 'need'); endNight(w, p); next(); }
      return;
    }
    default: next();
  }
}

// rain is light rain, downpour heavy; a downpour mostly grows out of rain that is already falling
const WEATHER = [['clear', 0.5], ['cloudy', 0.3], ['rain', 0.13], ['downpour', 0.07]];
export const RAIN_OF = { clear: 0, cloudy: 0, rain: 0.45, downpour: 1 };
export const isRainy = (kind) => kind === 'rain' || kind === 'downpour';
const WEATHER_SAID = { clear: 'The sky cleared', cloudy: 'Clouds rolled in', rain: 'It started to rain', downpour: 'Heavy rain set in' };
function weatherTick(w, dt) {
  const wx = (w.weather ||= { kind: 'clear', rain: 0, cloud: 0.25, wet: 0, until: w.clock.min + 240 });
  wx.wet ??= 0;
  if (w.clock.min >= wx.until) {
    let roll = w.rand(), kind = 'clear';
    for (const [k, p] of WEATHER) { if (roll < p) { kind = k; break; } roll -= p; }
    if (wx.kind === 'rain' && w.rand() < 0.3) kind = 'downpour'; // light rain often thickens
    if (kind !== wx.kind) logEvent(w, wx.kind === 'downpour' && kind === 'rain' ? 'The rain eased' : WEATHER_SAID[kind], 'weather');
    wx.kind = kind;
    wx.until = w.clock.min + (kind === 'downpour' ? 60 + w.rand() * 120 : 120 + w.rand() * 360); // a downpour does not last
  }
  const k = Math.min(1, dt / 25);
  wx.rain += ((RAIN_OF[wx.kind] ?? 0) - wx.rain) * k;
  wx.cloud += ((wx.kind === 'clear' ? 0.25 : 1) - wx.cloud) * k;
  // the ground: soaks in about 5 h of light rain or 1 h of a downpour; dries in about 4 h of sun, slower cold or overcast
  const hrs = dt / 60;
  if (wx.rain > 0.05) wx.wet = Math.min(1, wx.wet + wx.rain * wx.rain * hrs);
  else wx.wet = Math.max(0, wx.wet - hrs * 0.25 * (1.2 - 0.6 * wx.cloud) * Math.max(0.3, Math.min(1.3, outdoorTemp(w) / 15)));
  if (wx.rain > 0.05) {
    const d = w.derived;
    for (const o of w.objects) {
      if (!TYPES[o.type].water || o.bp || d.roofTiles.has(key(...tileOf(o.x, o.y)))) continue;
      o.water = Math.min(100, (o.water || 0) + 8 * wx.rain * (dt / 60)); // a rain barrel: ~8 L an hour in steady rain
    }
  }
}

export function tick(w, dt) {
  if (tripPaused(w)) return;
  w.clock.min += dt;
  weatherTick(w, dt);
  climateTick(w, dt);
  foodTick(w, dt);
  powerTick(w, dt);
  radioTick(w);
  nightTick(w, dt);
  tradersTick(w, dt);
  tripTick(w);
  notebookTick(w, dt);
  const h = hourOf(w.clock.min);
  for (const o of w.objects) { const wear = TYPES[o.type].wear; if (wear && !o.bp) o.cond = Math.max(0, (o.cond ?? 100) - (wear * dt) / 1440); }
  for (const p of pawns(w)) {
    ensurePawn(p);
    const dh = dt * PER_H;
    const here = tempAt(w, p), felt = here + warmthOf(p); // what it feels like in these clothes
    wearTick(p, dh);
    const cold = p.asleep && here + warmthOf(p) * 0.5 < 10;
    if (cold && w.night.record && !w.night.record.cold) { w.night.record.cold = true; logEvent(w, `${p.name} slept cold (${Math.round(here)} °C)`, 'cold'); }
    p.needs.rest = Math.max(0, Math.min(1, p.needs.rest + (p.asleep ? REST_GAIN * (cold ? 0.6 : 1) : -REST_DRAIN) * dh));
    p.needs.food = Math.max(0, p.needs.food - FOOD_DRAIN * dh);
    p.needs.thirst = Math.max(0, p.needs.thirst - (p.asleep ? THIRST_DRAIN_ASLEEP : THIRST_DRAIN) * dh);
    // dehydration hurts fastest, then hunger, then exhaustion; otherwise health slowly comes back
    const hurt = (p.needs.thirst <= 0 ? 0.08 : 0) + (p.needs.food <= 0 ? 0.05 : 0) + (p.needs.rest <= 0 ? 0.03 : 0) + Math.max(0, -5 - felt) * 0.004; // the colder it feels below −5 °C, the faster it hurts
    p.health = Math.max(0, Math.min(1, p.health + (hurt > 0 ? -hurt : 0.02) * dh));
    // needs interrupt ordinary work (not the player's orders)
    const j = p.job;
    if (j && !j.forced && !j.need) {
      const bedtime = isNight(h) && h >= 22.25 && beds(w).length;
      const visitor = waiting(w); // someone came to trade: ordinary work can wait (his orders cannot)
      if (bedtime || p.needs.rest < 0.08 || p.needs.thirst < 0.15 || (p.needs.food < 0.15 && canEat(w, p)) || (visitor && !traderState(w, visitor.tid).met)) fail(w, p, null);
    }
    // at zero health he drops where he stands and lies there a few hours
    if (p.down != null) {
      if (w.clock.min < p.down) { p.activity = 'Collapsed'; p.health = Math.max(p.health, 0.01); continue; }
      p.down = null; p.health = Math.max(p.health, 0.15);
      logEvent(w, `${p.name} came to`, 'health');
    } else if (p.health <= 0) {
      fail(w, p, null); p.queue = []; p.down = w.clock.min + COLLAPSE_MIN; p.activity = 'Collapsed';
      logEvent(w, `${p.name} collapsed`, 'health');
      (w.notices ||= []).push(`${p.name} collapsed. He needs water, food and rest.`);
      continue;
    }
    if (encounterOpen(w) && !p.asleep) { p.activity = 'Facing a stranger'; continue; } // waits for your answer
    if (!p.job) think(w, p);
    if (p.job) stepToil(w, p, dt);
  }
}

// ---------- the right-click menu ----------
// entity: an inspect.js entity ({ kind, ref, id }), at: world point clicked
export function availableOrders(w, p, entity, at) {
  const out = [];
  const add = (label, make, disabled) => out.push({ label, make, disabled });
  if (entity && entity.kind === 'obj') {
    const o = entity.ref, T = TYPES[o.type];
    if (o.type === 'pawn') return out;
    if (o.type === 'trader') { // go out to her, or back to the cart once met
      const met = traderState(w, o.tid).met;
      if (o.state === 'wait' && !met) add(`Go out and meet ${o.name}`, () => JOBS.meetTrader(o));
      if (o.state === 'wait' && met) add(`Trade with ${o.name}`, () => ({ kind: 'trade', label: `Trade with ${o.name}`, toils: [move(() => adjacent(rectOf(o)), `Going over to ${o.name}`), work(1, 'Looking over the cart', (w2) => { w2.tradeOpen = o.tid; })] }));
      return out;
    }
    if (o.bp) {
      const cost = T.cost || {};
      add(`${T.dig ? 'Dig' : 'Build'} the ${T.name.toLowerCase()} (${costText(cost)})`, () => JOBS.construct(`obj:${o.id}`, cost, T.buildMin || BUILD_MIN.object, T.name.toLowerCase(), !!T.dig), !canAfford(w, cost) ? `Need ${costText(cost)}` : T.dig && !bestTool(p.inv, 'dig') && 'Needs a shovel in the backpack');
      return out;
    }
    if (o.fix) add(`${o.fix.label} (${costText(o.fix.cost)})`, () => { o.mark = true; return JOBS.fix(o); }, !canAfford(w, o.fix.cost) && `Need ${costText(o.fix.cost)}`);
    if (T.salvage && o.salvage && o.salvage.length) add(`Salvage the ${T.name.toLowerCase()} (1 h, ${o.salvage.length} to go)`, () => { o.mark = true; return JOBS.salvage(o); }); // marked: he keeps at it until it is stripped
    if (T.cuttable) { const axe = bestTool(p.inv, 'chop'); add(`Fell the ${T.name.toLowerCase()} (+${T.yieldWood(o) + (axe ? ITEMS[axe.id].tool.wood || 0 : 0)} wood${axe ? ', with the axe' : ', by hand'})`, () => JOBS.chop(o)); }
    if (o.type === 'stump') add('Dig out the stump (+2 wood)', () => JOBS.dig(o), !bestTool(p.inv, 'dig') && 'Needs a shovel in the backpack');
    if (o.inv && o.type !== 'pawn') for (const st of o.inv.items) if (ITEMS[st.id].cat === 'tool' || ITEMS[st.id].cat === 'wear') add(`Pick up the ${ITEMS[st.id].name.toLowerCase()} (${Math.round(st.cond ?? 100)}%)`, () => JOBS.pickup(o, st.id));
    if (T.repair && !o.fix) add(`Repair the ${T.name.toLowerCase()} (${costText(T.repair)}) · ${Math.round(o.cond ?? 100)}%`, () => JOBS.repair(`obj:${o.id}`, T.repair, T.name), (o.cond ?? 100) >= 100 && 'Already in good repair');
    if (T.water) add('Fill with water from the stream', () => JOBS.water(o), (o.water || 0) >= 100 && 'Already full');
    if (o.type === 'bed') add('Sleep here', () => JOBS.sleep(o));
    if (o.type === 'workbench') {
      const bill = (o.bills || []).find((b) => canAfford(w, RECIPES[b.recipe].cost));
      add(bill ? `Work at the bench: make a ${madeName(bill.recipe).toLowerCase()}` : 'Work at the bench', () => JOBS.craft(o, bill), !(o.bills || []).length ? 'Nothing in the queue: select the bench to add blueprints' : !bill && 'Not enough materials for anything in the queue');
    }
    if (o.type === 'bush' && o.berries) add('Pick berries (+1.5 kg)', () => JOBS.berries(o));
    if (o.type === 'fishtrap' && !isEmpty(o.inv)) { const box = nearest(o, storage(w).filter((b) => takesAny(b, o.inv)), (q) => q); add('Empty the trap into storage', () => JOBS.haul(o, box), !box && 'No storage takes fish'); }
    if (isFire(o) && !o.bp) add('Bring firewood (8 wood)', () => JOBS.refuel(o), !canAfford(w, { wood: 8 }) && 'Not enough wood');
    if (T.water) add(`Drink from here (${Math.round(o.water || 0)} L)`, () => JOBS.drink(o), (o.water || 0) < 0.5 && 'Empty');
    if (o.inv && foodDays(o.inv) > 0.05) add('Eat from here', () => JOBS.eat(o));
    if (o.type === 'pile') { const box = nearest(o, storage(w).filter((b) => takesAny(b, o.inv)), (q) => q); add('Haul to storage', () => JOBS.haul(o, box), !box && 'No storage takes this'); }
  }
  if (entity && entity.kind === 'cell') {
    const c = entity.ref, [tx, ty] = unkey(entity.id);
    if (c.bp || c.pending) { const kind = c.pending || c.kind; add(`Build the ${kind} (${costText(CELL_COST[kind])})`, () => JOBS.construct(`cell:${entity.id}`, CELL_COST[kind], BUILD_MIN[kind], kind), !canAfford(w, CELL_COST[kind]) && `Need ${costText(CELL_COST[kind])}`); } else if (CELL_REPAIR[c.kind]) add(`Repair the ${c.kind === 'wall' ? 'wall section' : c.kind} (${costText(CELL_REPAIR[c.kind])}) · ${Math.round(c.cond ?? 100)}%`, () => JOBS.repair(`cell:${entity.id}`, CELL_REPAIR[c.kind], c.kind === 'wall' ? 'wall section' : c.kind), (c.cond ?? 100) >= 100 && 'Already in good repair');
    if(c.kind==='door' && !c.bp && !c.locked) add(`Fit a proper lock (${costText(LOCK_COST)})`,()=>JOBS.lockDoor(`cell:${entity.id}`),!canAfford(w,LOCK_COST) && `Need ${costText(LOCK_COST)}`);
    void tx; void ty;
  }
  if (entity && entity.kind === 'stream') add('Fish here (1 h)', () => JOBS.fish(() => { const [cx, cy] = tileOf(at.x, at.y); const g = []; for (let dy = -4; dy <= 4; dy++) for (let dx = -6; dx <= 6; dx++) g.push([cx + dx, cy + dy]); return g; }), !bestTool(p.inv, 'fish') && 'Needs a fishing rod in the backpack');
  if (entity && entity.kind === 'plot') {
    const [tx, ty] = unkey(entity.id), pl = entity.ref;
    if (pl.state === 'bp') add('Till the field', () => JOBS.tillBeds(plotsOf(w).filter((x) => x.p.field === pl.field && x.p.state === 'bp').sort((a, b) => Math.hypot(a.tx - tx, a.ty - ty) - Math.hypot(b.tx - tx, b.ty - ty))), !bestTool(p.inv, 'dig') && 'Needs a shovel in the backpack');
    if (pl.state === 'tilled' && pl.crop) add(`Sow ${CROPS[pl.crop].name.toLowerCase()}`, () => JOBS.sow(tx, ty, pl.crop), !canAfford(w, { [CROPS[pl.crop].seed]: 1 }) && 'No seeds stored');
    if (pl.state === 'sown' && pl.growth < 1) add('Water the garden', () => JOBS.waterPlots(w, plotsOf(w).filter((x) => x.p.state === 'sown' && x.p.water < Math.min(0.8, CROPS[x.p.crop].water[1] - 0.05)).slice(0, 6)));
    if (pl.state !== 'bp' && (pl.weeds || 0) > 0.1) add('Weed the garden', () => JOBS.weed(plotsOf(w).filter((x) => x.p.state !== 'bp' && (x.p.weeds || 0) > 0.1).sort((a, b) => Math.hypot(a.tx - tx, a.ty - ty) - Math.hypot(b.tx - tx, b.ty - ty)).slice(0, 6)));
    if (pl.state === 'sown' && pl.growth >= 1) add('Harvest', () => JOBS.harvest(tx, ty));
  }
  if (entity && entity.kind === 'floor' && entity.ref.bp) add(`Build the floor (${costText(CELL_COST.floor)})`, () => JOBS.construct(`floor:${entity.id}`, CELL_COST.floor, BUILD_MIN.floor, 'floor'));
  const [tx, ty] = tileOf(at.x, at.y);
  if (passable(w, tx, ty)) add('Go here', () => JOBS.goto(tx, ty));
  return out;
}

setInvestigate((w, p, at) => {
  p.queue = [];
  start(w, p, JOBS.investigate(at));
});

// The night: power over time (battery, dusk-to-dawn lamps), word on the road, the night record and
// the morning report. Who comes up the path and what they do is strangers.js; what the road can see
// and hear is exposure.js. Headless. Called from sim.tick every step.
import { TYPES } from './types.js';
import { power, logEvent, inventory } from './world.js';
import { hourOf, dayOf, fmtClock } from './clock.js';
import { planNight, spawn, strangerTick, evidenceTick, respondWake, wakePending, labelOf } from './strangers.js';
import { exposureTick, exposure } from './exposure.js';
import { fieldsOf } from './food.js';

export const REP_WORDS = ['nobody knows you are here', 'word is getting around', 'a soft target', 'easy pickings'];
export const repWord = (rep) => REP_WORDS[Math.min(3, Math.round(rep))];

// ---------- power over time ----------
// the night a moment belongs to: after midnight it is still the evening before's night
export const nightOf = (min) => dayOf(min - 12 * 60);
export const isDark = (h) => h >= 19.5 || h < 6.25; // lamps come on at dusk, off after dawn
export const lampMode = (l) => (l && l.mode) || 'auto';
export function powerTick(w, dt) {
  const d = w.derived.wire;
  const h = hourOf(w.clock.min);
  const dark = isDark(h);
  const wired = !!(d && d.hasFuse);
  // each lamp is 'auto' (dusk to dawn), 'on' or 'off'; a light switch sets every lamp in its room
  const out = w.night.lampsOut === nightOf(w.clock.min); // put out for tonight from the bedtime card
  const lit = wired && !out ? d.lamps.filter((id) => { const l = w.objects.find((o) => o.id === id); const mode = lampMode(l); return mode === 'on' || (mode === 'auto' && dark); }) : [];
  const lamps = lit.length;
  const radios = wired ? d.radios.length : 0; // the radio is always on: it listens for the broadcasts
  const load = lamps * TYPES.lamp.power + radios * TYPES.radio.power;
  const supply = wired && !w.lineCut ? power(w, false).genW : 0;
  const bats = wired ? d.batteries.map((id) => w.objects.find((o) => o.id === id)).filter(Boolean) : [];
  const cap = bats.length * TYPES.battery.capacityWh;
  let wh = ((supply - load) * dt) / 60;
  for (const b of bats) {
    b.charge = b.charge || 0;
    if (wh > 0) { const n = Math.min(wh, TYPES.battery.capacityWh - b.charge); b.charge += n; wh -= n; } else if (wh < 0) { const n = Math.min(-wh, b.charge); b.charge -= n; wh += n; }
  }
  const stored = bats.reduce((a, b) => a + b.charge, 0);
  // what the lamps get: full if supply or battery covers it, otherwise what the line gives
  const ratio = load === 0 ? 1 : wh < -0.0001 ? Math.max(0, supply / load) : 1;
  const prev = w.power;
  if (dark && lamps && prev.ratio >= 0.5 && ratio < 0.5) logEvent(w, bats.length ? 'The battery ran flat and the lights went out' : 'The lights went out', 'power');
  if (dark && lamps && prev.ratio < 0.5 && ratio >= 0.5 && prev.load > 0) logEvent(w, 'The lights came back on', 'power');
  const radio = radios > 0 && ratio >= 0.5 && (supply > 0 || stored > 0);
  w.power = { supply, load, ratio, stored, cap, dark, lamps, lit, radio, wiredLamps: wired ? d.lamps.length : 0, charging: wh === 0 && supply > load && stored < cap };
}

// ---------- the morning report ----------
function snapshot(w) {
  const inv = inventory(w);
  return {
    food: inv.food.days, water: inv.other[0].qty, battery: w.power.stored, cap: w.power.cap,
    materials: Object.fromEntries(inv.materials.map((m) => [m.id, m.qty])),
  };
}
export function beginNight(w, p) {
  const n = w.night;
  if (n.record) return;
  w.lowest = Infinity;
  n.record = { day: dayOf(w.clock.min), start: w.clock.min, logFrom: w.log.length, before: snapshot(w), rest0: p.needs.rest, interrupted: false, rang: false, stolen: [], visitors: [], lightsOut: false };
}
export function endNight(w, p) {
  const n = w.night, r = n.record;
  if (!r) return;
  const after = snapshot(w);
  const events = w.log.slice(r.logFrom).filter((e) => !['need', 'work', 'fire'].includes(e.kind) || /woke|went out/.test(e.text));
  n.report = {
    day: dayOf(w.clock.min), from: r.start, to: w.clock.min, who: p.name,
    rest: { from: r.rest0, to: p.needs.rest }, interrupted: r.interrupted, rang: r.rang,
    events: events.map((e) => ({ time: fmtClock(e.min), text: e.text, kind: e.kind })),
    stolen: r.stolen, before: r.before, after,
    lightsOut: events.some((e) => e.kind === 'power' && /went out/.test(e.text)),
    rep: n.rep, word: repWord(n.rep), seen: false,
    coldest: Number.isFinite(w.lowest) ? w.lowest : 0, slept_cold: !!r.cold,
    visitors: r.visitors, woke: n.wake && n.wake.min >= r.start ? { cause: n.wake.cause, choice: n.wake.choice } : null,
    met: n.encounter && n.encounter.min >= r.start ? { who: labelOf(w, n.encounter.sid), choice: n.encounter.choice } : null,
    tracks: w.objects.filter((o) => o.type === 'tracks' && o.made >= r.start).map((o) => o.clue),
    garden: fieldsOf(w).filter((f) => f.sown).map((f) => ({ crop: f.crop, beds: f.sown, health: f.health, cause: f.cause, ready: f.ready, days: f.daysLeft })),
  };
  n.record = null;
  n.lampsOut = null;
}

export function nightTick(w, dt) {
  const n = w.night;
  const day = dayOf(w.clock.min), h = hourOf(w.clock.min);
  exposureTick(w, dt);
  if (h >= PLAN_AT && n.planned !== day) planNight(w, n, day);
  if (n.tonight && w.clock.min >= n.tonight.at) spawn(w, n);
  for (const t of w.objects.filter((o) => o.type === 'stranger')) strangerTick(w, t, dt, n);
  if (wakePending(w) && w.clock.min - n.wake.min > 30) respondWake(w, 'still'); // nobody answered: he lies still
  evidenceTick(w);
}
export const PLAN_AT = 22.5; // after the bedtime choices, before anyone comes
export { exposure };

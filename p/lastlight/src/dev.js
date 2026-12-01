// Dev actions: everything the dev panel (ui/devbar.js) does to the world, headless and tested
// (tests/dev.test.mjs). The panel is a thin layer over these; nothing here touches the DOM.
import { storeItems, logEvent, tileOf } from './world.js';
import { ITEMS, MATERIALS } from './items.js';
import { dayOf, hourOf } from './clock.js';
import { resyncRadio, SCRIPT, FIRST } from './radio.js';
import { tick } from './sim.js';
import { foodDays } from './inventory.js';
import { say } from './dialogue.js';
import { ROSTER, DRIFTER, TEMPER, byId, memOf, ROADWAY, encounterOpen } from './strangers.js';
import { TRADERS, traderState, traderHere, tradersTick, meet } from './traders.js';
import { GOALS } from './notebook.js';
import { frostIn, winterIn } from './climate.js';
import { TILE } from './terrain.js';

const pawn = (w) => w.objects.find((o) => o.type === 'pawn');
const cabin = { x: 1760, y: 1000 }; // the yard in front of the cabin, where dev goods land

// ---------- time ----------
// Move the clock (never backwards past day 1); skipped broadcasts are not replayed.
export function setClock(w, min) {
  w.clock.min = Math.max(0, min);
  resyncRadio(w);
  return w.clock.min;
}
export const jump = (w, mins) => setClock(w, w.clock.min + mins);
// the next time the clock shows this hour (today if still ahead, else tomorrow)
export function nextHour(w, h) {
  const day0 = Math.floor(w.clock.min / 1440) * 1440;
  const t = day0 + h * 60;
  return setClock(w, t > w.clock.min + 0.5 ? t : t + 1440);
}
export const toDay = (w, day, h = 7) => setClock(w, (Math.max(1, day) - 1) * 1440 + h * 60);
// the evening before the first frost night, and the morning winter starts
export function frostEve(w) { const n = frostIn(w, 40); return n == null ? null : toDay(w, dayOf(w.clock.min) + n, 18); }
export function winterDawn(w) { return toDay(w, dayOf(w.clock.min) + winterIn(w), 7); }

export const WEATHER_KINDS = ['clear', 'cloudy', 'rain', 'downpour'];
export function setWeather(w, kind) {
  const wx = (w.weather ||= {});
  Object.assign(wx, { kind, rain: { rain: 0.45, downpour: 1 }[kind] || 0, cloud: kind === 'clear' ? 0.15 : kind === 'cloudy' ? 0.7 : 0.9, until: w.clock.min + 240 });
}

// ---------- things ----------
export function give(w, id, qty) {
  if (!ITEMS[id] || !(qty > 0)) return false;
  const p = pawn(w);
  storeItems(w, id, qty, p || cabin);
  return true;
}
export function giveMaterials(w, qty = 50) { for (const id of [...MATERIALS, 'cells']) give(w, id, qty); }

// ---------- the notebook ----------
export function goalRows(w) {
  const done = (w.notes && w.notes.done) || {};
  return GOALS.map((g) => ({ id: g.id, title: g.title, done: done[g.id] != null, waits: (g.after || []).filter((a) => done[a] == null) }));
}

// ---------- strangers ----------
// who: a roster id, a temperament or 'any'; tonight as usual, or now (they start up the path at once)
export function sendStranger(w, who, now = false) {
  const n = w.night;
  if (now) {
    const r = byId(who) || [...ROSTER, DRIFTER].find((q) => (q.temper || 'opportunist') === who) || ROSTER[0];
    n.tonight = { id: r.id, temper: TEMPER[who] ? who : r.temper || 'opportunist', at: w.clock.min };
    n.planned = dayOf(w.clock.min); // this is tonight's visit: the 22:30 plan must not replace it
    return r.id;
  }
  w.settings.sendTonight = who;
  if (n.planned === dayOf(w.clock.min)) n.planned = 0; // plan again tonight
  return who;
}
export function cancelTonight(w) { w.night.tonight = null; w.settings.sendTonight = null; }
export const onMap = (w) => w.objects.filter((o) => o.type === 'stranger' || o.type === 'trader');
// a stranger on the map runs off now
export function sendAway(w, oid) {
  const t = w.objects.find((o) => o.id === oid && o.type === 'stranger');
  if (!t) return false;
  Object.assign(t, { state: 'flee', path: null, outcome: t.outcome || 'scared off' });
  return true;
}
// Elias wakes and stands right beside them: a desperate stranger pleads (the encounter), anyone else drops
// what they hold and runs, by the ordinary rules
export function catchStranger(w, oid) {
  const t = w.objects.find((o) => o.id === oid && o.type === 'stranger'), p = pawn(w);
  if (!t || !p) return false;
  Object.assign(p, { asleep: false, job: null, path: null, queue: [], x: t.x + TILE, y: t.y });
  return true;
}
export function setWord(w, rep) { w.night.rep = Math.max(0, Math.min(3, rep)); }
export function forget(w, id) { if (w.strangers) delete w.strangers[id]; }
export function forgetAll(w) { w.strangers = {}; w.night.rep = 0; }
export function markSeen(w, id) { memOf(w, id).seen = true; }

// ---------- traders ----------
// She is waiting by the cabin right now, with a full cart.
export function traderArrive(w, tid) {
  const st = traderState(w, tid);
  if (!traderHere(w, tid)) { st.next = dayOf(w.clock.min); st.arriveAt = w.clock.min; tradersTick(w, 0.5); }
  const t = traderHere(w, tid);
  if (!t) return null;
  Object.assign(t, { x: ROADWAY.at(-1).x, y: ROADWAY.at(-1).y, via: ROADWAY.length, state: 'wait', since: w.clock.min, path: null });
  return t;
}
// Tor names her on the next 19:00 broadcast and she comes tomorrow
export function traderAnnounce(w, tid) { const st = traderState(w, tid); st.next = dayOf(w.clock.min) + (hourOf(w.clock.min) < 19 ? 1 : 2); st.arriveAt = null; return st.next; }
export function slate(w, tid, by) { const st = traderState(w, tid); st.slate = Math.max(0, Math.round((st.slate + by) * 10) / 10); return st.slate; }
export function restock(w, tid) { traderState(w, tid).sold = {}; const t = traderHere(w, tid); if (t) for (const [id, q] of TRADERS[tid].stock) t.stock[id] = Math.max(t.stock[id] || 0, q); }

// ---------- scenes: play a moment to see how it looks ----------
// Presentation scenes say their lines straight into the dialogue box; the people scenes stage the real thing.
const elias = (text) => ({ who: 'elias', text, thought: true });
const WHO = { 'Emergency service': 'es', 'Tor, on the hunters\' channel': 'tor', 'An automatic signal': 'kv7' };
export const BEATS = SCRIPT.map((s) => ({ id: s.id, label: `Day ${s.day} ${s.slot ? 'evening' : 'morning'}: ${s.text.slice(0, 48)}…`, s }));

export function playBeat(w, id) {
  const b = BEATS.find((q) => q.id === id);
  if (!b) return false;
  const s = b.s;
  say(w, { kind: 'radio', title: `${s.slot ? 'Evening' : 'Morning'} broadcast · day ${s.day} (dev)`, lines: [{ who: WHO[s.from] || 'es', text: s.text }, ...(s.note ? [elias(s.note)] : [])] });
  return true;
}
export function playFirstCrackle(w) {
  say(w, { kind: 'radio', first: true, title: 'The radio crackles (dev)', lines: [{ who: 'es', text: FIRST.text }, elias('A voice. Not alone, then. Not quite.')] });
}
export function playGoal(w, id) {
  const g = GOALS.find((q) => q.id === id);
  if (!g) return false;
  say(w, { kind: 'thought', title: `Done · ${g.title} (dev)`, pause: false, lines: [elias(g.said)] });
  return true;
}
// Sigrid comes for food and Elias catches her with it: the real encounter, with its choices. The sim runs
// headless until she holds food (or he meets her on the way), at most six game hours.
export function stageEncounter(w, sid = 'sigrid') {
  if (!pawn(w)) return false;
  w.night.encounter = null;
  sendStranger(w, sid, true);
  const her = () => w.objects.find((o) => o.type === 'stranger' && o.sid === sid);
  for (let t = 0; t < 6 * 60 && !encounterOpen(w); t += 0.5) {
    tick(w, 0.5);
    if (her() && foodDays(her().inv) > 0) { catchStranger(w, her().id); tick(w, 0.5); break; }
  }
  return encounterOpen(w);
}
export function stageWake(w, cause = 'bell') {
  const p = pawn(w);
  if (!p) return false;
  p.asleep = true;
  const [tx, ty] = tileOf(p.x, p.y);
  const text = { bell: 'The bell by the path is ringing.', dog: 'A dog is barking, close.', inside: 'A sound inside the house.' }[cause];
  w.night.wake = { min: w.clock.min, cause, x: (tx + 6) * TILE, y: ty * TILE, oid: null, sid: null, choice: null, text, where: cause === 'inside' ? 'in the house' : 'out by the path' };
  logEvent(w, `${p.name} woke: ${text.toLowerCase()} (dev)`, 'alarm');
  return true;
}
export function stageTrader(w, tid = 'ragnhild', trade = false) {
  const t = traderArrive(w, tid);
  if (!t) return false;
  traderState(w, tid).met = false;
  if (trade) { traderState(w, tid).met = true; w.tradeOpen = tid; } else meet(w, tid);
  return true;
}
export function stageCollapse(w) { const p = pawn(w); if (!p) return false; p.health = 0; return true; }
// the evening card (21:00–23:30 with Elias up) and the last morning report again
export function stageBedtime(w) {
  const p = pawn(w);
  if (!p) return false;
  Object.assign(p, { asleep: false, job: null, path: null, queue: [] });
  const day0 = Math.floor(w.clock.min / 1440) * 1440;
  setClock(w, day0 + 21.25 * 60);
  return true;
}
export function replayReport(w) {
  const r = w.night.report;
  if (!r) return false;
  w.night.report = { ...r, seen: false }; // a fresh copy, so the page shows it again
  return true;
}

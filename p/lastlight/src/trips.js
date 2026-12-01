// One authored overnight trip. Home keeps running; the traveller is saved here while away.
import { holders, logEvent, dropItems } from './world.js';
import { FOOD } from './items.js';
import { TYPES } from './types.js';
import { count, remove } from './inventory.js';
import { hourOf } from './clock.js';
import { doorSecure } from './security.js';
import { beginNight, endNight } from './night.js';

export const away = (w) => !!w.trip && w.trip.phase !== 'complete';
// s12 is the bus broadcast in saves made before places were recorded separately.
export const busKnown = (w) => !!(w.places?.bus || w.radio?.aired?.s12);
export const TRIP_FOOD = 1.5, TRIP_WATER = 4;
export const WALK_MIN = 6 * 60;
export const tripPaused = w => ['choice', 'reveal'].includes(w.trip?.phase);
export const CHOICES = {
  papers: { title: 'Follow the names', chance: 85, reward: { cloth: 3, scrap: 2 }, fallback: { cloth: 1 }, delay: 30 },
  tools: { title: 'Force the luggage hold', chance: 55, reward: { scrap: 8, wire: 4 }, fallback: { scrap: 2 }, delay: 60 },
};

export function journeyProgress(w) {
  const t = w.trip;
  if (!t) return 0;
  if (t.phase === 'outbound') return Math.max(0, Math.min(1, (w.clock.min - t.departed) / (t.eventAt - t.departed)));
  if (t.phase === 'returning') return 1 - Math.max(0, Math.min(1, (w.clock.min - (t.homewardAt ?? t.eventAt)) / (t.returnAt - (t.homewardAt ?? t.eventAt))));
  return t.phase === 'complete' ? 0 : 1;
}

export function revealTrip(w, all = false) {
  if (w.trip?.phase !== 'reveal') return false;
  w.trip.revealed = all ? 3 : Math.min(3, (w.trip.revealed || 0) + 1);
  return true;
}

export function continueTrip(w) {
  const t = w.trip;
  if (t?.phase !== 'reveal' || t.revealed < 3) return false;
  t.phase = 'camp';
  return true;
}

export function provisions(w) {
  let need = TRIP_FOOD;
  const cost = {};
  for (const [id, f] of Object.entries(FOOD)) {
    const have = holders(w).reduce((n, o) => n + count(o.inv, id), 0);
    const qty = Math.min(have, Math.ceil((need - 1e-8) / f.day));
    if (qty > 0) { cost[id] = qty; need -= qty * f.day; }
    if (need <= 1e-8) return cost;
  }
  return null;
}

export function tripReadiness(w) {
  const security = doorSecure(w), food = provisions(w);
  const p = w.objects.find((o) => o.type === 'pawn');
  const water = w.objects.find((o) => TYPES[o.type].water && !o.bp && o.water >= TRIP_WATER);
  let reason = null;
  if (w.trip?.phase === 'complete') reason = 'This trip is complete.';
  else if (away(w)) reason = 'Elias is already on the road.';
  else if (!busKnown(w)) reason = 'Listen for Tor’s report about the bus on the radio.';
  else if (!p) reason = 'Elias is not here.';
  else if (p.asleep) reason = 'Let Elias wake before preparing a trip.';
  else if (w.objects.some((o) => o.type === 'stranger')) reason = 'Wait until the visitor has left.';
  else if (!security.ready) reason = 'Put supplies indoors and fit locks to every way into your stores. Patch any gaps.';
  else if (!food) reason = 'Set aside 1½ days of food for the road.';
  else if (!water && !(p.tripWater >= TRIP_WATER)) reason = 'Keep 4 L of water in a barrel for the trip.';
  else if (hourOf(w.clock.min) < 6 || hourOf(w.clock.min) >= 12) reason = 'Prepare in the morning, between 06:00 and noon.';
  return { reason, security, food, water, p };
}

export function depart(w, p) {
  const ready = tripReadiness(w);
  if (ready.reason || !(p.tripWater >= TRIP_WATER) || !p.tripFood ||
      !Object.entries(p.tripFood).every(([id, n]) => count(p.inv, id) >= n)) return false;
  for (const [id, n] of Object.entries(p.tripFood)) remove(p.inv, id, n);
  delete p.tripFood;
  delete p.tripWater;
  // Jobs contain functions; do not put them into saved trip state.
  Object.assign(p, { job: null, queue: [], path: null, progress: null, carry: null, asleep: false, activity: 'On the Storvatn road' });
  if (w.night.record) endNight(w, p);
  if (w.night.report) w.night.report.seen = true;
  beginNight(w, p);
  const day = Math.floor(w.clock.min / 1440) * 1440;
  w.trip = { phase: 'outbound', pawn: p, departed: w.clock.min, eventAt: w.clock.min + WALK_MIN, homewardAt: day + 1440 + 6 * 60, returnAt: day + 1440 + 12 * 60, roll: Math.floor(w.rand() * 100) + 1, revealed: 0 };
  w.objects = w.objects.filter((o) => o !== p);
  w.touch();
  logEvent(w, 'Elias left for the abandoned bus. The cabin will stand on its own tonight.', 'trip');
  return true;
}

export function chooseTrip(w, choice) {
  const t = w.trip, option = CHOICES[choice];
  if (t?.phase !== 'choice' || !option) return false;
  // Store one roll before showing the encounter; reloading the decision cannot reroll it.
  t.roll ??= Math.floor(w.rand() * 100) + 1;
  t.choice = choice;
  t.success = t.roll <= option.chance;
  t.reward = { ...(t.success ? option.reward : option.fallback) };
  t.delay = t.success ? 0 : option.delay;
  t.homewardAt ??= Math.floor(t.departed / 1440) * 1440 + 1440 + 6 * 60;
  t.homewardAt += t.delay;
  t.returnAt = t.homewardAt + WALK_MIN;
  t.wear = 0;
  if (!t.success && choice === 'tools') {
    const hammer = t.pawn.inv.items.find(s => s.id === 'hammer');
    if (hammer) { const before = hammer.cond ?? 80; hammer.cond = Math.max(1, before - 8); t.wear = before - hammer.cond; }
  }
  t.outcome = choice === 'papers'
    ? (t.success ? 'A page survives the rain.' : 'The ink runs beneath your fingers.')
    : (t.success ? 'The catch gives way.' : 'The hinges hold. The daylight does not.');
  t.story = choice === 'papers' && t.success
    ? 'A surviving passenger page lists Ingrid and Maja’s collection point. Their names are missing from this sheet, but the transfer stamp reads “Isfossen”. You fold it carefully into your coat.'
    : 'Most of the papers are unreadable. A route slip beneath the driver’s seat still says “Transfers onward to Isfossen”. A direction, even without the names.';
  t.phase = 'reveal';
  t.revealed = 0;
  logEvent(w, `At the bus: ${option.title.toLowerCase()}. ${t.outcome}${t.delay ? ` The search costs ${t.delay} minutes; homecoming will be later.` : ''}`, 'trip');
  return true;
}

export function tripTick(w) {
  const t = w.trip;
  if (!t || t.phase === 'complete') return;
  if (t.phase === 'outbound' && w.clock.min >= t.eventAt) { t.phase = 'choice'; return; }
  if (t.phase === 'camp' && w.clock.min >= t.homewardAt) { t.phase = 'returning'; logEvent(w, 'Elias left his overnight shelter and started home.', 'trip'); }
  if (t.phase !== 'returning' || w.clock.min < t.returnAt) return;
  const p = t.pawn;
  // This first trip abstracts travel meals and a rough night's rest using the packed provisions.
  p.needs = { rest: 0.55, food: 0.65, thirst: 0.65 };
  p.activity = 'Back from the bus';
  w.objects.push(p);
  for (const [id, n] of Object.entries(t.reward)) dropItems(w, id, n, p.x, p.y);
  logEvent(w, 'Elias came home. From the ridge last night he saw a steady light far to the north.', 'trip');
  endNight(w, p);
  t.report = w.night.report;
  t.report.seen = true;
  t.phase = 'complete';
  t.seen = false;
  delete t.pawn;
  w.touch();
}

import { reachable, accessible, lootGoals } from './security.js';
import { TYPES } from './types.js';
// Strangers: the people who come up the east path at night. Each one is someone, not an event: a
// roster entry with a temperament, a look, the clue they leave, and a memory of every visit.
//   timid        comes when the place looks empty; one small thing from the edge; gone at the first sound
//   opportunist  loose things and outdoor crates; inside only if the house is dark
//   desperate    food, inside even if it is lit; the bell is not enough; pleads when caught
//   watcher      takes nothing: comes to look, and word gets around
// A night: planNight (who, and when) → spawn → strangerTick (walk, rummage, flee) → leave (memory,
// tracks). Being woken is a choice (respondWake); meeting a desperate stranger is another
// (respondEncounter). Headless; night.js runs it.
import { ITEMS, FOOD } from './items.js';
import { TILE, PATHS, WORLD } from './terrain.js';
import { key, tileOf, rectOf, addObject, removeObject, logEvent, dropItems, holders, stored, roomAt } from './world.js';
import { transfer, isEmpty, foodDays, add as invAdd, remove as invRemove, count as invCount } from './inventory.js';
import { dayOf, fmtClock } from './clock.js';
import { findPath } from './path.js';
import { exposure } from './exposure.js';
import { say, onChoice, dropQuestion } from './dialogue.js';

// ---------- who ----------
export const ROSTER = [
  { id: 'boy', name: 'the barefoot boy', clue: 'small bare footprints', temper: 'timid', from: 3, coat: '#6e6250', prints: 'bare', note: 'A boy, Maja\'s age or younger. No shoes. He ran like a hare.' },
  { id: 'greycoat', name: 'Grey Coat', clue: 'boot prints with a split heel', temper: 'opportunist', from: 4, coat: '#5d6066', prints: 'boots', note: 'A man in a long grey coat. He knew exactly where to look.' },
  {
    id: 'sigrid', name: 'Sigrid', clue: 'a woman\'s boots, and small bare feet beside them', temper: 'desperate', from: 6, coat: '#7a4a3c', prints: 'pair',
    her: 'her', she: 'She', plea: 'Please. My boy has not eaten in two days. I would not be here otherwise.', note: 'Sigrid. Thin as a rake. The barefoot boy is hers.',
    replies: { let: 'Thank you. I will pay it back, somehow.', give: 'He will eat tonight. Thank you.', send: 'I understand. I would have done the same.' },
  },
  { id: 'dogman', name: 'the man with the dog', clue: 'boot prints and a dog\'s paws', temper: 'opportunist', from: 8, coat: '#4f5a3e', prints: 'paws', dog: true, note: 'A big man and a bigger dog. The dog found the food before he did.' },
  { id: 'watchers', name: 'the two on bicycles', clue: 'two tyre tracks that stop at the treeline', temper: 'watcher', from: 10, coat: '#3e4450', prints: 'tyres', note: 'Two of them, on bicycles. They did not take anything. They looked.' },
];
// a nameless drifter keeps the road from ever running dry
export const DRIFTER = { id: 'drifter', name: 'a drifter', clue: 'worn boot prints', from: 5, coat: '#5a5248', prints: 'boots', note: 'Someone passing through.' };
export const byId = (id) => ROSTER.find((r) => r.id === id) || (id === 'drifter' ? DRIFTER : null);

export const TEMPER = {
  timid: { bellFlee: 1, shoutFlee: 1, inside: 'never', takes: 1, label: 'Timid' },
  opportunist: { bellFlee: 0.6, shoutFlee: 0.8, inside: 'dark', takes: 2, label: 'Opportunist' },
  desperate: { bellFlee: 0, shoutFlee: 0, inside: 'always', takes: 3, wants: 'food', label: 'Desperate' },
  watcher: { bellFlee: 1, shoutFlee: 1, inside: 'never', takes: 0, label: 'Watcher' },
};
export const OUTCOME_TEXT = { 'got away': 'got away with it', 'left empty-handed': 'left with nothing', 'scared off': 'ran off', caught: 'dropped everything and ran', helped: 'went back down the path', 'sent off': 'was sent away' };
const OUTCOME_PULL = { 'got away': 1.6, 'left empty-handed': 0.9, 'scared off': 0.6, caught: 0.3, helped: 1.5, 'sent off': 0.5 };

export const EXIT = [...PATHS.east].reverse().find((p) => p.x < WORLD.w - 40); // where strangers come from and go back to
// The way in: the east path from the road end towards the cabin, a waypoint every few tiles. Strangers
// keep to it while it brings them nearer what they are after, so a bell across the path catches them.
export const ROADWAY = (() => { const all = [...PATHS.east].reverse().filter((p) => p.x <= EXIT.x); return all.filter((p, i) => i % 5 === 0 || i === all.length - 1); })();
function roadLeave(target) { // how many waypoints to walk before cutting across to the target
  let best = 0, bd = Infinity;
  ROADWAY.forEach((p, i) => { const d = Math.hypot(p.x - target.x, p.y - target.y); if (d < bd) { bd = d; best = i; } });
  return best;
}
const SEE = 9 * TILE; // an awake survivor this close sees them
const CATCH = 2 * TILE;
const TRACKS_LAST = 30 * 60; // minutes footprints stay readable
const dayStart = (day) => (day - 1) * 1440;

export const memOf = (w, id) => ((w.strangers ||= {})[id] ||= { visits: 0, took: [], seen: false, met: false, helped: 0, turnedAway: 0, lastNight: 0, outcome: null, thinksEmpty: false, knowsOccupied: false });
export const labelOf = (w, id) => { const r = byId(id); return memOf(w, id).seen ? r.name : `someone (${r.clue})`; };

// ---------- planning ----------
export function outsideLoot(w) {
  const d = w.derived;
  return holders(w).filter((o) => o.type !== 'pawn' && !isEmpty(o.inv) && !d.roofTiles.has(key(...tileOf(o.x, o.y))));
}
// How much each stranger wants to come tonight, given what the road sees and how their last visit went.
// all: ignore who has started coming yet (dev sends)
export function candidates(w, day, e = exposure(w), all = false) {
  const out = [];
  const food = stored(w, 'grain') + Object.keys(FOOD).reduce((a, k) => a + stored(w, k), 0) > 0;
  const loot = outsideLoot(w).length > 0;
  for (const r of [...ROSTER, DRIFTER]) {
    if (day < r.from && !all) continue;
    const m = memOf(w, r.id);
    const temper = r.temper || 'opportunist';
    let wt = { timid: 0.3 + 1.2 * (1 - e.light), opportunist: 0.5 + e.noise + e.word + (loot ? 0.6 : 0), desperate: food ? 0.6 + 0.15 * (day - r.from) : 0, watcher: 0.4 + e.noise + e.word }[temper];
    if (r.id === 'drifter') wt *= 0.35;
    if (m.outcome) wt *= OUTCOME_PULL[m.outcome] || 1;
    if (m.lastNight === day - 1) wt *= 0.3; // rarely two nights running
    if (m.thinksEmpty) wt *= 1.3; // bolder: they think nobody lives here
    out.push({ id: r.id, weight: wt });
  }
  return out;
}
export const FIRST_NIGHT = 3; // the first visitor is certain: the barefoot boy
export const nightChance = (w, day, e = exposure(w)) => (day < FIRST_NIGHT || w.settings.peaceful ? 0 : Math.min(0.8, 0.25 + (0.6 * e.total) / 100));
const nobodyYet = (w) => !Object.values(w.strangers || {}).some((m) => m.visits);

// send: null (chance decides), 'any', a temperament, or a stranger id
export function planNight(w, n, day) {
  n.planned = day;
  n.tonight = null;
  let send = w.settings.sendTonight;
  w.settings.sendTonight = null;
  if (!send && day === FIRST_NIGHT && !w.settings.peaceful && nobodyYet(w)) send = 'boy';
  const e = exposure(w);
  n.chance = nightChance(w, day, e);
  if (!send && w.rand() >= n.chance) return;
  let pool = candidates(w, day, e, !!send);
  let temper = null;
  if (send && TEMPER[send]) {
    temper = send;
    pool = pool.filter((c) => { const rt = byId(c.id).temper; return rt ? rt === send : send === 'timid' || send === 'opportunist'; });
    for (const c of pool) c.weight = Math.max(c.weight, 0.1);
  }
  if (send === 'any') for (const c of pool) c.weight = Math.max(c.weight, 0.05);
  if (send && byId(send)) pool = [{ id: send, weight: 1 }];
  pool = pool.filter((c) => c.weight > 0);
  if (!pool.length) return;
  let roll = w.rand() * pool.reduce((a, c) => a + c.weight, 0), pick = pool[0];
  for (const c of pool) { if (roll < c.weight) { pick = c; break; } roll -= c.weight; }
  const r = byId(pick.id);
  n.tonight = { id: r.id, temper: r.temper || temper || (w.rand() < 0.5 ? 'timid' : 'opportunist'), at: dayStart(day) + (23 + w.rand() * 4) * 60 }; // 23:00–03:00, so the visit is over before he wakes
}

// ---------- on the map ----------
export function spawn(w, n) {
  const p = n.tonight, r = byId(p.id);
  const t = addObject(w, 'stranger', EXIT.x, EXIT.y, { name: 'Stranger', sid: r.id, temper: p.temper, coat: r.coat, state: 'approach', path: null, target: null, work: 0, facing: Math.PI, seen: false, rang: false, trail: [], spot: null, outcome: null });
  n.tonight = null;
  logEvent(w, 'Someone came up the east path', 'night');
  return t;
}

const houseLit = (w) => w.power.dark && w.power.lamps > 0 && w.power.ratio >= 0.5;
const sleeper = (w) => w.objects.find((o) => o.type === 'pawn' && o.asleep);
const bedOf = (w) => w.objects.find((o) => o.type === 'bed' && !o.bp);

function pickTarget(w, t) {
  const R = TEMPER[t.temper], roof = w.derived.roofTiles;
  let best = null, bs = Infinity;
  const reach = reachable(w, t);
  for (const o of holders(w)) {
    if (o.type === 'pawn' || isEmpty(o.inv) || !accessible(w, o, reach)) continue;
    if (R.wants === 'food' && foodDays(o.inv) <= 0.05) continue;
    const indoors = roof.has(key(...tileOf(o.x, o.y)));
    if (indoors && !(R.inside === 'always' || (R.inside === 'dark' && !houseLit(w)))) continue;
    // the timid keep to the edge: whatever is nearest the path out; the desperate go for the stores
    const rank = t.temper === 'timid' ? 0 : t.temper === 'desperate' ? (indoors ? 0 : 1) : indoors ? 2 : o.type === 'pile' ? 0 : 1;
    const from = t.temper === 'timid' ? EXIT : t;
    const s = rank * 4000 + Math.hypot(o.x - from.x, o.y - from.y);
    if (s < bs) { bs = s; best = o; }
  }
  return best;
}

const VALUE = { part: 0, tool: 0, food: 1, material: 2, seed: 3, misc: 3 };
const foodHeld = (t) => foodDays(t.inv);
function steal(w, t, o) {
  const R = TEMPER[t.temper];
  let picks = [...o.inv.items].sort((a, b) => VALUE[ITEMS[a.id].cat] - VALUE[ITEMS[b.id].cat]);
  if (R.wants === 'food') picks = picks.filter((s) => ITEMS[s.id].cat === 'food');
  picks = picks.slice(0, R.takes);
  const took = [];
  for (const s of picks) {
    const it = ITEMS[s.id];
    let n = 0;
    if (t.temper === 'timid' && it.stack > 1) { // one small handful, not the whole stack
      n = Math.min(s.qty, Math.max(1, Math.ceil(s.qty * 0.25)));
      n = invRemove(o.inv, s.id, n);
      invAdd(t.inv, s.id, n, { fresh: s.fresh });
    } else n = transfer(o.inv, o.inv.items.indexOf(s), t.inv);
    if (n) took.push(`${it.name.toLowerCase()}${it.stack > 1 ? ` ×${Math.round(n)}` : ''}`);
  }
  o.searched = { min: w.clock.min, sid: t.sid };
  t.spot = { x: o.x, y: o.y };
  if (o.type === 'pile' && isEmpty(o.inv)) removeObject(w, o);
  return took;
}

export function walk(w, t, goals, dt, speed) {
  if (t.pathRev !== w.rev) { t.path = null; t.pathRev = w.rev; }
  if (!t.path) {
    t.path = goals.length ? findPath(w, t.x, t.y, goals, 60000, true) : null;
    if (!t.path) return 'stuck';
  }
  let left = speed * dt;
  while (left > 0 && t.path.length) {
    const nd = t.path[0], d = Math.hypot(nd.x - t.x, nd.y - t.y);
    t.facing = Math.atan2(nd.y - t.y, nd.x - t.x);
    if (d <= left) { t.x = nd.x; t.y = nd.y; t.path.shift(); left -= d; } else { t.x += ((nd.x - t.x) / d) * left; t.y += ((nd.y - t.y) / d) * left; left = 0; }
  }
  return t.path.length ? 'walking' : 'there';
}

function seen(w, t) {
  if (!t.seen) logEvent(w, `${w.objects.find((o) => o.type === 'pawn')?.name || 'Elias'} saw ${byId(t.sid).name}`, 'night');
  t.seen = true;
  memOf(w, t.sid).seen = true;
}
function flee(t, outcome) { t.state = 'flee'; t.path = null; if (!t.outcome) t.outcome = outcome; }

// ---------- waking ----------
let investigate = null; // the sim registers how the survivor goes to look (avoids a circular import)
export const setInvestigate = (fn) => { investigate = fn; };
const WAKE_TEXT = { bell: 'The bell by the path is ringing.', dog: 'A dog is barking, close.', inside: 'A sound inside the house.' };

function wakeUp(w, n, cause, t) {
  if (n.wake && !n.wake.choice) return;
  const p = sleeper(w);
  if (!p) return;
  n.wake = { min: w.clock.min, cause, x: t.x, y: t.y, oid: t.id, sid: t.sid, choice: null, text: WAKE_TEXT[cause], where: whereIs(w, t) };
  if (n.record) n.record.interrupted = true;
  logEvent(w, `${p.name} woke: ${WAKE_TEXT[cause].toLowerCase()}`, 'alarm');
  w.alert = { min: w.clock.min, text: WAKE_TEXT[cause], x: t.x, y: t.y };
}
function whereIs(w, t) {
  if (w.derived.roofTiles.has(key(...tileOf(t.x, t.y)))) return 'in the house';
  const near = holders(w).filter((o) => o.type !== 'pawn').sort((a, b) => Math.hypot(a.x - t.x, a.y - t.y) - Math.hypot(b.x - t.x, b.y - t.y))[0];
  return near && Math.hypot(near.x - t.x, near.y - t.y) < 6 * TILE ? `by the ${near.type === 'pile' ? 'things lying out' : near.type}` : 'out by the path';
}
export const wakePending = (w) => !!(w.night.wake && !w.night.wake.choice);

// 'out' (go and look with a lamp), 'shout' (from the window), 'still' (lie still and listen)
export function respondWake(w, choice) {
  const n = w.night, k = n.wake;
  if (!k || k.choice) return;
  k.choice = choice;
  const p = w.objects.find((o) => o.type === 'pawn');
  if (!p) return;
  const here = w.objects.filter((o) => o.type === 'stranger');
  if (choice === 'out') {
    p.asleep = false;
    p.needs.rest = Math.max(0, p.needs.rest - 0.08);
    logEvent(w, `${p.name} went out with a lamp`, 'night');
    if (investigate) investigate(w, p, { x: k.x, y: k.y });
  } else if (choice === 'shout') {
    p.needs.rest = Math.max(0, p.needs.rest - 0.04);
    logEvent(w, `${p.name} shouted from the window`, 'night');
    for (const t of here) {
      memOf(w, t.sid).knowsOccupied = true;
      if (w.rand() < TEMPER[t.temper].shoutFlee * (byId(t.sid).dog ? 0.5 : 1)) { flee(t, 'scared off'); logEvent(w, 'Feet on the gravel, running', 'night'); }
    }
  } else {
    p.needs.rest = Math.max(0, p.needs.rest - 0.02);
    logEvent(w, `${p.name} lay still and listened`, 'night');
  }
}

// ---------- meeting a desperate stranger ----------
function startEncounter(w, n, t, p) {
  t.state = 'plead';
  t.pleaded = true;
  t.path = null;
  seen(w, t);
  memOf(w, t.sid).met = true;
  p.job = null; p.path = null; p.queue = [];
  const holding = t.inv.items.map((s) => ({ id: s.id, qty: s.qty }));
  n.encounter = { oid: t.id, sid: t.sid, min: w.clock.min, holding, choice: null };
  say(w, encounterTalk(w));
  logEvent(w, `${p.name} found ${byId(t.sid).name}${holding.length ? ` holding ${holding.map((s) => ITEMS[s.id].name.toLowerCase()).join(', ')}` : ''}`, 'night');
}
export const encounterOpen = (w) => !!(w.night.encounter && !w.night.encounter.choice);
// The meeting as a conversation (DIALOGUE.md, V2): what Elias sees, the plea, and the three ways to answer.
export function encounterTalk(w) {
  const e = w.night.encounter, r = byId(e.sid);
  const name = r.name[0].toUpperCase() + r.name.slice(1), her = r.her || 'them', she = r.she || 'They';
  const held = new Map(); for (const s of e.holding) held.set(s.id, (held.get(s.id) || 0) + s.qty); // stacks of the same thing count as one
  const holding = [...held].map(([id, q]) => `${ITEMS[id].name.toLowerCase()}${q > 1 ? ` ×${Math.round(q * 10) / 10}` : ''}`).join(', ');
  const foods = givable(w).filter((f) => !e.holding.some((s) => s.id === f.id));
  return {
    kind: 'person', title: `${fmtClock(e.min)} · face to face`,
    lines: [{ who: 'elias', thought: true, text: holding ? `${name}. Holding my ${holding}.` : `${name}. Empty-handed, so far.` }, ...(r.plea ? [{ who: r.id, text: r.plea }] : [])],
    choices: [
      { label: holding ? `Let ${her} go with it` : `Let ${her} go`, sub: `${she} will remember.`, action: 'encounter', args: ['let'] },
      ...foods.map((f) => ({ label: `${holding ? 'Take it back, give' : `Give ${her}`} ${f.name.toLowerCase()}${holding ? ' instead' : ''}`, sub: `About a day of it. ${Math.round(f.have * 10) / 10} in store.`, action: 'encounter', args: ['give', f.id] })),
      { label: holding ? `Take it back and send ${her} off` : `Send ${her} off`, sub: `${she} will remember that too.`, action: 'encounter', args: ['send'] },
    ],
  };
}
onChoice('encounter', (w, choice, foodId) => {
  const sid = w.night.encounter && w.night.encounter.sid;
  respondEncounter(w, choice, foodId);
  const reply = sid && byId(sid).replies && byId(sid).replies[choice];
  return reply ? { kind: 'person', lines: [{ who: sid, text: reply }] } : null;
});
// what Elias could hand over instead: food in storage
export const givable = (w) => Object.keys(FOOD).filter((id) => stored(w, id) > 0).map((id) => ({ id, name: ITEMS[id].name, have: stored(w, id) }));

// 'let' (let them go with it), 'give' (take it back, give foodId instead), 'send' (take it back, send them off)
export function respondEncounter(w, choice, foodId) {
  const n = w.night, e = n.encounter;
  if (!e || e.choice) return;
  e.choice = choice;
  dropQuestion(w, 'encounter'); // answered: the question leaves the dialogue box
  const t = w.objects.find((o) => o.id === e.oid), m = memOf(w, e.sid), who = byId(e.sid).name;
  if (!t) return;
  const handBack = () => { for (const s of [...t.inv.items]) dropItems(w, s.id, s.qty, t.x, t.y, s.fresh != null ? { fresh: s.fresh } : {}); t.inv.items = []; };
  if (choice === 'let') {
    m.helped++; t.state = 'leave'; t.outcome = 'helped'; t.path = null;
    logEvent(w, `Elias let ${who} go with what ${byId(e.sid).she ? byId(e.sid).she.toLowerCase() : 'they'} held`, 'night');
  } else if (choice === 'give') {
    handBack();
    const id = foodId || (givable(w)[0] || {}).id;
    let got = 0;
    if (id) {
      let want = 1 / (FOOD[id].day || 0.5); // about a day of it
      for (const o of holders(w)) { if (want <= 0 || o.type === 'pawn') continue; const n2 = invRemove(o.inv, id, Math.min(want, invCount(o.inv, id))); want -= n2; got += n2; }
      if (got) invAdd(t.inv, id, got);
    }
    m.helped++; t.state = 'leave'; t.outcome = 'helped'; t.path = null;
    logEvent(w, `Elias took his things back and gave ${who} ${id ? `${ITEMS[id].name.toLowerCase()} ×${Math.round(got * 10) / 10}` : 'nothing'}`, 'night');
  } else {
    handBack();
    m.turnedAway++; flee(t, 'sent off');
    logEvent(w, `Elias took his things back and sent ${who} away`, 'night');
  }
}

// ---------- each tick ----------
const LOOKOUT = [...PATHS.east].find((p) => p.x > 2050) || EXIT; // where watchers stop at the treeline
function ringBells(w, t, n) {
  if (t.rang) return;
  for (const b of w.objects) {
    if (!TYPES[b.type].alarm || b.bp) continue;
    const R = rectOf(b);
    if (t.x < R.x - 6 || t.x > R.x + R.w + 6 || t.y < R.y - 6 || t.y > R.y + R.h + 6) continue;
    t.rang = true;
    b.rang = `Day ${dayOf(w.clock.min)}, ${fmtClock(w.clock.min)}`;
    logEvent(w, `The bell rang at ${fmtClock(w.clock.min)}`, 'alarm');
    if (n.record) n.record.rang = true;
    if (sleeper(w)) wakeUp(w, n, 'bell', t);
    else if (!w.trip || w.trip.phase === 'complete') (w.notices ||= []).push('The bell is ringing! Someone is out there.');
    if (w.rand() < TEMPER[t.temper].bellFlee) { flee(t, 'scared off'); logEvent(w, 'Whoever it was ran off at the sound', 'night'); }
    return;
  }
}

export function strangerTick(w, t, dt, n) {
  if (!t.trail.length || Math.hypot(t.x - t.trail[t.trail.length - 1][0], t.y - t.trail[t.trail.length - 1][1]) > 22) { if (t.trail.length < 400) t.trail.push([Math.round(t.x), Math.round(t.y)]); }
  if (t.state === 'rummage' && t.pathRev !== w.rev) { t.state = 'approach'; t.target = null; t.path = null; }
  if (t.state === 'plead') return; // waiting for Elias
  const R = TEMPER[t.temper], r = byId(t.sid);
  // an awake survivor nearby
  const awake = w.objects.filter((o) => o.type === 'pawn' && !o.asleep);
  const near = awake.find((p) => Math.hypot(p.x - t.x, p.y - t.y) < SEE);
  if (near && t.state !== 'flee') {
    seen(w, t);
    const d = Math.hypot(near.x - t.x, near.y - t.y);
    if (t.temper === 'desperate' && !t.pleaded) {
      if (d < CATCH * 1.6) return startEncounter(w, n, t, near);
      if (!t.called && investigate) { t.called = true; investigate(w, near, t); } // he goes to her
    } else if (t.temper !== 'desperate') {
      if (d < CATCH && !isEmpty(t.inv)) {
        for (const s of [...t.inv.items]) dropItems(w, s.id, s.qty, t.x, t.y, s.cond != null ? { cond: s.cond } : {});
        t.inv.items = [];
        logEvent(w, `${near.name} caught up with ${r.name}, who dropped everything and ran`, 'night');
        flee(t, 'caught');
      } else { logEvent(w, `${near.name} scared ${r.name} off`, 'night'); flee(t, 'scared off'); }
    }
  }
  ringBells(w, t, n);
  // the dog smells the place out and barks; anyone going through the house might be heard
  const bed = bedOf(w);
  if (r.dog && !t.barked && bed && Math.hypot(bed.x - t.x, bed.y - t.y) < 14 * TILE) { t.barked = true; if (sleeper(w)) wakeUp(w, n, 'dog', t); }
  if (!t.heardInside && bed && w.derived.roofTiles.has(key(...tileOf(t.x, t.y)))) { t.heardInside = true; if (sleeper(w) && w.rand() < 0.5) wakeUp(w, n, 'inside', t); }

  const exitGoal = [tileOf(EXIT.x, EXIT.y)];
  if (t.state === 'approach') {
    if (t.temper === 'watcher') {
      const res = walk(w, t, [tileOf(LOOKOUT.x, LOOKOUT.y)], dt, 1.9 * TILE);
      if (res === 'there' || res === 'stuck') { t.state = 'look'; t.work = 0; t.spot = { x: t.x, y: t.y }; }
      return;
    }
    // the timid lose their nerve at a lit house
    if (t.temper === 'timid' && houseLit(w) && !t.checkedLight && bed && Math.hypot(bed.x - t.x, bed.y - t.y) < 16 * TILE) {
      t.checkedLight = true;
      if (w.rand() < 0.6) { logEvent(w, 'Someone stopped at the edge of the light, then turned back', 'night'); t.state = 'leave'; t.path = null; return; }
    }
    if (!t.target || !w.objects.includes(t.target) || isEmpty(t.target.inv)) { t.target = pickTarget(w, t); t.path = null; }
    if (!t.target) { if ([...w.cells.values()].some(c => c.locked)) logEvent(w, 'Someone found no reachable supplies; the locked doors stayed shut', 'night'); t.state = 'leave'; t.path = null; return; }
    t.road ??= roadLeave(t.target);
    if ((t.via || 0) < t.road) {
      const wp = ROADWAY[t.via || 0], res = walk(w, t, [tileOf(wp.x, wp.y)], dt, 1.9 * TILE);
      if (res === 'there' || res === 'stuck') { t.via = (t.via || 0) + 1; t.path = null; }
      return;
    }
    const res = walk(w, t, lootGoals(w, t.target), dt, 1.9 * TILE);
    if (res === 'stuck') { t.target = null; t.state = 'leave'; t.path = null; }
    if (res === 'there') { t.state = 'rummage'; t.work = 0; }
  } else if (t.state === 'look') {
    t.work += dt;
    if (t.work >= 25) { t.state = 'leave'; t.path = null; logEvent(w, 'Someone watched the clearing from the treeline, then went', 'night'); }
  } else if (t.state === 'rummage') {
    t.work += dt;
    if (t.work >= 4) {
      const took = t.target && w.objects.includes(t.target) ? steal(w, t, t.target) : [];
      if (took.length) {
        const where = roomAt(w, ...tileOf(t.target.x, t.target.y)) ? 'inside the cabin' : 'outside';
        logEvent(w, `Something was taken from ${TYPES[t.target.type].name.toLowerCase()} ${where}: ${took.join(', ')}`, 'theft');
      }
      const done = t.temper === 'timid' || (t.temper === 'desperate' ? foodHeld(t) >= 2 : t.inv.items.length >= 3 || w.rand() < 0.5);
      t.state = done ? 'leave' : 'approach';
      t.target = null;
      t.path = null;
    }
  } else {
    const res = walk(w, t, exitGoal, dt, (t.state === 'flee' ? 3.2 : 1.9) * TILE);
    if (res === 'there' || res === 'stuck') leave(w, t, n);
  }
}

// Gone again: remember the visit, leave tracks, and let word get around.
function leave(w, t, n) {
  const r = byId(t.sid), m = memOf(w, t.sid);
  const stolen = t.inv.items.map((s) => ({ id: s.id, name: ITEMS[s.id].name, qty: s.qty }));
  const helped = t.outcome === 'helped';
  const outcome = t.outcome || (stolen.length ? 'got away' : 'left empty-handed');
  m.visits++;
  m.lastNight = n.record ? n.record.day : dayOf(w.clock.min - 6 * 60);
  m.outcome = outcome;
  m.took.push(...stolen.map((s) => s.name.toLowerCase()));
  if (stolen.length && !t.seen && !m.knowsOccupied) m.thinksEmpty = true;
  if (t.temper === 'watcher') n.rep = Math.min(3, n.rep + 0.3);
  else if (stolen.length && !helped) n.rep = Math.min(3, n.rep + (t.seen || t.rang ? 0.5 : 1));
  else if (!stolen.length) n.rep = Math.max(0, n.rep - 0.5);
  const visit = { sid: t.sid, label: labelOf(w, t.sid), temper: t.temper, outcome, stolen: helped ? [] : stolen, gave: helped ? stolen : [] };
  if (n.record) { n.record.visitors.push(visit); if (!helped) n.record.stolen.push(...stolen); } else n.lastVisit = visit;
  logEvent(w, helped ? `${r.name} went back down the path` : stolen.length ? `${labelOf(w, t.sid)} got away with ${stolen.map((s) => s.name.toLowerCase()).join(', ')}` : `${labelOf(w, t.sid)} left empty-handed`, stolen.length && !helped ? 'theft' : 'night');
  if (t.trail.length > 1) addObject(w, 'tracks', (t.spot || t).x, (t.spot || t).y, { pts: t.trail, prints: r.prints, sid: t.sid, made: w.clock.min, clue: r.clue });
  removeObject(w, t);
}

// footprints fade; searched containers forget
export function evidenceTick(w) {
  for (const o of [...w.objects]) {
    if (o.type === 'tracks' && w.clock.min - o.made > TRACKS_LAST) removeObject(w, o);
    if (o.searched && w.clock.min - o.searched.min > TRACKS_LAST) delete o.searched;
  }
}

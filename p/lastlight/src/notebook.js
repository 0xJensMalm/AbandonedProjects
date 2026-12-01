import { doorSecure } from './security.js';
import { TYPES, isFire } from './types.js';
// Elias's notebook: "I need a plan to survive." The plan is a short list of big things (PLAN: fix the cabin,
// get electricity going…), each made of steps (GOALS), written in his voice and doubling as a light survival
// tutorial. Steps are checked against the world (headless, testable); a few are open at a time, each one opens
// the next. Finishing a plan item gives Elias XP in its skill (skills.js).
import { TILE, OX, OY } from './terrain.js';
import { stored, roomAt, tileOf, power, inventory, logEvent, addObject, addAtTile, storeItems } from './world.js';
import { POLES } from './scenarios.js';
import { say } from './dialogue.js';
import { addXp, SKILL } from './skills.js';

const OPEN_AT_ONCE = 3;
const find = (w, type) => w.objects.find((o) => o.type === type && !o.bp);
const woodIn = (o) => (o && o.inv ? o.inv.items.filter((s) => s.id === 'wood').reduce((a, s) => a + s.qty, 0) : 0);

export const GOALS = [
  {
    id: 'wall', title: 'Patch the north wall',
    why: 'The wind comes straight through where two logs rotted out. Patch it and the room is mine again.',
    hint: 'Elias builds the wall himself once there is wood. Fell a tree (select him, right-click a tree) or salvage the collapsed roof next door.',
    done: (w) => { const bed = find(w, 'bed'); return !!(bed && roomAt(w, ...tileOf(bed.x, bed.y))); },
    said: 'The wind is outside again, where it belongs.',
    cheat: (w) => { for (const c of w.cells.values()) if (c.bp) delete c.bp; w.touch(); },
  },
  {
    id: 'firewood', title: 'Wood for the fire',
    why: 'Spring nights up here still freeze. I want a stack of wood that lasts a few nights.',
    hint: 'Get 15 wood into storage, the bonfire or the stove. Felling a tree gives about ten.',
    done: (w) => stored(w, 'wood') + w.objects.filter(isFire).reduce((a, o) => a + woodIn(o), 0) >= 15,
    said: 'Enough wood for a few nights. One less thing.',
    cheat: (w) => storeItems(w, 'wood', 15, find(w, 'pawn')),
  },
  {
    id: 'strip', title: 'Strip the old car',
    why: 'The old Volvo by the track still has its alternator. Fit that to the turbine and the wheel can make power again.',
    hint: 'Select Elias, right-click the car: Salvage. It comes apart a piece at a time.',
    done: (w) => stored(w, 'alternator') >= 1 || !!(find(w, 'generator') && !find(w, 'generator').fix),
    said: 'An alternator, a coil of wire and a sore back. Worth it.',
    cheat: (w) => { if (!(stored(w, 'alternator') >= 1)) storeItems(w, 'alternator', 1, find(w, 'pawn')); const car = find(w, 'wreck'); if (car && car.salvage && car.salvage[0] && car.salvage[0].some(([id]) => id === 'alternator')) car.salvage.shift(); },
  },
  {
    id: 'wheel', title: 'Get the wheel turning', after: ['strip'],
    why: 'The paddles are smashed and the turbine housing is empty. Six good boards, the alternator and some scrap.',
    hint: 'Right-click the wheel: Rebuild the paddles. Right-click the turbine: Fit the alternator.',
    done: (w) => power(w).genW > 0,
    said: 'It turns. It hums. The hunters would have laughed at me, grinning at a wheel.',
    cheat: (w) => { for (const t of ['wheel', 'generator']) { const o = find(w, t); if (o) delete o.fix; } w.touch(); },
  },
  {
    id: 'line', title: 'Bring the line to the cabin', after: ['wheel'],
    why: 'Power at the stream is no use to me. Poles from the turbine to the cabin wall, a span at a time.',
    hint: 'Build → Power → Utility pole. Each span reaches about 8 tiles; the line ends at the fuse box inside the cabin.',
    done: (w) => { const d = w.derived.wire; return !!(d && d.hasFuse && power(w).genW > 0); },
    said: 'The fuse box ticks. There is current in the walls.',
    cheat: (w) => { if (!w.objects.some((o) => o.type === 'pole')) for (const [x, y] of POLES) addObject(w, 'pole', x + OX, y + OY); w.touch(); },
  },
  {
    id: 'radio', title: 'Get the radio talking', after: ['line'],
    why: 'The hunters\' radio still sits on the table. If anyone is out there broadcasting, I need to hear it.',
    hint: 'The radio hooks up to the fuse box or a junction box within reach, like a lamp. Keep it powered: broadcasts come at 08:00 and 19:00, and a dead radio misses them.',
    done: (w) => !!(w.radio && w.radio.alive),
    said: 'Eight in the morning, seven in the evening. I will be listening.',
  },
  {
    id: 'bell', title: 'Something to wake me at night', after: ['wall'],
    why: 'I sleep like the dead. If someone comes up the path in the night, I want to know.',
    hint: 'Build → Defence → Bell on a string or Gate with bell. Place it across an approach.',
    done: (w) => w.objects.some(o=>TYPES[o.type].alarm && !o.bp),
    said: 'A bell on a string. It is not much, but it is a warning.',
    cheat: (w) => { const p = find(w, 'pawn'); addAtTile(w, 'bell', Math.floor(p.x / TILE) + 8, Math.floor(p.y / TILE) + 2); },
  },
  {
    id: 'week', title: 'Food for a week', after: ['firewood'],
    why: 'Three days of food is not a plan. Fish, berries, whatever grows.',
    hint: 'Fish the stream (the rod is somewhere in the collapsed roof, or make one at a workbench), pick berries, build a fish trap, plant the seeds.',
    done: (w) => inventory(w).food.days >= 7,
    said: 'A week of food put by. I can lift my head and look further than tomorrow.',
    cheat: (w) => storeItems(w, 'fish', 12, find(w, 'pawn')),
  },
  {
    id: 'winterwood', title: 'Wood for the frost', after: ['firewood'],
    why: 'The radio says the first night frosts come in about two weeks. I want a real stack before then, not a few nights.',
    hint: 'Get 60 wood into storage and the fires. Elias stops felling at 25 on his own: select him and right-click trees to fell more.',
    done: (w) => stored(w, 'wood') + w.objects.filter(isFire).reduce((a, o) => a + woodIn(o), 0) >= 60,
    said: 'A proper woodpile. Let the frost come.',
    cheat: (w) => storeItems(w, 'wood', 60, find(w, 'pawn')),
  },
  {
    id:'lock', title:'Lock the supplies inside', after:['radio','wall'],
    why:'If I follow the road, nobody will be here to answer the bell. A proper lock should be enough for the people passing through.',
    hint:'Select each cabin door and fit a proper lock: 3 scrap, 1 copper wire. Put food indoors. Both doors in the old cabin need locks; gaps and other entrances still count.',
    done:w=>doorSecure(w).ready,
    said:'The key is in my pocket. What is inside should still be here when I return.',
    cheat:w=>{for(const c of w.cells.values()) if(c.kind==='door' && !c.bp) c.locked=true;w.touch();},
  },
  {
    id:'trip', title:'Follow the road to the bus', after:['lock'],
    why:'The evacuation buses took people north. There may be something left that tells me where.',
    hint:'Listen for Tor’s bus report from day 5. Open Trips or select the trailhead. Prepare before noon with 1½ days of food and 4 L of water. Return the next morning.',
    done:w=>w.trip?.phase==='complete',
    said:'Isfossen. And a light on the northern ridge. Tomorrow has a direction.',
    cheat:w=>{(w.places ||= {}).bus=true;},
  },
];
const ORDER = ['wall', 'strip', 'firewood', 'wheel', 'line', 'radio', 'bell', 'week', 'lock', 'trip', 'winterwood'];

// The plan, as he writes it on the first page, in this order, in chapters. Chapter 1 is up to the radio
// speaking, and a warning in the night; chapter 2 opens when it is done (its goals wait until then). An item is
// done when all its steps are; then Elias gets the XP (practice he put in, and what he worked out doing it).
export const CHAPTERS = [
  { n: 1, title: 'Chapter 1', sub: 'A roof, a light, a voice on the radio' },
  { n: 2, title: 'Chapter 2', sub: 'Through the first frost, and out on the road' },
];
export const PLAN = [
  { id: 'cabin', chapter: 1, title: 'Fix the cabin', steps: ['wall'], skill: 'carpentry', xp: 120 },
  { id: 'secure', chapter: 1, title: 'Secure valuables', steps: ['lock'], skill: 'mechanics', xp: 120 },
  { id: 'power', chapter: 1, title: 'Get electricity going', steps: ['strip', 'wheel', 'line'], skill: 'electrics', xp: 300 },
  { id: 'radio', chapter: 1, title: 'Get the radio going', steps: ['radio'], skill: 'electrics', xp: 150 },
  { id: 'watch', chapter: 1, title: 'Know when someone comes in the night', steps: ['bell'], skill: 'mechanics', xp: 90 },
  { id: 'wood', chapter: 2, title: 'Gather enough firewood for the frost in two weeks', steps: ['firewood', 'winterwood'], skill: 'carpentry', xp: 120 },
  { id: 'food', chapter: 2, title: 'Put food by', steps: ['week'], skill: 'fishing', xp: 120 },
  { id: 'road', chapter: 2, title: 'Find out where they went', steps: ['trip'] },
];
export const planDone = (w, item) => notes(w).plan?.[item.id] != null;
// the plan item a step belongs to
export const planOf = (goalId) => PLAN.find((it) => it.steps.includes(goalId)) || null;
const byId = Object.fromEntries(GOALS.map((g) => [g.id, g]));

const notes = (w) => { const n = (w.notes ||= { done: {}, check: 0 }); n.plan ||= {}; return n; };
export const isDone = (w, id) => notes(w).done[id] != null;
// the chapter he is in: the first with something left to do (the last one once all is done)
export function chapterOf(w) {
  const n = notes(w);
  const c = CHAPTERS.find((ch) => PLAN.some((it) => it.chapter === ch.n && it.steps.some((id) => n.done[id] == null)));
  return (c || CHAPTERS[CHAPTERS.length - 1]).n;
}
// the goals open right now: in this chapter or before, not done, everything they wait for done, at most three
export function openGoals(w) {
  const n = notes(w), ch = chapterOf(w);
  return ORDER.map((id) => byId[id]).filter((g) => (planOf(g.id)?.chapter || 1) <= ch && n.done[g.id] == null && (g.after || []).every((a) => n.done[a] != null)).slice(0, OPEN_AT_ONCE);
}
export const nextGoal = (w) => openGoals(w)[0] || null;
export const allDone = (w) => GOALS.every((g) => isDone(w, g.id));

function complete(w, g, quiet) {
  const n = notes(w);
  if (n.done[g.id] != null) return;
  n.done[g.id] = w.clock.min;
  if (quiet) return;
  logEvent(w, `Done: ${g.title}`, 'goal');
  say(w, { kind: 'thought', title: `Done · ${g.title}`, pause: false, lines: [{ who: 'elias', text: g.said, thought: true }] }); // a thought in passing
  (w.moments ||= []).push({ kind: 'goal', id: g.id, title: g.title, said: g.said });
}

// Checked every few game minutes. A goal reached early (out of order) still counts once it opens.
export function notebookTick(w, dt) {
  const n = notes(w);
  n.check = (n.check || 0) + dt;
  if (n.check < 5) return;
  n.check = 0;
  for (const g of openGoals(w)) if (g.done(w)) complete(w, g, false);
  planTick(w, false);
}
// A plan item whose steps are all done is ticked off, and Elias gets its XP (he has to be home for that).
function planTick(w, quiet) {
  const n = notes(w), p = w.objects.find((o) => o.type === 'pawn');
  for (const it of PLAN) {
    if (n.plan[it.id] != null || !it.steps.every((id) => n.done[id] != null)) continue;
    if (quiet) { n.plan[it.id] = w.clock.min; continue; }
    if (!p) continue;
    n.plan[it.id] = w.clock.min;
    logEvent(w, `Plan done: ${it.title}${it.skill ? ` (${SKILL[it.skill].name} +${it.xp})` : ''}`, 'goal');
    if (it.skill) addXp(w, p, it.skill, it.xp);
  }
}
// For new worlds: tick off whatever the start already satisfies, without ceremony.
export function markSatisfied(w) {
  tickSatisfied(w);
  planTick(w, true); // what the start already has built earns no XP
}
function tickSatisfied(w) {
  let more = true;
  while (more) {
    more = false;
    for (const g of openGoals(w)) if (g.done(w)) { complete(w, g, true); more = true; }
  }
}

// ---------- dev ----------
// Make the world satisfy a goal (as far as a shortcut can) and tick it off; 'upTo' does every goal before it too.
export function devComplete(w, id) {
  const g = byId[id];
  if (!g) return;
  if (g.cheat) g.cheat(w);
  w.touch();
  complete(w, g, true);
  tickSatisfied(w);
  planTick(w, false); // the dev shortcut still pays the plan's XP, so it can be seen
}
export function devUpTo(w, id) {
  for (const gid of ORDER) { if (gid === id) break; devComplete(w, gid); }
}

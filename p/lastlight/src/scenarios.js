// Start scenarios. Each builds a fresh world from data with the same world code the player uses,
// so a test or a dev session can begin at any stage without playing the opening:
//   rags       his old cabin as Elias finds it: half a cabin, a dead radio, a broken wheel, three days of food
//   homestead  a working compound after the first weeks (wheel, wired two-room house, stocked stores)
//   night      the homestead at 21:00 with a stranger on the way
// Tile coordinates below are relative to OT (the clearing).
import { TILE, TURB, OT, OX, OY, EAST } from './terrain.js';
import { key, addObject, addAtTile, dropItems, newSeed, plantForest } from './world.js';
import { add as invAdd } from './inventory.js';
import { markSatisfied } from './notebook.js';
import { slotIndex } from './radio.js';

const T = (x, y) => [x + OT.x, y + OT.y];
const fill = (o, list) => { for (const [id, q] of list) invAdd(o.inv, id, q); return o; };

function kit(w) {
  return {
    cell: (x, y, kind, extra = {}) => w.cells.set(key(...T(x, y)), { kind, seed: newSeed(w), cond: 55 + Math.floor(w.rand() * 36), ...extra }),
    floor: (x, y) => w.floors.set(key(...T(x, y)), { seed: newSeed(w) }),
    st: (type, tx, ty, rot = 0, extra) => addAtTile(w, type, tx + OT.x, ty + OT.y, rot, extra),
  };
}

// the wheel, the turbine and the way out are in every start
function powerChain(w, { broken }) {
  const { st } = kit(w);
  addObject(w, 'wheel', TURB.cx, TURB.cy, { hw: TURB.hw, cond: broken ? 40 : 78, ...(broken ? { fix: { label: 'Rebuild the paddles', cost: { wood: 6 }, min: 90 } } : {}) });
  st('generator', 20, 26, 0, { cond: broken ? 55 : 64, ...(broken ? { fix: { label: 'Fit the alternator', cost: { alternator: 1, scrap: 2 }, min: 60 } } : {}) });
  addAtTile(w, 'cairn', Math.floor(EAST.x / TILE) - 2, Math.floor((EAST.y - 90) / TILE));
}

function survivor(w, x, y) {
  const p = addObject(w, 'pawn', (OT.x + x) * TILE, (OT.y + y) * TILE, { name: 'Elias' });
  p.worn = { torso: { id: 'jacket', qty: 1, cond: 70 }, legs: { id: 'trousers', qty: 1, cond: 72 }, feet: { id: 'boots', qty: 1, cond: 60 } }; // what he arrived in
  return fill(p, [['axe', 1], ['hammer', 1]]);
}

// ---------- rags ----------
function rags(w) {
  const { cell, floor, st } = kit(w);
  // the cabin that still stands: one room, with a hole in the north wall where two logs have rotted out
  const X0 = 38, X1 = 46, Y0 = 19, Y1 = 27;
  for (let x = X0; x <= X1; x++) { if (x !== 41 && x !== 42) cell(x, Y0, 'wall'); cell(x, Y1, 'wall'); }
  for (let y = Y0; y <= Y1; y++) { cell(X0, y, 'wall'); cell(X1, y, 'wall'); }
  cell(41, Y0, 'wall', { bp: true }); cell(42, Y0, 'wall', { bp: true });
  cell(42, Y1, 'door'); cell(X1, 23, 'door'); cell(X0, 22, 'window');
  for (let y = Y0 + 1; y < Y1; y++) for (let x = X0 + 1; x < X1; x++) floor(x, y);
  floor(42, Y1);
  // the half that fell in: broken walls, a few boards of floor, and the roof lying where it fell
  const gone = new Set(['49,19', '50,19', '51,19', '53,22', '53,23', '53,24', '48,27', '52,27']);
  const ruin = (x, y) => { if (!gone.has(`${x},${y}`)) cell(x, y, 'wall', { cond: 15 + Math.floor(w.rand() * 20) }); };
  for (let x = X1 + 1; x <= 53; x++) { ruin(x, Y0); ruin(x, Y1); }
  for (let y = Y0 + 1; y < Y1; y++) ruin(53, y);
  for (let y = Y0 + 1; y < Y1; y++) for (let x = X1 + 1; x < 53; x++) if (w.rand() < 0.45) floor(x, y);
  st('rubble', 49, 22, 0, { salvage: [[['wood', 14], ['scrap', 2]], [['wood', 10], ['beanseed', 8], ['turnipseed', 6]], [['wood', 8], ['shovel', 1], ['seedpotato', 4]]] });

  // inside: a straw bed, the hunters' cast-iron stove, the fuse box they put in, and their radio, dead
  st('bed', 39, 20);
  fill(st('stove', 43, 20), [['wood', 3]]);
  st('fusebox', 39, 25, 0, { cond: 60 });
  st('radio', 40, 26);
  fill(st('box', 45, 26), [['grain', 1], ['jars', 2], ['fish', 3]]);
  fill(st('box', 44, 26), [['matches', 1], ['candles', 3]]);
  fill(st('chest', 39, 23), [['rod', 1], ['cap', 1]]); // the hunters' chest: a fishing rod and an old wool cap
  // outside: a rain barrel, and the car someone drove up the track and left
  st('barrel', 44, 29, 0, { water: 25 });
  st('wreck', 58, 31, 0, { salvage: [[['alternator', 1], ['wire', 8]], [['scrap', 8], ['wire', 6], ['winterjacket', 1]], [['scrap', 10], ['cloth', 4], ['hikingboots', 1]]] });

  powerChain(w, { broken: true });
  plantForest(w);
  survivor(w, 43, 30);
  w.settings.woodTarget = 25; // a few nights of firewood, not a woodpile to sell (PLAYTEST.md T2)
}

// ---------- homestead ----------
function homestead(w) {
  const { cell, floor, st } = kit(w);
  const X0 = 38, X1 = 57, Y0 = 17, Y1 = 29, PX = 47;
  for (let x = X0; x <= X1; x++) { cell(x, Y0, 'wall'); cell(x, Y1, 'wall'); }
  for (let y = Y0; y <= Y1; y++) { cell(X0, y, 'wall'); cell(X1, y, 'wall'); }
  for (let y = Y0 + 1; y < Y1; y++) cell(PX, y, 'wall');
  cell(42, Y1, 'door');
  cell(PX, 23, 'door');
  for (const [x, y] of [[43, Y0], [44, Y0], [52, Y0], [53, Y0], [X0, 20], [X0, 21], [X1, 22], [X1, 23]]) cell(x, y, 'window');
  for (let y = Y0 + 1; y < Y1; y++) for (let x = X0 + 1; x < X1; x++) if (x !== PX || y === 23) floor(x, y);
  floor(42, Y1);

  // house
  st('bed', 40, 18); fill(st('box', 42, 18), [['matches', 1], ['candles', 2]]); st('hide', 42, 24); st('lamp', 43, 22); st('fusebox', 39, 25, 0, { cond: 82 });
  st('radio', 40, 27);
  fill(st('shelf', 56, 18), [['jars', 6], ['candles', 4]]);
  fill(st('crate', 48, 18), [['wood', 40], ['scrap', 6]]);
  fill(st('crate', 48, 20), [['wood', 20], ['cloth', 10], ['winterjacket', 1], ['woolpants', 1]]);
  fill(st('crate', 50, 18), [['scrap', 10], ['rod', 1], ['wire', 30], ['furhat', 1], ['hikingboots', 1], ['winterboots', 1]]);
  st('barrel', 54, 26); fill(st('keg', 52, 27), [['fish', 8]]); fill(st('sacks', 48, 26), [['grain', 22]]);
  st('rope', 54, 23); st('lamp', 52, 22); st('workbench', 52, 24);
  st('junction', 43, 18, 1); st('junction', 52, 18, 1); st('switch', 46, 25, 0, { mode: 'auto' }); st('switch', 48, 25, 2, { mode: 'auto' });
  w.cables = new Map();
  for (let y = 17; y <= 25; y++) w.cables.set(key(...T(38, y)), {}); // up the west wall from the fuse box
  for (let x = 38; x <= 52; x++) w.cables.set(key(...T(x, 17)), {}); // along the north wall
  dropItems(w, 'shovel', 1, (OT.x + 50) * TILE + 10, (OT.y + 24) * TILE + 10); // lying on the storage room floor
  // outside
  fill(st('stove', 45, 18), [['wood', 4]]);
  st('logs', 59, 13); st('barrel', 59, 24); fill(st('crate', 59, 26), [['seedpotato', 6], ['beanseed', 12], ['turnipseed', 8], ['cressseed', 6], ['flaxseed', 6]]);
  powerChain(w, { broken: false });
  w.radio = { alive: true, heard: [], missed: 0, aired: {}, slot: slotIndex(w.clock.min) }; // listening for weeks already
  for (const [x, y] of POLES) addObject(w, 'pole', x + OX, y + OY);
  plantForest(w);
  survivor(w, 44, 31);
}
// where the line runs from the turbine to the house (world px relative to OX, OY)
export const POLES = [[525, 526], [630, 512], [722, 506]];

export const SCENARIOS = {
  rags: { label: 'From rags', desc: 'The old cabin as Elias finds it', build: (w) => { rags(w); markSatisfied(w); } },
  homestead: { label: 'Homestead', desc: 'A working compound: power, radio, stores', build: (w) => { homestead(w); markSatisfied(w); } },
  trip: { label: 'First trip', desc: 'Locked cabin, bus discovered, morning of day 5', build: w => { homestead(w); for(const c of w.cells.values()) if(c.kind==='door') c.locked=true; w.places={bus:true}; w.clock.min=4*1440+7*60; w.radio.slot=slotIndex(w.clock.min); w.touch(); markSatisfied(w); } },
  night: {
    label: 'Night', desc: 'The homestead at 21:00, a stranger on the way (?stranger= picks who)',
    build: (w) => { homestead(w); markSatisfied(w); w.clock.min = 21 * 60; w.radio.slot = slotIndex(w.clock.min); w.settings.sendTonight = 'any'; },
  },
};

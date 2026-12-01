// Object types as pure data: footprint, rules, cost, storage. No drawing, no UI text.
// Standing things are drawn from their 3D model (models.js), flat ones from recipes.js (ART); panel text is in info.js (INFO). This file runs headless.
//
//   size [w,h] tiles | free (positioned by centre, radius from rad(o) or o.r)
//   layer      draw/pick order: floor < low < dynamic < tall
//   solid      blocks placement (default true); solidR = blocking radius factor for plants
//   storage    a grid inventory: { grid: [w, h], accept: [item categories] or null for anything }
//   salvage    can be stripped for parts in batches (o.salvage holds what is left); see sim.js JOBS.salvage
//   h, cast    shadow: height in px (or a function of the object) and shape ('canopy' | 'post' | 'round' | 'box');
//              kept in step with the object's model in models.js; see shadows.js
//   look(o)    extra sprite key when an object's state changes how it looks (broken, stripped)
//
// Any object may carry o.fix = { label, cost, min }: it is broken and does nothing until someone fixes it.

export { FOOD } from './items.js';

const contentsLook = o => (o.inv?.items || []).slice(0,6).map(s=>s.id).join(',');
export const TYPES = {
  fence: { name:'Wooden fence', look:o=>(o.joins||[]).join(','), size:[2,1], layer:'low', h:36, cast:'box', rot:true, removable:true, movable:true, cost:{wood:3} },
  gate: { name:'Wooden gate', size:[2,1], layer:'low', h:40, cast:'box', rot:true, removable:true, movable:true, walkable:true, gate:true, cost:{wood:5,scrap:1}, look:o=>o.visualOpen?'open':'closed' },
  gatebell: { name:'Gate with bell', size:[2,1], layer:'low', h:40, cast:'box', rot:true, removable:true, movable:true, walkable:true, gate:true, alarm:true, cost:{wood:5,scrap:2,cloth:1}, look:o=>o.visualOpen?'open':'closed' },
  chest: { name:'Storage chest', size:[2,1], layer:'low', h:21, cast:'box', rot:true, removable:true, movable:true, cost:{wood:7,scrap:2}, storage:{grid:[5,4]} },
  woodrack: { name:'Firewood rack', size:[3,1], layer:'low', h:30, cast:'box', rot:true, removable:true, movable:true, cost:{wood:5}, storage:{grid:[6,4],acceptIds:['wood']}, look:o=>Math.min(12,Math.ceil((o.inv?.items || []).reduce((n,s)=>n+(s.id==='wood'?s.qty:0),0)/3)) },
  tree: { name: 'Tree', cast: 'canopy', h: (o) => (o.r || 60) * 1.9, free: true, layer: 'tall', cuttable: true, solidR: 0.55, yieldWood: (o) => Math.round(o.r / 7.5) }, // about 8 from a grown tree (T2: wood was never short)
  bush: { name: 'Bush', cast: 'canopy', h: (o) => (o.r || 22) * [1.2, 0.35, 0.75][(((o.seed || 1) % 24) + 1) % 3], /* juniper, lingonberry, scrub: bushKind in models.js, on the sprite's folded seed */ free: true, layer: 'tall', cuttable: true, solidR: 0.7, yieldWood: (o) => Math.round(o.r / 8) },
  stump: { name: 'Tree stump', cast: 'round', h: 8, free: true, layer: 'low', solid: false },
  crate: { name: 'Open supply crate', look:contentsLook, cast: 'box', h: 22, size: [2, 2], layer: 'low', movable: true, removable: true, rot: true, cost: { wood: 6 }, storage: { grid: [6, 4] } },
  box: { name: 'Small box', cast: 'box', h: 12, size: [1, 1], layer: 'low', movable: true, removable: true, rot: true, cost: { wood: 3 }, storage: { grid: [3, 2] } },
  barrel: { name: 'Barrel', cast: 'round', h: 34, size: [2, 2], layer: 'low', movable: true, removable: true, cost: { wood: 5, scrap: 2 }, water: 100 },
  keg: { name: 'Keg', cast: 'round', h: 14, size: [1, 1], layer: 'low', movable: true, removable: true, cost: { wood: 3 }, storage: { grid: [2, 2], accept: ['food'] } },
  bed: { name: 'Bed', cast: 'box', h: 14, size: [2, 4], layer: 'low', movable: true, removable: true, rot: true, cost: { wood: 8, cloth: 4 } },
  shelf: { name: 'Jar shelf', cast: 'box', h: 52, size: [1, 6], layer: 'low', movable: true, removable: true, rot: true, cost: { wood: 7 }, storage: { grid: [2, 6], accept: ['food', 'misc'] } },
  sacks: { name: 'Grain sacks', cast: 'box', h: 16, size: [2, 2], layer: 'low', movable: true, removable: true, rot: true, cost: { cloth: 3, wood: 1 }, storage: { grid: [4, 4], accept: ['food'] } },
  hide: { name: 'Rug', size: [3, 4], layer: 'floor', movable: true, removable: true, rot: true, solid: false, cost: { cloth: 2 } },
  lamp: { name: 'Ceiling lamp', size: [1, 1], layer: 'low', movable: true, removable: true, solid: false, needsRoof: true, power: 25, cost: { scrap: 2, cloth: 1 } },
  fusebox: { name: 'Fuse box', size: [1, 1], layer: 'low', movable: true, removable: true, rot: true, needsWall: true, cost: { scrap: 4 }, repair: { scrap: 1 } },
  rope: { name: 'Rope coil', size: [1, 1], layer: 'floor', movable: true, removable: true, solid: false, cost: { cloth: 1 } },
  logs: { name: 'Firewood pile', cast: 'box', h: 24, size: [2, 3], layer: 'low', movable: true, removable: true, rot: true, cost: {} },
  pile: { name: 'Loose pile', size: [1, 1], layer: 'floor', movable: true, solid: false, storage: { grid: [6, 6], loose: true } },
  generator: { name: 'Turbine', cast: 'box', h: 26, size: [3, 2], layer: 'low', fixed: true, repair: { scrap: 1 }, wear: 4, look: (o) => (o.fix ? 'open' : '') },
  wheel: { name: 'Turbine wheel', free: true, layer: 'dynamic', fixed: true, dynamic: true, repair: { wood: 2 }, wear: 3 },
  pawn: { name: 'Survivor', cast: 'post', h: 64, castR: 5, free: true, layer: 'pawn', solid: false, dynamic: true, rad: () => 10, backpack: [5, 4] },
  cairn: { name: 'Trailhead', cast: 'box', h: 46, size: [3, 3], layer: 'low', fixed: true },
  fireplace: { name: 'Bonfire', size: [2, 2], layer: 'low', movable: false, removable: true, cost: { wood: 4, scrap: 2 }, storage: { grid: [2, 2], accept: ['material'], fuel: true }, fire: { heat: 1, logMin: 90, open: true, glow: 150 } },
  stove: { name: 'Cast-iron stove', cast: 'box', h: 30, size: [1, 1], layer: 'low', movable: true, removable: true, rot: true, needsRoof: true, cost: { scrap: 10, wood: 1 }, storage: { grid: [2, 2], accept: ['material'], fuel: true }, fire: { heat: 1.4, logMin: 180, glow: 95 }, look: (o) => (o.lit ? 'lit' : '') },
  cellar: { name: 'Earth cellar', cast: 'box', h: 18, size: [3, 3], layer: 'low', removable: true, cost: { wood: 10 }, storage: { grid: [6, 6] }, dig: true, buildMin: 180 },
  fishtrap: { name: 'Fish trap', size: [1, 1], layer: 'floor', movable: true, removable: true, solid: false, inWater: true, cost: { wood: 2, cloth: 1 }, storage: { grid: [2, 2], loose: true, accept: ['food'] } },
  junction: { name: 'Junction box', size: [1, 1], layer: 'low', movable: true, removable: true, rot: true, needsWall: true, cost: { scrap: 1, wire: 2 } },
  switch: { name: 'Light switch', size: [1, 1], layer: 'low', movable: true, removable: true, rot: true, needsWall: true, solid: false, cost: { scrap: 1, wire: 1 } },
  battery: { name: 'Battery bank', cast: 'box', h: 16, size: [1, 2], layer: 'low', movable: true, removable: true, rot: true, needsRoof: true, cost: { scrap: 4, cloth: 1, cells: 4 }, capacityWh: 1200 }, // cells come from traders
  bell: { alarm:true, name: 'Bell on a string', size: [4, 1], layer: 'floor', movable: true, removable: true, rot: true, solid: false, cost: { cloth: 1, scrap: 1 } },
  trader: { name: 'Trader', cast: 'post', h: 64, castR: 5, free: true, layer: 'pawn', solid: false, dynamic: true, rad: () => 10 }, // traders.js: comes by day
  stranger: { name: 'Stranger', cast: 'post', h: 64, castR: 5, free: true, layer: 'pawn', solid: false, dynamic: true, rad: () => 10, backpack: [4, 4] },
  tracks: { name: 'Tracks', free: true, layer: 'floor', solid: false, dynamic: true, rad: () => 16 }, // footprints a stranger left; o.pts is the trail
  pole: { name: 'Utility pole', cast: 'post', h: 116, free: true, layer: 'low', movable: true, removable: true, cost: { wood: 3, wire: 2 }, rad: () => 12, repair: { wood: 1 } },
  workbench: { name: 'Workbench', cast: 'box', h: 34, size: [3, 2], layer: 'low', movable: true, removable: true, rot: true, cost: { wood: 10, scrap: 4 } },
  radio: { name: 'Radio', cast: 'box', h: 38, size: [1, 1], layer: 'low', movable: true, needsRoof: true, solid: false, power: 10 },
  wreck: { name: 'Old car', cast: 'box', h: 32, size: [2, 4], layer: 'low', fixed: true, rot: true, salvage: true, storage: { grid: [6, 5], loose: true }, /* salvaged parts wait inside until hauled */ look: (o) => (o.salvage && o.salvage.length ? `${o.salvage.length}` : 'bare') },
  rubble: { name: 'Collapsed roof', cast: 'box', h: 10, size: [3, 3], layer: 'low', removable: false, salvage: true, look: (o) => `${o.salvage ? o.salvage.length : 0}` },
};

export const BUILD_OBJECTS = ['fence', 'gate', 'gatebell', 'chest', 'woodrack', 'bed', 'crate', 'box', 'barrel', 'keg', 'shelf', 'sacks', 'hide', 'lamp', 'fusebox', 'pole', 'battery', 'bell', 'fireplace', 'stove', 'cellar', 'fishtrap', 'junction', 'switch', 'workbench'];

export const CELL_COST = { wall: { wood: 2 }, door: { wood: 5, scrap: 1 }, window: { wood: 3, scrap: 1 }, floor: { wood: 1 }, cable: { wire: 1 } };
// Heights (px) of what the house is built from, for shadows.
export const CELL_H = 30, ROOF_H = 46;
export const CELL_REPAIR = { wall: { wood: 1 }, door: { wood: 1 }, window: { wood: 1 } };
// Work time in game minutes for a pawn to build things.
export const BUILD_MIN = { wall: 15, door: 40, window: 30, floor: 6, cable: 3, object: 30 };

// Anything that burns wood for heat and light: the bonfire and the stove
export const isFire = (o) => !!(o && TYPES[o.type] && TYPES[o.type].fire);

export { foodDays } from './inventory.js';

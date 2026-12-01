// --- Global constants & shared helpers -------------------------------------

const TILE = 8;              // world pixels per tile
const WORLD_W = 140;         // tiles
const WORLD_H = 190;
const SURFACE_Y = 42;        // average surface height (tiles from top)

// Tile type ids
const T_AIR = 0;
const T_GRASS = 1;
const T_DIRT = 2;
const T_STONE = 3;
const T_DEEP = 4;
const T_BEDROCK = 5;
const T_COAL = 10;
const T_COPPER = 11;
const T_IRON = 12;
const T_SILVER = 13;
const T_GOLD = 14;
const T_DIAMOND = 15;

// hardness = base seconds to mine at efficiency 1.0 in full light
const TILE_DEFS = {
  [T_GRASS]:   { hardness: 1.2 },
  [T_DIRT]:    { hardness: 1.4 },
  [T_STONE]:   { hardness: 3.0 },
  [T_DEEP]:    { hardness: 5.0 },
  [T_BEDROCK]: { hardness: Infinity },
  [T_COAL]:    { hardness: 3.2, mineral: 'coal' },
  [T_COPPER]:  { hardness: 3.6, mineral: 'copper' },
  [T_IRON]:    { hardness: 4.2, mineral: 'iron' },
  [T_SILVER]:  { hardness: 5.5, mineral: 'silver' },
  [T_GOLD]:    { hardness: 6.5, mineral: 'gold' },
  [T_DIAMOND]: { hardness: 8.0, mineral: 'diamond' },
};

const MINERALS = {
  coal:    { label: 'Coal',    baseValue: 9,   icon: '⬛', color: '#3a3a42' },
  copper:  { label: 'Copper',  baseValue: 16,  icon: '🟧', color: '#c47a3a' },
  iron:    { label: 'Iron',    baseValue: 27,  icon: '⬜', color: '#c8b8ac' },
  silver:  { label: 'Silver',  baseValue: 65,  icon: '🔳', color: '#cdd6e0' },
  gold:    { label: 'Gold',    baseValue: 160, icon: '🟨', color: '#f2c832' },
  diamond: { label: 'Diamond', baseValue: 420, icon: '💎', color: '#7ee8f0' },
};

const COSTS = { ladder: 5, lamp: 25 };
const REFUND = 0.5;           // refund fraction when erasing ladder/lamp
const BUS_CAPACITY = 6;
const SHIFT_HOURS = 8;
const SHIFT_START_HOUR = 7;   // 07:00 -> 15:00
const SECONDS_PER_HOUR = 12;  // real seconds per game hour at 1x
const START_MONEY = 800;

// 1920s rural Norway — the valley's available workforce
const MINER_NAMES = [
  'Ole', 'Kari', 'Lars', 'Ingrid', 'Bjørn', 'Astrid', 'Nils', 'Solveig',
  'Erik', 'Anna', 'Sigurd', 'Marta', 'Odd', 'Randi', 'Trygve', 'Borghild',
];

// Game starts Monday, 14 June 1926
const START_DATE = new Date(1926, 5, 14);
const PAPER_NAME = 'Sølvdalen Tidende';

function gameDate(day) {
  const d = new Date(START_DATE);
  d.setDate(d.getDate() + (day - 1));
  return d;
}
function fmtDate(day) {
  const d = gameDate(day);
  const wd = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'][d.getDay()];
  const mo = ['January', 'February', 'March', 'April', 'May', 'June', 'July',
    'August', 'September', 'October', 'November', 'December'][d.getMonth()];
  return `${wd}, ${d.getDate()} ${mo} ${d.getFullYear()}`;
}

// Seeded RNG (mulberry32)
function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Deterministic 2D hash -> [0,1), used for per-tile pixel noise
function hash2(x, y) {
  let h = (x * 374761393 + y * 668265263) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
function lerp(a, b, t) { return a + (b - a) * t; }
function fmtMoney(v) {
  const n = Math.abs(Math.round(v)).toLocaleString('en-US').replace(/,/g, ' ');
  return (v < 0 ? '-' : '') + n + ' kr';
}

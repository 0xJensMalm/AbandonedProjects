// ═══════════════════════════════════════════════════════════════════
// GLOBAL CONSTANTS
// ═══════════════════════════════════════════════════════════════════

const GW = 800, GH = 600, WW = 4000, WH = 2000;
const LEVEL_TIME = 600, SWARM_TIME = 300, SWARM_DUR = 30;
const XP_BASE = 50, XP_PER_LVL = 30, MAGNET_R = 100, MAGNET_SPD = 300;
const SPAWN_MIN = 450, SPAWN_MAX = 600, BASE_RATE = 0.8, RATE_SCALE = 0.4, MAX_ENE = 200;
const CHEST_CHANCE = 0.018, INVULN_MS = 500, BOSS_X = 3600;
const RIVER_X = 3350;  // x position of the vertical river

// Tier system for upgrades
const TIER_W = {minor:60, major:30, legendary:10};
const TIER_COL = {minor:0x44cc44, major:0x4488ff, legendary:0xffcc00};

// Rarity system for items
const RAR_W = {common:70, rare:25, epic:5};
const RAR_COL = {common:0xaaaaaa, rare:0x4488ff, epic:0xaa44ff};
const RAR_MULT = {common:1.0, rare:1.3, epic:1.7};

// Attack speed cap
const ATK_SPD_CAP = 3.0;
const MIN_FIRE_RATE_MS = 80;

// Shake system
const SHAKE_COOLDOWN_MS = 100;
const MAX_SHAKE_INTENSITY = 0.003;

// ── DIFFICULTY SCALING ─────────────────────────────────────────────
// Enemy stat multipliers per elapsed second. At 10 min (600s):
//   HP ×1.18 (+18%),  DMG ×1.12 (+12%),  SPD ×1.06 (+6%)
const DIFF_HP_SCALE  = 0.0003;
const DIFF_DMG_SCALE = 0.0002;
const DIFF_SPD_SCALE = 0.0001;

// ── SATANIC SHRINES ────────────────────────────────────────────────
// Optional challenge rooms — invoke for bonus XP waves
const SHRINE_ACTIVATE_RANGE = 60;   // px to show interact prompt
const SHRINE_WAVE_DURATION  = 25;   // seconds XP bonus lasts after activation
const SHRINE_POSITIONS = [
    { x: 800,  y: 700,  wave: 8,  xpBonus: 1.5 },
    { x: 1400, y: 1300, wave: 12, xpBonus: 1.6 },
    { x: 2200, y: 620,  wave: 15, xpBonus: 1.7 },
    { x: 2900, y: 1350, wave: 20, xpBonus: 2.0 },
];

// ── PORTAL / ZONE EXIT ─────────────────────────────────────────────
const PORTAL_X              = WW - 80;   // 3920 — far right, behind bridge
const PORTAL_Y              = WH / 2;    // 1000 — world vertical center
const PORTAL_ACTIVATE_RANGE = 80;        // px to show "Enter Next Zone" prompt

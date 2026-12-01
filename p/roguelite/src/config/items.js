// ═══════════════════════════════════════════════════════════════════
// ITEM CONFIGURATIONS
// ═══════════════════════════════════════════════════════════════════

// Base starting items — every character starts with these (low-tier)
const BASE_ITEMS = {
    head:    {id: 'leathercap',   name: 'Leather Cap',    slot: 'head',    col: 0x8B6914, fx: {arm: 1}},
    chest:   {id: 'paddedtunic',  name: 'Padded Tunic',   slot: 'chest',   col: 0x7a6a50, fx: {maxHP: 10}},
    gloves:  {id: 'worngloves',   name: 'Worn Gloves',    slot: 'gloves',  col: 0x6a5a4a, fx: {baseDmg: 1}},
    feet:    {id: 'leatherboots', name: 'Leather Boots',  slot: 'feet',    col: 0x8a6a3a, fx: {spd: 5}},
    trinket: {id: 'luckycharm',   name: 'Lucky Charm',    slot: 'trinket', col: 0x44aa66, fx: {xpGain: 0.05}}
};

// Loot items — found in chests (rarity scaled via COIN_DROP.mult)
const ITEMS = [
    // ── HEAD ──
    {id: 'ironhelm',       name: 'Iron Helm',          slot: 'head',    col: 0x888888, fx: {arm: 3, spd: -5}},
    {id: 'circlet',        name: 'Circlet of Focus',   slot: 'head',    col: 0x44aaff, fx: {critCh: 0.10, critDmg: 0.10}},
    {id: 'crownofthorns',  name: 'Crown of Thorns',    slot: 'head',    col: 0xcc4444, fx: {baseDmg: 4, arm: -1}},
    {id: 'berserkerhelm',  name: 'Berserker Helm',     slot: 'head',    col: 0xcc4422, fx: {baseDmg: 6, critCh: 0.08, arm: -2}},
    {id: 'shadowcowl',     name: 'Shadow Cowl',        slot: 'head',    col: 0x334455, fx: {dodge: 0.10, critDmg: 0.15}},
    {id: 'warhelm',        name: 'War Helm',           slot: 'head',    col: 0xaaaaaa, fx: {arm: 5, maxHP: 15, spd: -8}},

    // ── CHEST ──
    {id: 'chainmail',      name: 'Chainmail',          slot: 'chest',   col: 0x999999, fx: {maxHP: 20, arm: 2}},
    {id: 'robeofhaste',    name: 'Robe of Haste',      slot: 'chest',   col: 0xcc44cc, fx: {atkSpd: 0.10, spd: 5}},
    {id: 'platemail',      name: 'Platemail',          slot: 'chest',   col: 0xbbbbbb, fx: {maxHP: 35, arm: 5, spd: -12}},
    {id: 'assassinleather',name: 'Assassin Leather',   slot: 'chest',   col: 0x445566, fx: {dodge: 0.08, critCh: 0.06, spd: 8}},
    {id: 'battleplate',    name: 'Battleplate',        slot: 'chest',   col: 0xddddee, fx: {maxHP: 50, arm: 7, spd: -20}},
    {id: 'druidmantle',    name: 'Druid Mantle',       slot: 'chest',   col: 0x336633, fx: {xpGain: 0.12, maxHP: 15, arm: 1}},

    // ── GLOVES ──
    {id: 'gauntlets',      name: 'Gauntlets of Might', slot: 'gloves',  col: 0xcc8844, fx: {baseDmg: 5, kbF: 0.15}},
    {id: 'thiefwraps',     name: "Thief's Wraps",      slot: 'gloves',  col: 0x666666, fx: {dodge: 0.05, critCh: 0.08}},
    {id: 'berserkergrips', name: 'Berserker Grips',    slot: 'gloves',  col: 0xcc2244, fx: {atkSpd: 0.08, baseDmg: 3}},
    {id: 'bloodringers',   name: 'Blood Ringers',      slot: 'gloves',  col: 0xaa1133, fx: {critCh: 0.10, critDmg: 0.20}},
    {id: 'ironfist',       name: 'Iron Fist',          slot: 'gloves',  col: 0x888899, fx: {baseDmg: 7, kbF: 0.25, spd: -5}},

    // ── FEET ──
    {id: 'ironboots',      name: 'Iron Boots',         slot: 'feet',    col: 0x777777, fx: {arm: 2}},
    {id: 'swiftsandals',   name: 'Swift Sandals',      slot: 'feet',    col: 0xddaa44, fx: {spd: 20, dodge: 0.03}},
    {id: 'windrunners',    name: 'Windrunner Boots',   slot: 'feet',    col: 0x44ddcc, fx: {spd: 30}},
    {id: 'irongreaves',    name: 'Iron Greaves',       slot: 'feet',    col: 0x999988, fx: {arm: 3, kbF: 0.20}},
    {id: 'cursedboots',    name: 'Cursed Boots',       slot: 'feet',    col: 0x663355, fx: {spd: 40, arm: -2}},

    // ── TRINKET ──
    {id: 'scholarspend',   name: "Scholar's Pendant",  slot: 'trinket', col: 0x44ccaa, fx: {xpGain: 0.20, critDmg: 0.05}},
    {id: 'vampring',       name: 'Vampiric Ring',      slot: 'trinket', col: 0xcc2222, fx: {maxHP: 10, healKill: 1}},
    {id: 'warhorn',        name: 'War Horn',           slot: 'trinket', col: 0xddaa22, fx: {kbF: 0.25, baseDmg: 2}},
    {id: 'soulstone',      name: 'Soulstone',          slot: 'trinket', col: 0xaa44ff, fx: {xpGain: 0.30, maxHP: 15}},
    {id: 'deathseal',      name: "Death Seal",         slot: 'trinket', col: 0x330011, fx: {critCh: 0.12, critDmg: 0.25, maxHP: -10}},
    {id: 'magnetamulet',   name: 'Magnet Amulet',      slot: 'trinket', col: 0x4444cc, fx: {xpGain: 0.08}},

    // ── WEAPON PICKUPS (slot:'weapon' → adds weapon to loadout) ──
    {id: 'scroll_shortbow',    name: 'Tome of Arrows',  slot: 'weapon', col: 0xCD853F, weaponId: 'shortbow',    fx: {},
     desc: 'Learn to wield the Shortbow'},
    {id: 'scroll_censer',      name: 'Plague Formula',  slot: 'weapon', col: 0x88cc44, weaponId: 'censer',      fx: {},
     desc: 'Master the Plague Censer'},
    {id: 'scroll_holyhammer',  name: 'Sacred Writ',     slot: 'weapon', col: 0xffcc00, weaponId: 'holyhammer',  fx: {},
     desc: 'Wield the Holy Hammer'},
    {id: 'scroll_bonedaggers', name: 'Dark Technique',  slot: 'weapon', col: 0xeeddcc, weaponId: 'bonedaggers', fx: {},
     desc: 'Master Bone Daggers'},
    {id: 'scroll_longsword',   name: 'Knight\'s Oath',  slot: 'weapon', col: 0xcccccc, weaponId: 'longsword',   fx: {},
     desc: 'Wield the Longsword'}
];

// Coins config
const COIN_DROP = {
    chance: 0.4,
    base: {common: 5, rare: 12, epic: 25},
    variance: {common: 3, rare: 5, epic: 10}
};

// ═══════════════════════════════════════════════════════════════════
// UPGRADE CONFIGURATIONS — Weapon & Gear Upgrades
// ═══════════════════════════════════════════════════════════════════

// Weapon upgrade types — each weapon can roll these on level-up
const WEAPON_UPGRADES = {
    atkSpd: {
        id: 'atkSpd', name: 'Attack Speed', icon: '⚡',
        desc: 'Increases attack speed',
        t: {m: 0.05, M: 0.10, L: 0.20},
        apply: (w, val) => { w.rate = Math.max(MIN_FIRE_RATE_MS, w.rate * (1 - val)); },
        format: (val) => `+${(val * 100)|0}% speed`
    },
    baseDmg: {
        id: 'baseDmg', name: 'Damage', icon: '⚔',
        desc: 'Increases base damage',
        t: {m: 2, M: 5, L: 10},
        apply: (w, val) => { w.dmg += val; },
        format: (val) => `+${val} damage`
    },
    projCount: {
        id: 'projCount', name: 'Projectiles', icon: '🎯',
        desc: 'Fires additional projectiles',
        t: {m: 1, M: 1, L: 2},
        apply: (w, val) => { w.cnt = (w.cnt || 1) + val; },
        format: (val) => `+${val} projectile${val > 1 ? 's' : ''}`,
        filter: (w) => w.type === 'projectile' || w.type === 'spread'
    },
    critCh: {
        id: 'critCh', name: 'Crit Chance', icon: '🎲',
        desc: 'Increases critical hit chance',
        t: {m: 0.05, M: 0.10, L: 0.18},
        apply: (w, val) => { w.critBonus = (w.critBonus || 0) + val; },
        format: (val) => `+${(val * 100)|0}% crit`
    },
    critDmg: {
        id: 'critDmg', name: 'Crit Damage', icon: '💀',
        desc: 'Increases critical hit damage',
        t: {m: 0.15, M: 0.30, L: 0.50},
        apply: (w, val) => { w.critDmgBonus = (w.critDmgBonus || 0) + val; },
        format: (val) => `+${(val * 100)|0}% crit dmg`
    },
    size: {
        id: 'size', name: 'Size', icon: '🔮',
        desc: 'Increases attack area/range',
        t: {m: 0.10, M: 0.20, L: 0.35},
        apply: (w, val) => {
            if (w.range) w.range = Math.round(w.range * (1 + val));
            if (w.aoe) w.aoe = Math.round(w.aoe * (1 + val));
            if (w.arc) w.arc = Math.round(w.arc * (1 + val));
        },
        format: (val) => `+${(val * 100)|0}% size`
    },
    knockback: {
        id: 'knockback', name: 'Knockback', icon: '💥',
        desc: 'Increases knockback force',
        t: {m: 30, M: 60, L: 120},
        apply: (w, val) => { w.kb += val; },
        format: (val) => `+${val} knockback`,
        filter: (w) => w.kb > 0
    },
    pierce: {
        id: 'pierce', name: 'Pierce', icon: '➡',
        desc: 'Projectiles pierce more enemies',
        t: {m: 1, M: 2, L: 3},
        apply: (w, val) => { w.pierce += val; },
        format: (val) => `+${val} pierce`,
        filter: (w) => w.type === 'projectile' || w.type === 'spread'
    }
};

// Gear upgrade definitions — each slot has possible upgrades
const GEAR_UPGRADES = {
    head: [
        {id: 'head_arm', name: 'Reinforce Helm', stat: 'arm', t: {m: 1, M: 2, L: 4}, format: (v) => `+${v} armor`, icon: '🛡'},
        {id: 'head_hp', name: 'Padded Helm', stat: 'maxHP', t: {m: 8, M: 16, L: 30}, format: (v) => `+${v} max HP`, icon: '❤'}
    ],
    chest: [
        {id: 'chest_arm', name: 'Temper Chestpiece', stat: 'arm', t: {m: 1, M: 3, L: 5}, format: (v) => `+${v} armor`, icon: '🛡'},
        {id: 'chest_hp', name: 'Fortify Chestpiece', stat: 'maxHP', t: {m: 12, M: 25, L: 50}, format: (v) => `+${v} max HP`, icon: '❤'}
    ],
    gloves: [
        {id: 'gloves_dmg', name: 'Sharpen Gauntlets', stat: 'baseDmg', t: {m: 2, M: 4, L: 8}, format: (v) => `+${v} damage`, icon: '⚔'},
        {id: 'gloves_atkspd', name: 'Lighten Gloves', stat: 'atkSpd', t: {m: 0.05, M: 0.10, L: 0.20}, format: (v) => `+${(v*100)|0}% atk speed`, icon: '⚡'}
    ],
    feet: [
        {id: 'feet_spd', name: 'Swift Boots', stat: 'spd', t: {m: 5, M: 12, L: 25}, format: (v) => `+${v} speed`, icon: '👟'},
        {id: 'feet_dodge', name: 'Nimble Boots', stat: 'dodge', t: {m: 0.03, M: 0.06, L: 0.12}, format: (v) => `+${(v*100)|0}% dodge`, icon: '💨'}
    ],
    trinket: [
        {id: 'trinket_xp', name: 'Attune Trinket', stat: 'xpGain', t: {m: 0.08, M: 0.18, L: 0.35}, format: (v) => `+${(v*100)|0}% XP`, icon: '⭐'},
        {id: 'trinket_crit', name: 'Sharpen Trinket', stat: 'critCh', t: {m: 0.04, M: 0.08, L: 0.15}, format: (v) => `+${(v*100)|0}% crit`, icon: '🎲'}
    ]
};

// Generic upgrades still available (heal, magnet)
const GENERIC_UPGRADES = [
    {
        id: 'heal',
        name: 'Divine Blessing',
        stat: null,
        t: {m: 25, M: 45, L: 75},
        pct: true,
        instant: true,
        icon: '✨',
        desc: 'Restore HP',
        format: (v) => `Heal ${v}% HP`
    },
    {
        id: 'magnet',
        name: 'Magnetic Pull',
        stat: 'magR',
        t: {m: 20, M: 40, L: 80},
        pct: false,
        icon: '🧲',
        desc: 'Increase pickup radius',
        format: (v) => `+${v} pickup range`
    }
];

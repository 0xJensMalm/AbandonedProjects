// ═══════════════════════════════════════════════════════════════════
// UTILITY FUNCTIONS
// ═══════════════════════════════════════════════════════════════════

function rI(a, b) {
    return Math.floor(Math.random() * (b - a + 1)) + a;
}

function rC(a) {
    return a[Math.floor(Math.random() * a.length)];
}

function d2(x1, y1, x2, y2) {
    return Math.sqrt((x2 - x1) ** 2 + (y2 - y1) ** 2);
}

function wR(w) {
    const t = Object.values(w).reduce((a, b) => a + b, 0);
    let r = Math.random() * t;
    for (const [k, v] of Object.entries(w)) {
        r -= v;
        if (r <= 0) return k;
    }
    return Object.keys(w)[0];
}

function clamp(v, mn, mx) {
    return Math.min(Math.max(v, mn), mx);
}

function colorStr(hex) {
    return '#' + hex.toString(16).padStart(6, '0');
}

// Format stats for display
function formatStat(stat, value) {
    if (stat === 'atkSpd') return (value * 100 | 0) + '%';
    if (stat === 'spd') return (value | 0) + ' px/s';
    if (stat === 'dodge') return (value * 100 | 0) + '%';
    if (stat === 'xpGain') return ((value - 1) * 100 | 0) + '%';
    if (stat === 'critCh') return (value * 100 | 0) + '%';
    if (stat === 'critDmg') return (value * 100 | 0) + '%';
    if (stat === 'kbF') return ((value - 1) * 100 | 0) + '%';
    return value;
}

// Format a delta/bonus value from an item fx entry for display
// (values are already deltas: 0.10 = +10%, 5 = +5)
function formatFxDelta(stat, delta) {
    const sign = delta >= 0 ? '+' : '';
    if (stat === 'atkSpd')   return sign + (delta * 100 | 0) + '% Atk Spd';
    if (stat === 'spd')      return sign + (delta | 0) + ' Speed';
    if (stat === 'dodge')    return sign + (delta * 100 | 0) + '% Dodge';
    if (stat === 'xpGain')   return sign + (delta * 100 | 0) + '% XP';
    if (stat === 'critCh')   return sign + (delta * 100 | 0) + '% Crit';
    if (stat === 'critDmg')  return sign + (delta * 100 | 0) + '% Crit Dmg';
    if (stat === 'kbF')      return sign + (delta * 100 | 0) + '% Knockback';
    if (stat === 'maxHP')    return sign + (delta | 0) + ' Max HP';
    if (stat === 'arm')      return sign + (delta | 0) + ' Armor';
    if (stat === 'baseDmg')  return sign + (delta | 0) + ' Damage';
    if (stat === 'healKill') return sign + (delta | 0) + ' HP/kill';
    return sign + delta;
}

// Short display name for a stat key (used in comparison tables)
function statShortName(stat) {
    const map = {
        atkSpd:   'Atk Spd',
        spd:      'Speed',
        dodge:    'Dodge',
        xpGain:   'XP Gain',
        critCh:   'Crit %',
        critDmg:  'Crit Dmg',
        kbF:      'Knockback',
        maxHP:    'Max HP',
        arm:      'Armor',
        baseDmg:  'Damage',
        healKill: 'Heal/kill',
        magR:     'Pickup'
    };
    return map[stat] || stat;
}

// Calculate item effects
function applyItemEffect(baseStats, item) {
    const result = {...baseStats};
    for (const [stat, val] of Object.entries(item.fx)) {
        if (stat === 'healKill') {
            result.healKill = (result.healKill || 0) + val;
        } else if (stat === 'spd' || stat === 'maxHP' || stat === 'baseDmg' || stat === 'arm') {
            // Additive stats
            result[stat] = (result[stat] || 0) + val;
        } else {
            // Multiplicative stats (stored as decimals: 0.10 = 10%)
            result[stat] = (result[stat] || 0) + val;
        }
    }
    return result;
}

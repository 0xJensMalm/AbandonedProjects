// ═══════════════════════════════════════════════════════════════════
// ENEMY CONFIGURATIONS
// ═══════════════════════════════════════════════════════════════════

const ENE = {
    skeleton: {
        id: 'skeleton',
        col: 0xccccaa,
        w: 14,
        h: 16,
        hp: 15,
        spd: 60,
        dmg: 5,
        xp: 5,
        atkR: 22,
        atkRate: 1000,
        beh: 'chase',
        after: 0,
        wt: 50
    },
    archer: {
        id: 'archer',
        col: 0xaaaa88,
        w: 14,
        h: 16,
        hp: 10,
        spd: 40,
        dmg: 8,
        xp: 8,
        atkR: 200,
        atkRate: 2000,
        beh: 'ranged',
        after: 60,
        wt: 25,
        pSpd: 200
    },
    brute: {
        id: 'brute',
        col: 0x668844,
        w: 20,
        h: 22,
        hp: 50,
        spd: 35,
        dmg: 15,
        xp: 15,
        atkR: 28,
        atkRate: 1500,
        beh: 'charger',
        after: 120,
        wt: 15,
        chSpd: 150
    },
    bat: {
        id: 'bat',
        col: 0x553366,
        w: 10,
        h: 10,
        hp: 5,
        spd: 100,
        dmg: 3,
        xp: 3,
        atkR: 16,
        atkRate: 800,
        beh: 'erratic',
        after: 30,
        wt: 30,
        swarm: {min: 4, max: 7}
    },

    // ── NEW ENEMIES ────────────────────────────────────────────────

    // Wraith — teleports toward player every 3 s; drifts slowly between
    wraith: {
        id: 'wraith',
        col: 0x9933cc,
        w: 12,
        h: 16,
        hp: 8,
        spd: 55,
        dmg: 6,
        xp: 10,
        atkR: 18,
        atkRate: 900,
        beh: 'teleporter',
        after: 150,   // unlocks at 2:30
        wt: 20
    },

    // Bone Shield — very tanky, halves all incoming damage
    boneshield: {
        id: 'boneshield',
        col: 0xaaaaaa,
        w: 22,
        h: 24,
        hp: 70,
        spd: 28,
        dmg: 12,
        xp: 18,
        atkR: 30,
        atkRate: 1500,
        beh: 'chase',
        after: 180,   // unlocks at 3:00
        wt: 12,
        shieldBlock: 0.5   // reduces all incoming damage by 50 %
    },

    // Plague Hound — fast ground chaser, high attack speed
    hound: {
        id: 'hound',
        col: 0x886622,
        w: 12,
        h: 12,
        hp: 18,
        spd: 90,
        dmg: 6,
        xp: 8,
        atkR: 16,
        atkRate: 650,
        beh: 'chase',
        after: 90,    // unlocks at 1:30
        wt: 22
    }
};

const BOSS_CFG = {
    col: 0xcc4444,
    hp: 500,
    spd: 50,
    dmg: 25,
    xp: 100,
    atkR: 45,
    atkRate: 1200,
    p2Thr: 0.5,
    p2Rate: 800,
    chSpd: 180,
    chCD: 4000
};

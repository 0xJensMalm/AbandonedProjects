// ═══════════════════════════════════════════════════════════════════
// WEAPON CONFIGURATIONS
// ═══════════════════════════════════════════════════════════════════

const WEAPS = {
    longsword: {
        id: 'longsword',
        name: 'Longsword',
        type: 'melee',
        col: 0xcccccc,
        dmg: 15,
        rate: 800,
        kb: 250,
        range: 65,
        arc: 120,
        pierce: 999,
        pSpd: 0,
        cnt: 1,
        aoe: 0
    },
    shortbow: {
        id: 'shortbow',
        name: 'Shortbow',
        type: 'projectile',
        col: 0xCD853F,
        dmg: 10,
        rate: 500,
        kb: 80,
        range: 400,
        arc: 0,
        pierce: 1,
        pSpd: 400,
        cnt: 1,
        aoe: 0
    },
    censer: {
        id: 'censer',
        name: 'Plague Censer',
        type: 'aoe',
        col: 0x88cc44,
        dmg: 4,
        rate: 500,
        kb: 0,
        range: 0,
        arc: 0,
        pierce: 999,
        pSpd: 0,
        cnt: 1,
        aoe: 80
    },
    holyhammer: {
        id: 'holyhammer',
        name: 'Holy Hammer',
        type: 'boomerang',
        col: 0xffcc00,
        dmg: 20,
        rate: 1500,
        kb: 350,
        range: 200,
        arc: 0,
        pierce: 999,
        pSpd: 250,
        cnt: 1,
        aoe: 0
    },
    bonedaggers: {
        id: 'bonedaggers',
        name: 'Bone Daggers',
        type: 'spread',
        col: 0xeeddcc,
        dmg: 6,
        rate: 400,
        kb: 60,
        range: 250,
        arc: 30,
        pierce: 0,
        pSpd: 350,
        cnt: 3,
        aoe: 0
    }
};

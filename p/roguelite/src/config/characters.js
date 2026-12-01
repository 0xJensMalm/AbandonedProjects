// ═══════════════════════════════════════════════════════════════════
// CHARACTER CONFIGURATIONS
// ═══════════════════════════════════════════════════════════════════

const CHARS = {
    knight: {
        id: 'knight',
        name: 'Sir Aldric',
        title: 'The Knight',
        desc: 'Tanky. Slow but hits hard.',
        col: 0x4477cc,
        stats: {
            maxHP: 150,
            spd: 85,
            arm: 5,
            atkSpd: 0.9,
            dodge: 0.00,
            baseDmg: 5,
            xpGain: 1.0,
            critCh: 0.05,
            critDmg: 1.5,
            kbF: 1.0
        },
        weapon: 'longsword'
    },
    ranger: {
        id: 'ranger',
        name: 'Lyra',
        title: 'The Ranger',
        desc: 'Fast. Critical-hit focused.',
        col: 0x44cc44,
        stats: {
            maxHP: 90,
            spd: 115,
            arm: 1,
            atkSpd: 1.1,
            dodge: 0.08,
            baseDmg: 2,
            xpGain: 1.0,
            critCh: 0.15,
            critDmg: 2.0,
            kbF: 0.8
        },
        weapon: 'shortbow'
    },
    monk: {
        id: 'monk',
        name: 'Brother Mord',
        title: 'The Plague Monk',
        desc: 'AoE glass cannon. XP hungry.',
        col: 0xaa44aa,
        stats: {
            maxHP: 80,
            spd: 95,
            arm: 0,
            atkSpd: 1.0,
            dodge: 0.03,
            baseDmg: 3,
            xpGain: 1.3,
            critCh: 0.10,
            critDmg: 1.8,
            kbF: 0.6
        },
        weapon: 'censer'
    }
};

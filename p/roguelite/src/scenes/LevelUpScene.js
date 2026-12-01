// ═══════════════════════════════════════════════════════════════════
// LEVEL UP SCENE — Weapon & Gear Upgrade Selection
// ═══════════════════════════════════════════════════════════════════

class LevelUpScene extends Phaser.Scene {
    constructor() {
        super('LevelUp');
    }

    init(data) {
        this.gs = data.gs;
    }

    create() {
        // Darken bg
        this.add.rectangle(GW / 2, GH / 2, GW, GH, 0x000000, 0.65).setDepth(300);

        // Title
        this.add.text(GW / 2, 50, 'LEVEL UP!', {
            font: 'bold 36px Arial',
            fill: '#ffcc44',
            stroke: '#000',
            strokeThickness: 5
        }).setOrigin(0.5).setDepth(310);

        this.add.text(GW / 2, 82, 'Choose an upgrade', {
            font: '13px Arial',
            fill: '#aaa'
        }).setOrigin(0.5).setDepth(310);

        // Generate 3 upgrade options
        const picks = this.generateUpgrades();

        const sp = GW / (picks.length + 1);
        picks.forEach((pick, i) => {
            const x = sp * (i + 1);
            const y = GH / 2 + 20;
            this.createCard(pick, x, y, i);
        });
    }

    generateUpgrades() {
        const ps = this.gs.ps;
        const pool = [];

        // 1. Weapon upgrades — pick from equipped weapons
        ps.weapons.forEach(wid => {
            const w = this.gs.weaponData[wid];
            if (!w) return;
            const wUpKeys = Object.keys(WEAPON_UPGRADES);
            for (const key of wUpKeys) {
                const up = WEAPON_UPGRADES[key];
                // Check if upgrade applies to this weapon type
                if (up.filter && !up.filter(w)) continue;
                pool.push({
                    type: 'weapon',
                    weaponId: wid,
                    weaponName: w.name,
                    upgrade: up,
                    tier: wR(TIER_W)
                });
            }
        });

        // 2. Gear upgrades — based on equipped items
        const slotKeys = ['head', 'chest', 'gloves', 'feet', 'trinket'];
        for (const slot of slotKeys) {
            if (!ps.equipment[slot]) continue;
            const gearUps = GEAR_UPGRADES[slot];
            if (!gearUps) continue;
            for (const gu of gearUps) {
                pool.push({
                    type: 'gear',
                    slot: slot,
                    itemName: ps.equipment[slot].name,
                    upgrade: gu,
                    tier: wR(TIER_W)
                });
            }
        }

        // 3. Generic upgrades (heal, magnet)
        for (const gu of GENERIC_UPGRADES) {
            pool.push({
                type: 'generic',
                upgrade: gu,
                tier: wR(TIER_W)
            });
        }

        // Shuffle and pick 3 unique types
        const shuffled = pool.sort(() => Math.random() - 0.5);
        const picks = [];
        const usedIds = new Set();
        for (const p of shuffled) {
            const uid = p.type + '_' + (p.weaponId || '') + '_' + (p.slot || '') + '_' + p.upgrade.id;
            if (usedIds.has(uid)) continue;
            usedIds.add(uid);
            picks.push(p);
            if (picks.length >= 3) break;
        }

        // Fallback: if pool is tiny, fill with generics
        while (picks.length < 3) {
            const g = rC(GENERIC_UPGRADES);
            picks.push({type: 'generic', upgrade: g, tier: wR(TIER_W)});
        }

        return picks;
    }

    createCard(pick, x, y, idx) {
        const tierCol = TIER_COL[pick.tier];
        const tierKey = {minor: 'm', major: 'M', legendary: 'L'}[pick.tier];
        const up = pick.upgrade;
        const val = up.t[tierKey];

        // Card dimensions
        const cw = 180, ch = 265;
        const rotation = [-4, 0, 4][idx] * Math.PI / 180;

        // Card bg
        const card = this.add.rectangle(x, y - 200, cw, ch, 0x0a0a1e, 0.95)
            .setStrokeStyle(3, tierCol)
            .setRotation(rotation)
            .setDepth(310)
            .setInteractive({useHandCursor: true});

        // Tier banner
        const tierBg = this.add.rectangle(x, y - 200 - ch/2 + 12, cw, 22, tierCol, 0.85)
            .setRotation(rotation).setDepth(311);
        const tierText = this.add.text(x, y - 200 - ch/2 + 12, pick.tier.toUpperCase(), {
            font: 'bold 10px Arial', fill: '#000', align: 'center'
        }).setRotation(rotation).setOrigin(0.5).setDepth(312);

        // Category label
        let categoryLabel = '';
        let categoryCol = '#aaa';
        if (pick.type === 'weapon') {
            categoryLabel = pick.weaponName;
            categoryCol = colorStr(this.gs.weaponData[pick.weaponId].col);
        } else if (pick.type === 'gear') {
            categoryLabel = pick.itemName;
            categoryCol = '#88aaff';
        } else {
            categoryLabel = 'General';
            categoryCol = '#ffcc44';
        }

        const catT = this.add.text(x, y - 200 - ch/2 + 38, categoryLabel, {
            font: 'bold 12px Arial', fill: categoryCol,
            wordWrap: {width: cw - 16}, align: 'center'
        }).setRotation(rotation).setOrigin(0.5).setDepth(312);

        // Icon (small, above name)
        const iconT = this.add.text(x, y - 200 - 22, up.icon || '⬆', {
            font: '22px Arial'
        }).setRotation(rotation).setOrigin(0.5).setDepth(312);

        // Upgrade name
        const nameT = this.add.text(x, y - 200 + 14, up.name, {
            font: 'bold 13px Arial', fill: '#fff',
            wordWrap: {width: cw - 16}, align: 'center'
        }).setRotation(rotation).setOrigin(0.5).setDepth(312);

        // Value
        const valStr = up.format ? up.format(val) : `+${val}`;
        const valT = this.add.text(x, y - 200 + 44, valStr, {
            font: 'bold 18px Arial', fill: colorStr(tierCol)
        }).setRotation(rotation).setOrigin(0.5).setDepth(312);

        // Description
        const descT = this.add.text(x, y - 200 + 80, up.desc || '', {
            font: '12px Arial', fill: '#aaaaaa',
            wordWrap: {width: cw - 20}, align: 'center'
        }).setRotation(rotation).setOrigin(0.5).setDepth(312);

        const allElements = [card, tierBg, tierText, catT, iconT, nameT, valT, descT];

        // Animate in
        this.tweens.add({
            targets: allElements,
            y: (obj) => obj.y + 200,
            duration: 350 + idx * 80,
            ease: 'Back.easeOut'
        });

        // Hover
        card.on('pointerover', () => {
            card.setFillStyle(0x1a1a3a);
            this.tweens.add({targets: card, scaleX: 1.06, scaleY: 1.06, duration: 80});
        });
        card.on('pointerout', () => {
            card.setFillStyle(0x0a0a1e, 0.95);
            this.tweens.add({targets: card, scaleX: 1, scaleY: 1, duration: 80});
        });
        card.on('pointerdown', () => this.selectUpgrade(pick, tierKey));
    }

    selectUpgrade(pick, tierKey) {
        const val = pick.upgrade.t[tierKey];
        const ps = this.gs.ps;

        if (pick.type === 'weapon') {
            // Apply weapon upgrade to the mutable weapon data
            const w = this.gs.weaponData[pick.weaponId];
            if (w && pick.upgrade.apply) {
                pick.upgrade.apply(w, val);
            }
        } else if (pick.type === 'gear') {
            // Apply gear stat upgrade to player
            const stat = pick.upgrade.stat;
            if (stat === 'atkSpd') {
                ps.atkSpd = Math.min(ps.atkSpd + val, ATK_SPD_CAP);
            } else if (stat === 'dodge' || stat === 'critCh' || stat === 'critDmg' ||
                       stat === 'xpGain' || stat === 'kbF') {
                ps[stat] = (ps[stat] || 0) + val;
            } else {
                ps[stat] = (ps[stat] || 0) + val;
            }
            // Also update the equipment fx record so inventory shows correct values
            const eq = ps.equipment[pick.slot];
            if (eq && eq.fx && pick.upgrade.stat) {
                eq.fx[pick.upgrade.stat] = (eq.fx[pick.upgrade.stat] || 0) + val;
            }
        } else if (pick.type === 'generic') {
            const up = pick.upgrade;
            if (up.instant) {
                // Heal
                ps.hp = Math.min(ps.hp + ps.maxHP * val / 100, ps.maxHP);
            } else if (up.stat === 'magR') {
                ps.magR += val;
            }
        }

        // FIX: Resume the Game scene specifically, not this scene
        this.scene.resume('Game');
        this.scene.stop();
    }
}

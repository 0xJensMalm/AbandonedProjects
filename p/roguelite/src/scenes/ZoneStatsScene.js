// ═══════════════════════════════════════════════════════════════════
// ZONE STATS SCENE — End-of-zone analytics screen
//
// Shown when the player enters the portal after killing the boss.
// Displays run time, kills, weapon damage breakdown, and final stats.
// ═══════════════════════════════════════════════════════════════════

class ZoneStatsScene extends Phaser.Scene {
    constructor() {
        super('ZoneStats');
    }

    init(data) {
        this.runElapsed      = data.elapsed      || 0;
        this.runKills        = data.kills         || 0;
        this.runLvl          = data.lvl           || 1;
        this.runCoins        = data.coins         || 0;
        this.weaponDmgDealt  = data.weaponDmgDealt || {};
        this.weaponKills     = data.weaponKills    || {};
        this.weaponData      = data.weaponData     || {};
        this.ps              = data.ps             || {};
        this.charId          = data.charId         || 'knight';
    }

    create() {
        const W = GW, H = GH;

        // ── Background ─────────────────────────────────────────────────
        this.cameras.main.setBackgroundColor(0x050510);
        this.add.rectangle(W / 2, H / 2, W - 20, H - 20, 0x0a0a20, 0.97)
            .setStrokeStyle(2, 0x4444aa);

        // ── Title ──────────────────────────────────────────────────────
        this.add.text(W / 2, 26, 'ZONE COMPLETE', {
            font: 'bold 30px Arial', fill: '#aaccff', stroke: '#000', strokeThickness: 4
        }).setOrigin(0.5);

        const charName = CHARS[this.charId] ? CHARS[this.charId].name : this.charId;
        this.add.text(W / 2, 54, charName, {
            font: '13px Arial', fill: '#8888cc'
        }).setOrigin(0.5);

        // Decorative divider
        this.add.rectangle(W / 2, 68, W - 60, 1, 0x334488, 0.8);

        // ── Three columns ──────────────────────────────────────────────
        const colW = (W - 60) / 3;
        const colX = [40, 40 + colW, 40 + colW * 2];
        const topY = 82;

        this._drawRunStats(colX[0], topY, colW - 10);
        this._drawWeaponStats(colX[1], topY, colW - 10);
        this._drawPlayerStats(colX[2], topY, colW - 10);

        // ── Return button ──────────────────────────────────────────────
        const btnY = H - 44;
        const btn  = this.add.rectangle(W / 2, btnY, 220, 38, 0x1a3a1a)
            .setStrokeStyle(2, 0x44cc44)
            .setInteractive({useHandCursor: true});
        this.add.text(W / 2, btnY, 'RETURN TO MENU', {
            font: 'bold 15px Arial', fill: '#44ff44', stroke: '#000', strokeThickness: 2
        }).setOrigin(0.5);

        btn.on('pointerover', () => btn.setFillStyle(0x2a5a2a));
        btn.on('pointerout',  () => btn.setFillStyle(0x1a3a1a));
        btn.on('pointerdown', () => this.scene.start('Menu'));
    }

    // ── Run Stats column ───────────────────────────────────────────────
    _drawRunStats(x, y, w) {
        this._colHeader(x + w / 2, y, 'RUN STATS');
        let iy = y + 28;

        const mins = Math.floor(this.runElapsed / 60);
        const secs = Math.floor(this.runElapsed % 60);
        const rows = [
            ['Time',   `${mins}:${String(secs).padStart(2,'0')}`],
            ['Kills',  String(this.runKills)],
            ['Level',  String(this.runLvl)],
            ['Coins',  String(this.runCoins)]
        ];
        rows.forEach(([label, val]) => {
            this._row(x, iy, w, label, val);
            iy += 22;
        });
    }

    // ── Weapon Performance column ──────────────────────────────────────
    _drawWeaponStats(x, y, w) {
        this._colHeader(x + w / 2, y, 'WEAPON DMG');
        let iy = y + 28;

        const totalDmg = Object.values(this.weaponDmgDealt).reduce((a, b) => a + b, 0) || 1;
        const sorted   = Object.entries(this.weaponDmgDealt)
            .sort((a, b) => b[1] - a[1]);

        if (sorted.length === 0) {
            this.add.text(x + w / 2, iy + 10, 'No data', {
                font: '11px Arial', fill: '#555'
            }).setOrigin(0.5);
            return;
        }

        sorted.forEach(([wid, dmg], idx) => {
            const wd      = this.weaponData[wid];
            const name    = wd ? wd.name : wid;
            const kills   = this.weaponKills[wid] || 0;
            const pct     = Math.round((dmg / totalDmg) * 100);
            const barW    = Math.round((w - 10) * (dmg / totalDmg));
            const isTop   = idx === 0;
            const nameCol = isTop ? '#ffdd44' : '#aaaacc';
            const barCol  = isTop ? 0xffcc00  : 0x446688;

            // Weapon name + %
            this.add.text(x, iy, name, {
                font: (isTop ? 'bold ' : '') + '11px Arial', fill: nameCol
            });
            this.add.text(x + w, iy, pct + '%', {
                font: '11px Arial', fill: '#8888aa'
            }).setOrigin(1, 0);
            iy += 14;

            // Damage bar
            this.add.rectangle(x, iy + 4, w - 10, 6, 0x111122).setOrigin(0, 0.5);
            if (barW > 0) this.add.rectangle(x, iy + 4, barW, 6, barCol).setOrigin(0, 0.5);

            // Damage + kills sub-line
            this.add.text(x, iy + 10, `${Math.round(dmg)} dmg  •  ${kills} kills`, {
                font: '10px Arial', fill: '#666688'
            });
            iy += 28;
        });
    }

    // ── Final Player Stats column ──────────────────────────────────────
    _drawPlayerStats(x, y, w) {
        this._colHeader(x + w / 2, y, 'FINAL STATS');
        let iy = y + 28;

        const ps   = this.ps;
        const pct  = v => Math.round(v * 100) + '%';
        const rows = [
            ['HP',        `${Math.ceil(ps.hp || 0)} / ${ps.maxHP || 0}`],
            ['Armor',     String(ps.arm || 0)],
            ['Speed',     String(Math.round(ps.spd || 0))],
            ['Atk Speed', (ps.atkSpd || 1).toFixed(2) + 'x'],
            ['Crit',      pct(ps.critCh || 0) + ' / ' + (ps.critDmg || 1).toFixed(1) + 'x'],
            ['Dodge',     pct(ps.dodge || 0)],
            ['Base Dmg',  String(Math.round(ps.baseDmg || 0))],
            ['Mag. Range', String(Math.round(ps.magR || 0))]
        ];
        rows.forEach(([label, val]) => {
            this._row(x, iy, w, label, val);
            iy += 19;
        });
    }

    // ── Helpers ────────────────────────────────────────────────────────
    _colHeader(cx, y, text) {
        this.add.text(cx, y + 6, text, {
            font: 'bold 12px Arial', fill: '#6688cc'
        }).setOrigin(0.5);
        this.add.rectangle(cx, y + 17, 120, 1, 0x334488, 0.6);
    }

    _row(x, y, w, label, val) {
        this.add.text(x, y, label, { font: '11px Arial', fill: '#8888aa' });
        this.add.text(x + w, y, val, { font: 'bold 11px Arial', fill: '#ddddff' })
            .setOrigin(1, 0);
    }
}

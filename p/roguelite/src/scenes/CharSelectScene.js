// ═══════════════════════════════════════════════════════════════════
// CHARACTER SELECT SCENE — Old-school RPG character picker
// ═══════════════════════════════════════════════════════════════════

class CharSelectScene extends Phaser.Scene {
    constructor() { super('CharSelect'); }

    create() {
        this.cameras.main.setBackgroundColor(0x04040e);

        // Background vignette
        const vg = this.make.graphics({ add: true });
        vg.fillStyle(0x000000, 0.4);
        vg.fillRect(0, 0, GW, GH);

        // Title banner
        const bannerBg = this.add.rectangle(GW / 2, 38, GW, 52, 0x080818);
        const bannerBrd = this.make.graphics({ add: true });
        bannerBrd.lineStyle(1, 0x8b6914, 0.6);
        bannerBrd.lineBetween(20, 64, GW - 20, 64);
        this.add.text(GW / 2, 28, 'CHOOSE YOUR CHAMPION', {
            font: 'bold 26px Arial', fill: '#c9a43e', stroke: '#000', strokeThickness: 3
        }).setOrigin(0.5);
        this.add.text(GW / 2, 50, 'Select a warrior to begin your journey', {
            font: '12px Arial', fill: '#6b5a3a'
        }).setOrigin(0.5);

        const chars = Object.values(CHARS);
        const cardW = 200, cardH = 400;
        const totalW = chars.length * cardW + (chars.length - 1) * 16;
        const startX = (GW - totalW) / 2;

        chars.forEach((c, i) => {
            const cx = startX + i * (cardW + 16) + cardW / 2;
            const cy = GH / 2 + 22;
            this._buildCard(cx, cy, cardW, cardH, c);
        });

        // Footer
        this.add.text(GW / 2, GH - 14, 'WASD or Arrow Keys to move  ·  Weapons fire automatically', {
            font: '10px Arial', fill: '#4a3a1a'
        }).setOrigin(0.5, 1);
    }

    _buildCard(cx, cy, cw, ch, c) {
        const half = ch / 2;

        // Card base
        const cardBg  = this.add.rectangle(cx, cy, cw, ch, 0x08081a);
        const cardBg2 = this.add.rectangle(cx, cy, cw - 4, ch - 4, 0x0a0a1e);
        const brd     = this.make.graphics({ add: true });
        brd.lineStyle(2, c.col, 0.8);     brd.strokeRect(cx - cw / 2,     cy - half,     cw,     ch);
        brd.lineStyle(1, 0x8b6914, 0.4);  brd.strokeRect(cx - cw / 2 + 3, cy - half + 3, cw - 6, ch - 6);

        // Portrait frame
        const portraitSize = 80;
        const portraitY    = cy - half + 54;
        this.add.rectangle(cx, portraitY, portraitSize + 8, portraitSize + 8, 0x0c0c22);
        const portBrd = this.make.graphics({ add: true });
        portBrd.lineStyle(2, c.col, 0.9);
        portBrd.strokeRect(cx - portraitSize / 2 - 4, portraitY - portraitSize / 2 - 4, portraitSize + 8, portraitSize + 8);
        portBrd.lineStyle(1, 0x8b6914, 0.4);
        portBrd.strokeRect(cx - portraitSize / 2 - 1, portraitY - portraitSize / 2 - 1, portraitSize + 2, portraitSize + 2);

        // Character sprite (scaled up as placeholder portrait)
        const sprite = this.add.image(cx, portraitY, 'char_' + c.id).setScale(3.5);

        // Class badge
        const classY = cy - half + 18;
        this.add.rectangle(cx, classY, cw - 20, 22, c.col, 0.15);
        const classBrd = this.make.graphics({ add: true });
        classBrd.lineStyle(1, c.col, 0.5); classBrd.strokeRect(cx - (cw - 20) / 2, classY - 11, cw - 20, 22);
        this.add.text(cx, classY, c.title || '', {
            font: 'bold 11px Arial', fill: colorStr(c.col)
        }).setOrigin(0.5);

        // Name
        this.add.text(cx, portraitY + portraitSize / 2 + 14, c.name, {
            font: 'bold 16px Arial', fill: '#f0e0b0'
        }).setOrigin(0.5);

        // Divider
        const divY = portraitY + portraitSize / 2 + 28;
        const dg = this.make.graphics({ add: true });
        dg.lineStyle(1, 0x3a2a14, 1); dg.lineBetween(cx - cw / 2 + 16, divY, cx + cw / 2 - 16, divY);

        // Stats
        const st = c.stats;
        const statRows = [
            ['HP',       st.maxHP],
            ['Speed',    st.spd],
            ['Armor',    st.arm],
            ['Atk Spd',  `${(st.atkSpd * 100) | 0}%`],
            ['Dodge',    `${(st.dodge * 100) | 0}%`],
            ['Damage',   `+${st.baseDmg}`],
            ['Crit',     `${(st.critCh * 100) | 0}%`],
            ['XP Gain',  `${(st.xpGain * 100) | 0}%`],
        ];

        let statY = divY + 14;
        statRows.forEach(([lbl, val]) => {
            this.add.text(cx - cw / 2 + 16, statY, lbl, { font: '11px Arial', fill: '#9a8a6a' }).setOrigin(0, 0.5);
            this.add.text(cx + cw / 2 - 16, statY, String(val), { font: 'bold 11px Arial', fill: '#e0d0b0' }).setOrigin(1, 0.5);
            statY += 18;
        });

        // Starting weapon
        const wpn = WEAPS[c.weapon];
        statY += 4;
        const wdg = this.make.graphics({ add: true });
        wdg.lineStyle(1, 0x3a2a14, 1); wdg.lineBetween(cx - cw / 2 + 16, statY - 4, cx + cw / 2 - 16, statY - 4);
        this.add.text(cx, statY + 8, 'Starting Weapon', { font: '9px Arial', fill: '#6b5a3a' }).setOrigin(0.5);
        this.add.text(cx, statY + 22, wpn ? wpn.name : '', {
            font: 'bold 12px Arial', fill: colorStr(wpn ? wpn.col : 0xffffff)
        }).setOrigin(0.5);

        // Interactive area
        const hit = this.add.rectangle(cx, cy, cw, ch, 0, 0).setInteractive({ useHandCursor: true });

        hit.on('pointerover', () => {
            brd.clear();
            brd.lineStyle(3, 0xffffff, 0.8); brd.strokeRect(cx - cw / 2,     cy - half,     cw,     ch);
            brd.lineStyle(1, c.col, 0.4);    brd.strokeRect(cx - cw / 2 + 3, cy - half + 3, cw - 6, ch - 6);
            sprite.setScale(3.8);
        });
        hit.on('pointerout', () => {
            brd.clear();
            brd.lineStyle(2, c.col, 0.8);    brd.strokeRect(cx - cw / 2,     cy - half,     cw,     ch);
            brd.lineStyle(1, 0x8b6914, 0.4); brd.strokeRect(cx - cw / 2 + 3, cy - half + 3, cw - 6, ch - 6);
            sprite.setScale(3.5);
        });
        hit.on('pointerdown', () => {
            this.registry.set('charId', c.id);
            this.scene.start('Game');
        });
    }
}

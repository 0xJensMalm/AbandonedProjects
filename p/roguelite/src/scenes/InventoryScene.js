// ═══════════════════════════════════════════════════════════════════
// INVENTORY SCENE — Old-school RPG grid inventory
//
// Layout (680×520 panel):
//   Left   (190px) : Character stats table
//   Center (290px) : Equipment grid (6 slots: head/chest/gloves/feet/trinket/weapons)
//   Right  (180px) : Backpack grid (5 cells) + drop/equip buttons
// ═══════════════════════════════════════════════════════════════════

class InventoryScene extends Phaser.Scene {
    constructor() { super('Inventory'); }
    init(data) { this.gs = data.gs; }

    create() {
        // Dim the game behind the panel
        this.add.rectangle(GW / 2, GH / 2, GW, GH, 0x000000, 0.78)
            .setDepth(400).setInteractive()
            .on('pointerdown', () => this.closeInventory());

        this.buildUI();
        this.input.keyboard.on('keydown-TAB', () => this.closeInventory());
        this.input.keyboard.on('keydown-ESC', () => this.closeInventory());
    }

    buildUI() {
        if (this.uiRoot) this.uiRoot.destroy(true);
        this.uiRoot = this.add.container(0, 0).setDepth(410);

        const PW = 680, PH = 520;
        const PX = Math.round((GW - PW) / 2);
        const PY = Math.round((GH - PH) / 2);
        const ps = this.gs.ps;

        // ── Panel background + double-gold border ─────────────────────
        const bg = this.add.rectangle(PX + PW / 2, PY + PH / 2, PW, PH, 0x06060f, 0.97);
        const bg2 = this.add.rectangle(PX + PW / 2, PY + PH / 2, PW - 6, PH - 6, 0x0a0a18, 0.5);
        const brd = this.make.graphics({ add: true });
        brd.lineStyle(3, 0x8b6914, 1);  brd.strokeRect(PX + 1,   PY + 1,   PW - 2,  PH - 2);
        brd.lineStyle(1, 0xc9a43e, 0.8); brd.strokeRect(PX + 4,   PY + 4,   PW - 8,  PH - 8);
        this.uiRoot.add([bg, bg2, brd]);

        // Title bar
        const titleBg = this.add.rectangle(PX + PW / 2, PY + 22, PW - 8, 28, 0x0d0d22);
        const titleBrd = this.make.graphics({ add: true });
        titleBrd.lineStyle(1, 0x8b6914, 0.5); titleBrd.lineBetween(PX + 8, PY + 36, PX + PW - 8, PY + 36);
        const titleTxt = this.add.text(PX + PW / 2, PY + 22, 'INVENTORY', {
            font: 'bold 18px Arial', fill: '#c9a43e'
        }).setOrigin(0.5);
        const charName = CHARS[this.gs.registry.get('charId') || 'knight'];
        const charTxt  = this.add.text(PX + PW - 12, PY + 22, charName ? charName.name : '', {
            font: '11px Arial', fill: '#8b6914'
        }).setOrigin(1, 0.5);
        this.uiRoot.add([titleBg, titleBrd, titleTxt, charTxt]);

        const contentY = PY + 44;
        const contentH = PH - 52;

        // Column dividers
        const col1W = 188, col2W = 292;
        const divX1 = PX + col1W;
        const divX2 = PX + col1W + col2W;
        const dg    = this.make.graphics({ add: true });
        dg.lineStyle(1, 0x8b6914, 0.4);
        dg.lineBetween(divX1, contentY, divX1, contentY + contentH - 8);
        dg.lineBetween(divX2, contentY, divX2, contentY + contentH - 8);
        this.uiRoot.add(dg);

        this._buildStats(PX + 8, contentY, col1W - 8, contentH, ps);
        this._buildEquipment(divX1 + 8, contentY, col2W - 16, contentH, ps);
        this._buildBackpack(divX2 + 8, contentY, PW - col1W - col2W - 12, contentH, ps);

        // Footer
        const footerTxt = this.add.text(PX + PW / 2, PY + PH - 12,
            'TAB / ESC to close   ·   Click items to see details', {
            font: '9px Arial', fill: '#4a3a1a', fontStyle: 'italic'
        }).setOrigin(0.5, 1);
        this.uiRoot.add(footerTxt);

        // Tooltip (rendered above everything)
        this._buildTooltip();
    }

    // ── Left: Character stats ─────────────────────────────────────────
    _buildStats(x, y, w, h, ps) {
        const header = this._header(x, y + 4, 'CHARACTER');
        this.uiRoot.add(header);

        const rows = [
            { label: 'Health',     val: `${Math.ceil(ps.hp)} / ${ps.maxHP}`, col: '#ff7777' },
            { label: 'Speed',      val: String(ps.spd | 0),                   col: '#77ff77' },
            { label: 'Armor',      val: String(ps.arm | 0),                   col: '#7777ff' },
            { label: 'Atk Speed',  val: `${(ps.atkSpd * 100) | 0}%`,          col: '#ffaa44' },
            { label: 'Dodge',      val: `${(ps.dodge * 100) | 0}%`,            col: '#44ffee' },
            { label: 'Damage',     val: `+${ps.baseDmg | 0}`,                 col: '#ffff44' },
            { label: 'Crit',       val: `${(ps.critCh * 100) | 0}% / ${(ps.critDmg * 100) | 0}%`, col: '#ff44ff' },
            { label: 'XP Gain',    val: `+${((ps.xpGain - 1) * 100) | 0}%`,  col: '#ffcc44' },
            { label: 'Pickup',     val: String(ps.magR | 0),                  col: '#44aaff' },
        ];

        let iy = y + 28;
        rows.forEach(row => {
            const lbl = this.add.text(x + 4,     iy, row.label, { font: '11px Arial', fill: '#9a8a6a' }).setOrigin(0, 0.5);
            const val = this.add.text(x + w - 4, iy, row.val,   { font: 'bold 11px Arial', fill: row.col }).setOrigin(1, 0.5);
            // Subtle separator line
            const sep = this.make.graphics({ add: true });
            sep.lineStyle(1, 0x1a1a28, 1); sep.lineBetween(x + 4, iy + 9, x + w - 4, iy + 9);
            this.uiRoot.add([lbl, val, sep]);
            iy += 20;
        });

        iy += 8;
        const lvlTxt  = this.add.text(x + 4, iy,      `Level  ${ps.lvl}`,     { font: 'bold 13px Arial', fill: '#c9a43e' });
        const killTxt = this.add.text(x + 4, iy + 20, `Kills  ${this.gs.kills}`, { font: '11px Arial', fill: '#9a8a6a' });
        const coinTxt = this.add.text(x + 4, iy + 38, `Gold   ${ps.coins}`,     { font: '11px Arial', fill: '#ccaa22' });
        this.uiRoot.add([lvlTxt, killTxt, coinTxt]);
    }

    // ── Center: Equipment grid ────────────────────────────────────────
    _buildEquipment(x, y, w, h, ps) {
        const header = this._header(x, y + 4, 'EQUIPMENT');
        this.uiRoot.add(header);

        const slots = [
            { key: 'head',    label: 'HEAD'  },
            { key: 'chest',   label: 'CHEST' },
            { key: 'gloves',  label: 'HANDS' },
            { key: 'feet',    label: 'FEET'  },
            { key: 'trinket', label: 'RING'  },
        ];

        const cellSize = 56;
        const gap      = 8;
        // Two rows of gear: row 1 = head/chest/gloves, row 2 = feet/trinket
        // Plus weapons column on the right
        const gearCols = 3;
        const startX   = x + 4;
        const startY   = y + 28;

        // Equipment cells (5 gear slots)
        const rowCounts = [3, 2]; // row 0: 3 items, row 1: 2 items
        let slotIdx = 0;
        rowCounts.forEach((count, row) => {
            for (let col = 0; col < count; col++) {
                if (slotIdx >= slots.length) return;
                const sl  = slots[slotIdx++];
                const cx  = startX + col * (cellSize + gap) + cellSize / 2;
                const cy  = startY + row * (cellSize + gap) + cellSize / 2;
                const item = ps.equipment[sl.key];
                this._drawEquipCell(cx, cy, cellSize, sl.label, item, sl.key);
            }
        });

        // Weapons section (right side)
        const wepX = startX + gearCols * (cellSize + gap) + 12;
        const wepHeader = this._header(wepX, y + 4, 'WEAPONS');
        this.uiRoot.add(wepHeader);

        for (let i = 0; i < 3; i++) {
            const wid  = ps.weapons[i];
            const w    = wid ? (this.gs.weaponData[wid] || WEAPS[wid]) : null;
            const cy   = startY + i * (cellSize + gap) + cellSize / 2;
            const cx   = wepX + cellSize / 2;
            this._drawWeaponCell(cx, cy, cellSize, i + 1, w);
        }
    }

    _drawEquipCell(cx, cy, size, label, item, slotKey) {
        const half   = size / 2;
        const hasItem = !!item;
        const borderCol = hasItem ? 0x8b6914 : 0x333344;

        const bg  = this.add.rectangle(cx, cy, size,     size,     0x0a0a18).setDepth(411);
        const bg2 = this.add.rectangle(cx, cy, size - 2, size - 2, 0x0d0d22).setDepth(411);
        const brd = this.make.graphics({ add: true }).setDepth(412);
        brd.lineStyle(2, borderCol, 1); brd.strokeRect(cx - half, cy - half, size, size);

        // Slot label (top-left corner)
        const slotLbl = this.add.text(cx - half + 3, cy - half + 3, label, {
            font: '8px Arial', fill: hasItem ? '#8b6914' : '#3a3a4a'
        }).setDepth(413);

        // Item icon (colored placeholder square)
        const iconSize = size * 0.48;
        const icon = this.add.rectangle(cx, cy - 4, iconSize, iconSize,
            hasItem ? item.col : 0x1a1a28
        ).setDepth(413);

        // Item name (below icon)
        const nameTxt = this.add.text(cx, cy + half - 10,
            hasItem ? item.name : '—', {
            font: '9px Arial', fill: hasItem ? '#ddddaa' : '#333344',
            align: 'center', wordWrap: { width: size - 4 }
        }).setOrigin(0.5, 1).setDepth(413);

        this.uiRoot.add([bg, bg2, brd, slotLbl, icon, nameTxt]);

        // Hover / click for tooltip and drop
        const hit = this.add.rectangle(cx, cy, size, size, 0, 0).setDepth(420).setInteractive({ useHandCursor: !!hasItem });
        this.uiRoot.add(hit);
        if (hasItem) {
            hit.on('pointerover', () => {
                brd.clear();
                brd.lineStyle(2, 0xffffff, 0.6); brd.strokeRect(cx - half, cy - half, size, size);
                this._showItemTooltip(cx + half + 4, cy, item, ps => this.gs.ps.equipment[slotKey]);
            });
            hit.on('pointerout', () => {
                brd.clear();
                brd.lineStyle(2, borderCol, 1); brd.strokeRect(cx - half, cy - half, size, size);
                this._hideTooltip();
            });
            hit.on('pointerdown', () => {
                this.gs.dropEquippedItem(slotKey);
                this.rebuildUI();
            });
        }
    }

    _drawWeaponCell(cx, cy, size, num, w) {
        const half    = size / 2;
        const hasItem = !!w;
        const borderCol = hasItem ? 0x8b6914 : 0x333344;

        const bg  = this.add.rectangle(cx, cy, size,     size,     0x0a0a18).setDepth(411);
        const brd = this.make.graphics({ add: true }).setDepth(412);
        brd.lineStyle(2, borderCol, 1); brd.strokeRect(cx - half, cy - half, size, size);

        const numLbl = this.add.text(cx - half + 3, cy - half + 3, String(num), {
            font: '8px Arial', fill: '#8b6914'
        }).setDepth(413);

        const iconSize = size * 0.48;
        const icon = this.add.rectangle(cx, cy - 4, iconSize, iconSize,
            hasItem ? w.col : 0x1a1a28
        ).setDepth(413);

        const nameTxt = this.add.text(cx, cy + half - 10,
            hasItem ? w.name : '—', {
            font: '9px Arial', fill: hasItem ? '#ddddaa' : '#333344',
            align: 'center', wordWrap: { width: size - 4 }
        }).setOrigin(0.5, 1).setDepth(413);

        this.uiRoot.add([bg, brd, numLbl, icon, nameTxt]);

        const hit = this.add.rectangle(cx, cy, size, size, 0, 0).setDepth(420).setInteractive({ useHandCursor: !!hasItem });
        this.uiRoot.add(hit);
        if (hasItem && this.gs.ps.weapons.length > 1) {
            hit.on('pointerover', () => {
                brd.clear();
                brd.lineStyle(2, 0xffffff, 0.6); brd.strokeRect(cx - half, cy - half, size, size);
                this._showWeaponTooltip(cx + half + 4, cy, w);
            });
            hit.on('pointerout', () => {
                brd.clear();
                brd.lineStyle(2, borderCol, 1); brd.strokeRect(cx - half, cy - half, size, size);
                this._hideTooltip();
            });
            hit.on('pointerdown', () => {
                this.gs.dropWeapon(w.id);
                this.rebuildUI();
            });
        }
    }

    // ── Right: Backpack ───────────────────────────────────────────────
    _buildBackpack(x, y, w, h, ps) {
        const header = this._header(x, y + 4, `PACK (${ps.backpack.length}/5)`);
        this.uiRoot.add(header);

        const cellSize = 52;
        const gap      = 6;

        for (let i = 0; i < 5; i++) {
            const item = ps.backpack[i];
            const cx   = x + cellSize / 2 + 4;
            const cy   = y + 28 + i * (cellSize + gap) + cellSize / 2;
            const hasItem = !!item;
            const borderCol = hasItem ? 0x556677 : 0x222233;

            const bg  = this.add.rectangle(cx, cy, cellSize,     cellSize,     0x080812).setDepth(411);
            const brd = this.make.graphics({ add: true }).setDepth(412);
            brd.lineStyle(2, borderCol, 1); brd.strokeRect(cx - cellSize / 2, cy - cellSize / 2, cellSize, cellSize);

            const iconSize = cellSize * 0.44;
            const icon = this.add.rectangle(cx - cellSize * 0.15, cy - 4, iconSize, iconSize,
                hasItem ? item.col : 0x111120
            ).setDepth(413);

            const nameTxt = this.add.text(cx, cy + cellSize / 2 - 10,
                hasItem ? item.name : '—', {
                font: '8px Arial', fill: hasItem ? '#aaddff' : '#222233',
                align: 'center', wordWrap: { width: cellSize - 4 }
            }).setOrigin(0.5, 1).setDepth(413);

            this.uiRoot.add([bg, brd, icon, nameTxt]);

            const hit = this.add.rectangle(cx, cy, cellSize, cellSize, 0, 0)
                .setDepth(420).setInteractive({ useHandCursor: !!hasItem });
            this.uiRoot.add(hit);

            // Action buttons (right of each cell)
            if (hasItem) {
                const btnX = cx + cellSize / 2 + 6;
                const eqBtn = this._smallBtn(btnX + 22, cy - 10, 'EQUIP', '#224422', '#44cc44', () => {
                    this.gs.equipFromBackpack(i); this.rebuildUI();
                });
                const dpBtn = this._smallBtn(btnX + 22, cy + 10, 'DROP',  '#331111', '#cc4444', () => {
                    this.gs.dropBackpackItem(i); this.rebuildUI();
                });
                this.uiRoot.add([...eqBtn, ...dpBtn]);

                hit.on('pointerover', () => {
                    brd.clear();
                    brd.lineStyle(2, 0xffffff, 0.5); brd.strokeRect(cx - cellSize / 2, cy - cellSize / 2, cellSize, cellSize);
                    this._showItemTooltip(cx + cellSize / 2 + 60, cy, item);
                });
                hit.on('pointerout', () => {
                    brd.clear();
                    brd.lineStyle(2, borderCol, 1); brd.strokeRect(cx - cellSize / 2, cy - cellSize / 2, cellSize, cellSize);
                    this._hideTooltip();
                });
            }
        }
    }

    // ── Helpers ───────────────────────────────────────────────────────
    _header(x, y, text) {
        const t = this.add.text(x, y, text, { font: 'bold 10px Arial', fill: '#8b6914' });
        return t;
    }

    _smallBtn(cx, cy, label, bgCol, txtCol, action) {
        const colNum = parseInt(bgCol.replace('#', ''), 16);
        const bg  = this.add.rectangle(cx, cy, 44, 16, colNum)
            .setDepth(414).setInteractive({ useHandCursor: true });
        const txt = this.add.text(cx, cy, label, { font: 'bold 9px Arial', fill: txtCol }).setOrigin(0.5).setDepth(415);
        bg.on('pointerdown', action);
        return [bg, txt];
    }

    // ── Tooltips ──────────────────────────────────────────────────────
    _buildTooltip() {
        if (this.ttPanel) this.ttPanel.destroy(true);
        this.ttPanel = this.add.container(0, 0).setDepth(450).setVisible(false);
    }

    _showItemTooltip(x, y, item) {
        this.ttPanel.removeAll(true);
        const rows  = Object.entries(item.fx || {});
        const tw    = 170;
        const th    = 50 + rows.length * 18;
        const tx    = clamp(Math.round(x + tw / 2), tw / 2 + 4, GW - tw / 2 - 4);
        const ty    = clamp(Math.round(y), th / 2 + 4, GH - th / 2 - 4);

        const bg   = this.add.rectangle(0, 0, tw, th, 0x06060f, 0.97).setStrokeStyle(1, 0xc9a43e);
        const name = this.add.text(0, -th / 2 + 14, item.name,          { font: 'bold 13px Arial', fill: colorStr(item.col) }).setOrigin(0.5);
        const slot = this.add.text(0, -th / 2 + 30, item.slot.toUpperCase(), { font: '9px Arial', fill: '#8b6914' }).setOrigin(0.5);
        this.ttPanel.add([bg, name, slot]);

        const divG = this.add.graphics();
        divG.lineStyle(1, 0x8b6914, 0.4);
        divG.lineBetween(-tw / 2 + 10, -th / 2 + 38, tw / 2 - 10, -th / 2 + 38);
        this.ttPanel.add(divG);

        rows.forEach(([stat, val], i) => {
            const ry   = -th / 2 + 48 + i * 18;
            const lbl  = this.add.text(-tw / 2 + 10, ry, statShortName(stat), { font: '11px Arial', fill: '#aaaacc' }).setOrigin(0, 0.5);
            const valT = this.add.text(tw / 2 - 10,  ry, formatFxDelta(stat, val), { font: 'bold 11px Arial', fill: val >= 0 ? '#66ee66' : '#ee6666' }).setOrigin(1, 0.5);
            this.ttPanel.add([lbl, valT]);
        });

        this.ttPanel.setPosition(tx, ty).setVisible(true);
    }

    _showWeaponTooltip(x, y, w) {
        this.ttPanel.removeAll(true);
        const stats = [
            ['Type',      w.type],
            ['Damage',    String(w.dmg)],
            ['Fire Rate', `${w.rate | 0} ms`],
            w.kb > 0     ? ['Knockback', String(w.kb)]                       : null,
            w.cnt > 1    ? ['Projectiles', `×${w.cnt}`]                      : null,
            w.pierce > 0 ? ['Pierce', String(w.pierce)]                      : null,
            w.critBonus  ? ['Bonus Crit', `+${(w.critBonus * 100) | 0}%`]    : null
        ].filter(Boolean);

        const tw = 180, th = 50 + stats.length * 18;
        const tx = clamp(Math.round(x + tw / 2), tw / 2 + 4, GW - tw / 2 - 4);
        const ty = clamp(Math.round(y), th / 2 + 4, GH - th / 2 - 4);

        const bg   = this.add.rectangle(0, 0, tw, th, 0x06060f, 0.97).setStrokeStyle(1, 0xc9a43e);
        const name = this.add.text(0, -th / 2 + 14, w.name, { font: 'bold 13px Arial', fill: colorStr(w.col) }).setOrigin(0.5);
        const sub  = this.add.text(0, -th / 2 + 30, 'WEAPON', { font: '9px Arial', fill: '#8b6914' }).setOrigin(0.5);
        const divG = this.add.graphics();
        divG.lineStyle(1, 0x8b6914, 0.4);
        divG.lineBetween(-tw / 2 + 10, -th / 2 + 38, tw / 2 - 10, -th / 2 + 38);
        this.ttPanel.add([bg, name, sub, divG]);

        stats.forEach(([lbl, val], i) => {
            const ry   = -th / 2 + 48 + i * 18;
            const lT   = this.add.text(-tw / 2 + 10, ry, lbl, { font: '11px Arial', fill: '#aaaacc' }).setOrigin(0, 0.5);
            const vT   = this.add.text(tw / 2 - 10,  ry, val, { font: 'bold 11px Arial', fill: '#ddddff' }).setOrigin(1, 0.5);
            this.ttPanel.add([lT, vT]);
        });
        this.ttPanel.setPosition(tx, ty).setVisible(true);
    }

    _hideTooltip() {
        if (this.ttPanel) this.ttPanel.setVisible(false);
    }

    rebuildUI() { this._hideTooltip(); this.buildUI(); }

    closeInventory() {
        this.gs.inventoryOpen = false;
        this.scene.resume('Game');
        this.scene.stop();
    }
}

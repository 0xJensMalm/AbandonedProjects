// ═══════════════════════════════════════════════════════════════════
// UI SCENE — Old-school RPG HUD
//
// Layout:
//   Top-left  : Character portrait + name + HP/XP bars
//   Top-center: Timer + kills (minimal, non-intrusive)
//   Top-right : Minimap (world overview, live enemy dots)
//   Bottom    : Weapon slots | Gear slots | Backpack slots
// ═══════════════════════════════════════════════════════════════════

class UIScene extends Phaser.Scene {
    constructor() { super('UI'); }

    init(data) { this.gs = data.gs; }

    create() {
        const cid    = this.gs.registry.get('charId') || 'knight';
        const charCfg = CHARS[cid];

        this._buildPortrait(cid, charCfg);
        this._buildCenterInfo();
        this._buildMinimap();
        this._buildBottomBar();
        this._buildTooltip();
        this._buildBossBar();

        this.gs.events.on('tick', d => this.updateHUD(d));
    }

    // ── Helpers ───────────────────────────────────────────────────────
    _border(x, y, w, h, depth) {
        const g = this.make.graphics({add: true}).setDepth(depth);
        g.lineStyle(2, 0x8b6914, 1); g.strokeRect(x + 1, y + 1, w - 2, h - 2);
        g.lineStyle(1, 0xc9a43e, 0.7); g.strokeRect(x + 3, y + 3, w - 6, h - 6);
        return g;
    }

    _panel(x, y, w, h, depth) {
        this.add.rectangle(x + w / 2, y + h / 2, w, h, 0x06060f, 0.93).setOrigin(0.5).setDepth(depth);
        this._border(x, y, w, h, depth + 1);
    }

    _sectionLabel(x, y, text) {
        this.add.text(x, y, text, { font: 'bold 9px Arial', fill: '#8b6914' }).setDepth(203);
    }

    _slot(cx, cy, size, borderCol, depth) {
        // Returns an object with references for updating
        const half = size / 2;
        this.add.rectangle(cx, cy, size, size, 0x0a0a16).setDepth(depth);
        const bdr = this.make.graphics({ add: true }).setDepth(depth + 1);
        bdr.lineStyle(1, borderCol, 0.9);
        bdr.strokeRect(cx - half, cy - half, size, size);
        // Icon placeholder (will be replaced by real icon later)
        const icon = this.add.rectangle(cx, cy - size * 0.1, size * 0.55, size * 0.55, 0x1a1a28).setDepth(depth + 1);
        const lbl  = this.add.text(cx, cy + size * 0.35, '', {
            font: '8px Arial', fill: '#666'
        }).setOrigin(0.5, 0.5).setDepth(depth + 2);
        const hit  = this.add.rectangle(cx, cy, size, size, 0, 0).setDepth(220).setInteractive({ useHandCursor: true });
        return { bdr, icon, lbl, hit };
    }

    // ── Top-left: Portrait + bars ─────────────────────────────────────
    _buildPortrait(cid, charCfg) {
        const W = 200, H = 76;
        this._panel(0, 0, W, H, 200);

        // Avatar image
        this.add.image(30, 38, 'char_' + cid).setScale(2.2).setDepth(203);
        // Avatar frame
        const af = this.make.graphics({ add: true }).setDepth(204);
        af.lineStyle(2, 0xc9a43e, 0.9); af.strokeRect(6, 6, 48, 64);

        // Name
        this.add.text(60, 10, charCfg ? charCfg.name : 'Hero', {
            font: 'bold 13px Arial', fill: '#f0e0b0'
        }).setOrigin(0, 0).setDepth(203);

        // HP bar
        this.add.text(60, 26, 'HP', { font: 'bold 10px Arial', fill: '#ff6666' }).setOrigin(0, 0.5).setDepth(203);
        this.hpBg   = this.add.rectangle(78, 26, 116, 10, 0x3a0000).setOrigin(0, 0.5).setDepth(201);
        this.hpFill = this.add.rectangle(78, 26, 116, 10, 0xcc1111).setOrigin(0, 0.5).setDepth(202);
        const hg = this.make.graphics({ add: true }).setDepth(204);
        hg.lineStyle(1, 0x884422, 1); hg.strokeRect(78, 21, 116, 10);
        this.hpTxt = this.add.text(136, 26, '', { font: '9px Arial', fill: '#ffcccc' }).setOrigin(0.5, 0.5).setDepth(205);

        // XP bar
        this.add.text(60, 42, 'XP', { font: 'bold 10px Arial', fill: '#ddaa00' }).setOrigin(0, 0.5).setDepth(203);
        this.xpBg   = this.add.rectangle(78, 42, 116, 10, 0x1a0e00).setOrigin(0, 0.5).setDepth(201);
        this.xpFill = this.add.rectangle(78, 42, 116, 10, 0xddaa00).setOrigin(0, 0.5).setDepth(202);
        const xg = this.make.graphics({ add: true }).setDepth(204);
        xg.lineStyle(1, 0x886622, 1); xg.strokeRect(78, 37, 116, 10);
        this.lvlTxt = this.add.text(136, 42, '', { font: 'bold 9px Arial', fill: '#ffee88' }).setOrigin(0.5, 0.5).setDepth(205);

        // Coins
        this.coinTxt = this.add.text(60, 60, '', { font: '10px Arial', fill: '#ccaa22' }).setOrigin(0, 0.5).setDepth(203);
    }

    // ── Top-center: Timer + kills ─────────────────────────────────────
    _buildCenterInfo() {
        this.timerTxt = this.add.text(GW / 2, 20, '10:00', {
            font: 'bold 24px Arial', fill: '#ffffff', stroke: '#000000', strokeThickness: 3
        }).setOrigin(0.5).setDepth(203);
        this.killTxt = this.add.text(GW / 2, 44, 'Kills: 0', {
            font: '13px Arial', fill: '#aaaaaa', stroke: '#000', strokeThickness: 1
        }).setOrigin(0.5).setDepth(203);
    }

    // ── Top-right: Minimap ─────────────────────────────────────────────
    _buildMinimap() {
        const mmW = 96, mmH = 74;
        this.mmX = GW - mmW - 2;
        this.mmY = 2;
        this.mmW = mmW;
        this.mmH = mmH;

        this._panel(this.mmX, this.mmY, mmW, mmH, 200);
        this.add.text(this.mmX + mmW / 2, this.mmY + mmH + 2, 'MAP', {
            font: '8px Arial', fill: '#6b4914'
        }).setOrigin(0.5, 0).setDepth(202);

        this.minimapGfx = this.make.graphics({ add: true }).setDepth(205);
    }

    // ── Bottom bar: weapons | gear | backpack ─────────────────────────
    _buildBottomBar() {
        const bH = 88, bY = GH - bH;
        this._panel(0, bY, GW, bH, 200);

        const slotY  = bY + bH / 2 + 6;
        let   curX   = 10;

        // ─ Weapons ─
        this._sectionLabel(curX, bY + 6, 'WEAPONS');
        this.wepSlots = [];
        for (let i = 0; i < 3; i++) {
            const s = this._slot(curX + 18, slotY, 36, 0x665533, 201);
            const hit = s.hit;
            this.wepSlots.push(s);
            this.addSlotTooltip(hit, () => this.getWeaponTooltipData(i));
            curX += 42;
        }
        curX += 6;

        // Divider
        const d1 = this.make.graphics({ add: true }).setDepth(202);
        d1.lineStyle(1, 0x8b6914, 0.5); d1.lineBetween(curX, bY + 8, curX, bY + bH - 8);
        curX += 10;

        // ─ Equipment ─
        this._sectionLabel(curX, bY + 6, 'EQUIPMENT');
        this.eqSlots = [];
        const slotNames  = ['head', 'chest', 'gloves', 'feet', 'trinket'];
        const slotLabels = ['HEAD', 'CHEST', 'GLVS', 'FEET', 'RING'];
        for (let i = 0; i < 5; i++) {
            const s = this._slot(curX + 16, slotY, 32, 0x554422, 201);
            s.lbl.setText(slotLabels[i].slice(0, 4));
            s.slot = slotNames[i];
            this.eqSlots.push(s);
            this.addSlotTooltip(s.hit, () => this.getGearTooltipData(slotNames[i]));
            curX += 38;
        }
        curX += 8;

        // Divider 2
        const d2 = this.make.graphics({ add: true }).setDepth(202);
        d2.lineStyle(1, 0x8b6914, 0.5); d2.lineBetween(curX, bY + 8, curX, bY + bH - 8);
        curX += 10;

        // ─ Backpack ─
        this._sectionLabel(curX, bY + 6, 'BACKPACK');
        this.bpSlots = [];
        for (let i = 0; i < 5; i++) {
            const s = this._slot(curX + 14, slotY, 28, 0x333344, 201);
            this.bpSlots.push(s);
            this.addSlotTooltip(s.hit, () => this.getBpTooltipData(i));
            curX += 32;
        }

        // TAB hint (bottom right)
        this.add.text(GW - 8, bY + bH - 8, '[TAB] Open Inventory', {
            font: '9px Arial', fill: '#554422'
        }).setOrigin(1, 1).setDepth(203);
    }

    // ── Tooltip ────────────────────────────────────────────────────────
    _buildTooltip() {
        this.ttPanel = this.add.container(0, 0).setDepth(500).setVisible(false);
        this.ttBg    = this.add.rectangle(0, 0, 180, 80, 0x06060f, 0.97).setStrokeStyle(1, 0xc9a43e);
        this.ttName  = this.add.text(0, 0, '', { font: 'bold 12px Arial', fill: '#f0e0b0', align: 'center', wordWrap: {width: 166} }).setOrigin(0.5);
        this.ttSub   = this.add.text(0, 0, '', { font: '9px Arial',        fill: '#8b6914' }).setOrigin(0.5);
        this.ttBody  = this.add.text(0, 0, '', { font: '11px Arial',       fill: '#cccccc', align: 'center', wordWrap: {width: 166}, lineSpacing: 3 }).setOrigin(0.5);
        this.ttPanel.add([this.ttBg, this.ttName, this.ttSub, this.ttBody]);
    }

    // ── Boss bar ───────────────────────────────────────────────────────
    _buildBossBar() {
        const bw = 320;
        this.bossBarBg   = this.add.rectangle(GW / 2, 30, bw + 4, 24, 0x000000, 0.8).setDepth(200).setVisible(false);
        this.bossBarFill = this.add.rectangle(GW / 2 - bw / 2, 30, bw, 20, 0xaa1111).setOrigin(0, 0.5).setDepth(201).setVisible(false);
        this.bossBorder  = this.make.graphics({ add: true }).setDepth(202).setVisible(false);
        this.bossBorder.lineStyle(2, 0x8b6914, 1);
        this.bossBorder.strokeRect(GW / 2 - bw / 2 - 2, 20, bw + 4, 22);
        this.bossTxt = this.add.text(GW / 2, 30, 'THE BRIDGE GUARDIAN', {
            font: 'bold 12px Arial', fill: '#ffcc44', stroke: '#000', strokeThickness: 2
        }).setOrigin(0.5).setDepth(203).setVisible(false);
    }

    // ── Tooltip interaction ────────────────────────────────────────────
    addSlotTooltip(hit, dataFn) {
        hit.on('pointerover', () => {
            const data = dataFn();
            if (!data) { this.ttPanel.setVisible(false); return; }
            this.showTooltip(hit.x, hit.y - 30, data);
        });
        hit.on('pointerout', () => this.ttPanel.setVisible(false));
    }

    showTooltip(sx, sy, data) {
        const lines = [];
        if (data.stats) {
            for (const [stat, val] of Object.entries(data.stats)) {
                lines.push(formatFxDelta(stat, val));
            }
        }
        if (data.extra) lines.push(...data.extra);

        const lineH   = 15;
        const panelH  = 44 + lines.length * lineH;
        const panelW  = 180;

        this.ttBg.setSize(panelW, panelH);
        this.ttName.setText(data.name || '').setY(-panelH / 2 + 14);
        this.ttSub.setText(data.sub   || '').setY(-panelH / 2 + 28);
        this.ttBody.setText(lines.join('\n')).setY(-panelH / 2 + 38 + (lines.length * lineH) / 2);

        const px = clamp(sx, panelW / 2 + 4, GW - panelW / 2 - 4);
        const py = clamp(sy - panelH / 2, panelH / 2 + 4, GH - panelH / 2 - 100);
        this.ttPanel.setPosition(px, py).setVisible(true);
    }

    getWeaponTooltipData(idx) {
        const wid = this.gs.ps.weapons[idx];
        if (!wid) return null;
        const w = (this.gs.weaponData && this.gs.weaponData[wid]) || WEAPS[wid];
        if (!w) return null;
        return {
            name:  w.name,
            sub:   'Weapon',
            stats: {},
            extra: [
                `DMG: ${w.dmg}   Rate: ${w.rate}ms`,
                w.type !== 'melee' && w.pSpd ? `Proj speed: ${w.pSpd}` : null,
                w.cnt > 1 ? `×${w.cnt} projectiles` : null,
                w.pierce > 0 ? `Pierce: ${w.pierce}` : null,
                w.critBonus ? `+${(w.critBonus * 100) | 0}% bonus crit` : null
            ].filter(Boolean)
        };
    }

    getGearTooltipData(slot) {
        const item = this.gs.ps.equipment[slot];
        if (!item) return { name: `[${slot.toUpperCase()}]`, sub: 'Empty slot', stats: {}, extra: ['Open inventory to equip'] };
        return { name: item.name, sub: item.slot.toUpperCase(), stats: item.fx, extra: [] };
    }

    getBpTooltipData(idx) {
        const item = this.gs.ps.backpack && this.gs.ps.backpack[idx];
        if (!item) return null;
        return { name: item.name, sub: `${item.slot.toUpperCase()} (backpack)`, stats: item.fx, extra: [] };
    }

    // ── HUD update (called each frame) ────────────────────────────────
    updateHUD(d) {
        const ps = d.ps;

        // ─ Portrait bars ─
        const hpRatio = clamp(ps.hp / ps.maxHP, 0, 1);
        this.hpFill.displayWidth = 116 * hpRatio;
        this.hpFill.setFillStyle(hpRatio > 0.5 ? 0xcc1111 : hpRatio > 0.25 ? 0xdd6600 : 0xff2200);
        this.hpTxt.setText(`${Math.ceil(ps.hp)}/${ps.maxHP}`);

        const needed  = XP_BASE + (ps.lvl * XP_PER_LVL);
        this.xpFill.displayWidth = 116 * clamp(ps.xp / needed, 0, 1);
        this.lvlTxt.setText(`LV ${ps.lvl}`);
        this.coinTxt.setText(`⚙ ${ps.coins} gold`);

        // ─ Timer ─
        const m = Math.floor(d.remaining / 60);
        const s = Math.floor(d.remaining % 60);
        this.timerTxt.setText(`${m}:${String(s).padStart(2, '0')}`);
        this.timerTxt.setFill(d.remaining < 60 ? '#ff4444' : '#ffffff');
        this.killTxt.setText(`Kills: ${d.kills}`);

        // ─ Minimap ─
        this._updateMinimap();

        // ─ Weapon slots ─
        for (let i = 0; i < this.wepSlots.length; i++) {
            const sl  = this.wepSlots[i];
            const wid = ps.weapons[i];
            const w   = wid ? (this.gs.weaponData[wid] || WEAPS[wid]) : null;
            sl.icon.setFillStyle(w ? w.col : 0x1a1a28);
            sl.lbl.setText(w ? w.name.slice(0, 5) : '').setFill(w ? '#eeeedd' : '#555');
            sl.wid = wid || null;
        }

        // ─ Gear slots ─
        this.eqSlots.forEach(sl => {
            const eq = ps.equipment[sl.slot];
            sl.icon.setFillStyle(eq ? eq.col : 0x1a1a28);
            sl.lbl.setText(eq ? eq.name.slice(0, 4) : sl.slot[0].toUpperCase()).setFill(eq ? '#ddddaa' : '#555');
        });

        // ─ Backpack slots ─
        for (let i = 0; i < this.bpSlots.length; i++) {
            const sl   = this.bpSlots[i];
            const item = ps.backpack && ps.backpack[i];
            sl.icon.setFillStyle(item ? item.col : 0x111120);
            sl.lbl.setText(item ? item.name.slice(0, 4) : '').setFill(item ? '#aaddff' : '#333');
        }

        // ─ Boss bar ─
        const gs = this.gs;
        const showBoss = gs.bossSpawned && gs.boss && gs.boss.active && gs.bossData;
        this.bossBarBg.setVisible(showBoss);
        this.bossBarFill.setVisible(showBoss);
        this.bossBorder.setVisible(showBoss);
        this.bossTxt.setVisible(showBoss);
        if (showBoss) {
            this.bossBarFill.displayWidth = 320 * clamp(gs.bossData.hp / gs.bossData.maxHP, 0, 1);
        }
    }

    _updateMinimap() {
        const g   = this.minimapGfx;
        const mmX = this.mmX + 4, mmY = this.mmY + 4;
        const mmW = this.mmW - 8, mmH = this.mmH - 8;
        const sx  = mmW / WW, sy = mmH / WH;

        g.clear();

        // World ground
        g.fillStyle(0x1a2a1a, 1);
        g.fillRect(mmX, mmY, mmW, mmH);

        // River
        g.fillStyle(0x1a4a7a, 0.8);
        g.fillRect(mmX + RIVER_X * sx - 1, mmY, 3, mmH);

        // Camera viewport
        const cam = this.gs.cameras.main;
        g.lineStyle(1, 0xffffff, 0.3);
        g.strokeRect(mmX + cam.scrollX * sx, mmY + cam.scrollY * sy, GW * sx, GH * sy);

        // Enemies (red dots)
        g.fillStyle(0xff3333, 0.7);
        this.gs.enemies.children.iterate(e => {
            if (!e || !e.active) return;
            g.fillRect(mmX + e.x * sx - 1, mmY + e.y * sy - 1, 2, 2);
        });

        // Shrines (if any)
        if (SHRINE_POSITIONS) {
            g.fillStyle(0xcc4400, 0.8);
            SHRINE_POSITIONS.forEach(sh => {
                g.fillRect(mmX + sh.x * sx - 1, mmY + sh.y * sy - 1, 3, 3);
            });
        }

        // Portal (if open)
        if (this.gs.portalOpen) {
            g.fillStyle(0x8844ff, 1);
            g.fillRect(mmX + PORTAL_X * sx - 2, mmY + PORTAL_Y * sy - 2, 4, 4);
        }

        // Player (white dot, on top)
        const pl = this.gs.player;
        g.fillStyle(0xffffff, 1);
        g.fillRect(mmX + pl.x * sx - 2, mmY + pl.y * sy - 2, 4, 4);
    }
}

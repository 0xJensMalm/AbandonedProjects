// ═══════════════════════════════════════════════════════════════════
// CHEST REVEAL SCENE — 3-Item picker with comparison + backpack
// ═══════════════════════════════════════════════════════════════════

class ChestRevealScene extends Phaser.Scene {
    constructor() {
        super('ChestReveal');
    }

    init(data) {
        this.rar      = data.rar;
        this.items    = data.items;   // 3 item objects
        this.coins    = data.coins;
        this.gs       = data.gs;
        this.resolved = 0;
    }

    create() {
        const rarCol = RAR_COL[this.rar];

        // Dim overlay
        this.add.rectangle(GW / 2, GH / 2, GW, GH, 0x000000, 0.65)
            .setDepth(500).setInteractive();

        // Title
        this.add.text(GW / 2, 36, 'CHEST OPENED!', {
            font: 'bold 26px Arial', fill: colorStr(rarCol),
            stroke: '#000', strokeThickness: 4
        }).setOrigin(0.5).setDepth(510);

        this.add.text(GW / 2, 60, this.rar.toUpperCase() + ' CHEST', {
            font: 'bold 11px Arial', fill: colorStr(rarCol)
        }).setOrigin(0.5).setDepth(510);

        // Coins
        if (this.coins > 0) {
            this.gs.ps.coins += this.coins;
            this.add.text(GW / 2, 78, `+${this.coins} coins`, {
                font: 'bold 13px Arial', fill: '#ffdd44'
            }).setOrigin(0.5).setDepth(510);
        }

        // Item cards — spread across width
        const sp = GW / 4;
        const cardY = GH / 2 + 30;  // vertical center of card
        this.items.forEach((item, i) => {
            this.createItemCard(item, sp * (i + 1), cardY, i);
        });

        // Backpack status
        const bpCount = this.gs.ps.backpack.length;
        this.bpText = this.add.text(GW / 2, GH - 34, `Backpack: ${bpCount}/5`, {
            font: 'bold 10px Arial',
            fill: bpCount >= 5 ? '#ff6666' : '#888888'
        }).setOrigin(0.5).setDepth(510);

        // Skip
        const skipBtn = this.add.text(GW / 2, GH - 16, 'Skip All  [ESC]', {
            font: '9px Arial', fill: '#555', fontStyle: 'italic'
        }).setOrigin(0.5).setDepth(510).setInteractive({useHandCursor: true});
        skipBtn.on('pointerover', () => skipBtn.setFill('#aaa'));
        skipBtn.on('pointerout',  () => skipBtn.setFill('#555'));
        skipBtn.on('pointerdown', () => this.closeScene());
        this.input.keyboard.on('keydown-ESC', () => this.closeScene());
    }

    // ── CARD CREATION ──
    createItemCard(item, x, y, idx) {
        const rarCol  = RAR_COL[this.rar];
        const isWeapon = item.slot === 'weapon';
        const cw = 175, ch = 310;

        // Background
        const cardBg = this.add.rectangle(x, y, cw, ch, 0x080818, 0.96)
            .setStrokeStyle(2, rarCol)
            .setDepth(510).setAlpha(0).setScale(0.85)
            .setInteractive({useHandCursor: false});

        const els = [];  // all elements belonging to this card

        // ── HEADER ──
        const slotLabel = isWeapon ? '⚔ WEAPON' : item.slot.toUpperCase();
        const slotT = this.add.text(x, y - ch / 2 + 14, slotLabel, {
            font: 'bold 9px Arial', fill: isWeapon ? '#ffcc44' : '#8B6914'
        }).setOrigin(0.5).setDepth(512).setAlpha(0);

        const nameT = this.add.text(x, y - ch / 2 + 32, item.name, {
            font: 'bold 12px Arial', fill: colorStr(item.col),
            wordWrap: {width: cw - 14}, align: 'center'
        }).setOrigin(0.5).setDepth(512).setAlpha(0);

        // Header divider
        const hDivG = this.make.graphics({add: true}).setDepth(511).setAlpha(0);
        hDivG.lineStyle(1, rarCol, 0.25);
        hDivG.lineBetween(x - cw / 2 + 8, y - ch / 2 + 48, x + cw / 2 - 8, y - ch / 2 + 48);

        els.push(slotT, nameT, hDivG);

        // ── ITEM STATS ──
        let statY = y - ch / 2 + 62;

        if (isWeapon) {
            // Show weapon stats for weapon items
            const w = WEAPS[item.weaponId];
            if (w) {
                const wLines = [
                    {t: `Type: ${w.type}`,      c: '#aaaaff'},
                    {t: `Damage: ${w.dmg}`,      c: '#ff9966'},
                    {t: `Fire rate: ${w.rate}ms`, c: '#88ffaa'},
                    {t: `Range: ${w.range || w.aoe || '-'}`, c: '#ffddaa'},
                ];
                if (w.cnt > 1)    wLines.push({t: `Projectiles: ${w.cnt}`, c: '#ddddff'});
                if (w.pierce > 0) wLines.push({t: `Pierce: ${w.pierce}`,  c: '#ccccff'});
                if (w.kb > 0)     wLines.push({t: `Knockback: ${w.kb}`,   c: '#ffaaaa'});
                if (item.desc)    wLines.push({t: item.desc, c: '#888'});

                wLines.forEach(ln => {
                    const t = this.add.text(x, statY, ln.t, {
                        font: '10px Arial', fill: ln.c, align: 'center'
                    }).setOrigin(0.5).setDepth(512).setAlpha(0);
                    els.push(t);
                    statY += 15;
                });
            }
        } else {
            // Equipment stats
            for (const [stat, val] of Object.entries(item.fx)) {
                const txt = formatFxDelta(stat, val);
                const col = val > 0 ? '#88ff88' : '#ff8888';
                const t = this.add.text(x, statY, txt, {
                    font: '10px Arial', fill: col, align: 'center'
                }).setOrigin(0.5).setDepth(512).setAlpha(0);
                els.push(t);
                statY += 15;
            }
        }

        // ── COMPARISON SECTION (equipment only) ──
        if (!isWeapon) {
            const currentItem = this.gs.ps.equipment[item.slot];

            const cDivG = this.make.graphics({add: true}).setDepth(511).setAlpha(0);
            cDivG.lineStyle(1, 0x556677, 0.5);
            cDivG.lineBetween(x - cw / 2 + 8, statY + 6, x + cw / 2 - 8, statY + 6);
            els.push(cDivG);
            statY += 14;

            // Header: "NEW SLOT" or "Replaces [name]"
            const vsLabel = currentItem
                ? `Replaces: ${currentItem.name}`
                : 'New slot (empty)';
            const vsCol = currentItem ? '#aaaacc' : '#44ccaa';
            const vsT = this.add.text(x, statY, vsLabel, {
                font: 'bold 9px Arial', fill: vsCol
            }).setOrigin(0.5).setDepth(512).setAlpha(0);
            els.push(vsT);
            statY += 14;

            // Stat comparison: show each changed stat as "Stat: was → new"
            const allStats = new Set([
                ...Object.keys(item.fx),
                ...(currentItem ? Object.keys(currentItem.fx) : [])
            ]);
            for (const stat of allStats) {
                const newVal = item.fx[stat] || 0;
                const oldVal = currentItem ? (currentItem.fx[stat] || 0) : 0;
                const delta  = newVal - oldVal;
                if (delta === 0) continue;

                const col    = delta > 0 ? '#55ee55' : '#ee5555';
                const arrow  = delta > 0 ? '▲' : '▼';
                // Format: "Armor: +1 → +3"
                const oldStr = oldVal !== 0 ? formatFxDelta(stat, oldVal) : '—';
                const newStr = formatFxDelta(stat, newVal);
                const label  = statShortName(stat);
                const dT     = this.add.text(x, statY,
                    `${arrow} ${label}: ${oldStr} → ${newStr}`, {
                        font: '9px Arial', fill: col
                    }).setOrigin(0.5).setDepth(512).setAlpha(0);
                els.push(dT);
                statY += 13;
            }
        } else {
            // For weapon items, show ownership status
            const owned = this.gs.ps.weapons.includes(item.weaponId);
            const full  = this.gs.ps.weapons.length >= 3 && !owned;
            const statusT = this.add.text(x, statY + 6, owned ? '✓ Already owned' : (full ? '✗ Weapon slots full' : '✓ Can pick up'), {
                font: '9px Arial', fill: owned ? '#ffaa44' : (full ? '#ff4444' : '#44ff44')
            }).setOrigin(0.5).setDepth(512).setAlpha(0);
            els.push(statusT);
            statY += 20;
        }

        // ── BUTTONS ──
        const btnW  = cw - 22;
        const btnY0 = y + ch / 2 - 92;   // first button top

        // EQUIP / PICK UP
        const equipLbl = isWeapon ? 'PICK UP' : 'EQUIP';
        const equipBg  = this.add.rectangle(x, btnY0, btnW, 22, 0x226622, 0.9)
            .setStrokeStyle(1, 0x44cc44).setDepth(511).setAlpha(0)
            .setInteractive({useHandCursor: true});
        const equipT   = this.add.text(x, btnY0, equipLbl, {
            font: 'bold 10px Arial', fill: '#44ff44'
        }).setOrigin(0.5).setDepth(512).setAlpha(0);

        equipBg.on('pointerover', () => equipBg.setFillStyle(0x338833));
        equipBg.on('pointerout',  () => equipBg.setFillStyle(0x226622, 0.9));
        equipBg.on('pointerdown', () => {
            if (isWeapon) {
                const result = this.gs.equipWeapon(item.weaponId);
                if (result === 'owned') {
                    this.flashButton(equipT, 'OWNED!', '#ffaa44');
                    return;
                }
                if (result === 'full') {
                    this.flashButton(equipT, 'SLOTS FULL', '#ff4444');
                    return;
                }
                // 'added' — success
            } else {
                const old = this.gs.equipItem(item);
                if (old && typeof old === 'object' && this.gs.ps.backpack.length < 5) {
                    this.gs.addToBackpack(old);
                }
            }
            this.resolveCard(cardBg, els, equipBg, equipT, bpBg, bpT, dropBg, dropT);
        });

        // BACKPACK
        const bpBg = this.add.rectangle(x, btnY0 + 28, btnW, 22, 0x224477, 0.9)
            .setStrokeStyle(1, 0x4488cc).setDepth(511).setAlpha(0)
            .setInteractive({useHandCursor: true});
        const bpT  = this.add.text(x, btnY0 + 28, 'BACKPACK', {
            font: 'bold 10px Arial', fill: '#44aaff'
        }).setOrigin(0.5).setDepth(512).setAlpha(0);

        bpBg.on('pointerover', () => bpBg.setFillStyle(0x3366aa));
        bpBg.on('pointerout',  () => bpBg.setFillStyle(0x224477, 0.9));
        bpBg.on('pointerdown', () => {
            if (isWeapon) {
                this.flashButton(bpT, 'N/A', '#ff4444');
                return;
            }
            if (this.gs.ps.backpack.length >= 5) {
                this.flashButton(bpT, 'FULL!', '#ff4444');
                return;
            }
            this.gs.addToBackpack(item);
            this.updateBpText();
            this.resolveCard(cardBg, els, equipBg, equipT, bpBg, bpT, dropBg, dropT);
        });

        // DROP
        const dropBg = this.add.rectangle(x, btnY0 + 56, btnW, 22, 0x442222, 0.9)
            .setStrokeStyle(1, 0x884444).setDepth(511).setAlpha(0)
            .setInteractive({useHandCursor: true});
        const dropT  = this.add.text(x, btnY0 + 56, 'DROP', {
            font: 'bold 10px Arial', fill: '#aa6666'
        }).setOrigin(0.5).setDepth(512).setAlpha(0);

        dropBg.on('pointerover', () => dropBg.setFillStyle(0x663333));
        dropBg.on('pointerout',  () => dropBg.setFillStyle(0x442222, 0.9));
        dropBg.on('pointerdown', () => {
            this.resolveCard(cardBg, els, equipBg, equipT, bpBg, bpT, dropBg, dropT);
        });

        // ── ANIMATE IN ──
        const allEls = [cardBg, ...els, equipBg, equipT, bpBg, bpT, dropBg, dropT];
        this.tweens.add({
            targets: allEls,
            alpha: 1,
            duration: 280 + idx * 90,
            ease: 'Power2'
        });
        this.tweens.add({
            targets: cardBg,
            scaleX: 1, scaleY: 1,
            duration: 280 + idx * 90,
            ease: 'Back.easeOut'
        });
    }

    flashButton(textObj, msg, col) {
        const orig = textObj.text;
        const origCol = textObj.style.fill;
        textObj.setText(msg).setFill(col);
        this.time.delayedCall(900, () => {
            if (textObj && textObj.active) textObj.setText(orig).setFill(origCol);
        });
    }

    resolveCard(cardBg, els, ...btnEls) {
        const allEls = [cardBg, ...els, ...btnEls];
        this.tweens.add({
            targets: allEls,
            alpha: 0,
            scaleX: 0.82, scaleY: 0.82,
            duration: 180,
            onComplete: () => allEls.forEach(e => { if (e && e.destroy) e.destroy(); })
        });
        this.resolved++;
        if (this.resolved >= 3) {
            this.time.delayedCall(250, () => this.closeScene());
        }
    }

    updateBpText() {
        const n = this.gs.ps.backpack.length;
        this.bpText.setText(`Backpack: ${n}/5`).setFill(n >= 5 ? '#ff6666' : '#888888');
    }

    closeScene() {
        this.scene.resume('Game');
        this.scene.stop();
    }
}

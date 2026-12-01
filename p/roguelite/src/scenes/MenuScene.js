// ═══════════════════════════════════════════════════════════════════
// MENU SCENE — Pixel-art background with invisible button overlays
//
// Uses Phaser's own loader (preload) to load menu_bg.jpg so that
// WebGL can upload it as a texture without CORS errors.
// Falls back to a generated star-field UI if the file is missing.
// ═══════════════════════════════════════════════════════════════════

class MenuScene extends Phaser.Scene {
    constructor() {
        super('Menu');
    }

    create() {
        this.cameras.main.setBackgroundColor(0x000000);

        // WebGL + file:// protocol taints any external image, making it
        // impossible to upload as a texture.  Always use the procedural
        // fallback — it looks good and works everywhere.
        this._buildFallback();
    }

    // ─────────────────────────────────────────────────────────────────
    // Procedural menu UI
    // ─────────────────────────────────────────────────────────────────
    _buildFallback() {
        this.cameras.main.setBackgroundColor(0x04040e);

        // Animated star particles
        for (let i = 0; i < 40; i++) {
            const s = this.add.image(rI(0, GW), rI(0, GH), 'particle')
                .setAlpha(rI(5, 35) / 100)
                .setScale(rI(3, 12) / 10);
            this.tweens.add({
                targets: s, y: s.y - rI(30, 80), alpha: 0,
                duration: rI(3000, 7000), repeat: -1, yoyo: true,
                delay: rI(0, 4000)
            });
        }

        // Decorative border
        const brd = this.make.graphics({ add: true });
        brd.lineStyle(2, 0x8b6914, 0.5); brd.strokeRect(20, 20, GW - 40, GH - 40);
        brd.lineStyle(1, 0x4a3a14, 0.4); brd.strokeRect(24, 24, GW - 48, GH - 48);

        // Title
        this.add.text(GW / 2, 100, "BONECRUSHER'S", {
            font: 'bold 48px Arial', fill: '#c9a43e', stroke: '#000', strokeThickness: 5
        }).setOrigin(0.5);
        this.add.text(GW / 2, 152, 'PATH', {
            font: 'bold 64px Arial', fill: '#e0c060', stroke: '#000', strokeThickness: 6
        }).setOrigin(0.5);

        // Subtitle divider
        const sdg = this.make.graphics({ add: true });
        sdg.lineStyle(1, 0x8b6914, 0.6);
        sdg.lineBetween(GW / 2 - 180, 200, GW / 2 - 20, 200);
        sdg.lineBetween(GW / 2 + 20, 200, GW / 2 + 180, 200);
        this.add.text(GW / 2, 200, '⚔', { font: '16px Arial', fill: '#8b6914' }).setOrigin(0.5);

        this.add.text(GW / 2, 222, 'A Roguelite of Knockback & Conquest', {
            font: '14px Arial', fill: '#6b5a3a'
        }).setOrigin(0.5);

        // Buttons
        this._rpgButton(GW / 2, 310, 'PLAY',    240, 52, true,  () => this.scene.start('CharSelect'));
        this._rpgButton(GW / 2, 378, 'OPTIONS', 200, 40, false, () => this._showComingSoon('OPTIONS'));
        this._rpgButton(GW / 2, 428, 'UNLOCKS', 200, 40, false, () => this._showComingSoon('UNLOCKS'));

        // Version / instructions
        this.add.text(GW / 2, GH - 28, 'WASD / Arrow Keys to move   ·   Weapons fire automatically', {
            font: '11px Arial', fill: '#3a2a14'
        }).setOrigin(0.5);
        this.add.text(GW / 2, GH - 12, 'Press TAB during gameplay to open inventory', {
            font: '10px Arial', fill: '#2a1a0a'
        }).setOrigin(0.5);
    }

    _rpgButton(x, y, label, w, h, isPrimary, action) {
        const bg0   = isPrimary ? 0x0d1a0d : 0x0d0d1a;
        const bg1   = isPrimary ? 0x142814 : 0x141428;
        const brdCol = isPrimary ? 0x448844 : 0x445588;
        const txtCol = isPrimary ? '#66dd66' : '#8888cc';
        const size   = isPrimary ? 'bold 22px Arial' : 'bold 14px Arial';

        const btn = this.add.rectangle(x, y, w, h, bg0).setInteractive({ useHandCursor: true });
        const brd = this.make.graphics({ add: true });
        brd.lineStyle(2, brdCol, 0.8); brd.strokeRect(x - w / 2, y - h / 2, w, h);
        brd.lineStyle(1, 0x8b6914, 0.3); brd.strokeRect(x - w / 2 + 2, y - h / 2 + 2, w - 4, h - 4);

        this.add.text(x, y, label, { font: size, fill: txtCol, stroke: '#000', strokeThickness: 2 }).setOrigin(0.5).setDepth(1);

        btn.on('pointerover',  () => btn.setFillStyle(bg1));
        btn.on('pointerout',   () => btn.setFillStyle(bg0));
        btn.on('pointerdown',  () => this.time.delayedCall(80, action));
    }

    // ─────────────────────────────────────────────────────────────────
    // "Coming Soon" modal
    // ─────────────────────────────────────────────────────────────────
    _showComingSoon(title) {
        if (this.modalOpen) return;
        this.modalOpen = true;

        const overlay = this.add.rectangle(GW / 2, GH / 2, GW, GH, 0x000000, 0.55)
            .setDepth(50).setInteractive();
        const box = this.add.rectangle(GW / 2, GH / 2, 280, 120, 0x0d0d22, 0.97)
            .setStrokeStyle(2, 0x8B6914).setDepth(51);
        const titleT = this.add.text(GW / 2, GH / 2 - 26, title, {
            font: 'bold 20px Arial', fill: '#ffcc44'
        }).setOrigin(0.5).setDepth(52);
        const bodyT = this.add.text(GW / 2, GH / 2 + 4, 'Coming Soon', {
            font: '14px Arial', fill: '#888'
        }).setOrigin(0.5).setDepth(52);
        const closeT = this.add.text(GW / 2, GH / 2 + 32, '[ Click anywhere to close ]', {
            font: '9px Arial', fill: '#555', fontStyle: 'italic'
        }).setOrigin(0.5).setDepth(52);

        const dismiss = () => {
            [overlay, box, titleT, bodyT, closeT].forEach(e => e.destroy());
            this.modalOpen = false;
        };
        overlay.on('pointerdown', dismiss);
        box.setInteractive().on('pointerdown', dismiss);
    }
}

// ═══════════════════════════════════════════════════════════════════
// SHRINE SYSTEM — Satanic shrines scattered across the world
//
// Shrines are optional challenge encounters. When the player stands
// near one and presses E, a wave of enemies spawns and all XP drops
// are multiplied for SHRINE_WAVE_DURATION seconds.
//
// Config in constants.js: SHRINE_POSITIONS, SHRINE_ACTIVATE_RANGE,
//                         SHRINE_WAVE_DURATION
// ═══════════════════════════════════════════════════════════════════

class ShrineSystem {
    constructor(scene) {
        this.scene   = scene;
        this.shrines = [];
    }

    // Place all shrine sprites in the world. Call from GameScene.create().
    init() {
        const s = this.scene;
        SHRINE_POSITIONS.forEach(cfg => {
            // Stone pillar sprite
            const sprite = s.add.image(cfg.x, cfg.y, 'shrine').setDepth(3);

            // Pulsing glow behind pillar
            const glow = s.add.image(cfg.x, cfg.y + 4, 'shrine_glow').setDepth(2).setAlpha(0.35);
            s.tweens.add({
                targets: glow, alpha: 0.85,
                duration: 1200 + rI(0, 400),
                yoyo: true, repeat: -1, ease: 'Sine.easeInOut'
            });

            // Interaction prompt (hidden until player is close)
            const prompt = s.add.text(cfg.x, cfg.y - 38, '[E] Invoke Shrine', {
                font: 'bold 11px Arial', fill: '#ff9944',
                stroke: '#000', strokeThickness: 2
            }).setOrigin(0.5).setDepth(20).setVisible(false);

            this.shrines.push({
                sprite, glow, prompt,
                x: cfg.x, y: cfg.y,
                wave: cfg.wave,
                xpBonus: cfg.xpBonus,
                used: false
            });
        });
    }

    // Called every frame. Returns the nearest in-range shrine, or null.
    update() {
        const s  = this.scene;
        const px = s.player.x, py = s.player.y;
        let nearShrine = null;

        this.shrines.forEach(sh => {
            if (sh.used) return;
            const inRange = d2(px, py, sh.x, sh.y) < SHRINE_ACTIVATE_RANGE;
            sh.prompt.setVisible(inRange);
            if (inRange) nearShrine = sh;
        });

        return nearShrine;
    }

    // Activate a shrine: spawn wave, apply XP bonus, visual feedback.
    tryActivate(shrine) {
        if (!shrine || shrine.used) return;
        shrine.used = true;
        shrine.prompt.setVisible(false);

        // Change shrine appearance to "consumed"
        shrine.sprite.setTint(0xcc2200);
        shrine.glow.setTint(0xff4400);

        const s = this.scene;

        // Spawn enemy wave around the shrine
        for (let i = 0; i < shrine.wave; i++) {
            const ang  = (i / shrine.wave) * Math.PI * 2;
            const dist = 100 + Math.random() * 80;
            s.spawn.createEnemy(
                'skeleton', ENE.skeleton,
                shrine.x + Math.cos(ang) * dist,
                shrine.y + Math.sin(ang) * dist,
                s.elapsed
            );
        }

        // Apply XP multiplier
        s.shrineXpMult = shrine.xpBonus;
        s.time.delayedCall(SHRINE_WAVE_DURATION * 1000, () => {
            if (s.shrineXpMult === shrine.xpBonus) s.shrineXpMult = 1.0;
        });

        // Screen-space announcement banner
        const wx = s.cameras.main.scrollX + GW / 2;
        const wy = s.cameras.main.scrollY + GH / 2;
        const banner = s.add.text(
            wx, wy - 30,
            `⛧  SHRINE INVOKED — XP ×${shrine.xpBonus}  ⛧`,
            { font: 'bold 22px Arial', fill: '#ff6622', stroke: '#000', strokeThickness: 4 }
        ).setOrigin(0.5).setDepth(200);
        s.tweens.add({
            targets: banner, alpha: 0, y: banner.y - 60,
            duration: 2500, onComplete: () => banner.destroy()
        });

        s.safeShake(200, 0.002);
    }
}

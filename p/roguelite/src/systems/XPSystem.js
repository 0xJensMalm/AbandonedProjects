// ═══════════════════════════════════════════════════════════════════
// XP SYSTEM — Orb magnetism, collection, and level-up
//
// Shrine XP multiplier is applied here via scene.shrineXpMult.
// ═══════════════════════════════════════════════════════════════════

class XPSystem {
    constructor(scene) {
        this.scene = scene;
    }

    // Called every frame from GameScene.update()
    update(dt) {
        const s  = this.scene;
        const px = s.player.x, py = s.player.y;

        s.xpOrbs.children.iterate(orb => {
            if (!orb || !orb.active) return;
            const dd = d2(orb.x, orb.y, px, py);

            // Magnet attraction
            if (dd < s.ps.magR) {
                const a   = Math.atan2(py - orb.y, px - orb.x);
                const spd = MAGNET_SPD * (1 - dd / s.ps.magR + 0.3);
                orb.x += Math.cos(a) * spd * dt;
                orb.y += Math.sin(a) * spd * dt;
            }

            // Collect
            if (dd < 16) {
                const xpMult = s.shrineXpMult || 1;
                const gained = orb.xpVal * (s.ps.xpGain + 1) * xpMult;
                s.ps.xp += gained;
                const needed = XP_BASE + (s.ps.lvl * XP_PER_LVL);
                if (s.ps.xp >= needed) {
                    s.ps.xp -= needed;
                    s.ps.lvl++;
                    this.levelUp();
                }
                orb.destroy();
            }
        });
    }

    levelUp() {
        const s = this.scene;
        s.cameras.main.flash(200, 255, 255, 200);
        const ring = s.add.circle(s.player.x, s.player.y, 10, 0xffcc00, 0.5).setDepth(20);
        s.tweens.add({
            targets: ring, scaleX: 8, scaleY: 8, alpha: 0,
            duration: 500, onComplete: () => ring.destroy()
        });
        s.scene.pause();
        s.scene.launch('LevelUp', {gs: s});
    }
}

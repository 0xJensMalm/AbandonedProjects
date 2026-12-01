// ═══════════════════════════════════════════════════════════════════
// BOOT SCENE — Generate all textures
// ═══════════════════════════════════════════════════════════════════

class BootScene extends Phaser.Scene {
    constructor() {
        super('Boot');
    }

    create() {
        const mk = (key, w, h, col, border) => {
            const g = this.make.graphics({add: false});
            if (border) {
                g.lineStyle(2, border, 1);
                g.strokeRect(1, 1, w - 2, h - 2);
            }
            g.fillStyle(col, 1);
            g.fillRect(border ? 2 : 0, border ? 2 : 0, border ? w - 4 : w, border ? h - 4 : h);
            g.generateTexture(key, w, h);
            g.destroy();
        };

        // Player textures
        Object.values(CHARS).forEach(c => {
            mk('char_' + c.id, 20, 24, c.col, 0xffffff);
        });

        // Enemy textures
        Object.values(ENE).forEach(e => {
            mk('ene_' + e.id, e.w, e.h, e.col);
        });
        mk('boss', 32, 36, BOSS_CFG.col, 0xff0000);

        // Projectile textures
        mk('proj_arrow', 10, 4, 0xCD853F);
        mk('proj_dagger', 8, 4, 0xeeddcc);
        mk('proj_hammer', 14, 14, 0xffcc00, 0xcc9900);
        mk('proj_enemy', 6, 6, 0xffaa00);

        // XP orb
        const g2 = this.make.graphics({add: false});
        g2.fillStyle(0xffee44, 1);
        g2.fillCircle(5, 5, 5);
        g2.generateTexture('xporb', 10, 10);
        g2.destroy();

        // Chest textures
        Object.entries(RAR_COL).forEach(([r, c]) => {
            const g = this.make.graphics({add: false});
            g.fillStyle(0x8B4513, 1);
            g.fillRect(0, 0, 16, 14);
            g.fillStyle(c, 1);
            g.fillRect(2, 2, 12, 4);
            g.fillStyle(0xffdd00, 1);
            g.fillRect(6, 6, 4, 4);
            g.generateTexture('chest_' + r, 16, 14);
            g.destroy();
        });

        // Melee slash arc
        const g3 = this.make.graphics({add: false});
        g3.fillStyle(0xffffff, 0.6);
        g3.slice(40, 40, 38, -Math.PI / 3, Math.PI / 3, false);
        g3.fillPath();
        g3.generateTexture('slash_arc', 80, 80);
        g3.destroy();

        // AoE circle
        const g4 = this.make.graphics({add: false});
        g4.fillStyle(0x88cc44, 0.15);
        g4.fillCircle(80, 80, 80);
        g4.lineStyle(1, 0x88cc44, 0.3);
        g4.strokeCircle(80, 80, 80);
        g4.generateTexture('aoe_circle', 160, 160);
        g4.destroy();

        // Particle
        const g5 = this.make.graphics({add: false});
        g5.fillStyle(0xffffff, 1);
        g5.fillCircle(3, 3, 3);
        g5.generateTexture('particle', 6, 6);
        g5.destroy();

        // Bridge
        const g6 = this.make.graphics({add: false});
        g6.fillStyle(0x8B6914, 1);
        g6.fillRect(0, 0, 200, 120);
        for (let i = 0; i < 10; i++) {
            g6.fillStyle(0x6B4914, 1);
            g6.fillRect(0, i * 12, 200, 2);
        }
        g6.fillStyle(0x5a3a0a, 1);
        g6.fillRect(0, 0, 10, 120);
        g6.fillRect(190, 0, 10, 120);
        g6.fillStyle(0x4a2a00, 1);
        for (let i = 0; i < 5; i++) {
            g6.fillRect(i * 40 + 10, 0, 4, 120);
        }
        g6.generateTexture('bridge', 200, 120);
        g6.destroy();

        // Tree
        const g7 = this.make.graphics({add: false});
        g7.fillStyle(0x3a2a1a, 1);
        g7.fillRect(10, 20, 6, 14);
        g7.fillStyle(0x1a5a1a, 1);
        g7.fillCircle(13, 12, 12);
        g7.fillStyle(0x1a6a1a, 0.7);
        g7.fillCircle(13, 8, 9);
        g7.generateTexture('tree', 26, 34);
        g7.destroy();

        // Rock
        const g8 = this.make.graphics({add: false});
        g8.fillStyle(0x666666, 1);
        g8.fillRoundedRect(0, 4, 20, 12, 4);
        g8.fillStyle(0x777777, 1);
        g8.fillRoundedRect(2, 2, 16, 10, 3);
        g8.generateTexture('rock', 20, 16);
        g8.destroy();

        // ── New enemy textures ─────────────────────────────────────────

        // Wraith — dark purple body with translucent inner glow
        const gW = this.make.graphics({add: false});
        gW.fillStyle(0x9933cc, 0.9);
        gW.fillRect(0, 0, 12, 16);
        gW.fillStyle(0xcc88ff, 0.5);
        gW.fillRect(2, 2, 8, 10);
        gW.generateTexture('ene_wraith', 12, 16);
        gW.destroy();

        // Bone Shield — light gray body, white shield-front stripe
        const gBS = this.make.graphics({add: false});
        gBS.fillStyle(0xaaaaaa, 1);
        gBS.fillRect(0, 0, 22, 24);
        gBS.fillStyle(0xffffff, 0.6);
        gBS.fillRect(0, 4, 5, 16);   // shield face (left side)
        gBS.fillStyle(0x888888, 1);
        gBS.fillRect(17, 0, 5, 24);  // dark back
        gBS.generateTexture('ene_boneshield', 22, 24);
        gBS.destroy();

        // Plague Hound — brown, low profile, green eye
        const gH = this.make.graphics({add: false});
        gH.fillStyle(0x886622, 1);
        gH.fillRect(0, 2, 12, 8);   // body
        gH.fillRect(2, 0, 8, 4);    // head
        gH.fillStyle(0x44cc44, 1);
        gH.fillRect(3, 1, 2, 2);    // eye
        gH.generateTexture('ene_hound', 12, 12);
        gH.destroy();

        // ── Shrine textures ────────────────────────────────────────────

        // Shrine — dark stone pillar with rune marks
        const gSh = this.make.graphics({add: false});
        gSh.fillStyle(0x2a2a3a, 1);
        gSh.fillRect(6, 0, 20, 48);      // main pillar
        gSh.fillRect(0, 40, 32, 8);      // base
        gSh.fillStyle(0xcc2200, 0.8);    // rune marks
        gSh.fillRect(11, 8,  4, 4);
        gSh.fillRect(17, 16, 4, 4);
        gSh.fillRect(11, 24, 4, 4);
        gSh.fillRect(17, 32, 4, 4);
        gSh.fillStyle(0x440000, 0.4);    // shadow side
        gSh.fillRect(22, 0, 4, 40);
        gSh.generateTexture('shrine', 32, 48);
        gSh.destroy();

        // Shrine glow — soft red/orange radial effect
        const gSG = this.make.graphics({add: false});
        gSG.fillStyle(0xff4400, 0.18);
        gSG.fillCircle(28, 28, 28);
        gSG.fillStyle(0xff6600, 0.10);
        gSG.fillCircle(28, 28, 18);
        gSG.generateTexture('shrine_glow', 56, 56);
        gSG.destroy();

        // ── Portal textures ────────────────────────────────────────────

        // Portal — layered ellipses in purple/cyan
        const gP = this.make.graphics({add: false});
        gP.fillStyle(0x220066, 0.9);
        gP.fillEllipse(40, 40, 80, 60);
        gP.fillStyle(0x6600cc, 0.7);
        gP.fillEllipse(40, 40, 60, 44);
        gP.fillStyle(0xaa44ff, 0.5);
        gP.fillEllipse(40, 40, 38, 28);
        gP.fillStyle(0x00eeff, 0.6);
        gP.fillEllipse(40, 40, 20, 14);
        gP.generateTexture('portal', 80, 80);
        gP.destroy();

        // Portal glow — wide soft cyan/purple halo
        const gPG = this.make.graphics({add: false});
        gPG.fillStyle(0x6600cc, 0.15);
        gPG.fillCircle(60, 60, 60);
        gPG.fillStyle(0x00ccff, 0.10);
        gPG.fillCircle(60, 60, 40);
        gPG.generateTexture('portal_glow', 120, 120);
        gPG.destroy();

        this.scene.start('Menu');
    }
}

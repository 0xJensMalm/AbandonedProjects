// ═══════════════════════════════════════════════════════════════════
// BOSS SYSTEM — Bridge Guardian spawn and AI
//
// Phase 1: melee + charge attacks
// Phase 2 (< 50% HP): faster attacks, spawns skeleton adds every 3 s
//
// On death: calls scene.spawnPortal() instead of endGame() so the
// player must walk into the portal to complete the zone.
// ═══════════════════════════════════════════════════════════════════

class BossSystem {
    constructor(scene) {
        this.scene = scene;
    }

    spawnBoss() {
        const s = this.scene;
        if (s.bossSpawned) return;
        s.bossSpawned = true;

        const bx = BOSS_X + 100, by = WH / 2;
        s.boss = s.enemies.create(bx, by, 'boss').setDepth(11).setScale(1);
        s.boss.setBounce(0.1);
        s.boss.setDrag(200);
        s.boss.body.setMaxVelocity(200);

        s.bossData = {
            hp: BOSS_CFG.hp, maxHP: BOSS_CFG.hp,
            phase2: false, chargeCd: 0, atkCd: 0, spawnCd: 0
        };
        s.enemyData.set(s.boss, {
            id: 'boss', hp: BOSS_CFG.hp, maxHP: BOSS_CFG.hp,
            spd: BOSS_CFG.spd, dmg: BOSS_CFG.dmg, xp: BOSS_CFG.xp,
            beh: 'boss', atkR: BOSS_CFG.atkR, atkRate: BOSS_CFG.atkRate,
            col: BOSS_CFG.col, shieldBlock: 0, teleCd: 0, lastHitWeapon: null
        });

        const label = s.add.text(bx, by - 50, 'THE BRIDGE GUARDIAN', {
            font: 'bold 20px Arial', fill: '#ff4444', stroke: '#000', strokeThickness: 3
        }).setOrigin(0.5).setDepth(100);
        s.tweens.add({
            targets: label, alpha: 0, y: by - 80,
            duration: 3000, onComplete: () => label.destroy()
        });
        s.safeShake(200, 0.003);
    }

    update(dt) {
        const s = this.scene;
        if (!s.boss || !s.boss.active) return;
        const bd = s.bossData;
        const ed = s.enemyData.get(s.boss);
        if (!ed) return;
        bd.hp = ed.hp;

        const px  = s.player.x, py = s.player.y;
        const dd  = d2(s.boss.x, s.boss.y, px, py);
        const ang = Math.atan2(py - s.boss.y, px - s.boss.x);

        // Phase 2 transition
        if (bd.hp < bd.maxHP * BOSS_CFG.p2Thr && !bd.phase2) {
            bd.phase2 = true;
            s.boss.setTint(0xff6666);
            s.cameras.main.flash(300, 255, 50, 50);
        }

        // Charge attack
        bd.chargeCd -= dt;
        if (bd.chargeCd <= 0 && dd < 250) {
            bd.chargeCd = bd.phase2 ? 2.5 : 4;
            s.boss.setVelocity(
                Math.cos(ang) * BOSS_CFG.chSpd * 1.5,
                Math.sin(ang) * BOSS_CFG.chSpd * 1.5
            );
            s.safeShake(60, 0.001);
        } else if (dd > 50) {
            const spd = bd.phase2 ? BOSS_CFG.spd * 1.3 : BOSS_CFG.spd;
            s.boss.setVelocity(Math.cos(ang) * spd, Math.sin(ang) * spd);
        }

        // Melee attack
        bd.atkCd -= dt;
        if (dd < BOSS_CFG.atkR * 2 && bd.atkCd <= 0) {
            bd.atkCd = bd.phase2 ? BOSS_CFG.p2Rate / 1000 : BOSS_CFG.atkRate / 1000;
            s.playerTakeDmg(BOSS_CFG.dmg);
        }

        // Phase 2: spawn skeleton adds
        if (bd.phase2) {
            bd.spawnCd -= dt;
            if (bd.spawnCd <= 0) {
                bd.spawnCd = 3;
                for (let i = 0; i < 3; i++) {
                    s.spawn.createEnemy(
                        'skeleton', ENE.skeleton,
                        s.boss.x + rI(-60, 60), s.boss.y + rI(-60, 60),
                        s.elapsed
                    );
                }
            }
        }

        // Death — open portal instead of immediately ending the game
        if (bd.hp <= 0) {
            s.boss.destroy();
            s.enemyData.delete(s.boss);
            s.boss = null;
            s.bossKilled = true;
            s.spawnPortal();
        }
    }
}

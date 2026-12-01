// ═══════════════════════════════════════════════════════════════════
// COMBAT SYSTEM — Enemy AI, damage, player hit, enemy death
//
// Behaviors handled here:
//   chase      — moves straight toward player
//   ranged     — holds distance, fires projectiles
//   charger    — charges when close, cooldown between charges
//   erratic    — random direction changes (bats)
//   teleporter — drifts slowly, teleports toward player every 3 s (wraith)
//
// shieldBlock (0–1) on enemyData halves incoming damage (bone shield).
// ═══════════════════════════════════════════════════════════════════

class CombatSystem {
    constructor(scene) {
        this.scene = scene;
    }

    // Called every frame from GameScene.update()
    updateAllEnemies(dt) {
        const s  = this.scene;
        const px = s.player.x, py = s.player.y;

        s.enemies.children.iterate(e => {
            if (!e || !e.active) return;
            const ed = s.enemyData.get(e);
            if (!ed) return;

            // Despawn enemies that wandered far off-screen
            if (d2(e.x, e.y, px, py) > 1200) {
                e.destroy();
                s.enemyData.delete(e);
                return;
            }

            const dd  = d2(e.x, e.y, px, py);
            const ang = Math.atan2(py - e.y, px - e.x);

            // ── AI Behaviors ───────────────────────────────────────────
            if (ed.beh === 'chase') {
                if (dd > ed.atkR) {
                    e.setVelocity(Math.cos(ang) * ed.spd, Math.sin(ang) * ed.spd);
                }

            } else if (ed.beh === 'ranged') {
                if (dd > ed.atkR * 0.8) {
                    e.setVelocity(Math.cos(ang) * ed.spd, Math.sin(ang) * ed.spd);
                } else {
                    e.setVelocity(0, 0);
                    if (!ed.lastShot) ed.lastShot = 0;
                    ed.lastShot -= dt * 1000;
                    if (ed.lastShot <= 0) {
                        ed.lastShot = ed.atkRate;
                        const p = s.projectiles.create(e.x, e.y, 'proj_enemy')
                            .setDepth(12).setRotation(ang);
                        s.projData.set(p, {
                            type: 'enemy_proj',
                            vx: Math.cos(ang) * 200, vy: Math.sin(ang) * 200,
                            dmg: ed.dmg, kb: 0, pierce: 0,
                            hits: new Set(), isEnemy: true
                        });
                    }
                }

            } else if (ed.beh === 'charger') {
                if (!ed.charging && dd < 120 && (!ed.chargeCd || ed.chargeCd <= 0)) {
                    ed.charging  = true;
                    ed.chargeDir = {x: Math.cos(ang), y: Math.sin(ang)};
                    ed.chargeT   = 0.5;
                }
                if (ed.charging) {
                    ed.chargeT -= dt;
                    e.setVelocity(ed.chargeDir.x * 150, ed.chargeDir.y * 150);
                    if (ed.chargeT <= 0) { ed.charging = false; ed.chargeCd = 2; }
                } else {
                    ed.chargeCd = (ed.chargeCd || 0) - dt;
                    e.setVelocity(Math.cos(ang) * ed.spd, Math.sin(ang) * ed.spd);
                }

            } else if (ed.beh === 'erratic') {
                ed.errT = (ed.errT || 0) - dt;
                if (ed.errT <= 0) {
                    ed.errT = rI(3, 8) / 10;
                    ed.errA = ang + (Math.random() - 0.5) * 1.5;
                }
                e.setVelocity(Math.cos(ed.errA) * ed.spd, Math.sin(ed.errA) * ed.spd);

            } else if (ed.beh === 'teleporter') {
                // Drift slowly toward player between teleports
                if (dd > ed.atkR) {
                    e.setVelocity(Math.cos(ang) * ed.spd * 0.5, Math.sin(ang) * ed.spd * 0.5);
                }
                // Periodic teleport — appears near player
                ed.teleCd -= dt;
                if (ed.teleCd <= 0) {
                    ed.teleCd = 3.0;
                    const dist = 120 + Math.random() * 60;
                    const tAng = ang + (Math.random() - 0.5) * 0.6;
                    e.setPosition(
                        clamp(px - Math.cos(tAng) * dist, 10, WW - 10),
                        clamp(py - Math.sin(tAng) * dist, 10, WH - 10)
                    );
                    // Brief flash on teleport
                    s.tweens.add({ targets: e, alpha: 0.2, duration: 80, yoyo: true });
                }
            }

            // ── Melee hit on player ────────────────────────────────────
            if (dd < ed.atkR && !ed.isRangedOnly) {
                ed.atkCd = (ed.atkCd || 0) - dt * 1000;
                if (ed.atkCd <= 0) {
                    ed.atkCd = ed.atkRate;
                    s.playerTakeDmg(ed.dmg);
                }
            }

            // Slow down knockback over time
            const vel = e.body.velocity;
            if (Math.abs(vel.x) > ed.spd * 1.5 || Math.abs(vel.y) > ed.spd * 1.5) {
                e.setVelocity(vel.x * 0.92, vel.y * 0.92);
            }
        });

        // ── Enemy projectiles vs player ────────────────────────────────
        s.projectiles.children.iterate(p => {
            if (!p || !p.active) return;
            const pd = s.projData.get(p);
            if (!pd || !pd.isEnemy) return;
            p.x += pd.vx * dt;
            p.y += pd.vy * dt;
            if (d2(p.x, p.y, px, py) < 18) {
                s.playerTakeDmg(pd.dmg);
                p.destroy(); s.projData.delete(p);
                return;
            }
            if (p.x < -50 || p.x > WW + 50 || p.y < -50 || p.y > WH + 50) {
                p.destroy(); s.projData.delete(p);
            }
        });

        // ── Chest pickup ───────────────────────────────────────────────
        s.chests.children.iterate(c => {
            if (!c || c.opened) return;
            if (d2(c.x, c.y, px, py) < 24) s.openChest(c);
        });
    }

    // Physics bounce between two enemies (chain knockback)
    enemyBounce(a, b) {
        const ad = this.scene.enemyData.get(a);
        const bd = this.scene.enemyData.get(b);
        if (!ad || !bd) return;
        const va = a.body.velocity, vb = b.body.velocity;
        const sA = Math.sqrt(va.x * va.x + va.y * va.y);
        const sB = Math.sqrt(vb.x * vb.x + vb.y * vb.y);
        if (sA > 100) {
            const ang = Math.atan2(b.y - a.y, b.x - a.x);
            b.setVelocity(vb.x + Math.cos(ang) * sA * 0.4, vb.y + Math.sin(ang) * sA * 0.4);
        }
        if (sB > 100) {
            const ang = Math.atan2(a.y - b.y, a.x - b.x);
            a.setVelocity(va.x + Math.cos(ang) * sB * 0.4, va.y + Math.sin(ang) * sB * 0.4);
        }
    }

    // Apply damage + knockback to an enemy. weaponId is optional (for stats tracking).
    damageEnemy(enemy, baseDmg, srcX, srcY, kb, critCh, critDmg, weaponId) {
        const s  = this.scene;
        const ed = s.enemyData.get(enemy);
        if (!ed) return;

        // Shield damage reduction (bone shield: shieldBlock = 0.5)
        let dmgMod = (ed.shieldBlock > 0) ? baseDmg * (1 - ed.shieldBlock) : baseDmg;

        const cc   = critCh  !== undefined ? critCh  : s.ps.critCh;
        const cd   = critDmg !== undefined ? critDmg : s.ps.critDmg;
        const crit = Math.random() < cc;
        const dmg  = crit ? dmgMod * cd : dmgMod;
        ed.hp -= dmg;

        // Track per-weapon damage for end-of-run stats
        if (weaponId) {
            s.weaponDmgDealt[weaponId] = (s.weaponDmgDealt[weaponId] || 0) + dmg;
            ed.lastHitWeapon = weaponId;
        }

        // Knockback impulse
        if (kb > 0) {
            const dist  = d2(srcX, srcY, enemy.x, enemy.y) || 1;
            const force = kb * s.ps.kbF;
            const dx = (enemy.x - srcX) / dist;
            const dy = (enemy.y - srcY) / dist;
            enemy.setVelocity(dx * force, dy * force);
            if (force > 200) s.safeShake(80, Math.min(0.002, force / 8000));
        }

        s.spawnDmgNum(enemy.x, enemy.y - 10, Math.round(dmg), crit, false);
        if (ed.hp <= 0) this.killEnemy(enemy);
    }

    killEnemy(enemy) {
        const s  = this.scene;
        const ed = s.enemyData.get(enemy);
        if (!ed) return;
        const x = enemy.x, y = enemy.y;

        // Death particles
        for (let i = 0; i < 5; i++) {
            const p = s.add.image(x + rI(-8, 8), y + rI(-8, 8), 'particle')
                .setDepth(20).setTint(ed.col).setScale(0.8);
            s.tweens.add({
                targets: p,
                x: p.x + rI(-30, 30), y: p.y + rI(-30, 30),
                alpha: 0, scale: 0,
                duration: 300 + rI(0, 200),
                onComplete: () => p.destroy()
            });
        }

        // XP orb drop
        const orb = s.add.image(x, y, 'xporb').setDepth(8);
        orb.xpVal = ed.xp;
        s.xpOrbs.add(orb);

        // Chest drop
        if (Math.random() < CHEST_CHANCE) {
            const rar = wR(RAR_W);
            const c   = s.add.image(x, y, 'chest_' + rar).setDepth(7).setInteractive();
            c.rarity  = rar;
            c.opened  = false;
            s.chests.add(c);
        }

        // Heal on kill
        if (s.ps.healKill > 0) {
            s.ps.hp = Math.min(s.ps.hp + s.ps.healKill, s.ps.maxHP);
        }

        // Track per-weapon kills
        if (ed.lastHitWeapon) {
            s.weaponKills[ed.lastHitWeapon] = (s.weaponKills[ed.lastHitWeapon] || 0) + 1;
        }

        s.kills++;
        enemy.destroy();
        s.enemyData.delete(enemy);
    }
}

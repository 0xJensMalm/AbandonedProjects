// ═══════════════════════════════════════════════════════════════════
// PROJECTILE SYSTEM — Weapon firing, projectile physics, hit detection
//
// All weapon types handled here:
//   melee      — arc sweep, instant
//   projectile — linear projectile, optional multi-shot
//   spread     — fan of projectiles (bone daggers)
//   boomerang  — flies out, returns to player
//   aoe        — instant circle (plague censer)
// ═══════════════════════════════════════════════════════════════════

class ProjectileSystem {
    constructor(scene) {
        this.scene = scene;
    }

    // Called every frame from GameScene.update()
    updateWeapons(dt) {
        const s = this.scene;
        s.ps.weapons.forEach(wid => {
            const w = s.weaponData[wid];
            if (!w) return;
            if (!s.wTimers[wid]) s.wTimers[wid] = 0;
            s.wTimers[wid] -= dt * 1000;
            if (s.wTimers[wid] > 0) return;
            // BUG FIX: Cap fire rate to prevent firing every frame
            const fireRate = Math.max(w.rate / s.ps.atkSpd, MIN_FIRE_RATE_MS);
            s.wTimers[wid] = fireRate;
            this.fireWeapon(w);
        });
    }

    fireWeapon(w) {
        const s   = this.scene;
        const px  = s.player.x, py = s.player.y;
        const tgt = s.getClosestEnemy();
        if (!tgt && w.type !== 'aoe') return;

        const angle = tgt
            ? Math.atan2(tgt.y - py, tgt.x - px)
            : Math.atan2(s.lastFacing.y, s.lastFacing.x);

        const dmg        = w.dmg + s.ps.baseDmg;
        const weapCritCh = s.ps.critCh  + (w.critBonus    || 0);
        const weapCritDmg = s.ps.critDmg + (w.critDmgBonus || 0);
        const wid = w.id;

        if (w.type === 'melee') {
            const halfArc = (w.arc / 2) * Math.PI / 180;
            let hitAny = false;
            s.enemies.children.iterate(e => {
                if (!e || !e.active) return;
                const dist = d2(px, py, e.x, e.y);
                if (dist > w.range) return;
                let a    = Math.atan2(e.y - py, e.x - px);
                let diff = a - angle;
                while (diff >  Math.PI) diff -= 2 * Math.PI;
                while (diff < -Math.PI) diff += 2 * Math.PI;
                if (Math.abs(diff) <= halfArc) {
                    s.combat.damageEnemy(e, dmg, px, py, w.kb, weapCritCh, weapCritDmg, wid);
                    hitAny = true;
                }
            });
            // Slash visual
            s.slashVisual.setVisible(true)
                .setPosition(px + Math.cos(angle) * 30, py + Math.sin(angle) * 30)
                .setRotation(angle).setAlpha(0.7).setScale(1.2);
            s.tweens.add({
                targets: s.slashVisual, alpha: 0, scaleX: 1.5, scaleY: 1.5,
                duration: 150, onComplete: () => s.slashVisual.setVisible(false)
            });
            if (hitAny) s.safeShake(60, 0.001);

        } else if (w.type === 'projectile') {
            const cnt = w.cnt || 1;
            if (cnt === 1) {
                this.spawnProj(px, py, angle, w, dmg, w.pierce, null, weapCritCh, weapCritDmg, wid);
            } else {
                const spread = 15 * Math.PI / 180;
                for (let i = 0; i < cnt; i++) {
                    const a = angle + ((i - (cnt - 1) / 2) / Math.max(1, cnt - 1)) * spread;
                    this.spawnProj(px, py, a, w, dmg, w.pierce, null, weapCritCh, weapCritDmg, wid);
                }
            }

        } else if (w.type === 'spread') {
            const halfSpread = w.arc * Math.PI / 180;
            for (let i = 0; i < w.cnt; i++) {
                const a = angle + ((i - (w.cnt - 1) / 2) / Math.max(1, w.cnt - 1)) * halfSpread;
                this.spawnProj(px, py, a, w, dmg, w.pierce, 'proj_dagger', weapCritCh, weapCritDmg, wid);
            }

        } else if (w.type === 'boomerang') {
            const p = s.projectiles.create(px, py, 'proj_hammer').setDepth(12);
            s.projData.set(p, {
                type: 'boomerang',
                vx: Math.cos(angle) * w.pSpd, vy: Math.sin(angle) * w.pSpd,
                dmg, kb: w.kb, pierce: 999, hits: new Set(),
                t: 0, sx: px, sy: py, maxT: 2.0,
                critCh: weapCritCh, critDmg: weapCritDmg,
                weaponId: wid
            });

        } else if (w.type === 'aoe') {
            s.enemies.children.iterate(e => {
                if (!e || !e.active) return;
                if (d2(px, py, e.x, e.y) <= w.aoe) {
                    s.combat.damageEnemy(e, dmg, px, py, 0, weapCritCh, weapCritDmg, wid);
                }
            });
        }
    }

    spawnProj(x, y, angle, w, dmg, pierce, tex, critCh, critDmg, weaponId) {
        const s   = this.scene;
        const key = tex || (w.type === 'spread' ? 'proj_dagger' : 'proj_arrow');
        const p   = s.projectiles.create(x, y, key).setDepth(12).setRotation(angle);
        s.projData.set(p, {
            type:     'linear',
            vx:       Math.cos(angle) * w.pSpd,
            vy:       Math.sin(angle) * w.pSpd,
            dmg, kb: w.kb, pierce,
            hits:     new Set(),
            critCh:   critCh  || s.ps.critCh,
            critDmg:  critDmg || s.ps.critDmg,
            weaponId: weaponId || null
        });
    }

    updateProjectiles(dt) {
        const s = this.scene;
        s.projectiles.children.iterate(p => {
            if (!p || !p.active) return;
            const pd = s.projData.get(p);
            if (!pd || pd.isEnemy) return;  // enemy projectiles handled in CombatSystem

            if (pd.type === 'boomerang') {
                pd.t += dt;
                if (pd.t >= pd.maxT) { p.destroy(); s.projData.delete(p); return; }
                if (pd.t < pd.maxT * 0.4) {
                    p.x += pd.vx * dt;
                    p.y += pd.vy * dt;
                } else {
                    const a = Math.atan2(s.player.y - p.y, s.player.x - p.x);
                    p.x += Math.cos(a) * 250 * dt;
                    p.y += Math.sin(a) * 250 * dt;
                    if (d2(p.x, p.y, s.player.x, s.player.y) < 25) {
                        p.destroy(); s.projData.delete(p); return;
                    }
                }
                p.rotation += dt * 12;
            } else {
                p.x += pd.vx * dt;
                p.y += pd.vy * dt;
            }

            if (p.x < -50 || p.x > WW + 50 || p.y < -50 || p.y > WH + 50) {
                p.destroy(); s.projData.delete(p);
            }
        });
    }

    // Called from physics overlap callback set up in GameScene.create()
    projHitEnemy(proj, enemy) {
        if (!proj.active || !enemy.active) return;
        const s  = this.scene;
        const pd = s.projData.get(proj);
        if (!pd || pd.isEnemy) return;
        if (pd.hits.has(enemy)) return;
        pd.hits.add(enemy);
        s.combat.damageEnemy(enemy, pd.dmg, proj.x, proj.y, pd.kb, pd.critCh, pd.critDmg, pd.weaponId);
        if (pd.type !== 'boomerang' && pd.hits.size > pd.pierce) {
            proj.destroy();
            s.projData.delete(proj);
        }
    }
}

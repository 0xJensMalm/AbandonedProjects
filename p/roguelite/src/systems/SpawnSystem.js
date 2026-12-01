// ═══════════════════════════════════════════════════════════════════
// SPAWN SYSTEM — Enemy spawning, creation, and swarm events
//
// Tuning knobs live in constants.js:
//   BASE_RATE, RATE_SCALE — spawn rate formula
//   DIFF_HP_SCALE / DIFF_DMG_SCALE / DIFF_SPD_SCALE — difficulty ramp
//   SPAWN_MIN / SPAWN_MAX — ring radius around camera
//   MAX_ENE — hard enemy cap
// ═══════════════════════════════════════════════════════════════════

class SpawnSystem {
    constructor(scene) {
        this.scene = scene;
    }

    // Called every frame from GameScene.update()
    update(elapsed, dt) {
        const s = this.scene;
        let rate = BASE_RATE + (elapsed / 60) * RATE_SCALE;
        if (s.swarmActive) rate *= 3;
        s.spawnCredit += rate * dt;
        while (s.spawnCredit >= 1) {
            s.spawnCredit--;
            if (s.enemies.children.size < MAX_ENE) this.spawnOne(elapsed);
        }
    }

    spawnOne(elapsed) {
        const s = this.scene;
        const avail = Object.entries(ENE).filter(([, c]) => elapsed >= c.after);
        if (!avail.length) return;

        const weights = {};
        avail.forEach(([id, c]) => weights[id] = c.wt);
        const tid = wR(weights);
        const cfg = ENE[tid];

        const ang = Math.random() * Math.PI * 2;
        const r   = SPAWN_MIN + Math.random() * (SPAWN_MAX - SPAWN_MIN);
        const cx  = s.cameras.main.scrollX + GW / 2;
        const cy  = s.cameras.main.scrollY + GH / 2;
        const sx  = cx + Math.cos(ang) * r;
        const sy  = cy + Math.sin(ang) * r;

        if (cfg.swarm) {
            const cnt = rI(cfg.swarm.min, cfg.swarm.max);
            for (let i = 0; i < cnt; i++) {
                this.createEnemy(tid, cfg, sx + rI(-40, 40), sy + rI(-40, 40), elapsed);
            }
        } else {
            this.createEnemy(tid, cfg, sx, sy, elapsed);
        }
    }

    // Creates enemy sprite + enemyData entry with time-based stat scaling
    createEnemy(tid, cfg, x, y, elapsed) {
        const s = this.scene;
        x = clamp(x, 10, WW - 10);
        y = clamp(y, 10, WH - 10);

        const t  = elapsed || 0;
        const hm = 1 + t * DIFF_HP_SCALE;
        const dm = 1 + t * DIFF_DMG_SCALE;
        const sm = 1 + t * DIFF_SPD_SCALE;

        const e = s.enemies.create(x, y, 'ene_' + tid).setDepth(9);
        e.setBounce(0.3);
        e.setDrag(100);
        e.body.setMaxVelocity(cfg.spd * sm * 3);

        s.enemyData.set(e, {
            id:          tid,
            hp:          Math.ceil(cfg.hp  * hm),
            maxHP:       Math.ceil(cfg.hp  * hm),
            spd:         cfg.spd  * sm,
            dmg:         cfg.dmg  * dm,
            xp:          cfg.xp,
            beh:         cfg.beh,
            atkR:        cfg.atkR,
            atkRate:     cfg.atkRate,
            col:         cfg.col,
            isRangedOnly: cfg.beh === 'ranged',
            shieldBlock: cfg.shieldBlock || 0,
            teleCd:      0,
            lastHitWeapon: null
        });
    }

    triggerSwarm() {
        const s = this.scene;
        s.swarmActive = true;
        const wx = s.cameras.main.scrollX + GW / 2;
        const wy = s.cameras.main.scrollY + GH / 2;
        const warn = s.add.text(wx, wy, '⚔ SWARM INCOMING ⚔', {
            font: 'bold 42px Arial', fill: '#ff2222',
            stroke: '#000', strokeThickness: 5
        }).setOrigin(0.5).setDepth(200);
        s.tweens.add({
            targets: warn, alpha: 0, scaleX: 1.5, scaleY: 1.5,
            duration: 2500, onComplete: () => warn.destroy()
        });
        s.safeShake(300, 0.003);
        s.cameras.main.flash(800, 200, 0, 0);
    }
}

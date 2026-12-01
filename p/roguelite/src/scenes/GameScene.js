// ═══════════════════════════════════════════════════════════════════
// GAME SCENE — Core gameplay orchestrator
//
// This scene owns game state and delegates all heavy logic to systems:
//   SpawnSystem     — enemy spawning + difficulty scaling
//   CombatSystem    — enemy AI, damage, death
//   ProjectileSystem — weapon firing, projectile physics
//   BossSystem      — boss AI and death
//   XPSystem        — orb collection, level-up
//   ShrineSystem    — satanic shrine interactions
//
// Balancing values live in src/config/constants.js.
// Enemy types / boss config live in src/config/enemies.js.
// ═══════════════════════════════════════════════════════════════════

class GameScene extends Phaser.Scene {
    constructor() {
        super('Game');
    }

    create() {
        // ── Player state ───────────────────────────────────────────────
        const cid = this.registry.get('charId') || 'knight';
        const cfg = CHARS[cid];
        this.ps = {
            hp:      cfg.stats.maxHP,
            maxHP:   cfg.stats.maxHP,
            spd:     cfg.stats.spd,
            arm:     cfg.stats.arm,
            atkSpd:  cfg.stats.atkSpd,
            dodge:   cfg.stats.dodge,
            baseDmg: cfg.stats.baseDmg,
            xpGain:  cfg.stats.xpGain,
            critCh:  cfg.stats.critCh,
            critDmg: cfg.stats.critDmg,
            kbF:     cfg.stats.kbF,
            lvl:     1,
            xp:      0,
            invuln:  false,
            magR:    MAGNET_R,
            healKill: 0,
            weapons:   [cfg.weapon],
            equipment: {head: null, chest: null, gloves: null, feet: null, trinket: null},
            backpack:  [],
            coins:     0
        };

        // Mutable per-weapon data (upgrades are applied here, not to WEAPS)
        this.weaponData = {};
        this.ps.weapons.forEach(wid => { this.weaponData[wid] = {...WEAPS[wid]}; });

        // Equip base starting items
        for (const [slot, item] of Object.entries(BASE_ITEMS)) {
            const copy = JSON.parse(JSON.stringify(item));
            this.ps.equipment[slot] = copy;
            this.applyItemStats(copy);
        }

        // Weapon fire-rate timers
        this.wTimers = {};
        this.ps.weapons.forEach(w => { this.wTimers[w] = 0; });

        // ── Run analytics (shown in ZoneStatsScene) ────────────────────
        this.weaponDmgDealt = {};   // { weaponId: totalDamage }
        this.weaponKills    = {};   // { weaponId: killCount }

        // ── World ──────────────────────────────────────────────────────
        this.physics.world.setBounds(0, 0, WW, WH);
        this.cameras.main.setBounds(0, 0, WW, WH);
        this.cameras.main.setBackgroundColor(0x1a2a1a);
        this.createWorld();

        // ── Player sprite ──────────────────────────────────────────────
        this.player = this.physics.add.image(200, WH / 2, 'char_' + cid)
            .setDepth(10)
            .setCollideWorldBounds(true);
        this.cameras.main.startFollow(this.player, true, 0.08, 0.08);

        // Weapon visuals
        this.aoeVisual = this.add.image(0, 0, 'aoe_circle').setDepth(5).setVisible(false);
        this.slashVisual = this.add.image(0, 0, 'slash_arc').setDepth(15).setVisible(false).setAlpha(0);

        // ── Physics groups ─────────────────────────────────────────────
        this.enemies     = this.physics.add.group({collideWorldBounds: true});
        this.projectiles = this.physics.add.group();
        this.xpOrbs      = this.add.group();
        this.chests      = this.add.group();
        this.dmgNums     = [];
        this.enemyData   = new Map();
        this.projData    = new Map();

        // ── Systems ────────────────────────────────────────────────────
        this.spawn   = new SpawnSystem(this);
        this.combat  = new CombatSystem(this);
        this.projs   = new ProjectileSystem(this);
        this.bossSys = new BossSystem(this);
        this.xpSys   = new XPSystem(this);
        this.shrines = new ShrineSystem(this);
        this.shrines.init();

        // ── Physics callbacks ──────────────────────────────────────────
        this.physics.add.collider(
            this.enemies, this.enemies,
            (a, b) => this.combat.enemyBounce(a, b)
        );
        this.physics.add.overlap(
            this.projectiles, this.enemies,
            (p, e) => this.projs.projHitEnemy(p, e)
        );

        // ── Input ──────────────────────────────────────────────────────
        this.keys = this.input.keyboard.addKeys({
            w:     Phaser.Input.Keyboard.KeyCodes.W,
            a:     Phaser.Input.Keyboard.KeyCodes.A,
            s:     Phaser.Input.Keyboard.KeyCodes.S,
            d:     Phaser.Input.Keyboard.KeyCodes.D,
            up:    Phaser.Input.Keyboard.KeyCodes.UP,
            left:  Phaser.Input.Keyboard.KeyCodes.LEFT,
            down:  Phaser.Input.Keyboard.KeyCodes.DOWN,
            right: Phaser.Input.Keyboard.KeyCodes.RIGHT,
            tab:   Phaser.Input.Keyboard.KeyCodes.TAB,
            esc:   Phaser.Input.Keyboard.KeyCodes.ESC,
            e:     Phaser.Input.Keyboard.KeyCodes.E
        });

        // ── Game state ─────────────────────────────────────────────────
        this.startTime     = this.time.now;
        this.elapsed       = 0;
        this.kills         = 0;
        this.gameOver      = false;
        this.swarmTriggered = false;
        this.swarmActive   = false;
        this.boss          = null;
        this.bossData      = null;
        this.bossSpawned   = false;
        this.bossKilled    = false;
        this.spawnCredit   = 0;
        this.lastFacing    = {x: 1, y: 0};
        this.lastShakeTime = 0;
        this.inventoryOpen = false;
        this.shrineXpMult  = 1.0;
        this.portalOpen    = false;
        this.portalSprite  = null;
        this.portalPrompt  = null;

        // ── Launch HUD ─────────────────────────────────────────────────
        this.scene.launch('UI', {gs: this});
    }

    // ─────────────────────────────────────────────────────────────────
    // Main update loop
    // ─────────────────────────────────────────────────────────────────
    update(time, delta) {
        if (this.gameOver) return;

        const dt        = delta / 1000;
        this.elapsed    = (time - this.startTime) / 1000;
        const remaining = Math.max(0, LEVEL_TIME - this.elapsed);

        // ── Player movement ────────────────────────────────────────────
        let vx = 0, vy = 0;
        if (this.keys.w.isDown || this.keys.up.isDown)    vy = -1;
        if (this.keys.s.isDown || this.keys.down.isDown)  vy =  1;
        if (this.keys.a.isDown || this.keys.left.isDown)  vx = -1;
        if (this.keys.d.isDown || this.keys.right.isDown) vx =  1;
        if (vx || vy) {
            const len = Math.sqrt(vx * vx + vy * vy);
            vx /= len; vy /= len;
            this.lastFacing = {x: vx, y: vy};
        }
        this.player.setVelocity(vx * this.ps.spd, vy * this.ps.spd);

        // Invulnerability flash
        this.player.setAlpha(
            this.ps.invuln ? Math.sin(time * 0.02) * 0.5 + 0.5 : 1
        );

        // ── Inventory toggle ───────────────────────────────────────────
        if (this.keys.tab.isDown && !this.inventoryOpen) {
            this.inventoryOpen = true;
            this.scene.pause();
            this.scene.launch('Inventory', {gs: this});
        }

        // ── Systems ────────────────────────────────────────────────────
        this.projs.updateWeapons(dt);
        this.combat.updateAllEnemies(dt);
        this.spawn.update(this.elapsed, dt);
        this.projs.updateProjectiles(dt);
        this.xpSys.update(dt);

        // AoE visual follows player
        if (this.ps.weapons.includes('censer')) {
            this.aoeVisual.setVisible(true).setPosition(this.player.x, this.player.y);
        }

        // ── Swarm event ────────────────────────────────────────────────
        if (this.elapsed >= SWARM_TIME && this.elapsed < SWARM_TIME + SWARM_DUR && !this.swarmTriggered) {
            this.swarmTriggered = true;
            this.spawn.triggerSwarm();
        }
        if (this.elapsed >= SWARM_TIME + SWARM_DUR) this.swarmActive = false;

        // ── Boss trigger / update ──────────────────────────────────────
        if (this.player.x > BOSS_X - 200 && !this.bossSpawned) this.bossSys.spawnBoss();
        if (this.boss && this.boss.active) this.bossSys.update(dt);

        // ── Shrine interaction ─────────────────────────────────────────
        const nearShrine = this.shrines.update();

        // ── Portal prompt + interaction ────────────────────────────────
        if (this.portalOpen && this.portalSprite) {
            const nearPortal = d2(this.player.x, this.player.y, PORTAL_X, PORTAL_Y) < PORTAL_ACTIVATE_RANGE;
            if (this.portalPrompt) this.portalPrompt.setVisible(nearPortal);
        }

        // ── E key interactions (portal has priority over shrine) ───────
        const eDown = Phaser.Input.Keyboard.JustDown(this.keys.e);
        if (eDown) {
            const nearPortal = this.portalOpen &&
                d2(this.player.x, this.player.y, PORTAL_X, PORTAL_Y) < PORTAL_ACTIVATE_RANGE;
            if (nearPortal) {
                this.enterPortal();
            } else if (nearShrine) {
                this.shrines.tryActivate(nearShrine);
            }
        }

        // ── Timer (time-out loss) ──────────────────────────────────────
        if (remaining <= 0) {
            this.endGame(this.bossKilled);  // survive with boss kill = victory
        }

        // ── Emit state to UI scene ─────────────────────────────────────
        this.events.emit('tick', {elapsed: this.elapsed, remaining, kills: this.kills, ps: this.ps});
    }

    // ─────────────────────────────────────────────────────────────────
    // World generation
    // ─────────────────────────────────────────────────────────────────
    createWorld() {
        const g = this.make.graphics({add: false});
        g.fillStyle(0x2a4a2a);
        g.fillRect(0, 0, 64, 64);
        g.fillStyle(0x2d5a2d, 0.5);
        for (let i = 0; i < 8; i++) {
            g.fillRect(rI(0, 60), rI(0, 60), rI(2, 6), rI(2, 6));
        }
        g.fillStyle(0x264a26, 0.3);
        g.fillRect(0, 0, 64, 1);
        g.fillRect(0, 0, 1, 64);
        g.generateTexture('ground_tile', 64, 64);
        g.destroy();

        this.add.tileSprite(WW / 2, WH / 2, WW, WH, 'ground_tile').setDepth(0);

        // Dirt path
        const pathG = this.make.graphics({add: true}).setDepth(1);
        pathG.fillStyle(0x3a3020, 0.6);
        pathG.fillRect(0, WH / 2 - 30, WW, 60);
        pathG.fillStyle(0x3a3020, 0.3);
        pathG.fillRect(0, WH / 2 - 40, WW, 80);

        // Trees
        for (let i = 0; i < 100; i++) {
            const tx = rI(50, WW - 50), ty = rI(50, WH - 50);
            if (Math.abs(ty - WH / 2) < 80) continue;
            this.add.image(tx, ty, 'tree').setDepth(ty > WH / 2 ? 12 : 3).setAlpha(0.9);
        }

        // Rocks
        for (let i = 0; i < 40; i++) {
            this.add.image(rI(50, WW - 50), rI(50, WH - 50), 'rock').setDepth(2).setAlpha(0.8);
        }

        // River (vertical)
        const riverG = this.make.graphics({add: true}).setDepth(2);
        riverG.fillStyle(0x1a4a7a, 0.92);
        riverG.fillRect(RIVER_X - 55, 0, 110, WH);
        riverG.fillStyle(0x2a6aaa, 0.35);
        riverG.fillRect(RIVER_X - 30, 0, 22, WH);
        riverG.fillStyle(0x3a8acc, 0.20);
        riverG.fillRect(RIVER_X + 8,  0, 14, WH);
        riverG.fillStyle(0x0a2a4a, 0.6);
        riverG.fillRect(RIVER_X - 55, 0, 10, WH);
        riverG.fillRect(RIVER_X + 45, 0, 10, WH);

        // Bridge
        this.add.image(RIVER_X, WH / 2, 'bridge')
            .setDepth(4).setRotation(Math.PI / 2).setScale(1.0, 0.9);

        // Boss arena outline
        const arenaG = this.make.graphics({add: true}).setDepth(1);
        arenaG.lineStyle(2, 0x664444, 0.3);
        arenaG.strokeCircle(BOSS_X + 100, WH / 2, 180);
    }

    // ─────────────────────────────────────────────────────────────────
    // Portal — spawns after boss dies
    // ─────────────────────────────────────────────────────────────────
    spawnPortal() {
        this.portalOpen = true;

        // Glow halo behind portal
        const glow = this.add.image(PORTAL_X, PORTAL_Y, 'portal_glow').setDepth(3).setAlpha(0.25);
        this.tweens.add({
            targets: glow, alpha: 0.65, scaleX: 1.15, scaleY: 1.15,
            duration: 1400, yoyo: true, repeat: -1, ease: 'Sine.easeInOut'
        });

        // Portal sprite (spinning)
        this.portalSprite = this.add.image(PORTAL_X, PORTAL_Y, 'portal').setDepth(4);
        this.tweens.add({ targets: this.portalSprite, rotation: Math.PI * 2, duration: 3500, repeat: -1 });
        this.tweens.add({ targets: this.portalSprite, scaleX: 0.88, scaleY: 0.88, duration: 900, yoyo: true, repeat: -1 });

        // Interaction prompt (hidden until player is close)
        this.portalPrompt = this.add.text(PORTAL_X, PORTAL_Y - 52, '[E] Enter Next Zone', {
            font: 'bold 14px Arial', fill: '#aaccff', stroke: '#000', strokeThickness: 3
        }).setOrigin(0.5).setDepth(20).setVisible(false);

        // Screen-space announcement
        const wx = this.cameras.main.scrollX + GW / 2;
        const wy = this.cameras.main.scrollY + GH / 2;
        const msg = this.add.text(wx, wy,
            'THE GUARDIAN FALLS\nA PORTAL OPENS AHEAD',
            { font: 'bold 28px Arial', fill: '#aaccff', stroke: '#000', strokeThickness: 5, align: 'center' }
        ).setOrigin(0.5).setDepth(200);
        this.tweens.add({
            targets: msg, alpha: 0, y: msg.y - 70,
            delay: 1200, duration: 2000, onComplete: () => msg.destroy()
        });

        this.safeShake(400, 0.003);
        this.cameras.main.flash(600, 80, 80, 255);
    }

    enterPortal() {
        if (this.gameOver) return;
        this.gameOver = true;
        this.scene.pause();
        this.scene.stop('UI');
        this.scene.launch('ZoneStats', {
            elapsed:        this.elapsed,
            kills:          this.kills,
            lvl:            this.ps.lvl,
            coins:          this.ps.coins,
            weaponDmgDealt: this.weaponDmgDealt,
            weaponKills:    this.weaponKills,
            weaponData:     this.weaponData,
            ps:             this.ps,
            charId:         this.registry.get('charId') || 'knight'
        });
    }

    // ─────────────────────────────────────────────────────────────────
    // Game-over (death or time-out)
    // ─────────────────────────────────────────────────────────────────
    endGame(victory) {
        if (this.gameOver) return;
        this.gameOver = true;
        this.scene.pause();
        this.scene.stop('UI');
        this.scene.launch('GameOver', {
            victory,
            kills: this.kills,
            lvl:   this.ps.lvl,
            time:  ((this.time.now - this.startTime) / 1000) | 0,
            coins: this.ps.coins
        });
    }

    // ─────────────────────────────────────────────────────────────────
    // Player damage (called from CombatSystem / BossSystem)
    // ─────────────────────────────────────────────────────────────────
    playerTakeDmg(rawDmg) {
        if (this.ps.invuln) return;

        if (Math.random() < this.ps.dodge) {
            this.spawnDmgNum(this.player.x, this.player.y - 20, 0, false, false, 'DODGE');
            return;
        }

        const dmg = Math.max(1, rawDmg - this.ps.arm);
        this.ps.hp -= dmg;
        this.ps.invuln = true;
        this.time.delayedCall(INVULN_MS, () => { this.ps.invuln = false; });
        this.spawnDmgNum(this.player.x, this.player.y - 15, Math.round(dmg), false, true);
        this.safeShake(80, 0.002);
        this.cameras.main.flash(100, 255, 0, 0, false, null, this);

        if (this.ps.hp <= 0) this.endGame(false);
    }

    // ─────────────────────────────────────────────────────────────────
    // Floating damage numbers (tween-driven, no manual update needed)
    // ─────────────────────────────────────────────────────────────────
    spawnDmgNum(x, y, val, crit, isPlayer, txt) {
        const display = txt || val.toString();
        const size    = crit ? 'bold 22px' : 'bold 15px';
        const col     = isPlayer ? '#ff4444' : (crit ? '#ffff44' : '#ffffff');
        const t = this.add.text(x + rI(-8, 8), y, display, {
            font: size + ' Arial', fill: col, stroke: '#000', strokeThickness: 2
        }).setOrigin(0.5).setDepth(100);
        if (crit) t.setScale(1.3);
        this.dmgNums.push(t);
        this.tweens.add({
            targets: t, y: t.y - 35, alpha: 0, duration: 600,
            onComplete: () => {
                t.destroy();
                this.dmgNums = this.dmgNums.filter(d => d !== t);
            }
        });
    }

    // ─────────────────────────────────────────────────────────────────
    // Camera shake with cooldown (prevents spam on heavy fights)
    // ─────────────────────────────────────────────────────────────────
    safeShake(duration, intensity) {
        const now = this.time.now;
        if (now - this.lastShakeTime < SHAKE_COOLDOWN_MS) return;
        this.lastShakeTime = now;
        this.cameras.main.shake(duration, Math.min(intensity, MAX_SHAKE_INTENSITY));
    }

    // ─────────────────────────────────────────────────────────────────
    // Utility — closest enemy to player
    // ─────────────────────────────────────────────────────────────────
    getClosestEnemy() {
        let best = null, bestD = Infinity;
        this.enemies.children.iterate(e => {
            if (!e || !e.active) return;
            const dd = d2(e.x, e.y, this.player.x, this.player.y);
            if (dd < bestD) { bestD = dd; best = e; }
        });
        return best;
    }

    // ─────────────────────────────────────────────────────────────────
    // Chest reveal
    // ─────────────────────────────────────────────────────────────────
    openChest(chest) {
        chest.opened = true;
        const rar = chest.rarity;
        const col = RAR_COL[rar];

        // Particles
        for (let i = 0; i < 12; i++) {
            const p = this.add.image(chest.x + rI(-5, 5), chest.y + rI(-5, 5), 'particle')
                .setDepth(25).setTint(col).setScale(rI(5, 12) / 10);
            this.tweens.add({
                targets: p,
                x: p.x + rI(-40, 40), y: p.y + rI(-50, -10),
                alpha: 0, scale: 0,
                duration: 400 + rI(0, 300),
                onComplete: () => p.destroy()
            });
        }

        // Generate 3 scaled items
        const mult   = RAR_MULT[rar];
        const picks  = [];
        const usedIds = new Set();
        for (let i = 0; i < 3; i++) {
            let item, attempts = 0;
            do { item = rC(ITEMS); attempts++; }
            while (usedIds.has(item.id) && attempts < 20);
            usedIds.add(item.id);
            const scaled = JSON.parse(JSON.stringify(item));
            for (const [stat, val] of Object.entries(scaled.fx)) {
                scaled.fx[stat] = Math.round(val * mult * 100) / 100;
            }
            picks.push(scaled);
        }

        // Coin drop
        let coins = 0;
        if (Math.random() < COIN_DROP.chance) {
            coins = COIN_DROP.base[rar] + rI(-COIN_DROP.variance[rar], COIN_DROP.variance[rar]);
            coins = Math.max(1, coins);
        }

        this.scene.pause();
        this.scene.launch('ChestReveal', {rar, items: picks, coins, gs: this});
        this.safeShake(60, rar === 'epic' ? 0.003 : 0.001);
        chest.destroy();
    }

    // ─────────────────────────────────────────────────────────────────
    // Item management (called from ChestRevealScene / InventoryScene)
    // ─────────────────────────────────────────────────────────────────
    applyItemStats(item) {
        for (const [stat, val] of Object.entries(item.fx)) {
            if (stat === 'healKill') {
                this.ps.healKill += val;
            } else if (stat === 'atkSpd') {
                this.ps.atkSpd = Math.min(this.ps.atkSpd + val, ATK_SPD_CAP);
            } else {
                this.ps[stat] = (this.ps[stat] || 0) + val;
            }
        }
    }

    removeItemStats(item) {
        for (const [stat, val] of Object.entries(item.fx)) {
            if (stat === 'healKill') {
                this.ps.healKill -= val;
            } else if (stat === 'atkSpd') {
                this.ps.atkSpd -= val;
            } else {
                this.ps[stat] = (this.ps[stat] || 0) - val;
            }
        }
    }

    equipItem(newItem) {
        if (newItem.slot === 'weapon') return this.equipWeapon(newItem.weaponId);
        const slot    = newItem.slot;
        const oldItem = this.ps.equipment[slot];
        if (oldItem) this.removeItemStats(oldItem);
        const copy = JSON.parse(JSON.stringify(newItem));
        this.ps.equipment[slot] = copy;
        this.applyItemStats(copy);
        return oldItem;
    }

    equipWeapon(weaponId) {
        if (this.ps.weapons.includes(weaponId)) return 'owned';
        if (this.ps.weapons.length >= 3) return 'full';
        this.ps.weapons.push(weaponId);
        this.weaponData[weaponId] = {...WEAPS[weaponId]};
        this.wTimers[weaponId]    = 0;
        return 'added';
    }

    dropWeapon(weaponId) {
        if (this.ps.weapons.length <= 1) return false;
        this.ps.weapons = this.ps.weapons.filter(w => w !== weaponId);
        delete this.weaponData[weaponId];
        delete this.wTimers[weaponId];
        return true;
    }

    dropEquippedItem(slot) {
        const item = this.ps.equipment[slot];
        if (!item) return false;
        this.removeItemStats(item);
        this.ps.equipment[slot] = null;
        return item;
    }

    dropBackpackItem(idx) {
        if (idx < 0 || idx >= this.ps.backpack.length) return false;
        this.ps.backpack.splice(idx, 1);
        return true;
    }

    equipFromBackpack(idx) {
        const item = this.ps.backpack[idx];
        if (!item) return;
        this.ps.backpack.splice(idx, 1);
        const old = this.equipItem(item);
        if (old && typeof old === 'object' && this.ps.backpack.length < 5) {
            this.ps.backpack.push(old);
        }
    }

    addToBackpack(item) {
        if (this.ps.backpack.length >= 5) return false;
        this.ps.backpack.push(JSON.parse(JSON.stringify(item)));
        return true;
    }
}

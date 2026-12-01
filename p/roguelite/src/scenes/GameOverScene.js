// ═══════════════════════════════════════════════════════════════════
// GAME OVER SCENE
// ═══════════════════════════════════════════════════════════════════

class GameOverScene extends Phaser.Scene {
    constructor() {
        super('GameOver');
    }

    init(data) {
        this.victory = data.victory;
        this.kills = data.kills;
        this.lvl = data.lvl;
        this.time = data.time;
        this.coins = data.coins || 0;
    }

    create() {
        this.cameras.main.setBackgroundColor(0x0a0a1e);

        const cy = GH / 2;
        const color = this.victory ? '#44ff44' : '#ff4444';
        const title = this.victory ? 'VICTORY!' : 'GAME OVER';

        this.add.text(GW / 2, 60, title, {
            font: 'bold 48px Arial',
            fill: color,
            stroke: '#000',
            strokeThickness: 5
        }).setOrigin(0.5);

        // Stats box
        this.add.rectangle(GW / 2, cy, 300, 230, 0x1a1a3a, 0.9)
            .setStrokeStyle(2, color);

        let statY = cy - 80;
        this.add.text(GW / 2, statY, 'FINAL STATS', {
            font: 'bold 16px Arial',
            fill: color
        }).setOrigin(0.5);

        statY += 35;
        this.add.text(GW / 2, statY, `Level: ${this.lvl}`, {
            font: 'bold 14px Arial',
            fill: '#fff'
        }).setOrigin(0.5);

        statY += 25;
        this.add.text(GW / 2, statY, `Kills: ${this.kills}`, {
            font: 'bold 14px Arial',
            fill: '#fff'
        }).setOrigin(0.5);

        statY += 25;
        const mins = Math.floor(this.time / 60);
        const secs = this.time % 60;
        this.add.text(GW / 2, statY, `Time: ${mins}:${secs.toString().padStart(2, '0')}`, {
            font: 'bold 14px Arial',
            fill: '#fff'
        }).setOrigin(0.5);

        statY += 25;
        this.add.text(GW / 2, statY, `Coins: ${this.coins}`, {
            font: 'bold 14px Arial',
            fill: '#ddaa22'
        }).setOrigin(0.5);

        // Button
        const btn = this.add.rectangle(GW / 2, cy + 100, 200, 50, 0x338833, 1)
            .setStrokeStyle(2, 0x44cc44)
            .setInteractive({useHandCursor: true});

        this.add.text(GW / 2, cy + 100, 'RETURN TO MENU', {
            font: 'bold 16px Arial',
            fill: '#44ff44',
            stroke: '#000',
            strokeThickness: 2
        }).setOrigin(0.5);

        btn.on('pointerover', () => btn.setFillStyle(0x44aa44));
        btn.on('pointerout', () => btn.setFillStyle(0x338833));
        btn.on('pointerdown', () => this.scene.start('Menu'));
    }
}

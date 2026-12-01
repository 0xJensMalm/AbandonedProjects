// ═══════════════════════════════════════════════════════════════════
// MAIN — Phaser Game Configuration & Initialization
// ═══════════════════════════════════════════════════════════════════

const config = {
    // antialias: true uses LINEAR texture filtering so text stays smooth when
    // the 800×600 canvas is scaled up to fill the window.  Sprites in this game
    // are solid-coloured rectangles — bilinear filtering doesn't degrade them.
    type: Phaser.AUTO,
    render: {antialias: true, roundPixels: true},
    scale: {
        mode: Phaser.Scale.FIT,
        autoCenter: Phaser.Scale.CENTER_BOTH,
        width: GW,
        height: GH
    },
    physics: {
        default: 'arcade',
        arcade: {debug: false}
    },
    scene: [
        BootScene,
        MenuScene,
        CharSelectScene,
        GameScene,
        UIScene,
        LevelUpScene,
        ChestRevealScene,
        InventoryScene,
        GameOverScene,
        ZoneStatsScene
    ]
};

const game = new Phaser.Game(config);

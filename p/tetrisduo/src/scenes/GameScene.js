// src/scenes/GameScene.js
import Grid from "../objects/Grid.js";
import Tetromino from "../objects/Tetromino.js";
import gameConfig from "../config/gameConfig.js";

export default class GameScene extends Phaser.Scene {
  constructor() {
    super({ key: "GameScene" });

    // Grid and Cell Configuration
    this.cellSize = gameConfig.playfield.cellSize;
    this.gridWidth = gameConfig.playfield.width;
    this.gridHeight = gameConfig.playfield.height;

    // Game Mechanics
    this.moveSpeed = gameConfig.mechanics.initialMoveSpeed;
    this.speedIncrease = gameConfig.mechanics.speedIncrease;
    this.minimumMoveSpeed = gameConfig.mechanics.minimumMoveSpeed;

    // Tracking Movement
    this.lastMove = {
      player1: 0,
      player2: 0,
    };

    // Scores
    this.scores = {
      player1: 0,
      player2: 0,
    };

    // Next Pieces
    this.nextPieces = {
      player1: null,
      player2: null,
    };

    // Current Active Pieces
    this.currentPieces = {};

    // Game State Flags
    this.isGameOver = false;
    this.isPaused = false;
    this.practiceMode = false;
  }

  create() {
    // Calculate grid position using config helpers
    this.gridOffsetX = gameConfig.getGridOffsetX();
    this.gridOffsetY = gameConfig.getGridOffsetY();

    // Initialize grid and graphics
    this.grid = new Grid(this.gridWidth, this.gridHeight);
    this.gridGraphics = this.add.graphics();

    // Initialize Scores and Next Pieces
    this.resetScores();
    this.resetPreviews();

    // Prepare Initial Pieces
    this.prepareNextPieces();
    this.spawnNewPieces();

    // Setup Controls
    this.setupControls();

    // Launch UIScene
    this.scene.launch("UIScene");
    this.uiScene = this.scene.get("UIScene");

    // Start Game Loop
    this.gameLoop();
  }

  /**
   * Resets the scores for both players.
   */
  resetScores() {
    this.scores.player1 = 0;
    this.scores.player2 = 0;
    if (this.uiScene) {
      this.uiScene.updateScore("player1", this.scores.player1);
      this.uiScene.updateScore("player2", this.scores.player2);
    }
  }

  /**
   * Resets the next piece previews for both players.
   */
  resetPreviews() {
    this.nextPieces.player1 = null;
    this.nextPieces.player2 = null;
    if (this.uiScene) {
      this.uiScene.updateNextPiece("player1", this.nextPieces.player1);
      this.uiScene.updateNextPiece("player2", this.nextPieces.player2);
    }
  }

  /**
   * Prepares the next pieces for players based on the current game mode.
   */
  prepareNextPieces() {
    if (this.practiceMode) {
      // Only Player 1 in Practice Mode
      this.nextPieces.player1 = this.getRandomShape();
      if (this.uiScene) {
        this.uiScene.updateNextPiece("player1", this.nextPieces.player1);
      }
    } else {
      // Both Players in Regular Mode
      this.nextPieces.player1 = this.getRandomShape();
      this.nextPieces.player2 = this.getRandomShape();
      if (this.uiScene) {
        this.uiScene.updateNextPiece("player1", this.nextPieces.player1);
        this.uiScene.updateNextPiece("player2", this.nextPieces.player2);
      }
    }
  }

  /**
   * Spawns new tetrominoes for active players based on the current game mode.
   */
  spawnNewPieces() {
    if (this.practiceMode) {
      // Only Player 1 in Practice Mode
      this.spawnPiece("player1");
    } else {
      // Both Players in Regular Mode
      this.spawnPiece("player1");
      this.spawnPiece("player2");
    }
  }

  /**
   * Spawns a tetromino for the specified player.
   * @param {string} player - The player identifier ("player1" or "player2").
   */
  spawnPiece(player) {
    if (!this.currentPieces[player] || !this.currentPieces[player].isActive) {
      const shape = this.nextPieces[player] || this.getRandomShape();
      this.currentPieces[player] = new Tetromino(this, shape, player);
      this.nextPieces[player] = this.getRandomShape();

      if (this.uiScene) {
        this.uiScene.updateNextPiece(player, this.nextPieces[player]);
      }

      if (!this.currentPieces[player].isValidPosition()) {
        this.gameOver(player);
      }
    }
  }

  /**
   * Handles game over logic for a player.
   * @param {string} losingPlayer - The player who lost ("player1" or "player2").
   */
  gameOver(losingPlayer) {
    this.isGameOver = true;
    let winningPlayer = "none";

    if (this.practiceMode) {
      // In Practice Mode, there's no opponent
      winningPlayer = "none";
    } else {
      // In Regular Mode, the other player wins
      winningPlayer = losingPlayer === "player1" ? "player2" : "player1";
    }

    if (this.uiScene) {
      this.uiScene.showGameOver(winningPlayer, this.scores);
    }

    // Pause the game
    this.scene.pause();
  }

  /**
   * Generates a random tetromino shape.
   * @returns {string} - A tetromino shape identifier ("I", "O", "T", "S", "Z", "J", "L").
   */
  getRandomShape() {
    const shapes = ["I", "O", "T", "S", "Z", "J", "L"];
    return shapes[Math.floor(Math.random() * shapes.length)];
  }

  /**
   * Sets up keyboard controls for players.
   */
  setupControls() {
    // Player 1 Controls (Always Active)
    this.input.keyboard.on("keydown-W", () => {
      if (!this.isPaused && !this.isGameOver) {
        this.currentPieces.player1?.moveUp();
      }
    });

    this.input.keyboard.on("keydown-S", () => {
      if (!this.isPaused && !this.isGameOver) {
        this.currentPieces.player1?.moveDown();
      }
    });

    this.input.keyboard.on("keydown-D", () => {
      if (!this.isPaused && !this.isGameOver) {
        this.currentPieces.player1?.moveRight();
      }
    });

    this.input.keyboard.on("keydown-E", () => {
      if (!this.isPaused && !this.isGameOver) {
        this.currentPieces.player1?.rotate();
      }
    });

    // Player 2 Controls (Active Only in Regular Mode)
    this.input.keyboard.on("keydown-UP", () => {
      if (!this.isPaused && !this.isGameOver && !this.practiceMode) {
        this.currentPieces.player2?.moveUp();
      }
    });

    this.input.keyboard.on("keydown-DOWN", () => {
      if (!this.isPaused && !this.isGameOver && !this.practiceMode) {
        this.currentPieces.player2?.moveDown();
      }
    });

    this.input.keyboard.on("keydown-LEFT", () => {
      if (!this.isPaused && !this.isGameOver && !this.practiceMode) {
        this.currentPieces.player2?.moveLeft();
      }
    });

    this.input.keyboard.on("keydown-SPACE", () => {
      if (!this.isPaused && !this.isGameOver && !this.practiceMode) {
        this.currentPieces.player2?.rotate();
      }
    });

    // Pause Control
    this.input.keyboard.on("keydown-ESC", () => {
      this.togglePause();
    });
  }

  /**
   * Toggles the pause state of the game.
   */
  togglePause() {
    this.isPaused = !this.isPaused;
    if (this.uiScene) {
      this.uiScene.showPauseMenu(this.isPaused);
    }

    if (this.isPaused) {
      this.scene.pause();
    } else {
      this.scene.resume();
    }
  }

  /**
   * The main game loop that handles automatic tetromino movement.
   */
  update(time) {
    if (this.isPaused || this.isGameOver) {
      return;
    }

    // Handle automatic movement for each active player
    ["player1", "player2"].forEach((player) => {
      if (this.practiceMode && player === "player2") {
        return; // Skip Player 2 in Practice Mode
      }

      if (time - this.lastMove[player] > this.moveSpeed) {
        const piece = this.currentPieces[player];
        if (piece && piece.isActive) {
          let canMove = false;

          if (player === "player1") {
            if (this.practiceMode) {
              canMove = piece.moveDown();
            } else {
              canMove = piece.moveRight();
            }
          } else if (player === "player2") {
            canMove = piece.moveLeft();
          }

          if (!canMove) {
            // Lock the piece and spawn a new one
            this.lockPiece(player);
            this.checkLines();
            this.spawnNewPieces();
          }
        }

        this.lastMove[player] = time;
      }
    });

    // Render the current game state
    this.drawGameState();
  }

  /**
   * Locks a tetromino into the grid and updates scores.
   * @param {string} player - The player who owns the tetromino.
   */
  lockPiece(player) {
    const piece = this.currentPieces[player];
    if (!piece) return;

    piece.blocks.forEach(([blockX, blockY]) => {
      const gridX = piece.x + blockX;
      const gridY = piece.y + blockY;
      this.grid.setCellValue(
        gridX,
        gridY,
        gameConfig.getColor(this.gridColor(player))
      );
    });

    // Mark the piece as inactive
    piece.isActive = false;

    // Update score
    this.scores[player] += gameConfig.mechanics.pointsPerPiece;
    if (this.uiScene) {
      this.uiScene.updateScore(player, this.scores[player]);
    }
  }

  /**
   * Determines the color to use when locking a piece based on the player.
   * @param {string} player - The player identifier.
   * @returns {number} - The hexadecimal color value.
   */
  gridColor(player) {
    return gameConfig.getColor(gameConfig.players[player].color);
  }

  /**
   * Checks for and handles completed lines (full columns).
   */
  checkLines() {
    let columnsCleared = 0;
    let clearedColumns = [];

    // Check each column from left to right
    for (let x = 0; x < this.gridWidth; x++) {
      if (this.grid.isColumnFull(x)) {
        clearedColumns.push(x);
        columnsCleared++;
      }
    }

    // If any columns are cleared, handle them
    if (clearedColumns.length > 0) {
      // Create visual effects for cleared columns
      clearedColumns.forEach((x) => {
        this.createColumnClearEffect(x);
      });

      // Delay the actual removal to allow effects to play
      this.time.delayedCall(300, () => {
        clearedColumns.forEach((x) => {
          this.removeColumn(x);
        });

        // Award points based on the number of cleared columns
        const points = columnsCleared * gameConfig.mechanics.pointsPerLine;
        if (this.practiceMode) {
          this.scores.player1 += points;
          if (this.uiScene) {
            this.uiScene.updateScore("player1", this.scores.player1);
          }
        } else {
          this.scores.player1 += points;
          this.scores.player2 += points;
          if (this.uiScene) {
            this.uiScene.updateScore("player1", this.scores.player1);
            this.uiScene.updateScore("player2", this.scores.player2);
          }
        }

        // Increase game speed
        this.moveSpeed = Math.max(
          this.moveSpeed - this.speedIncrease,
          this.minimumMoveSpeed
        );
      });
    }
  }

  /**
   * Creates a visual effect when a column is cleared.
   * @param {number} x - The x-coordinate of the cleared column.
   */
  createColumnClearEffect(x) {
    const effectGraphics = this.add.graphics();

    // Create a white flash effect
    effectGraphics.fillStyle(0xffffff, 1);
    effectGraphics.fillRect(
      this.gridOffsetX + x * this.cellSize,
      this.gridOffsetY,
      this.cellSize,
      this.gridHeight * this.cellSize
    );

    // Create a blinking animation
    let alpha = 1;
    const flashTimer = this.time.addEvent({
      delay: 50,
      callback: () => {
        alpha = alpha === 1 ? 0.3 : 1;
        effectGraphics.clear();
        effectGraphics.fillStyle(0xffffff, alpha);
        effectGraphics.fillRect(
          this.gridOffsetX + x * this.cellSize,
          this.gridOffsetY,
          this.cellSize,
          this.gridHeight * this.cellSize
        );
      },
      repeat: 5,
    });

    // Destroy the effect after the animation completes
    this.time.delayedCall(300, () => {
      effectGraphics.destroy();
    });
  }

  /**
   * Removes a cleared column from the grid and shifts columns accordingly.
   * @param {number} x - The x-coordinate of the cleared column.
   */
  removeColumn(x) {
    // Remove the column by setting all cells in the column to null
    for (let y = 0; y < this.gridHeight; y++) {
      this.grid.setCellValue(x, y, null);
    }

    // Shift all columns to the left of the cleared column to the right
    for (let currentX = x - 1; currentX >= 0; currentX--) {
      for (let y = 0; y < this.gridHeight; y++) {
        const value = this.grid.getCellValue(currentX, y);
        this.grid.setCellValue(currentX + 1, y, value);
        this.grid.setCellValue(currentX, y, null);
      }
    }

    // Shift all columns to the right of the cleared column to the left
    for (let currentX = x + 1; currentX < this.gridWidth; currentX++) {
      for (let y = 0; y < this.gridHeight; y++) {
        const value = this.grid.getCellValue(currentX, y);
        this.grid.setCellValue(currentX - 1, y, value);
        this.grid.setCellValue(currentX, y, null);
      }
    }
  }

  /**
   * Renders the current game state, including the grid, locked pieces, and active pieces.
   */
  drawGameState() {
    const graphics = this.gridGraphics;
    graphics.clear();

    // Draw grid border
    graphics.lineStyle(
      gameConfig.playfield.gridBorderWidth,
      gameConfig.getColor(gameConfig.playfield.gridBorderColor)
    );
    graphics.strokeRect(
      this.gridOffsetX,
      this.gridOffsetY,
      this.gridWidth * this.cellSize,
      this.gridHeight * this.cellSize
    );

    // Draw grid lines if enabled
    if (gameConfig.debug.showGridLines) {
      graphics.lineStyle(
        gameConfig.playfield.gridLineWidth,
        gameConfig.getColor(gameConfig.playfield.gridLineColor)
      );

      // Vertical lines
      for (let x = 0; x <= this.gridWidth; x++) {
        graphics.beginPath();
        graphics.moveTo(this.gridOffsetX + x * this.cellSize, this.gridOffsetY);
        graphics.lineTo(
          this.gridOffsetX + x * this.cellSize,
          this.gridOffsetY + this.gridHeight * this.cellSize
        );
        graphics.strokePath();
      }

      // Horizontal lines
      for (let y = 0; y <= this.gridHeight; y++) {
        graphics.beginPath();
        graphics.moveTo(this.gridOffsetX, this.gridOffsetY + y * this.cellSize);
        graphics.lineTo(
          this.gridOffsetX + this.gridWidth * this.cellSize,
          this.gridOffsetY + y * this.cellSize
        );
        graphics.strokePath();
      }
    }

    // Draw locked pieces
    for (let y = 0; y < this.gridHeight; y++) {
      for (let x = 0; x < this.gridWidth; x++) {
        const cellValue = this.grid.getCellValue(x, y);
        if (cellValue) {
          graphics.fillStyle(cellValue, 1);
          graphics.fillRect(
            this.gridOffsetX + x * this.cellSize,
            this.gridOffsetY + y * this.cellSize,
            this.cellSize - gameConfig.playfield.cellPadding,
            this.cellSize - gameConfig.playfield.cellPadding
          );
        }
      }
    }

    // Draw active tetrominoes
    Object.values(this.currentPieces).forEach((piece) => {
      if (piece && piece.isActive) {
        piece.draw(graphics);
      }
    });
  }

  /**
   * The main game loop that schedules automatic tetromino movements.
   */
  gameLoop() {
    if (!this.isPaused && !this.isGameOver) {
      // Create a new timer for automatic movement
      this.gameLoopTimer = this.time.addEvent({
        delay: this.moveSpeed,
        callback: () => {
          ["player1", "player2"].forEach((player) => {
            if (this.practiceMode && player === "player2") {
              return; // Skip Player 2 in Practice Mode
            }

            const piece = this.currentPieces[player];
            if (piece && piece.isActive) {
              let canMove = false;

              if (player === "player1") {
                if (this.practiceMode) {
                  canMove = piece.moveDown();
                } else {
                  canMove = piece.moveRight();
                }
              } else if (player === "player2") {
                canMove = piece.moveLeft();
              }

              if (!canMove) {
                // Lock the piece and spawn a new one
                this.lockPiece(player);
                this.checkLines();
                this.spawnNewPieces();
              }
            }
          });

          // Schedule the next iteration
          this.gameLoop();
        },
        callbackScope: this,
      });
    }
  }

  /**
   * Enters Practice Mode by adjusting the game state accordingly.
   */
  enterPracticeMode() {
    this.practiceMode = true;

    // Reset the game state
    this.resetGame();

    // Hide Player 2's UI
    if (this.uiScene) {
      this.uiScene.hidePlayerUI("player2");
    }

    // Add a wall to the grid (e.g., rightmost column)
    this.addPracticeModeWall();
  }

  /**
   * Exits Practice Mode by reverting the game state to regular two-player mode.
   */
  exitPracticeMode() {
    this.practiceMode = false;

    // Reset the game state
    this.resetGame();

    // Show Player 2's UI
    if (this.uiScene) {
      this.uiScene.showPlayerUI("player2");
    }

    // Remove the practice mode wall
    this.removePracticeModeWall();
  }

  /**
   * Adds a wall to the grid for Practice Mode by filling the rightmost column.
   */
  addPracticeModeWall() {
    const wallX = this.gridWidth - 1; // Rightmost column

    for (let y = 0; y < this.gridHeight; y++) {
      this.grid.setCellValue(wallX, y, gameConfig.getColor("#555555")); // Dark gray wall color
    }
  }

  /**
   * Removes the practice mode wall from the grid by clearing the rightmost column.
   */
  removePracticeModeWall() {
    const wallX = this.gridWidth - 1; // Rightmost column

    for (let y = 0; y < this.gridHeight; y++) {
      this.grid.setCellValue(wallX, y, null);
    }
  }

  /**
   * Resets the entire game state, including the grid, scores, and active pieces.
   */
  resetGame() {
    // Reset grid
    this.grid = new Grid(this.gridWidth, this.gridHeight);

    // Reset scores
    this.resetScores();

    // Reset next pieces
    this.resetPreviews();

    // Remove current active pieces
    this.currentPieces = {};

    // Prepare and spawn new pieces
    this.prepareNextPieces();
    this.spawnNewPieces();

    // Reset move speed
    this.moveSpeed = gameConfig.mechanics.initialMoveSpeed;

    // Reset game state flags
    this.isGameOver = false;
    this.isPaused = false;

    // Reset grid graphics
    this.gridGraphics.clear();

    // Restart the game loop
    if (this.gameLoopTimer) {
      this.gameLoopTimer.remove(false);
    }
    this.gameLoop();
  }
}

import { GRID_SIZE, CANVAS_WIDTH, CANVAS_HEIGHT, CHAMBER_TYPES, CASTE_TYPES, GAME_CONFIG } from './constants.js';
import { gameState, getTotalPopulation, updateVentilation } from './game-state.js';
import { Ant } from './ant.js';
import { render } from './renderer.js';
import { updateUI, setupUI } from './ui.js';

// Initialize game
export function initGame() {
    const canvas = document.getElementById('colony-canvas');
    canvas.width = CANVAS_WIDTH;
    canvas.height = CANVAS_HEIGHT;

    initializeGrid();
    placeStartingStructures();
    createStartingAnts();
    setupUI(canvas);

    // Start game loop
    let lastTime = Date.now();
    function gameLoop() {
        const currentTime = Date.now();
        const deltaTime = (currentTime - lastTime) / 1000; // Convert to seconds
        lastTime = currentTime;

        update(deltaTime);
        render(canvas);
        requestAnimationFrame(gameLoop);
    }

    gameLoop();
}

function initializeGrid() {
    for (let y = 0; y < GRID_SIZE; y++) {
        gameState.grid[y] = [];
        for (let x = 0; x < GRID_SIZE; x++) {
            // Create walls around perimeter
            if (x === 0 || x === GRID_SIZE - 1 || y === 0 || y === GRID_SIZE - 1) {
                gameState.grid[y][x] = CHAMBER_TYPES.WALL;
            } else {
                gameState.grid[y][x] = CHAMBER_TYPES.EMPTY;
            }
        }
    }
}

function placeStartingStructures() {
    const centerX = Math.floor(GRID_SIZE / 2);
    const centerY = Math.floor(GRID_SIZE / 2);

    // Queen's chamber (2x2)
    gameState.grid[centerY][centerX] = CHAMBER_TYPES.QUEEN;
    gameState.grid[centerY][centerX + 1] = CHAMBER_TYPES.QUEEN;
    gameState.grid[centerY + 1][centerX] = CHAMBER_TYPES.QUEEN;
    gameState.grid[centerY + 1][centerX + 1] = CHAMBER_TYPES.QUEEN;
    gameState.chambers.queenChamber = { x: centerX, y: centerY, width: 2, height: 2 };

    // Starting fungus farm (2x2)
    const farmX = centerX - 3;
    const farmY = centerY - 1;
    gameState.grid[farmY][farmX] = CHAMBER_TYPES.FUNGUS_FARM;
    gameState.grid[farmY][farmX + 1] = CHAMBER_TYPES.FUNGUS_FARM;
    gameState.grid[farmY + 1][farmX] = CHAMBER_TYPES.FUNGUS_FARM;
    gameState.grid[farmY + 1][farmX + 1] = CHAMBER_TYPES.FUNGUS_FARM;
    gameState.chambers.fungusFarms.push({ x: farmX, y: farmY, width: 2, height: 2 });

    // Entrances (4 cardinal directions)
    const entrancePositions = [
        { x: centerX, y: 1 }, // top
        { x: centerX, y: GRID_SIZE - 2 }, // bottom
        { x: 1, y: centerY }, // left
        { x: GRID_SIZE - 2, y: centerY } // right
    ];
    
    entrancePositions.forEach(pos => {
        gameState.grid[pos.y][pos.x] = CHAMBER_TYPES.ENTRANCE;
        gameState.chambers.entrances.push(pos);
    });
}

function createStartingAnts() {
    const queenPos = gameState.chambers.queenChamber;
    const spawnX = queenPos.x + 1;
    const spawnY = queenPos.y + 1;
    
    for (let i = 0; i < 5; i++) {
        gameState.ants.push(new Ant(CASTE_TYPES.FORAGER, spawnX, spawnY, gameState));
    }
    for (let i = 0; i < 3; i++) {
        gameState.ants.push(new Ant(CASTE_TYPES.FUNGUS_WORKER, spawnX, spawnY, gameState));
    }
    for (let i = 0; i < 2; i++) {
        gameState.ants.push(new Ant(CASTE_TYPES.BUILDER, spawnX, spawnY, gameState));
    }
}

// Update game state
function update(deltaTime) {
    // Update all ants
    gameState.ants.forEach(ant => {
        ant.update(deltaTime);
    });

    // Queen production
    updateQueen(deltaTime);

    // Update day timer
    gameState.dayTimer += deltaTime;
    if (gameState.dayTimer >= gameState.dayLength) {
        gameState.day++;
        gameState.dayTimer = 0;
    }

    // Calculate ventilation
    updateVentilation();

    // Update UI
    updateUI();
}

function updateQueen(deltaTime) {
    const totalPopulation = getTotalPopulation();
    
    // Food consumption
    const consumptionRate = totalPopulation * GAME_CONFIG.FOOD_CONSUMPTION_RATE;
    gameState.resources.food = Math.max(0, gameState.resources.food - consumptionRate * deltaTime);

    // Produce new ants if we have food
    if (gameState.resources.food > 0) {
        gameState.queen.productionTimer += deltaTime * gameState.queen.productionRate * gameState.efficiency;
        
        if (gameState.queen.productionTimer >= gameState.queen.productionInterval) {
            gameState.queen.productionTimer = 0;
            produceNewAnt();
        }
    }
}

function produceNewAnt() {
    // Determine which caste to produce based on ratios
    const rand = Math.random() * 100;
    let cumulativeRatio = 0;
    
    const queenPos = gameState.chambers.queenChamber;
    const spawnX = queenPos.x + 1;
    const spawnY = queenPos.y + 1;
    
    let antType;
    if (rand < (cumulativeRatio += gameState.ratios.forager)) {
        antType = CASTE_TYPES.FORAGER;
    } else if (rand < (cumulativeRatio += gameState.ratios.fungusWorker)) {
        antType = CASTE_TYPES.FUNGUS_WORKER;
    } else {
        antType = CASTE_TYPES.BUILDER;
    }
    
    gameState.ants.push(new Ant(antType, spawnX, spawnY, gameState));
}

// Start the game when page loads
window.addEventListener('load', initGame);


import { CHAMBER_TYPES, GRID_SIZE } from './constants.js';
import { gameState } from './game-state.js';

export function canPlaceChamber(x, y, width, height) {
    // Check if area is empty and within bounds
    if (x < 1 || y < 1 || x + width > GRID_SIZE - 1 || y + height > GRID_SIZE - 1) {
        return false;
    }
    
    for (let dy = 0; dy < height; dy++) {
        for (let dx = 0; dx < width; dx++) {
            if (gameState.grid[y + dy][x + dx] !== CHAMBER_TYPES.EMPTY) {
                return false;
            }
        }
    }
    
    return true;
}

export function placeFungusFarm(x, y) {
    // Place 2x2 fungus farm
    for (let dy = 0; dy < 2; dy++) {
        for (let dx = 0; dx < 2; dx++) {
            gameState.grid[y + dy][x + dx] = CHAMBER_TYPES.FUNGUS_FARM;
        }
    }
    gameState.chambers.fungusFarms.push({ x, y, width: 2, height: 2 });
}

export function placeVentilation(x, y) {
    // Place 1x1 ventilation
    gameState.grid[y][x] = CHAMBER_TYPES.VENTILATION;
    gameState.chambers.ventilationChambers.push({ x, y });
}


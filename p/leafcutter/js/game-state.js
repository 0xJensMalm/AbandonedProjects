import { GAME_CONFIG } from './constants.js';

export const gameState = {
    grid: [],
    resources: {
        food: 100,
        leaves: 0
    },
    ants: [],
    ratios: {
        forager: 50,
        fungusWorker: 30,
        builder: 20
    },
    chambers: {
        queenChamber: null,
        fungusFarms: [],
        ventilationChambers: [],
        entrances: []
    },
    queen: {
        productionTimer: 0,
        productionInterval: GAME_CONFIG.QUEEN_PRODUCTION_INTERVAL,
        productionRate: 1.0
    },
    day: 1,
    dayTimer: 0,
    dayLength: GAME_CONFIG.DAY_LENGTH,
    efficiency: 1.0,
    ventilationCapacity: 0,
    ventilationNeeded: 0,
    buildMode: null,
    hoveredTile: null
};

export function getTotalPopulation() {
    return gameState.ants.length;
}

export function getAntCountByType(type) {
    return gameState.ants.filter(ant => ant.type === type).length;
}

export function updateVentilation() {
    const farmCount = gameState.chambers.fungusFarms.length;
    const ventCount = gameState.chambers.ventilationChambers.length;
    const totalPopulation = getTotalPopulation();
    
    // Ventilation needed scales with farms and population
    gameState.ventilationNeeded = farmCount * 50 + totalPopulation * 2;
    gameState.ventilationCapacity = ventCount * GAME_CONFIG.VENTILATION_PER_CHAMBER;
    
    // Calculate efficiency based on ventilation
    if (gameState.ventilationCapacity >= gameState.ventilationNeeded) {
        gameState.efficiency = 1.0;
    } else {
        // Efficiency drops when ventilation is insufficient
        const ratio = gameState.ventilationCapacity / Math.max(1, gameState.ventilationNeeded);
        gameState.efficiency = Math.max(0.3, ratio); // Minimum 30% efficiency
    }
}


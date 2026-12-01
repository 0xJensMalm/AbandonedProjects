import { CHAMBER_TYPES, CASTE_TYPES, TILE_SIZE, GAME_CONFIG } from './constants.js';
import { gameState, getTotalPopulation, getAntCountByType } from './game-state.js';
import { canPlaceChamber, placeFungusFarm, placeVentilation } from './chambers.js';

export function updateUI() {
    const canvas = document.getElementById('colony-canvas');
    
    // Update canvas cursor based on build mode
    canvas.classList.toggle('build-mode', gameState.buildMode !== null);
    
    // Resources
    document.getElementById('food-display').textContent = Math.floor(gameState.resources.food);
    document.getElementById('leaves-display').textContent = gameState.resources.leaves;
    document.getElementById('population-display').textContent = getTotalPopulation();
    
    const ventPercent = Math.min(100, Math.floor((gameState.ventilationCapacity / Math.max(1, gameState.ventilationNeeded)) * 100));
    document.getElementById('ventilation-display').textContent = ventPercent + '%';
    
    document.getElementById('day-display').textContent = gameState.day;

    // Queen info
    document.getElementById('queen-rate').textContent = gameState.queen.productionRate.toFixed(1) + 'x';
    const timeToNext = Math.max(0, gameState.queen.productionInterval - gameState.queen.productionTimer);
    document.getElementById('ant-timer').textContent = timeToNext.toFixed(1) + 's';

    // Caste counts
    document.getElementById('forager-count').textContent = getAntCountByType(CASTE_TYPES.FORAGER);
    document.getElementById('worker-count').textContent = getAntCountByType(CASTE_TYPES.FUNGUS_WORKER);
    document.getElementById('builder-count').textContent = getAntCountByType(CASTE_TYPES.BUILDER);

    // Colony status
    document.getElementById('farm-count').textContent = gameState.chambers.fungusFarms.length;
    document.getElementById('vent-count').textContent = gameState.chambers.ventilationChambers.length;
    
    const effPercent = Math.floor(gameState.efficiency * 100);
    const effElement = document.getElementById('efficiency');
    effElement.textContent = effPercent + '%';
    effElement.className = '';
    if (effPercent < 70) {
        effElement.classList.add('danger');
    } else if (effPercent < 90) {
        effElement.classList.add('warning');
    }

    // Warnings
    updateWarnings();
    
    // Build buttons
    updateBuildButtons();
}

function updateWarnings() {
    const warningsDiv = document.getElementById('warnings');
    const warnings = [];
    
    if (gameState.efficiency < 0.9) {
        warnings.push('⚠️ Insufficient ventilation! Build more ventilation chambers.');
    }
    if (gameState.resources.food < 20) {
        warnings.push('⚠️ Food running low!');
    }
    if (gameState.resources.leaves > 50) {
        warnings.push('⚠️ Excess leaves! Need more fungus workers.');
    }
    
    if (warnings.length > 0) {
        warningsDiv.innerHTML = warnings.map(w => `<p>${w}</p>`).join('');
        warningsDiv.classList.add('active');
    } else {
        warningsDiv.classList.remove('active');
    }
}

function updateBuildButtons() {
    const farmBtn = document.getElementById('build-farm');
    const ventBtn = document.getElementById('build-vent');
    const buildIndicator = document.getElementById('build-mode-indicator');
    
    farmBtn.disabled = gameState.resources.food < GAME_CONFIG.FUNGUS_FARM_COST;
    ventBtn.disabled = gameState.resources.food < GAME_CONFIG.VENTILATION_COST;
    
    // Update build mode UI
    farmBtn.classList.toggle('active', gameState.buildMode === CHAMBER_TYPES.FUNGUS_FARM);
    ventBtn.classList.toggle('active', gameState.buildMode === CHAMBER_TYPES.VENTILATION);
    
    if (gameState.buildMode) {
        buildIndicator.classList.add('active');
        if (gameState.buildMode === CHAMBER_TYPES.FUNGUS_FARM) {
            buildIndicator.textContent = '🍄 Click to place Fungus Farm (2x2) | Right-click to cancel';
        } else {
            buildIndicator.textContent = '💨 Click to place Ventilation (1x1) | Right-click to cancel';
        }
    } else {
        buildIndicator.classList.remove('active');
    }
}

export function setupUI(canvas) {
    setupRatioSliders();
    setupBuildButtons();
    setupCanvasEvents(canvas);
}

function setupRatioSliders() {
    const foragerSlider = document.getElementById('forager-ratio');
    const workerSlider = document.getElementById('worker-ratio');
    const builderSlider = document.getElementById('builder-ratio');

    function updateRatios() {
        gameState.ratios.forager = parseInt(foragerSlider.value);
        gameState.ratios.fungusWorker = parseInt(workerSlider.value);
        gameState.ratios.builder = parseInt(builderSlider.value);

        document.getElementById('forager-ratio-value').textContent = gameState.ratios.forager + '%';
        document.getElementById('worker-ratio-value').textContent = gameState.ratios.fungusWorker + '%';
        document.getElementById('builder-ratio-value').textContent = gameState.ratios.builder + '%';
    }

    foragerSlider.addEventListener('input', updateRatios);
    workerSlider.addEventListener('input', updateRatios);
    builderSlider.addEventListener('input', updateRatios);
}

function setupBuildButtons() {
    document.getElementById('build-farm').addEventListener('click', () => {
        if (gameState.resources.food >= GAME_CONFIG.FUNGUS_FARM_COST) {
            gameState.buildMode = CHAMBER_TYPES.FUNGUS_FARM;
        }
    });

    document.getElementById('build-vent').addEventListener('click', () => {
        if (gameState.resources.food >= GAME_CONFIG.VENTILATION_COST) {
            gameState.buildMode = CHAMBER_TYPES.VENTILATION;
        }
    });
}

function setupCanvasEvents(canvas) {
    // Mouse move
    canvas.addEventListener('mousemove', (e) => {
        const rect = canvas.getBoundingClientRect();
        const x = Math.floor((e.clientX - rect.left) / TILE_SIZE);
        const y = Math.floor((e.clientY - rect.top) / TILE_SIZE);
        gameState.hoveredTile = { x, y };
    });

    canvas.addEventListener('mouseleave', () => {
        gameState.hoveredTile = null;
    });

    // Click to place
    canvas.addEventListener('click', (e) => {
        if (!gameState.buildMode) return;
        
        const rect = canvas.getBoundingClientRect();
        const x = Math.floor((e.clientX - rect.left) / TILE_SIZE);
        const y = Math.floor((e.clientY - rect.top) / TILE_SIZE);
        
        if (gameState.buildMode === CHAMBER_TYPES.FUNGUS_FARM) {
            if (gameState.resources.food >= GAME_CONFIG.FUNGUS_FARM_COST && canPlaceChamber(x, y, 2, 2)) {
                placeFungusFarm(x, y);
                gameState.resources.food -= GAME_CONFIG.FUNGUS_FARM_COST;
                gameState.buildMode = null;
            }
        } else if (gameState.buildMode === CHAMBER_TYPES.VENTILATION) {
            if (gameState.resources.food >= GAME_CONFIG.VENTILATION_COST && canPlaceChamber(x, y, 1, 1)) {
                placeVentilation(x, y);
                gameState.resources.food -= GAME_CONFIG.VENTILATION_COST;
                gameState.buildMode = null;
            }
        }
    });

    // Right click to cancel
    canvas.addEventListener('contextmenu', (e) => {
        e.preventDefault();
        gameState.buildMode = null;
    });
}


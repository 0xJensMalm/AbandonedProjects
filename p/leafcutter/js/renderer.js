import { CANVAS_WIDTH, CANVAS_HEIGHT, GRID_SIZE, TILE_SIZE, CHAMBER_TYPES } from './constants.js';
import { gameState } from './game-state.js';
import { canPlaceChamber } from './chambers.js';

export function render(canvas) {
    const ctx = canvas.getContext('2d');

    // Clear canvas
    ctx.fillStyle = '#0a0a0a';
    ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);

    // Draw grid lines
    ctx.strokeStyle = '#1a1a1a';
    ctx.lineWidth = 1;
    for (let i = 0; i <= GRID_SIZE; i++) {
        ctx.beginPath();
        ctx.moveTo(i * TILE_SIZE, 0);
        ctx.lineTo(i * TILE_SIZE, CANVAS_HEIGHT);
        ctx.stroke();
        
        ctx.beginPath();
        ctx.moveTo(0, i * TILE_SIZE);
        ctx.lineTo(CANVAS_WIDTH, i * TILE_SIZE);
        ctx.stroke();
    }

    // Draw chambers
    for (let y = 0; y < GRID_SIZE; y++) {
        for (let x = 0; x < GRID_SIZE; x++) {
            const chamber = gameState.grid[y][x];
            const px = x * TILE_SIZE;
            const py = y * TILE_SIZE;

            drawChamber(ctx, chamber, px, py);
        }
    }

    // Draw ants (only visible ones)
    gameState.ants.forEach(ant => {
        if (ant.visible) {
            drawAnt(ctx, ant);
        }
    });

    // Draw build mode overlay
    drawBuildOverlay(ctx);
}

function drawChamber(ctx, chamber, px, py) {
    switch(chamber) {
        case CHAMBER_TYPES.WALL:
            ctx.fillStyle = '#3d2817';
            ctx.fillRect(px, py, TILE_SIZE, TILE_SIZE);
            // Add texture
            ctx.fillStyle = '#4a3520';
            for (let i = 0; i < 3; i++) {
                const rx = px + Math.random() * TILE_SIZE;
                const ry = py + Math.random() * TILE_SIZE;
                ctx.fillRect(rx, ry, 2, 2);
            }
            break;
        
        case CHAMBER_TYPES.QUEEN:
            ctx.fillStyle = '#4a2860';
            ctx.fillRect(px + 2, py + 2, TILE_SIZE - 4, TILE_SIZE - 4);
            ctx.strokeStyle = '#7a4a90';
            ctx.strokeRect(px + 2, py + 2, TILE_SIZE - 4, TILE_SIZE - 4);
            break;
        
        case CHAMBER_TYPES.FUNGUS_FARM:
            ctx.fillStyle = '#2a4a2a';
            ctx.fillRect(px + 2, py + 2, TILE_SIZE - 4, TILE_SIZE - 4);
            ctx.fillStyle = '#4a7a4a';
            // Draw fungus dots
            for (let i = 0; i < 5; i++) {
                const fx = px + 5 + Math.random() * (TILE_SIZE - 10);
                const fy = py + 5 + Math.random() * (TILE_SIZE - 10);
                ctx.fillRect(fx, fy, 3, 3);
            }
            break;
        
        case CHAMBER_TYPES.VENTILATION:
            ctx.fillStyle = '#2a4a5a';
            ctx.fillRect(px + 2, py + 2, TILE_SIZE - 4, TILE_SIZE - 4);
            // Draw air flow lines
            ctx.strokeStyle = '#5a8aaa';
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.moveTo(px + TILE_SIZE * 0.3, py + 5);
            ctx.lineTo(px + TILE_SIZE * 0.7, py + TILE_SIZE - 5);
            ctx.stroke();
            ctx.beginPath();
            ctx.moveTo(px + TILE_SIZE * 0.7, py + 5);
            ctx.lineTo(px + TILE_SIZE * 0.3, py + TILE_SIZE - 5);
            ctx.stroke();
            break;
        
        case CHAMBER_TYPES.ENTRANCE:
            ctx.fillStyle = '#1a1a1a';
            ctx.fillRect(px + 2, py + 2, TILE_SIZE - 4, TILE_SIZE - 4);
            ctx.strokeStyle = '#5a5a2a';
            ctx.lineWidth = 2;
            ctx.strokeRect(px + 6, py + 6, TILE_SIZE - 12, TILE_SIZE - 12);
            break;
        
        case CHAMBER_TYPES.EMPTY:
            ctx.fillStyle = '#1a1a1a';
            ctx.fillRect(px + 2, py + 2, TILE_SIZE - 4, TILE_SIZE - 4);
            break;
    }
}

function drawAnt(ctx, ant) {
    const px = ant.x * TILE_SIZE;
    const py = ant.y * TILE_SIZE;
    
    // Draw ant as black dot
    ctx.fillStyle = '#000000';
    ctx.beginPath();
    ctx.arc(px, py, 4, 0, Math.PI * 2);
    ctx.fill();
    
    // If carrying leaf, show it above the ant
    if (ant.hasLeaf) {
        ctx.fillStyle = '#7CB342';
        ctx.fillRect(px - 3, py - 8, 6, 5);
        ctx.fillStyle = '#000000';
    }
}

function drawBuildOverlay(ctx) {
    if (gameState.buildMode && gameState.hoveredTile) {
        const { x, y } = gameState.hoveredTile;
        
        if (gameState.buildMode === CHAMBER_TYPES.FUNGUS_FARM) {
            // 2x2 preview
            if (canPlaceChamber(x, y, 2, 2)) {
                ctx.fillStyle = 'rgba(76, 175, 80, 0.4)';
            } else {
                ctx.fillStyle = 'rgba(255, 0, 0, 0.3)';
            }
            ctx.fillRect(x * TILE_SIZE, y * TILE_SIZE, TILE_SIZE * 2, TILE_SIZE * 2);
        } else if (gameState.buildMode === CHAMBER_TYPES.VENTILATION) {
            // 1x1 preview
            if (canPlaceChamber(x, y, 1, 1)) {
                ctx.fillStyle = 'rgba(66, 165, 245, 0.4)';
            } else {
                ctx.fillStyle = 'rgba(255, 0, 0, 0.3)';
            }
            ctx.fillRect(x * TILE_SIZE, y * TILE_SIZE, TILE_SIZE, TILE_SIZE);
        }
    }
}


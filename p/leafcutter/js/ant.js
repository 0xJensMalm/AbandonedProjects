import { CASTE_TYPES, ANT_STATES, GAME_CONFIG } from './constants.js';

export class Ant {
    constructor(type, x, y, gameState) {
        this.type = type;
        this.x = x;
        this.y = y;
        this.targetX = x;
        this.targetY = y;
        this.state = ANT_STATES.IDLE;
        this.timer = 0;
        this.hasLeaf = false;
        this.targetExit = null;
        this.targetFarm = null;
        this.speed = GAME_CONFIG.ANT_SPEED;
        this.gameState = gameState;
        this.visible = true; // Track visibility
    }

    update(deltaTime) {
        switch(this.type) {
            case CASTE_TYPES.FORAGER:
                this.updateForager(deltaTime);
                break;
            case CASTE_TYPES.FUNGUS_WORKER:
                this.updateFungusWorker(deltaTime);
                break;
            case CASTE_TYPES.BUILDER:
                this.updateBuilder(deltaTime);
                break;
        }
    }

    moveTowards(targetX, targetY, deltaTime) {
        const dx = targetX - this.x;
        const dy = targetY - this.y;
        const dist = Math.sqrt(dx * dx + dy * dy);
        
        if (dist < 0.1) {
            this.x = targetX;
            this.y = targetY;
            return true; // Reached target
        }
        
        const moveSpeed = this.speed * deltaTime;
        const ratio = Math.min(moveSpeed / dist, 1);
        this.x += dx * ratio;
        this.y += dy * ratio;
        return false;
    }

    updateForager(deltaTime) {
        if (this.state === ANT_STATES.IDLE) {
            // Start moving to an exit
            if (this.gameState.chambers.entrances.length > 0) {
                this.targetExit = this.gameState.chambers.entrances[
                    Math.floor(Math.random() * this.gameState.chambers.entrances.length)
                ];
                this.targetX = this.targetExit.x + 0.5;
                this.targetY = this.targetExit.y + 0.5;
                this.state = ANT_STATES.MOVING_TO_EXIT;
                this.visible = true;
            }
        } else if (this.state === ANT_STATES.MOVING_TO_EXIT) {
            if (this.moveTowards(this.targetX, this.targetY, deltaTime)) {
                // Reached exit, disappear and go forage outside
                this.visible = false;
                this.state = ANT_STATES.FORAGING_OUTSIDE;
                this.timer = (GAME_CONFIG.FORAGING_TIME_MIN + 
                             Math.random() * (GAME_CONFIG.FORAGING_TIME_MAX - GAME_CONFIG.FORAGING_TIME_MIN)) 
                             / this.gameState.efficiency;
            }
        } else if (this.state === ANT_STATES.FORAGING_OUTSIDE) {
            this.timer -= deltaTime;
            if (this.timer <= 0) {
                // Return with leaf, reappear at exit
                this.hasLeaf = true;
                this.visible = true;
                this.state = ANT_STATES.RETURNING_TO_FARM;
                
                // Find a fungus farm to return to
                if (this.gameState.chambers.fungusFarms.length > 0) {
                    this.targetFarm = this.gameState.chambers.fungusFarms[
                        Math.floor(Math.random() * this.gameState.chambers.fungusFarms.length)
                    ];
                    this.targetX = this.targetFarm.x + 1; // Center of 2x2
                    this.targetY = this.targetFarm.y + 1;
                } else {
                    // No farms, go back to queen
                    const queen = this.gameState.chambers.queenChamber;
                    this.targetX = queen.x + 1;
                    this.targetY = queen.y + 1;
                }
            }
        } else if (this.state === ANT_STATES.RETURNING_TO_FARM) {
            if (this.moveTowards(this.targetX, this.targetY, deltaTime)) {
                // Delivered leaf
                this.gameState.resources.leaves += 1;
                this.hasLeaf = false;
                this.state = ANT_STATES.IDLE;
            }
        }
    }

    updateFungusWorker(deltaTime) {
        // Fungus workers convert leaves to food
        if (this.gameState.chambers.fungusFarms.length === 0) return;
        
        if (this.state === ANT_STATES.IDLE && this.gameState.resources.leaves > 0) {
            this.state = ANT_STATES.WORKING;
            this.timer = (GAME_CONFIG.PROCESSING_TIME_MIN + 
                         Math.random() * (GAME_CONFIG.PROCESSING_TIME_MAX - GAME_CONFIG.PROCESSING_TIME_MIN)) 
                         / this.gameState.efficiency;
        } else if (this.state === ANT_STATES.WORKING) {
            this.timer -= deltaTime;
            if (this.timer <= 0) {
                if (this.gameState.resources.leaves > 0) {
                    this.gameState.resources.leaves -= 1;
                    this.gameState.resources.food += GAME_CONFIG.LEAF_TO_FOOD_RATIO;
                }
                this.state = ANT_STATES.IDLE;
            }
        }
    }

    updateBuilder(deltaTime) {
        this.state = ANT_STATES.WORKING;
    }
}


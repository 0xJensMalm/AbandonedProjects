// Game Constants
export const GRID_SIZE = 30; // Increased from 20
export const TILE_SIZE = 32; // Increased from 30
export const CANVAS_WIDTH = GRID_SIZE * TILE_SIZE;
export const CANVAS_HEIGHT = GRID_SIZE * TILE_SIZE;

export const CHAMBER_TYPES = {
    EMPTY: 'empty',
    WALL: 'wall',
    QUEEN: 'queen',
    FUNGUS_FARM: 'fungus_farm',
    VENTILATION: 'ventilation',
    ENTRANCE: 'entrance'
};

export const CASTE_TYPES = {
    FORAGER: 'forager',
    FUNGUS_WORKER: 'fungus_worker',
    BUILDER: 'builder'
};

export const ANT_STATES = {
    MOVING_TO_EXIT: 'moving_to_exit',
    FORAGING_OUTSIDE: 'foraging_outside',
    RETURNING_TO_FARM: 'returning_to_farm',
    WORKING: 'working',
    IDLE: 'idle'
};

export const GAME_CONFIG = {
    QUEEN_PRODUCTION_INTERVAL: 3, // seconds per ant
    FOOD_CONSUMPTION_RATE: 0.01, // food per ant per second
    FORAGING_TIME_MIN: 8,
    FORAGING_TIME_MAX: 12,
    PROCESSING_TIME_MIN: 6,
    PROCESSING_TIME_MAX: 8,
    LEAF_TO_FOOD_RATIO: 3,
    ANT_SPEED: 3, // tiles per second
    VENTILATION_PER_CHAMBER: 100,
    FUNGUS_FARM_COST: 50,
    VENTILATION_COST: 30,
    DAY_LENGTH: 60 // seconds
};


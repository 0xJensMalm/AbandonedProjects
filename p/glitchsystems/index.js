// Constants and adjustable parameters
const n = 160;
let grid = [];
let noiseScale = 99;  // Scale for noise function
let scaleFactor = 20;  // Factor for scaling the noise output
let switchModulo = 5;  // Modulo value for switch case
let initialSystemDuration = 2000; // Duration the initial system runs in milliseconds
let startTime; // Time when the sketch starts
let currentPatternFunction;

let colorThemes = {
    neon: {
        name: "Neon",
        colors: ['#FF00FF', '#00FFFF', '#FFFF00'] // Pink, Cyan, Yellow
    },
    retro: {
        name: "Retro",
        colors: ['#FF0000', '#00FF00', '#0000FF'] // Red, Green, Blue
    },
    sunset: {
        name: "Sunset",
        colors: ['#FF6347', '#FFD700', '#FF8C00'] // Tomato, Gold, Dark Orange
    }
};
let currentTheme = colorThemes.neon; // Start with default theme
let currentSystem = 'initial'; // 'initial' or 'glitch'

function setup() {
    createCanvas(windowWidth, windowHeight);
    grid = Array.from({ length: n }, () => []);
    initialize();
    startTime = millis(); // Record start time
}

function initialize() {
    const patterns = [drawCheckerboardPattern, drawLinesPattern, drawCirclePattern];
    currentPatternFunction = random(patterns); // Select a random pattern function
    currentSystem = 'initial'; // Reset to initial system if needed
    currentPatternFunction(); // Initialize the grid with a pattern
}

function draw() {
    if (currentSystem === 'initial' && millis() - startTime > initialSystemDuration) {
        currentSystem = 'glitch'; // Transition to glitch system after initial duration
    }

    if (currentSystem === 'initial') {
        currentPatternFunction(); // Continuously draw using the selected pattern function
    } else {
        drawGlitchSystem();
    }
    renderGrid();
}

function drawCheckerboardPattern() {
    for (let x = 0; x < n; x++) {
        for (let y = 0; y < n; y++) {
            let colorIndex = (x % 2 === 0) ^ (y % 2 === 0) ? 1 : 2;
            grid[x][y] = colorIndex;
        }
    }
}

function drawLinesPattern() {
    for (let x = 0; x < n; x++) {
        for (let y = 0; y < n; y++) {
            let colorIndex = (x % 3 === 0) ? 1 : (y % 4 === 0) ? 2 : 0;
            grid[x][y] = colorIndex;
        }
    }
}

function drawCirclePattern() {
    let centerX = n / 2;
    let centerY = n / 2;
    let radius = n / 3; // Large, centered circle

    for (let x = 0; x < n; x++) {
        for (let y = 0; y < n; y++) {
            if (dist(x, y, centerX, centerY) < radius) {
                grid[x][y] = (x + y) % 3; // Alternating colors within the circle
            } else {
                grid[x][y] = (x + y) % 3 === 0 ? 1 : 2; // Different pattern outside the circle
            }
        }
    }
}

function drawGlitchSystem() {
    let next = Array.from({ length: n }, () => []);
    for (let x = 0; x < n; x++) {
        for (let y = 0; y < n; y++) {
            const r = noise(x / noiseScale, y / noiseScale, frameCount / noiseScale);
            const sw = int(scaleFactor * r) % switchModulo;
            let val;
            switch (sw) {
                case 0:
                    val = grid[(x - 1 + n) % n][y];
                    break;
                case 1:
                    val = grid[(x + 1) % n][y];
                    break;
                case 2:
                    val = grid[x][(y - 1 + n) % n];
                    break;
                case 3:
                    val = grid[x][(y + 1) % n];
                    break;
                case 4:
                    val = grid[x][y];
            }
            next[x][y] = val;
        }
    }
    grid = next;
}

function renderGrid() {
    background(255);
    let pixelSize = min(width, height) / n;
    for (let x = 0; x < n; x++) {
        for (let y = 0; y < n; y++) {
            fill(currentTheme.colors[grid[x][y]]);
            noStroke();
            rect(x * pixelSize, y * pixelSize, pixelSize, pixelSize);
        }
    }
}

function windowResized() {
    resizeCanvas(windowWidth, windowHeight);
}

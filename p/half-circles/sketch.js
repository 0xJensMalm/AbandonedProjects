let colors;
let baseDiameter = 60;
let numLayers = 1;
let layerDiameters = [baseDiameter];
let horizontalOverlapIncrease = 0.6;
let scaleIncrease = 1.6;
let automationSpeed = 100; // Speed in milliseconds, 1000ms = 1 second
let autoGenerateInterval;

function setup() {
  createCanvas(800, 600);
  noLoop();

  colors = [
    "rgba(255, 87, 34, 0.6)", // Vibrant Orange
    "rgba(33, 150, 243, 0.6)", // Bright Blue
    "rgba(76, 175, 80, 0.6)", // Green
    "rgba(156, 39, 176, 0.6)", // Deep Purple
    "rgba(255, 235, 59, 0.6)", // Sunny Yellow
    "rgba(255, 193, 7, 0.6)", // Amber
    "rgba(244, 67, 54, 0.6)", // Red
    "rgba(0, 150, 136, 0.6)", // Teal
  ];

  let generateButton = createButton("Generate");
  generateButton.mousePressed(addLayer);

  let autoGenerateButton = createButton("Auto Generate");
  autoGenerateButton.mousePressed(startAutoGenerate);

  let resetButton = createButton("Reset");
  resetButton.mousePressed(resetLayers);
}

function draw() {
  background(30);
  adjustLayersToFit();
  drawLayers();
}

// Auto Generate function
function startAutoGenerate() {
  if (!autoGenerateInterval) {
    autoGenerateInterval = setInterval(addLayer, automationSpeed);
  }
}

// Function to stop auto-generation and clear interval
function stopAutoGenerate() {
  clearInterval(autoGenerateInterval);
  autoGenerateInterval = null;
}

// Reset function
function resetLayers() {
  stopAutoGenerate(); // Stop any ongoing auto-generation
  numLayers = 1; // Reset to 1 layer
  layerDiameters = [baseDiameter]; // Reset diameters
  redraw();
}

function drawLayers() {
  blendMode(ADD); // Enable additive blending for layer colors

  let offsetX = 0; // Initialize offsetX for the first layer

  for (let i = 0; i < numLayers; i++) {
    let currentDiameter = layerDiameters[i];
    let colorIndex = i % colors.length;
    drawHalfCircles(
      width / 2,
      height / 2,
      currentDiameter,
      offsetX,
      colors[colorIndex]
    );
    offsetX += (currentDiameter * (1 - horizontalOverlapIncrease)) / 2;
  }

  blendMode(BLEND); // Reset to default blend mode
}

function drawHalfCircles(x, y, diameter, offsetX, color) {
  fill(color);
  arc(x + offsetX, y, diameter, diameter, -HALF_PI, HALF_PI);
  arc(x - offsetX, y, diameter, diameter, HALF_PI, 3 * HALF_PI);
}

function addLayer() {
  let newDiameter = layerDiameters[layerDiameters.length - 1] * scaleIncrease;
  layerDiameters.push(newDiameter);
  numLayers++;
  redraw();
}
function adjustLayersToFit() {
  let totalWidth = getTotalWidth();
  let scaleFactor = 1;

  if (totalWidth > width) {
    scaleFactor = width / totalWidth;

    // Adjust diameters and horizontal overlap for all layers
    for (let i = 0; i < numLayers; i++) {
      layerDiameters[i] *= scaleFactor;
    }
  }
}

function getTotalWidth() {
  let totalWidth = 0;
  for (let i = 0; i < numLayers; i++) {
    let diameter = layerDiameters[i];
    let offsetX = (diameter * (1 - horizontalOverlapIncrease)) / 2;
    if (i === 0) {
      totalWidth += diameter; // Add the full diameter for the first layer
    } else {
      totalWidth += offsetX * 2; // Add both sides for subsequent layers
    }
  }
  return totalWidth;
}

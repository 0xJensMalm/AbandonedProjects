// Global variables
let canvas;
const CANVAS_WIDTH = 1000;
const CANVAS_HEIGHT = 800;
let GRID_SIZE = 25;
let currentColorCombo = 0;
let machineBlueprint;

// Control variables
let gridSizeSlider, numComponentsSlider, gearSizeSlider, regenerateButton;
let controlsY = 20; // Starting Y position for controls

// Array of color combinations: [theme name, bgColor, lineColor, constructColor]
const colorCombos = [
  ["Dark Theme", "#333333", "#666666", "#AAAAAA"],
  ["Blueprint", "#1C3F60", "#64B5F6", "#FFFFFF"],
  ["White Theme", "#FFFFFF", "#000000", "#666666"],
];

function setup() {
  canvas = createCanvas(CANVAS_WIDTH, CANVAS_HEIGHT);
  canvas.parent("sketch-holder");

  // Create controls
  createControls();

  // Initialize MachineBlueprint with ModularAssemblyStrategy
  machineBlueprint = new MachineBlueprint(
    new ModularAssemblyStrategy(),
    colorCombos[currentColorCombo][3] // constructColor
  );
}

function createControls() {
  let controlsX = width - 200; // X position for controls

  // Grid Size Slider
  createP("Grid Size").position(controlsX, controlsY).style("color", "white");
  gridSizeSlider = createSlider(10, 50, GRID_SIZE, 5);
  gridSizeSlider.position(controlsX, controlsY + 20);
  gridSizeSlider.style("width", "180px");

  controlsY += 60;

  // Number of Components Slider
  createP("Number of Components")
    .position(controlsX, controlsY)
    .style("color", "white");
  numComponentsSlider = createSlider(3, 10, 5, 1);
  numComponentsSlider.position(controlsX, controlsY + 20);
  numComponentsSlider.style("width", "180px");

  controlsY += 60;

  // Gear Size Slider
  createP("Gear Size").position(controlsX, controlsY).style("color", "white");
  gearSizeSlider = createSlider(1, 5, 2, 0.5);
  gearSizeSlider.position(controlsX, controlsY + 20);
  gearSizeSlider.style("width", "180px");

  controlsY += 60;

  // Regenerate Button
  regenerateButton = createButton("Regenerate Blueprint");
  regenerateButton.position(controlsX, controlsY);
  regenerateButton.mousePressed(regenerateBlueprint);
}

function draw() {
  const [themeName, bgColor, lineColor, constructColor] =
    colorCombos[currentColorCombo];
  background(bgColor);
  drawGrid(lineColor);
  drawRulers(lineColor);
  displayThemeName(themeName);

  // Update global variables based on slider values
  GRID_SIZE = gridSizeSlider.value();

  // Draw the machine blueprint
  machineBlueprint.draw();

  // Draw control labels
  fill(255);
  textAlign(RIGHT);
  text(`Grid Size: ${GRID_SIZE}`, width - 20, 35);
  text(`Components: ${numComponentsSlider.value()}`, width - 20, 95);
  text(`Gear Size: ${gearSizeSlider.value()}`, width - 20, 155);
}

function regenerateBlueprint() {
  let strategy = machineBlueprint.strategy;
  strategy.numComponents = numComponentsSlider.value();
  strategy.gearSizeMultiplier = gearSizeSlider.value();
  machineBlueprint.generateBlueprint();
}

function keyPressed() {
  if (key === "c" || key === "C") {
    // Cycle through color combinations
    currentColorCombo = (currentColorCombo + 1) % colorCombos.length;
    // Update construct color in MachineBlueprint
    machineBlueprint.constructColor = colorCombos[currentColorCombo][3];
    // Regenerate blueprint with the new color theme
    regenerateBlueprint();
    console.log(`Color Theme Changed to: ${colorCombos[currentColorCombo][0]}`);
  } else if (key === "d" || key === "D") {
    // Refresh the drawing by regenerating the blueprint
    regenerateBlueprint();
    console.log("Blueprint Refreshed with Current Settings.");
  }
}

// Add these functions that were referenced but not defined
function drawGrid(color) {
  stroke(color);
  strokeWeight(0.5);

  for (let x = 0; x < width; x += GRID_SIZE) {
    line(x, 0, x, height);
  }

  for (let y = 0; y < height; y += GRID_SIZE) {
    line(0, y, width, y);
  }
}

function drawRulers(color) {
  stroke(color);
  strokeWeight(1);
  textSize(10);
  textAlign(CENTER, CENTER);
  fill(color);

  // X-axis ruler
  for (let x = 0; x < width; x += GRID_SIZE) {
    line(x, height - 10, x, height);
    text(x / GRID_SIZE, x, height - 15);
  }

  // Y-axis ruler
  for (let y = 0; y < height; y += GRID_SIZE) {
    line(0, y, 10, y);
    push();
    translate(15, y);
    rotate(-HALF_PI);
    text(y / GRID_SIZE, 0, 0);
    pop();
  }
}

function displayThemeName(themeName) {
  fill(colorCombos[currentColorCombo][2]); // Use line color for text
  textSize(16);
  textAlign(LEFT, TOP);
  text(themeName, 10, 10);
}

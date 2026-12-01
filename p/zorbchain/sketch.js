const palette = [
  "#FF5733", // Red
  "#33FF57", // Green
  "#3357FF", // Blue
  "#F3FF33", // Yellow
  "#FF33F6", // Purple
];

// Configuration object for easy adjustments and default settings
const config = {
  orbSize: 10, // Default size of the orb
  gridSize: 1, // Start with a single orb
  zoomLevel: 1, // Default zoom level, no scale slider but variable is kept
  canvasSize: 700, // Canvas size
  spacingMultiplier: 0.5, // Controls the spacing between the orbs
  centerSliderValue: 0,
};

let gridSizeSlider, orbSizeSlider, centerSlider;
let orbColors = [];

function setup() {
  createCanvas(config.canvasSize, config.canvasSize, WEBGL);
  // Setup sliders
  gridSizeSlider = createSlider(1, 50, config.gridSize).position(20, 20);
  orbSizeSlider = createSlider(5, 50, config.orbSize).position(20, 50);
  centerSlider = createSlider(0, 100, 0).position(20, 80); // Slider ranging from 0% to 100%

  let changeColorsButton = createButton("Change Colors");
  changeColorsButton.position(20, 110);
  changeColorsButton.mousePressed(initializeOrbColors); // Call initializeOrbColors when clicked
  initializeOrbColors();
}

function draw() {
  background(220);
  orbitControl();

  // Update grid size, orb size, and center movement from sliders
  config.gridSize = gridSizeSlider.value();
  config.orbSize = orbSizeSlider.value();
  config.centerSliderValue = centerSlider.value();

  // Calculate the dynamic step
  const dynamicStep = calculateDynamicStep(
    config.gridSize,
    config.orbSize,
    config.spacingMultiplier
  );

  // Calculate the total structure width
  const totalStructureWidth =
    dynamicStep * (config.gridSize - 1) + config.orbSize * 2;

  // Calculate dynamic zoom to fit the structure within the canvas view
  const zoomFactor = config.canvasSize / 2 / totalStructureWidth;
  config.zoomLevel = zoomFactor * 0.8; // 0.8 for a bit of margin

  // Apply dynamic zoom
  scale(config.zoomLevel);

  // Center the grid
  translate(
    (-dynamicStep * (config.gridSize - 1)) / 2,
    (-dynamicStep * (config.gridSize - 1)) / 2,
    (-dynamicStep * (config.gridSize - 1)) / 2
  );

  setupLighting();

  // Calculate the center position based on the slider
  const centeringFactor = map(config.centerSliderValue, 0, 100, 0, 1);
  drawOrbsAndLines(dynamicStep, centeringFactor);
}
function drawOrb(x, y, z, color) {
  push();
  translate(x, y, z);
  noStroke();
  ambientMaterial(color); // Use the provided color
  sphere(config.orbSize);
  pop();
}

function calculateDynamicStep(gridSize, orbSize, spacingMultiplier) {
  if (gridSize <= 1) {
    return 0; // Single orb, no spacing needed
  }
  const totalOrbDiameter = orbSize * 2 * gridSize;
  const totalSpacing = (width - totalOrbDiameter) * spacingMultiplier;
  return (totalOrbDiameter + totalSpacing) / (gridSize - 1);
}

function setupLighting() {
  ambientLight(150);
  directionalLight(255, 255, 255, 0.5, -0.5, -0.5);
}

function drawOrbsAndLines(step, centeringFactor) {
  let colorIndex = 0; // Initialize color index for accessing individual orb colors

  const halfGrid = (config.gridSize - 1) / 2;

  for (let x = 0; x < config.gridSize; x++) {
    for (let y = 0; y < config.gridSize; y++) {
      for (let z = 0; z < config.gridSize; z++) {
        // Calculate the orb's default position
        let orbPosition = createVector(x * step, y * step, z * step);

        // Calculate the target position for each orb towards the center of its axis
        let targetX = halfGrid * step;
        let targetY = halfGrid * step;
        let targetZ = halfGrid * step;

        // Adjust positions based on the centeringFactor
        orbPosition.x = lerp(orbPosition.x, targetX, centeringFactor);
        orbPosition.y = lerp(orbPosition.y, targetY, centeringFactor);
        orbPosition.z = lerp(orbPosition.z, targetZ, centeringFactor);

        // If the slider is more than 50%, continue to move in the same direction
        if (config.centerSliderValue > 50) {
          let mirrorFactor = map(config.centerSliderValue, 50, 100, 0, 1);
          orbPosition.x = lerp(
            targetX,
            x * step + (x - halfGrid) * step * mirrorFactor,
            centeringFactor
          );
          orbPosition.y = lerp(
            targetY,
            y * step + (y - halfGrid) * step * mirrorFactor,
            centeringFactor
          );
          orbPosition.z = lerp(
            targetZ,
            z * step + (z - halfGrid) * step * mirrorFactor,
            centeringFactor
          );
        }

        // Use the stored color for this orb
        let orbColor = orbColors[colorIndex % orbColors.length];

        // Draw the orb at the interpolated position with the chosen color
        drawOrb(orbPosition.x, orbPosition.y, orbPosition.z, orbColor);

        colorIndex++; // Increment color index for the next orb

        // Here you could also call drawLines if you want to draw lines between the orbs
        // Remember to adjust the drawLines function to take into account the movement and overlap of orbs
      }
    }
  }
}

function initializeOrbColors() {
  orbColors = []; // Reset the array
  for (let i = 0; i < pow(config.gridSize, 3); i++) {
    // Assuming a 3D grid
    orbColors.push(random(palette)); // Assign a random color from the palette
  }
}

function drawLines(x, y, z, step) {
  stroke(255);
  strokeWeight(2);
  if (x < step * (config.gridSize - 1)) {
    line(x, y, z, x + step, y, z);
  }
  if (y < step * (config.gridSize - 1)) {
    line(x, y, z, x, y + step, z);
  }
  if (z < step * (config.gridSize - 1)) {
    line(x, y, z, x, y, z + step);
  }
}

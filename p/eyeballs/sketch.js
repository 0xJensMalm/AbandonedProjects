let irisColors = ["#0000FF", "#008000", "#A52A2A", "#808080", "#FFD700"]; // Available iris colors
let gridSize = 8; // Define the grid size
let padding = 50; // Padding around the grid
let eyeballColors = []; // Array to store the iris colors for each eyeball

function setup() {
  createCanvas(700, 700);
  noLoop(); // Initially prevent draw() from looping
  initEyeballColors(gridSize, gridSize); // Initialize the iris colors for each eyeball
}

function draw() {
  background(40); // Set the background color to white
  drawGrid(gridSize, gridSize); // Draw the grid with eyeballs
  drawFrame(); // Draw the black frame around the canvas
}
function drawEyeball(x, y, size, irisColor) {
  let eyeSize = size * 0.75; // White part of the eyeball
  let irisSize = eyeSize * 0.4; // Iris
  let pupilSize = irisSize * 0.5; // Pupil

  // Calculate the angle from the eyeball to the mouse position
  let angle = atan2(mouseY - y, mouseX - x);

  // Draw the white part of the eyeball
  fill(255);
  noStroke();
  ellipse(x, y, eyeSize, eyeSize);

  push(); // Start a new drawing state
  translate(x, y); // Translate to the center of the eyeball
  rotate(angle); // Rotate the drawing context by the calculated angle

  // Draw the colored iris facing the mouse
  fill(irisColor);
  ellipse(eyeSize * 0.32, 0, irisSize, irisSize * 1.67);

  // Draw the black pupil facing the mouse
  fill(0);
  ellipse(eyeSize * 0.43, 0, pupilSize, pupilSize * 1.67);

  pop(); // Restore original state
}

function drawGrid(rows, cols) {
  let effectiveWidth = width - padding * 2; // Width minus padding
  let effectiveHeight = height - padding * 2; // Height minus padding
  let gridSizeX = effectiveWidth / cols;
  let gridSizeY = effectiveHeight / rows;
  let size = min(gridSizeX, gridSizeY); // Determine the size of the grid cell

  for (let i = 0; i < cols; i++) {
    for (let j = 0; j < rows; j++) {
      let cellX = i * gridSizeX + gridSizeX / 2 + padding;
      let cellY = j * gridSizeY + gridSizeY / 2 + padding;
      let index = i + j * cols; // Calculate the index for the current cell in the eyeballColors array
      drawEyeball(cellX, cellY, size, eyeballColors[index]);
    }
  }
}

function initEyeballColors(rows, cols) {
  for (let i = 0; i < rows * cols; i++) {
    let color = random(irisColors); // Randomly select an iris color
    eyeballColors.push(color); // Store the selected color in the eyeballColors array
  }
}

function mouseMoved() {
  redraw(); // Redraw the sketch whenever the mouse moves
}

function drawFrame() {
  fill(0); // Set fill color to black for the frame
  let frameThickness = 25; // Thickness of the frame
  // Draw four rectangles to create the frame
  rect(0, 0, width, frameThickness); // Top
  rect(0, 0, frameThickness, height); // Left
  rect(width - frameThickness, 0, frameThickness, height); // Right
  rect(0, height - frameThickness, width, frameThickness); // Bottom
}

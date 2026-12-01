let squareSize = 89;
let pixelSize = 5;
let perlinFactor = 0.95;
let gridSize = 9;
let topMargin = 0;
let sliderMargin = 20;
let offsetX, offsetY;
let padding = 1;
let timeOffset = 0;
let animationSpeed = 0.007;
let colors;
let pixelSizeSlider;
let perlinFactorSlider;
let animationSpeedSlider;
let stopAnimationButton;
let stopAnimation = false;

function setup() {
  createCanvas(800, 800 + topMargin);
  noStroke();

  pixelSizeSlider = select("#pixelSizeSlider"); // Using P5.js's select function
  perlinFactorSlider = select("#perlinFactorSlider");
  animationSpeedSlider = select("#animationSpeedSlider");

  stopAnimationButton = select("#stopAnimationButton");
  stopAnimationButton.mousePressed(toggleAnimation);

  colors = [
    [
      color("#F4BB2A"),
      color("#E0E0E0"),
      color("#10578A"),
      color("#053354"),
      color("#0281A8"),
    ],
    [
      color("#0281A8"),
      color("#154A71"),
      color("#CBD5D9"),
      color("#F4BB2A"),
      color("#37ACE8"),
    ],
    [
      color("#CBD5D9"),
      color("#F4BB2A"),
      color("#154A71"),
      color("#37ACE8"),
      color("#0281A8"),
    ],
    [
      color("#CBD5D9"),
      color("#154A71"),
      color("#37ACE8"),
      color("#F4BB2A"),
      color("#0281A8"),
    ],
    [
      color("#CBD5D9"),
      color("#154A71"),
      color("#F4BB2A"),
      color("#37ACE8"),
      color("#0281A8"),
    ],
  ];

  offsetX = [];
  offsetY = [];
  for (let i = 0; i < 5; i++) {
    offsetX.push(random(1000));
    offsetY.push(random(1000));
  }
}

function draw() {
  // Update variables based on slider values
  pixelSize = pixelSizeSlider.value();
  perlinFactor = perlinFactorSlider.value();
  animationSpeed = animationSpeedSlider.value();

  background(255);
  timeOffset += animationSpeed;
  translate(0, topMargin);

  for (let i = 0; i < gridSize; i++) {
    for (let j = 0; j < gridSize; j++) {
      let group = determineGroup(i, j, gridSize);

      push();
      translate(i * squareSize + padding, j * squareSize + padding);
      drawPixels(group);
      pop();
    }
  }
}

function determineGroup(i, j, gridSize) {
  if (i === 0 || j === 0 || i === gridSize - 1 || j === gridSize - 1) {
    return 0;
  } else if (i === 1 || j === 1 || i === gridSize - 2 || j === gridSize - 2) {
    return 1;
  } else if (i === 2 || j === 2 || i === gridSize - 3 || j === gridSize - 3) {
    return 2;
  } else if (i === 3 || j === 3 || i === gridSize - 4 || j === gridSize - 4) {
    return 3;
  } else {
    return 4;
  }
}

function drawPixels(group) {
  for (let y = 0; y < squareSize / 2; y += pixelSize) {
    for (let x = 0; x < squareSize / 2; x += pixelSize) {
      let index =
        int(
          noise(
            (x + offsetX[group]) * perlinFactor,
            (y + offsetY[group]) * perlinFactor,
            timeOffset
          ) * colors[group].length
        ) % colors[group].length;
      fill(colors[group][index]);
      ellipse(x + pixelSize / 2, y + pixelSize / 2, pixelSize, pixelSize);
      ellipse(
        squareSize - x - pixelSize / 2 - 2 * padding,
        y + pixelSize / 2,
        pixelSize,
        pixelSize
      );
      ellipse(
        x + pixelSize / 2,
        squareSize - y - pixelSize / 2 - 2 * padding,
        pixelSize,
        pixelSize
      );
      ellipse(
        squareSize - x - pixelSize / 2 - 2 * padding,
        squareSize - y - pixelSize / 2 - 2 * padding,
        pixelSize,
        pixelSize
      );
    }
  }
}

function mouseClicked() {
  let i = floor((mouseX - padding) / squareSize);
  let j = floor((mouseY - padding - topMargin) / squareSize);

  if (i >= 0 && i < gridSize && j >= 0 && j < gridSize) {
    let group = determineGroup(i, j, gridSize);
    offsetX[group] = random(1000);
    offsetY[group] = random(1000);
  }
  redraw();
}

function toggleAnimation() {
  stopAnimation = !stopAnimation;
  if (stopAnimation) {
    stopAnimationButton.html("Start Animation"); // Update button text
    noLoop(); // Stop the draw loop
  } else {
    stopAnimationButton.html("Stop Animation"); // Update button text
    loop(); // Start the draw loop
  }
}

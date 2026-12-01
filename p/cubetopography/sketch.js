let cols, rows;
let scale = 20;
let w = 700;
let h = 700;
let cubeSize = 700;
let rotXSlider,
  rotYSlider,
  zoomSlider,
  scaleSlider,
  floorSlider,
  thresholdSlider;
let zoom, floorHeight;

function setup() {
  createCanvas(600, 600, WEBGL);
  cols = w / scale + 1;
  rows = h / scale + 1;

  // Create sliders
  rotXSlider = createSlider(0, TWO_PI, TWO_PI * 0.7, 0.01);
  rotYSlider = createSlider(0, TWO_PI, 0, 0.01);
  zoomSlider = createSlider(-1000, 0, -500, 1);
  scaleSlider = createSlider(0, 300, 50, 1);
  floorSlider = createSlider(-cubeSize / 2, cubeSize / 2, 0, 1);
  thresholdSlider = createSlider(0, 100, 50, 1); // Slider to adjust the elevation threshold

  // Position sliders
  rotXSlider.position(10, height + 50);
  rotYSlider.position(160, height + 50);
  zoomSlider.position(310, height + 50);
  scaleSlider.position(460, height + 50);
  floorSlider.position(610, height + 50);
  thresholdSlider.position(10, height + 70); // Position the threshold slider

  // Setup lighting
  directionalLight(255, 255, 255, 0, 0, -1);
}

function draw() {
  background(60);
  let rotX = rotXSlider.value();
  let rotY = rotYSlider.value();
  zoom = zoomSlider.value();
  let topographyScale = scaleSlider.value();
  floorHeight = floorSlider.value();
  let threshold = thresholdSlider.value();

  // Apply zoom and rotations
  translate(0, 0, zoom);
  rotateY(rotY);
  rotateX(rotX);

  // Draw the topography with elevation-based coloring
  push();
  translate(-w / 2, -h / 2, floorHeight);
  for (let y = 0; y < rows - 1; y++) {
    beginShape(TRIANGLE_STRIP);
    for (let x = 0; x < cols; x++) {
      let z0 = map(
        noise(x * 0.1, y * 0.1),
        0,
        1,
        -topographyScale,
        topographyScale
      );
      let z1 = map(
        noise(x * 0.1, (y + 1) * 0.1),
        0,
        1,
        -topographyScale,
        topographyScale
      );
      fillBasedOnHeight(z0, z1, threshold); // Set fill color based on height
      stroke(0); // Black lines around each triangle
      vertex(x * scale, y * scale, z0);
      vertex(x * scale, (y + 1) * scale, z1);
    }
    endShape();
  }
  pop();

  // Draw clouds on top of the cube
  push();
  translate(-w / 2, -h / 2, cubeSize / 2); // Position at the top of the cube
  for (let y = 0; y < rows - 1; y++) {
    beginShape(TRIANGLE_STRIP);
    for (let x = 0; x < cols; x++) {
      let cloudHeight = map(
        noise(x * 0.1, y * 0.1, frameCount * 0.01),
        0,
        1,
        0,
        50
      ); // Use Perlin noise for cloud height
      fill(255); // White clouds
      noStroke();
      vertex(x * scale, y * scale, cloudHeight);
      vertex(x * scale, (y + 1) * scale, cloudHeight);
    }
    endShape();
  }
  pop();

  // Draw the cube around the topography
  stroke(0);
  noFill();
  box(cubeSize);
}

function fillBasedOnHeight(z0, z1, threshold) {
  let avgZ = (z0 + z1) / 2;
  if (avgZ > threshold * 0.5) {
    fill(169, 169, 169); // Mountain Grey
  } else if (avgZ > -threshold * 0.5) {
    fill(34, 139, 34); // Grass Green
  } else {
    fill(30, 144, 255); // Water Blue
  }
}

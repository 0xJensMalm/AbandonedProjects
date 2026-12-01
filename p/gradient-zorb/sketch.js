let palettes = [
  ["#573022", "#5078e6", "#fae9f3"], // Palette 1: Warm colors 87,48,34 80,120,230 - 250,233,243
  //["#C70039", "#900C3F", "#581845"], // Palette 2: Cool colors
  //["#4A235A", "#154360", "#1B4F72"], // Palette 3: Dark colors
];
let selectedPalette = palettes[0]; // Default to the first palette
let detailSlider;

function setup() {
  createCanvas(windowWidth, windowHeight, WEBGL);
  angleMode(DEGREES);

  // Slider setup...
  detailSlider = createSlider(1, 25, 15); // Min, Max, Default values
  detailSlider.position(
    windowWidth / 2 - detailSlider.width / 2,
    windowHeight - 30
  ); // Positioning at the bottom center
  detailSlider.style("width", "200px"); // Adjust the width as needed
}

function draw() {
  background(30);

  // Rotate the whole scene so the orb rotates
  rotateX(frameCount * 0.5);
  rotateY(frameCount * 0.5);

  noFill();
  // Use the slider's value as the detail level
  let detailLevel = detailSlider.value();

  drawOrb(detailLevel); // Make sure to call this function to draw the orb
}

function drawOrb(detailLevel) {
  let rad = 200; // Radius of the orb

  // Convert color strings to p5 Color objects
  let topColor = color(selectedPalette[0]); // Color at the top pole
  let middleColor = color(selectedPalette[1]); // Color at the equator
  let bottomColor = color(selectedPalette[2]); // Color at the bottom pole

  for (let i = 0; i <= 180; i += detailLevel) {
    // Interpolate between top and middle colors for the upper hemisphere
    // and between middle and bottom colors for the lower hemisphere
    let t = i / 180; // Normalized [0, 1] based on the polar angle
    let vertexColor;
    if (t <= 0.5) {
      // Upper hemisphere
      vertexColor = lerpColor(topColor, middleColor, t * 2); // Double t because we're only covering half the range
    } else {
      // Lower hemisphere
      vertexColor = lerpColor(middleColor, bottomColor, (t - 0.5) * 2); // Shift and double t for the lower half
    }

    stroke(vertexColor);

    beginShape();
    for (let j = 0; j <= 360; j += detailLevel) {
      let x = rad * sin(i) * cos(j);
      let y = rad * sin(i) * sin(j);
      let z = rad * cos(i);
      vertex(x, y, z);
    }
    endShape(CLOSE);
  }
}

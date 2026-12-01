function applyNoise(value, intensity) {
  return value + noise(frameCount * 0.1) * intensity - intensity / 2;
}

class StoneTablet {
  constructor(gridCols, gridRows, cellSize, margin, scaleFactor) {
    this.w = (gridCols * cellSize + margin * 2) * scaleFactor;
    this.h = (gridRows * cellSize + margin * 2) * scaleFactor;
    this.depth = 30 * scaleFactor;
    this.x = (width - this.w) / 2;
    this.y = (height - this.h) / 2;
  }

  display() {
    push();

    // Draw the 3D sides with stroke
    fill(150, 150, 150); // Lighter shade for the sides
    stroke(0); // Darker stroke for the sides for contrast
    strokeWeight(2); // Set stroke weight for visibility

    // Right side
    beginShape();
    vertex(this.x + this.w, this.y);
    vertex(this.x + this.w + this.depth, this.y + this.depth);
    vertex(this.x + this.w + this.depth, this.y + this.h + this.depth);
    vertex(this.x + this.w, this.y + this.h);
    endShape(CLOSE);

    // Bottom side
    beginShape();
    vertex(this.x, this.y + this.h);
    vertex(this.x + this.depth, this.y + this.h + this.depth);
    vertex(this.x + this.w + this.depth, this.y + this.h + this.depth);
    vertex(this.x + this.w, this.y + this.h);
    endShape(CLOSE);

    // Draw the front face
    fill(169, 169, 169); // Stone color
    stroke(140, 140, 140); // Stone edge
    strokeWeight(2); // Consistent stroke weight for the front face
    rect(this.x, this.y, this.w, this.h);

    pop();
  }
}

class GlyphConstructor {
  constructor(x, y, w, h, cellSize) {
    this.x = x;
    this.y = y;
    this.w = w;
    this.h = h;
    this.cellSize = cellSize;
    this.cols = Math.floor(this.w / this.cellSize);
    this.rows = Math.floor(this.h / this.cellSize);
    this.currentRule = Math.floor(Math.random() * 2) + 1; // Store the current rule
    this.patterns = {
      // Define patterns
      1: { horizontal: [0, 1] },
      2: { horizontal: [this.rows - 2, this.rows - 1] },
    };
  }

  display() {
    this.drawGrid();
    // Choose a rule randomly: 1 for Rule#1, 2 for Rule#2
    const rule = Math.floor(Math.random() * 2) + 1;
    this.applyRule(rule);
    this.drawFrame();
  }

  drawGrid() {
    for (let i = 0; i < this.cols; i++) {
      for (let j = 0; j < this.rows; j++) {
        let x = this.x + i * this.cellSize;
        let y = this.y + j * this.cellSize;
        this.drawGlyph(x, y); // Drawing each glyph placeholder
      }
    }
  }

  drawFrame() {
    push();
    stroke(0); // Set the frame color
    strokeWeight(4); // Set the frame thickness
    noFill(); // Ensure the rectangle is only an outline
    rect(this.x, this.y, this.w, this.h); // Draw the rectangle frame
    pop();
  }

  applyRule(rule) {
    // Define patterns for more flexibility
    let patterns = {
      1: { horizontal: [0, 1] }, // Rule#1: Horizontal bars at the top 2 rows
      2: { horizontal: [this.rows - 2, this.rows - 1] }, // Rule#2: Horizontal bars at the bottom 2 rows
    };

    let currentPattern = patterns[rule];

    // Apply horizontal bars based on the pattern
    currentPattern.horizontal.forEach((row) => {
      this.drawHorizontalBar(row, "red");
    });

    // Fill in vertical bars in every cell not occupied by a horizontal bar
    for (let col = 0; col < this.cols; col++) {
      for (let row = 0; row < this.rows; row++) {
        if (!currentPattern.horizontal.includes(row)) {
          // Only if the row isn't reserved for a horizontal bar
          this.drawVerticalBar(col, row, "blue");
        }
      }
    }
  }

  drawHorizontalBar(row, color) {
    push();
    stroke(color);
    strokeWeight(3);
    noFill();
    let lineLength = this.w * 0.9; // 80% of the bar's width
    let startX = this.x + (this.w - lineLength) / 2; // Start point for the line to be centered horizontally
    let barTop = this.y + row * this.cellSize; // Top of the bar
    let barBottom = this.y + (row + 1) * this.cellSize; // Bottom of the bar
    line(startX, barTop, startX + lineLength, barTop); // Top line of the bar
    line(startX, barBottom, startX + lineLength, barBottom); // Bottom line of the bar
    pop();
  }

  drawVerticalBar(col, row, color) {
    push();
    stroke(color);
    strokeWeight(3);
    noFill();
    let lineLength = this.cellSize * 0.8; // 80% of the bar's height
    let startY =
      this.y + row * this.cellSize + (this.cellSize - lineLength) / 2; // Start point for the line to be centered vertically
    let barLeft = this.x + col * this.cellSize; // Left side of the bar
    let barRight = this.x + (col + 1) * this.cellSize; // Right side of the bar
    line(barLeft, startY, barLeft, startY + lineLength); // Left line of the bar
    line(barRight, startY, barRight, startY + lineLength); // Right line of the bar
    pop();
  }

  drawGlyph(x, y) {
    push();
    translate(x, y);
    noFill();
    stroke(0);
    rect(0, 0, this.cellSize, this.cellSize); // Placeholder for the glyph
    pop();
  }
}

class GlyphPopulator {
  constructor(glyphArea) {
    this.glyphArea = glyphArea; // The GlyphConstructor instance
  }

  populateGlyphs() {
    for (let col = 0; col < this.glyphArea.cols; col++) {
      for (let row = 0; row < this.glyphArea.rows; row++) {
        // Calculate the position for each glyph
        let x = this.glyphArea.x + col * this.glyphArea.cellSize;
        let y = this.glyphArea.y + row * this.glyphArea.cellSize;

        // Choose a random glyph type between 1 and 4 (inclusive)
        let glyphType = Math.floor(Math.random() * 4) + 1;

        // Create and display the glyph
        let glyph = new SingleCellGlyphs(
          x,
          y,
          this.glyphArea.cellSize,
          glyphType
        );
        glyph.display();
      }
    }
  }

  display() {
    this.populateGlyphs();
  }
}

function setup() {
  createCanvas(600, 800);
  background(194, 178, 128); // Set the background color

  let cellSize = 100;
  let gridCols = 5;
  let gridRows = 7;
  let margin = 20;
  let scaleFactor = 0.9;

  let stoneTablet = new StoneTablet(
    gridCols,
    gridRows,
    cellSize,
    margin,
    scaleFactor
  );
  stoneTablet.display();

  // Adjusted starting positions for the grid
  let glyphX =
    stoneTablet.x + (stoneTablet.w - gridCols * cellSize * scaleFactor) / 2;
  let glyphY =
    stoneTablet.y + (stoneTablet.h - gridRows * cellSize * scaleFactor) / 2;

  let glyphArea = new GlyphConstructor(
    glyphX,
    glyphY,
    gridCols * cellSize * scaleFactor,
    gridRows * cellSize * scaleFactor,
    cellSize * scaleFactor
  );
  glyphArea.display();

  let populator = new GlyphPopulator(glyphArea);
  populator.display();
}

function draw() {
  noLoop(); // Static display
}

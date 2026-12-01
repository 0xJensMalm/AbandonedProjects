new p5((sketch) => {
  // Constants for settings
  const FRAME_PADDING = 120;
  const ASPECT_RATIO = 3 / 4;
  const SECTIONS_RANGE = { min: 3, max: 8 };
  const FRAME_WIDTH = 8;
  const BG_COLOR = "#ebdec5";

  function getThemeColors(themeName) {
    const themes = {
      pastel: ["#ffb3ba", "#ffdfba", "#ffffba", "#baffc9", "#bae1ff"],
      monochrome: ["#333333", "#474747", "#5f5f5f", "#777777", "#8f8f8f"],
      vibrant: ["#e63946", "#f1faee", "#a8dadc", "#457b9d", "#1d3557"],
    };
    return themeName ? themes[themeName] : themes; // (Abandoned Projects: no name lists them all)
  }

  let selectedTheme; // Global variable to hold the selected theme

  function themeSelector() {
    const themeNames = Object.keys(getThemeColors("")); // Get all theme names
    selectedTheme = themeNames[Math.floor($fx.rand() * themeNames.length)];
    return selectedTheme;
  }

  let sectors;

  class PatternSystem {
    constructor(sketch, x, y, width, height) {
      this.sketch = sketch;
      this.x = x;
      this.y = y;
      this.width = width;
      this.height = height;
    }

    display() {
      // Base display method - does nothing
    }
  }

  // Subclass for the noise pattern
  class NoisePattern extends PatternSystem {
    constructor(sketch, x, y, width, height) {
      super(sketch, x, y, width, height);
      this.pixelSize = Math.floor(this.sketch.random() * 5 + 1); // Random pixel size between 1 and 6
      this.density = this.sketch.random(); // Random density of black vs white
      this.pattern = this.generateNoise();
    }

    generateNoise() {
      let pattern = [];
      for (let i = 0; i < this.width; i += this.pixelSize) {
        let row = [];
        for (let j = 0; j < this.height; j += this.pixelSize) {
          let col = this.sketch.random() > this.density ? 255 : 0;
          row.push(col);
        }
        pattern.push(row);
      }
      return pattern;
    }

    display() {
      for (let i = 0; i < this.pattern.length; i++) {
        for (let j = 0; j < this.pattern[i].length; j++) {
          this.sketch.fill(this.pattern[i][j]);
          this.sketch.noStroke();
          this.sketch.rect(
            this.x + i * this.pixelSize,
            this.y + j * this.pixelSize,
            this.pixelSize,
            this.pixelSize
          );
        }
      }
    }
  }

  class LinePattern extends PatternSystem {
    constructor(sketch, x, y, width, height, themeName) {
      super(sketch, x, y, width, height);
      this.scale = Math.floor($fx.rand() * 10 + 1); // Random scale between 1 and 10
      const colors = getThemeColors(themeName || selectedTheme); // Get colors based on the theme (Abandoned Projects: falls back to the chosen theme)
      this.strokeColor = colors[Math.floor($fx.rand() * colors.length)]; // Pick a random color from the theme
      this.buffer = sketch.createGraphics(width, height);
      this.drawPatternOnce(); // Draw pattern once to the buffer
    }

    drawPatternOnce() {
      this.buffer.strokeWeight(3);
      this.buffer.stroke(this.strokeColor); // Use the selected theme color
      for (let x = 0; x < this.width; x += this.scale) {
        for (let y = 0; y < this.height; y += this.scale) {
          let c = this.sketch.floor($fx.rand() * 4);
          switch (c) {
            case 0:
              this.buffer.line(x, y, x + this.scale, y + this.scale);
              break;
            case 1:
              this.buffer.line(x, y + this.scale, x + this.scale, y);
              break;
            case 2:
              this.buffer.line(x, y, x, y + this.scale);
              break;
            case 3:
              this.buffer.line(x, y, x + this.scale, y);
              break;
          }
        }
      }
    }

    display() {
      this.sketch.image(this.buffer, this.x, this.y);
    }
  }

  function createRandomPatternSystem(sketch, x, y, width, height) {
    const type = sketch.floor($fx.rand() * 2); // Randomly select between 0 and 1 using $fx.rand()
    if (type === 0) {
      return new NoisePattern(sketch, x, y, width, height);
    } else {
      return new LinePattern(sketch, x, y, width, height);
    }
  }

  function setupCanvas(themeName) {
    sketch.createCanvas(sketch.windowWidth, sketch.windowHeight);
    sketch.windowResized();
    let sectionHeight = (sketch.height - 2 * FRAME_PADDING) / sectors;
    noiseSystems = [];

    for (let i = 0; i < sectors; i++) {
      let y = FRAME_PADDING + i * sectionHeight;
      let patternSystem = createRandomPatternSystem(
        sketch,
        FRAME_PADDING,
        y,
        sketch.width - 2 * FRAME_PADDING,
        sectionHeight,
        themeName
      );
      noiseSystems.push(patternSystem);
    }
  }

  sketch.setup = function () {
    sectors = Math.floor(
      $fx.rand() * (SECTIONS_RANGE.max - SECTIONS_RANGE.min + 1) +
        SECTIONS_RANGE.min
    );
    const themeName = themeSelector(); // Select a random theme at start
    setupCanvas(themeName); // Pass the theme name to the setup canvas
    $fx.features({
      "Number of sections": sectors,
      "Theme:": themeName, // Register the theme in fx features
    });
  };

  sketch.draw = function () {
    sketch.background(BG_COLOR);
    drawFrameWithSections();
    noiseSystems.forEach((system) => system.display());
  };

  function drawFrameWithSections() {
    let frameWidth = sketch.width - 2 * FRAME_PADDING;
    let frameHeight = sketch.height - 2 * FRAME_PADDING;
    let frameX = (sketch.width - frameWidth) / 2;
    let frameY = (sketch.height - frameHeight) / 2;

    sketch.stroke(0);
    sketch.strokeWeight(FRAME_WIDTH);
    sketch.noFill();
    sketch.rect(frameX, frameY, frameWidth, frameHeight);
  }

  sketch.windowResized = function () {
    let canvasWidth, canvasHeight;
    if (sketch.windowWidth / sketch.windowHeight > ASPECT_RATIO) {
      canvasHeight = sketch.windowHeight;
      canvasWidth = canvasHeight * ASPECT_RATIO;
    } else {
      canvasWidth = sketch.windowWidth;
      canvasHeight = canvasWidth / ASPECT_RATIO;
    }
    sketch.resizeCanvas(canvasWidth, canvasHeight);
  };
});

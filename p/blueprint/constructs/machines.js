// machines.js

// =========================
// Helper Functions
// =========================

/**
 * Snaps a value to the nearest grid line based on GRID_SIZE.
 * @param {number} value - The value to snap.
 * @returns {number} - The snapped value.
 */
function snapToGrid(value) {
  return Math.round(value / GRID_SIZE) * GRID_SIZE;
}

// =========================
// Helper Classes for Strategies
// =========================

/**
 * Represents a Gear component.
 */
class Gear {
  constructor(x, y, radius, teeth) {
    this.x = snapToGrid(x);
    this.y = snapToGrid(y);
    this.radius = radius;
    this.teeth = teeth;
  }

  draw(color) {
    stroke(color);
    noFill();
    ellipse(this.x, this.y, this.radius * 2);
    // Draw teeth
    let angleStep = TWO_PI / this.teeth;
    for (let i = 0; i < this.teeth; i++) {
      let angle = i * angleStep;
      let innerR = this.radius;
      let outerR = this.radius + GRID_SIZE * 0.3;
      let x1 = this.x + innerR * cos(angle);
      let y1 = this.y + innerR * sin(angle);
      let x2 = this.x + outerR * cos(angle);
      let y2 = this.y + outerR * sin(angle);
      line(x1, y1, x2, y2);
    }
  }
}

/**
 * Represents a Shaft component.
 */
class Shaft {
  constructor(x, y, angle, length) {
    this.x = snapToGrid(x);
    this.y = snapToGrid(y);
    this.angle = angle;
    this.length = length;
  }

  endX() {
    return snapToGrid(this.x + this.length * cos(this.angle));
  }

  endY() {
    return snapToGrid(this.y + this.length * sin(this.angle));
  }

  draw(color) {
    stroke(color);
    strokeWeight(2);
    line(this.x, this.y, this.endX(), this.endY());
  }
}

/**
 * Represents a Connector component.
 */
class Connector {
  constructor(x, y, angle, type) {
    this.x = snapToGrid(x);
    this.y = snapToGrid(y);
    this.angle = angle;
    this.type = type; // e.g., 'hinge', 'joint'
  }

  draw(color) {
    stroke(color);
    noFill();
    strokeWeight(2);
    ellipse(this.x, this.y, GRID_SIZE * 0.5);
    if (this.type === "hinge") {
      line(
        this.x - GRID_SIZE * 0.25,
        this.y,
        this.x + GRID_SIZE * 0.25,
        this.y
      );
    }
  }
}

// =========================
// Strategy Base Class
// =========================

/**
 * Abstract base class for machine generation strategies.
 */
class MachineStrategy {
  generate(blueprint) {
    throw new Error("generate() must be implemented by subclass.");
  }

  draw(blueprint, color) {
    throw new Error("draw() must be implemented by subclass.");
  }
}

// =========================
// Modular Component Assembly Strategy
// =========================

/**
 * Assembles machine constructs using modular components.
 */
class ModularAssemblyStrategy extends MachineStrategy {
  constructor() {
    super();
    this.numComponents = 5;
    this.gearSizeMultiplier = 2;
  }

  generate(blueprint) {
    // Start with a central gear
    let centerX = width / 2;
    let centerY = height / 2;
    let gear = new Gear(
      centerX,
      centerY,
      GRID_SIZE * this.gearSizeMultiplier,
      floor(random(8, 16))
    );
    blueprint.components.push(gear);

    // Add a random number of shafts and connectors
    for (let i = 0; i < this.numComponents; i++) {
      // Select a random existing component to attach to
      let base = random(blueprint.components);
      let angle = random([0, HALF_PI, PI, 3 * HALF_PI]);
      let length = GRID_SIZE * floor(random(2, 5));
      let shaft = new Shaft(base.x, base.y, angle, length);
      blueprint.components.push(shaft);

      // Optionally add a connector or another gear at the end of the shaft
      if (random() < 0.5) {
        let connectorType = random(["hinge", "joint"]);
        let connector = new Connector(
          shaft.endX(),
          shaft.endY(),
          angle,
          connectorType
        );
        blueprint.components.push(connector);
      } else {
        let gearRadius =
          GRID_SIZE * this.gearSizeMultiplier * random(0.75, 1.25);
        let newGear = new Gear(
          shaft.endX(),
          shaft.endY(),
          gearRadius,
          floor(random(8, 16))
        );
        blueprint.components.push(newGear);
      }
    }
  }

  draw(blueprint, color) {
    blueprint.components.forEach((component) => {
      component.draw(color);
    });
  }
}

// =========================
// MachineBlueprint Class
// =========================

/**
 * Manages the current strategy and handles blueprint generation and rendering.
 */
class MachineBlueprint {
  constructor(strategy, constructColor) {
    this.strategy = strategy;
    this.constructColor = constructColor;
    this.components = [];
    this.generateBlueprint();
  }

  setStrategy(strategy) {
    this.strategy = strategy;
    this.generateBlueprint();
  }

  generateBlueprint() {
    this.components = [];
    if (this.strategy) {
      this.strategy.generate(this);
    }
  }

  draw() {
    if (this.strategy) {
      this.strategy.draw(this, this.constructColor);
    }
  }
}

// Base Pattern class
class Pattern {
  constructor(config) {
    this.config = {
      ...Pattern.defaultConfig,
      ...config,
    };
    this.path = [];
    this.counter = 0;
  }

  static defaultConfig = {
    order: 5,
    strokeWidth: 2,
    margin: 100,
    color: [30, 60, 90],
    opacity: 180,
    animationSpeed: 1,
  };

  setup(p5, width, height) {
    this.size = Math.min(width, height) - this.config.margin * 2;
    this.N = Math.pow(2, this.config.order);
    this.total = this.N * this.N;

    p5.noFill();
    p5.strokeWeight(this.config.strokeWidth);
    const { color, opacity } = this.config;
    p5.stroke(color[0], color[1], color[2], opacity);
  }

  draw(p5) {
    for (let i = 0; i < this.config.animationSpeed; i++) {
      if (this.counter < this.path.length - 1) {
        let pos1 = this.path[this.counter];
        let pos2 = this.path[this.counter + 1];
        p5.line(pos1.x, pos1.y, pos2.x, pos2.y);
        this.counter++;
      }
    }
    return this.counter >= this.path.length - 1;
  }

  // Helper function to scale and center path points
  scaleAndCenterPath(p5, width, height, points) {
    let minX = Infinity,
      minY = Infinity;
    let maxX = -Infinity,
      maxY = -Infinity;

    points.forEach((p) => {
      minX = Math.min(minX, p.x);
      minY = Math.min(minY, p.y);
      maxX = Math.max(maxX, p.x);
      maxY = Math.max(maxY, p.y);
    });

    const scale = this.size / Math.max(maxX - minX, maxY - minY);

    return points.map((p) =>
      p5.createVector(
        (p.x - minX) * scale + (width - (maxX - minX) * scale) / 2,
        (p.y - minY) * scale + (height - (maxY - minY) * scale) / 2
      )
    );
  }
}

// Hilbert Curve Pattern
class HilbertPattern extends Pattern {
  setup(p5, width, height) {
    super.setup(p5, width, height);

    for (let i = 0; i < this.total; i++) {
      this.path[i] = this.hilbertCurve(p5, i);
      this.path[i].mult(this.size / this.N);
      this.path[i].add((width - this.size) / 2, (height - this.size) / 2);
    }
  }

  hilbertCurve(p5, i) {
    const points = [
      p5.createVector(0, 0),
      p5.createVector(0, 1),
      p5.createVector(1, 1),
      p5.createVector(1, 0),
    ];

    let index = i & 3;
    let v = points[index];

    for (let j = 1; j < this.config.order; j++) {
      i = i >>> 2;
      index = i & 3;
      let len = Math.pow(2, j);

      if (index == 0) {
        let temp = v.x;
        v.x = v.y;
        v.y = temp;
      } else if (index == 1) {
        v.y += len;
      } else if (index == 2) {
        v.x += len;
        v.y += len;
      } else if (index == 3) {
        let temp = len - 1 - v.x;
        v.x = len - 1 - v.y;
        v.y = temp;
        v.x += len;
      }
    }

    return v;
  }
}

// Peano Curve Pattern
class PeanoPattern extends Pattern {
  setup(p5, width, height) {
    super.setup(p5, width, height);
    this.path = this.generatePeanoCurve(p5, this.config.order);
    this.path = this.scaleAndCenterPath(p5, width, height, this.path);
  }

  generatePeanoCurve(p5, order) {
    const points = [];
    const direction = { x: 1, y: 0 };
    const pos = p5.createVector(0, 0);

    const rules = {
      F: "F+F-F-F-F+F+F+F-F",
      "+": "+",
      "-": "-",
    };

    let sequence = "F";
    for (let i = 0; i < order; i++) {
      sequence = sequence
        .split("")
        .map((c) => rules[c] || c)
        .join("");
    }

    points.push(pos.copy());
    const step = 1 / Math.pow(3, order);

    sequence.split("").forEach((c) => {
      switch (c) {
        case "F":
          pos.x += direction.x * step;
          pos.y += direction.y * step;
          points.push(pos.copy());
          break;
        case "+":
          const temp = direction.x;
          direction.x = -direction.y;
          direction.y = temp;
          break;
        case "-":
          const temp2 = direction.x;
          direction.x = direction.y;
          direction.y = -temp2;
          break;
      }
    });

    return points;
  }
}

// Moore Curve Pattern
class MoorePattern extends Pattern {
  setup(p5, width, height) {
    super.setup(p5, width, height);
    this.path = this.generateMooreCurve(p5, this.config.order);
    this.path = this.scaleAndCenterPath(p5, width, height, this.path);
  }

  generateMooreCurve(p5, order) {
    const points = [];
    const pos = p5.createVector(0, 0);

    const rules = {
      L: "L+F+R--F--R+F+L",
      R: "R--F--L+F+L++F++R",
      F: "F",
    };

    let sequence = "L+F+R--F--R+F+L";
    for (let i = 1; i < order; i++) {
      sequence = sequence
        .split("")
        .map((c) => rules[c] || c)
        .join("");
    }

    points.push(pos.copy());
    const step = 1 / Math.pow(2, order);
    let angle = 0;

    sequence.split("").forEach((c) => {
      switch (c) {
        case "F":
          pos.x += Math.cos(angle) * step;
          pos.y += Math.sin(angle) * step;
          points.push(pos.copy());
          break;
        case "+":
          angle += Math.PI / 2;
          break;
        case "-":
          angle -= Math.PI / 2;
          break;
      }
    });

    return points;
  }
}

// Configuration object
const config = {
  order: 4,
  strokeWidth: 2,
  margin: 100,
  color: [30, 60, 90],
  opacity: 180,
  animationSpeed: 5,
  patternType: "hilbert", // 'hilbert', 'peano', or 'moore'
};

// P5.js setup and draw functions
let pattern;

function setup() {
  createCanvas(1200, 800);
  background(245, 245, 245);

  // Create pattern based on config
  switch (config.patternType) {
    case "peano":
      pattern = new PeanoPattern(config);
      break;
    case "moore":
      pattern = new MoorePattern(config);
      break;
    case "hilbert":
    default:
      pattern = new HilbertPattern(config);
  }

  pattern.setup(window, width, height);
}

function draw() {
  if (pattern.draw(window)) {
    noLoop();
  }
}

// GeoGrid - Drawing Modes
// Pattern generation and rendering for different geometric modes

export const MODES = {
  triangle: {
    id: 'triangle',
    name: 'Triangle',
    icon: 'triangle',
  },
  circle: {
    id: 'circle',
    name: 'Circle',
    icon: 'circle',
  },
  algorithm: {
    id: 'algorithm',
    name: 'Algorithm',
    icon: 'algorithm',
  },
};

export const MODE_LIST = Object.values(MODES);
export const DEFAULT_MODE = 'triangle';

export const ALGOS = {
  noise:       { id: 'noise',       name: 'Perlin Noise' },
  wave:        { id: 'wave',        name: 'Wave' },
  mandelbrot:  { id: 'mandelbrot',  name: 'Mandelbrot' },
  spiral:      { id: 'spiral',      name: 'Spiral' },
};
export const ALGO_LIST = Object.values(ALGOS);

// Generate pattern data based on mode
// opts = { algo, gridRows, gridCols, field } — only used for algorithm mode
export function generatePatternForMode(mode, complexity, seedFn, randomFn, floorFn, opts = {}) {
  const gridRes = complexity + 1;

  if (mode === 'algorithm') {
    return generateAlgorithmPattern(opts.algo || 'noise', opts.gridRows || 10, opts.gridCols || 10, gridRes, opts.field, randomFn, floorFn);
  }
  if (mode === 'circle') {
    return generateCirclePattern(gridRes, randomFn, floorFn);
  }

  // Default: triangle mode
  return generateTrianglePattern(gridRes, randomFn, floorFn);
}

// Triangle pattern generation (original)
function generateTrianglePattern(gridRes, randomFn, floorFn) {
  const triangles = [];
  
  for (let row = 0; row < gridRes - 1; row++) {
    for (let col = 0; col < gridRes - 1; col++) {
      const x0 = col / (gridRes - 1);
      const y0 = row / (gridRes - 1);
      const x1 = (col + 1) / (gridRes - 1);
      const y1 = (row + 1) / (gridRes - 1);
      
      const tl = { x: x0, y: y0 };
      const tr = { x: x1, y: y0 };
      const bl = { x: x0, y: y1 };
      const br = { x: x1, y: y1 };
      
      const diagDirection = randomFn() > 0.5;
      const colorIdx1 = floorFn(randomFn() * 8);
      const colorIdx2 = floorFn(randomFn() * 8);
      
      if (diagDirection) {
        triangles.push({ vertices: [tl, tr, br], colorIndex: colorIdx1 });
        triangles.push({ vertices: [tl, br, bl], colorIndex: colorIdx2 });
      } else {
        triangles.push({ vertices: [tl, tr, bl], colorIndex: colorIdx1 });
        triangles.push({ vertices: [tr, br, bl], colorIndex: colorIdx2 });
      }
    }
  }
  
  return { gridRes, triangles, mode: 'triangle' };
}

// Circle/arc pattern generation
function generateCirclePattern(gridRes, randomFn, floorFn) {
  const cells = [];
  
  for (let row = 0; row < gridRes - 1; row++) {
    for (let col = 0; col < gridRes - 1; col++) {
      const x = col / (gridRes - 1);
      const y = row / (gridRes - 1);
      const w = 1 / (gridRes - 1);
      const h = 1 / (gridRes - 1);
      
      // Pick a random corner for the arc origin (0-3)
      const corner = floorFn(randomFn() * 4);
      const bgColorIdx = floorFn(randomFn() * 8);
      const arcColorIdx = floorFn(randomFn() * 8);
      
      cells.push({
        x, y, w, h,
        corner,
        bgColorIndex: bgColorIdx,
        arcColorIndex: arcColorIdx,
      });
    }
  }
  
  return { gridRes, cells, mode: 'circle' };
}

// Algorithm pattern: pre-compute per-cell geometry (from field) + colors (random)
function generateAlgorithmPattern(algo, gridRows, gridCols, gridRes, field, randomFn, floorFn) {
  const cells = [];
  const subCellCount = (gridRes - 1) * (gridRes - 1);

  for (let row = 0; row < gridRows; row++) {
    for (let col = 0; col < gridCols; col++) {
      const fieldVal = field ? field[row * gridCols + col] : 0.5;
      const diagDirection = fieldVal > 0.5;

      // Color indices are still random (from seed), shapes driven by field
      const colorIndices = [];
      for (let i = 0; i < subCellCount * 2; i++) {
        colorIndices.push(floorFn(randomFn() * 8));
      }

      cells.push({ diagDirection, colors: colorIndices });
    }
  }

  return { mode: 'algorithm', algo, gridRows, gridCols, gridRes, cells };
}

// Draw a single cell based on mode
// row/col only needed for algorithm mode (to look up per-cell data)
export function drawCellForMode(pattern, size, colors, p5, row = 0, col = 0) {
  if (pattern.mode === 'algorithm') {
    drawAlgorithmCell(pattern, size, colors, p5, row, col);
  } else if (pattern.mode === 'circle') {
    drawCircleCell(pattern, size, colors, p5);
  } else {
    drawTriangleCell(pattern, size, colors, p5);
  }
}

// Draw triangle cell
function drawTriangleCell(pattern, size, colors, p5) {
  p5.noStroke();
  for (const tri of pattern.triangles) {
    p5.fill(colors[tri.colorIndex % colors.length]);
    p5.beginShape();
    for (const v of tri.vertices) {
      p5.vertex(v.x * size, v.y * size);
    }
    p5.endShape(p5.CLOSE);
  }
}

// Draw circle/arc cell
function drawCircleCell(pattern, size, colors, p5) {
  p5.noStroke();
  
  for (const cell of pattern.cells) {
    const x = cell.x * size;
    const y = cell.y * size;
    const w = cell.w * size;
    const h = cell.h * size;
    
    // Draw background rectangle
    p5.fill(colors[cell.bgColorIndex % colors.length]);
    p5.rect(x, y, w, h);
    
    // Calculate arc center and angles based on corner
    let cx, cy, startAngle, endAngle;
    
    switch (cell.corner) {
      case 0: // Top-left corner - arc goes down-right
        cx = x;
        cy = y;
        startAngle = 0;
        endAngle = p5.HALF_PI;
        break;
      case 1: // Top-right corner - arc goes down-left
        cx = x + w;
        cy = y;
        startAngle = p5.HALF_PI;
        endAngle = p5.PI;
        break;
      case 2: // Bottom-right corner - arc goes up-left
        cx = x + w;
        cy = y + h;
        startAngle = p5.PI;
        endAngle = p5.PI + p5.HALF_PI;
        break;
      case 3: // Bottom-left corner - arc goes up-right
        cx = x;
        cy = y + h;
        startAngle = p5.PI + p5.HALF_PI;
        endAngle = p5.TWO_PI;
        break;
    }
    
    // Draw quarter circle arc (pie slice)
    p5.fill(colors[cell.arcColorIndex % colors.length]);
    p5.arc(cx, cy, w * 2, h * 2, startAngle, endAngle, p5.PIE);
  }
}

// Draw algorithm cell: field value drove diagonal direction, colors are random
function drawAlgorithmCell(pattern, size, colors, p5, row, col) {
  const ci = row * pattern.gridCols + col;
  const { diagDirection, colors: colorIndices } = pattern.cells[ci];
  const { gridRes } = pattern;

  p5.noStroke();
  let idx = 0;

  for (let r = 0; r < gridRes - 1; r++) {
    for (let c = 0; c < gridRes - 1; c++) {
      const x0 = (c / (gridRes - 1)) * size;
      const y0 = (r / (gridRes - 1)) * size;
      const x1 = ((c + 1) / (gridRes - 1)) * size;
      const y1 = ((r + 1) / (gridRes - 1)) * size;

      const col1 = colors[colorIndices[idx++] % colors.length];
      const col2 = colors[colorIndices[idx++] % colors.length];

      if (diagDirection) {
        p5.fill(col1);
        p5.beginShape(); p5.vertex(x0, y0); p5.vertex(x1, y0); p5.vertex(x1, y1); p5.endShape(p5.CLOSE);
        p5.fill(col2);
        p5.beginShape(); p5.vertex(x0, y0); p5.vertex(x1, y1); p5.vertex(x0, y1); p5.endShape(p5.CLOSE);
      } else {
        p5.fill(col1);
        p5.beginShape(); p5.vertex(x0, y0); p5.vertex(x1, y0); p5.vertex(x0, y1); p5.endShape(p5.CLOSE);
        p5.fill(col2);
        p5.beginShape(); p5.vertex(x1, y0); p5.vertex(x1, y1); p5.vertex(x0, y1); p5.endShape(p5.CLOSE);
      }
    }
  }
}

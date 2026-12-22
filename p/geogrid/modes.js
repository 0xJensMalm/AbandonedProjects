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

// Draw the whole grid on a 2D context. In triangle and circle mode every cell is the
// same, so one cell is drawn once and stamped, which keeps big grids fast.
export function drawGrid(ctx, pattern, rows, cols, size, offX, offY, colors) {
  if (pattern.mode === 'algorithm') return drawShapes(ctx, pattern, rows, cols, size, offX, offY, colors);

  const m = ctx.getTransform(), scale = m.a;
  const n = pattern.gridRes - 1;
  const px = n * Math.max(1, Math.ceil((size * scale) / n)); // whole pixels per sub-cell: no seams
  const tile = document.createElement('canvas');
  tile.width = tile.height = px;
  drawShapes(tile.getContext('2d'), pattern, 1, 1, px, 0, 0, colors);

  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  const at = (origin, off, i) => Math.round(origin + (off + i * size) * scale); // cells share exact pixel edges
  for (let row = 0; row < rows; row++) {
    const y = at(m.f, offY, row), h = at(m.f, offY, row + 1) - y;
    for (let col = 0; col < cols; col++) {
      const x = at(m.e, offX, col);
      ctx.drawImage(tile, x, y, at(m.e, offX, col + 1) - x, h);
    }
  }
  ctx.restore();
}

// Shapes are collected per colour and filled together.
function drawShapes(ctx, pattern, rows, cols, size, offX, offY, colors) {
  const flats = colors.map(() => []); // triangles and squares, as lists of points
  const arcs = colors.map(() => []);
  let count = 0;
  const poly = (colorIndex, pts) => { flats[colorIndex % colors.length].push(pts); count++; };

  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < cols; col++) {
      const ox = offX + col * size, oy = offY + row * size;
      if (pattern.mode === 'triangle') {
        for (const { vertices: [a, b, c], colorIndex } of pattern.triangles) {
          poly(colorIndex, [ox + a.x * size, oy + a.y * size, ox + b.x * size, oy + b.y * size, ox + c.x * size, oy + c.y * size]);
        }
      } else if (pattern.mode === 'circle') {
        for (const cell of pattern.cells) {
          const x = ox + cell.x * size, y = oy + cell.y * size, w = cell.w * size;
          poly(cell.bgColorIndex, [x, y, x + w, y, x + w, y + w, x, y + w]);
          const right = cell.corner === 1 || cell.corner === 2, low = cell.corner >= 2;
          arcs[cell.arcColorIndex % colors.length].push([x + (right ? w : 0), y + (low ? w : 0), w, cell.corner * Math.PI / 2]);
        }
      } else {
        // Rows and columns can be ahead of the pattern while a slider moves
        const cell = pattern.cells[(row % pattern.gridRows) * pattern.gridCols + (col % pattern.gridCols)];
        const n = pattern.gridRes - 1, u = size / n;
        for (let r = 0, i = 0; r < n; r++) {
          for (let c = 0; c < n; c++) {
            const x0 = ox + c * u, y0 = oy + r * u, x1 = x0 + u, y1 = y0 + u;
            const c1 = cell.colors[i++], c2 = cell.colors[i++];
            if (cell.diagDirection) {
              poly(c1, [x0, y0, x1, y0, x1, y1]);
              poly(c2, [x0, y0, x1, y1, x0, y1]);
            } else {
              poly(c1, [x0, y0, x1, y0, x0, y1]);
              poly(c2, [x1, y0, x1, y1, x0, y1]);
            }
          }
        }
      }
    }
  }

  ctx.save();
  // A hair of the same colour around each shape hides the seams between neighbours
  ctx.lineWidth = 0.6;
  const seams = count < 30000;
  const CHUNK = 60; // short paths fill much faster than very long ones
  flats.forEach((list, k) => {
    ctx.fillStyle = ctx.strokeStyle = colors[k];
    for (let i = 0; i < list.length; i += CHUNK) {
      ctx.beginPath();
      for (const p of list.slice(i, i + CHUNK)) {
        ctx.moveTo(p[0], p[1]);
        for (let j = 2; j < p.length; j += 2) ctx.lineTo(p[j], p[j + 1]);
        ctx.closePath();
      }
      ctx.fill();
      if (seams) ctx.stroke();
    }
  });
  arcs.forEach((list, k) => {
    ctx.fillStyle = colors[k];
    for (let i = 0; i < list.length; i += CHUNK) {
      ctx.beginPath();
      for (const [cx, cy, r, start] of list.slice(i, i + CHUNK)) {
        ctx.moveTo(cx, cy);
        ctx.arc(cx, cy, r, start, start + Math.PI / 2);
        ctx.closePath();
      }
      ctx.fill();
    }
  });
  ctx.restore();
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

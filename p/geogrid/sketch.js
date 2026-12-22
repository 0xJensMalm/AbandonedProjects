// GeoGrid - Core Drawing Module
// p5.js setup, draw, and pattern generation

import { 
  state, 
  initState, 
  recalcGridDims, 
  loadHashFromUrl, 
  syncHashToUrl,
  loadFavorites,
  getThemeColors,
  seedTokenToRandomValue,
  randomizeLook,
} from './state.js';

import { 
  initControls, 
  syncControlsToState, 
  refreshThemeUI, 
  updateHashDisplay,
  updateSignature,
  applySignatureColorForBg,
} from './controls.js';

import { initGallery, updateFavoriteButton } from './gallery.js';
import { initExport, exportHighRes } from './export.js';
import { generatePatternForMode, drawGrid } from './modes.js';

// p5.js instance mode would be cleaner, but keeping global mode for compatibility
window.setup = async function() {
  // Initialize state
  initState();
  
  // Load favorites from localStorage/JSON
  await loadFavorites();
  
  // Check URL for hash parameter
  if (!loadHashFromUrl()) randomizeLook();
  recalcGridDims();
  
  // Create canvas
  const { w, h } = getCanvasSizeForAspect();
  const canvas = createCanvas(w, h);
  canvas.parent('canvas-container');
  state.canvasEl = canvas.elt;
  
  noLoop();
  
  // Generate initial pattern
  generatePattern();
  
  // Initialize controls with callbacks
  initControls({
    generate: generatePattern,
    redraw: redrawSoon,
    resize: resizeToAspect,
    exportFn: exportHighRes,
  });
  
  // Initialize export module
  initExport({
    resize: resizeToAspect,
    redraw: () => redraw(),
    syncSignature: syncSignatureLayout,
  });
  
  // Initialize gallery
  initGallery(handleStateChange);
  
  // Sync UI to state
  syncControlsToState();
  recalcGridDims();
  refreshThemeUI();
  updateHashDisplay();
  syncHashToUrl();
  updateFavoriteButton();
  resizeToAspect();
  redraw();
};

window.draw = function() {
  // p5 can call draw while setup is still loading the favorites
  if (!state.pattern) return;
  
  const colors = getThemeColors();
  
  // Canvas background
  background(state.bgColor);
  
  // Frame background (outside canvas)
  document.body.style.backgroundColor = state.bgColor;
  
  // Signature color
  applySignatureColorForBg();
  
  // Compute square cell size that fits BOTH axes
  const cellSize = Math.min(width / state.gridCols, height / state.gridRows);
  
  // Center the grid so empty margins are symmetric
  const gridW = cellSize * state.gridCols;
  const gridH = cellSize * state.gridRows;
  const offsetX = (width - gridW) / 2;
  const offsetY = (height - gridH) / 2;
  
  drawGrid(drawingContext, state.pattern, state.gridRows, state.gridCols, cellSize, offsetX, offsetY, colors);
  
  updateSignature();
  syncSignatureLayout();
};

// Handle state changes from gallery
function handleStateChange() {
  syncControlsToState();
  generatePattern();
  refreshThemeUI();
  updateHashDisplay();
  updateFavoriteButton();
  redraw();
}

// Pattern generation
function generatePattern() {
  const seedVal = seedTokenToRandomValue(state.seed);
  randomSeed(seedVal);

  // For algorithm mode: compute the scalar field (uses p5 globals noiseSeed/noise)
  let field = null;
  if (state.mode === 'algorithm') {
    field = computeAlgorithmField(state.algo, state.gridRows, state.gridCols, state.complexity, seedVal);
  }

  state.pattern = generatePatternForMode(
    state.mode,
    state.complexity,
    () => randomSeed(seedVal),
    () => random(),
    (n) => floor(n),
    { algo: state.algo, gridRows: state.gridRows, gridCols: state.gridCols, field }
  );

  updateHashDisplay();
}

// Compute a scalar field [0,1] per grid cell — drives geometry in algorithm mode
function computeAlgorithmField(algo, gridRows, gridCols, complexity, seedVal) {
  const field = new Float32Array(gridRows * gridCols);
  const scale = 1 + (complexity - 1) * 0.6;

  if (algo === 'noise') {
    noiseSeed(seedVal);
    for (let r = 0; r < gridRows; r++) {
      for (let c = 0; c < gridCols; c++) {
        field[r * gridCols + c] = noise(c * scale / gridCols * 3, r * scale / gridRows * 3);
      }
    }
  } else if (algo === 'wave') {
    const freq = complexity + 1;
    for (let r = 0; r < gridRows; r++) {
      for (let c = 0; c < gridCols; c++) {
        const v = Math.sin(c / gridCols * freq * Math.PI * 2) *
                  Math.cos(r / gridRows * freq * Math.PI * 2);
        field[r * gridCols + c] = (v + 1) / 2;
      }
    }
  } else if (algo === 'mandelbrot') {
    const maxIter = 20 + complexity * 15;
    for (let r = 0; r < gridRows; r++) {
      for (let c = 0; c < gridCols; c++) {
        const cx = (c / gridCols) * 3.5 - 2.5;
        const cy = (r / gridRows) * 2.5 - 1.25;
        let zx = 0, zy = 0, iter = 0;
        while (zx * zx + zy * zy < 4 && iter < maxIter) {
          const tmp = zx * zx - zy * zy + cx;
          zy = 2 * zx * zy + cy;
          zx = tmp;
          iter++;
        }
        field[r * gridCols + c] = iter / maxIter;
      }
    }
  } else if (algo === 'spiral') {
    const turns = complexity + 1;
    for (let r = 0; r < gridRows; r++) {
      for (let c = 0; c < gridCols; c++) {
        const dx = c / gridCols - 0.5;
        const dy = r / gridRows - 0.5;
        const rad = Math.sqrt(dx * dx + dy * dy) * 2;
        const theta = Math.atan2(dy, dx);
        field[r * gridCols + c] = (Math.sin(rad * turns * Math.PI * 2 - theta * 2) + 1) / 2;
      }
    }
  }

  return field;
}

// Slider drags fire faster than the screen updates: draw at most once per frame.
let redrawQueued = false;
function redrawSoon() {
  if (redrawQueued) return;
  redrawQueued = true;
  requestAnimationFrame(() => {
    redrawQueued = false;
    redraw();
  });
}

// Canvas sizing
// The largest canvas that fits beside (or above) the controls, with room for the signature
function getCanvasSizeForAspect() {
  const wrapper = document.getElementById('artwork-wrapper');
  const css = getComputedStyle(wrapper);
  const availW = wrapper.clientWidth - parseFloat(css.paddingLeft) - parseFloat(css.paddingRight);
  const narrow = window.innerWidth <= 760;
  const availH = (narrow ? window.innerHeight * 0.78 : window.innerHeight - parseFloat(css.paddingTop) - parseFloat(css.paddingBottom)) - 52;
  const ratio = state.aspectMode === 'landscape' ? 3 / 2 : state.aspectMode === 'portrait' ? 2 / 3 : 1;
  const h = Math.max(120, Math.min(availH, availW / ratio));
  return { w: Math.floor(h * ratio), h: Math.floor(h) };
}

function resizeToAspect() {
  const { w, h } = getCanvasSizeForAspect();
  if (w !== width || h !== height) resizeCanvas(w, h, true);
}

window.windowResized = function() {
  resizeToAspect();
  redraw();
};

// Signature layout
function syncSignatureLayout() {
  const wrapper = document.getElementById('artwork-wrapper');
  const signature = document.getElementById('signature');
  if (!wrapper || !signature || !state.canvasEl) return;
  
  const cRect = state.canvasEl.getBoundingClientRect();
  
  // Align signature width to canvas width
  const cw = Math.round(cRect.width);
  signature.style.width = `${cw}px`;
  signature.style.maxWidth = `${cw}px`;
  signature.style.justifyContent = 'space-between';
  
  // On screen it sits right under the artwork. In an export (fixed wrapper) it goes
  // halfway between the artwork and the bottom edge.
  let mt = 18;
  if (wrapper.style.position === 'fixed') {
    const free = wrapper.getBoundingClientRect().bottom - cRect.bottom;
    mt = Math.max(18, (free - signature.getBoundingClientRect().height) / 2);
  }
  signature.style.marginTop = `${Math.round(mt)}px`;
}

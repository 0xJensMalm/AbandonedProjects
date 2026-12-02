/**
 * gpu-engine.js — WebGPU compute + render engine for Particle Life simulation.
 *
 * Manages device init, buffer creation, compute/render pipelines, and per-frame
 * dispatch. Imported as a module by the main HTML file.
 *
 * Shader sources are imported from sibling modules written by other agents:
 *   - ./shaders.wgsl.js  exports BUILD_GRID_SHADER, SIMULATE_SHADER, DENSITY_SHADER
 *   - ./render.wgsl.js   exports RENDER_SHADER
 */

import { BUILD_GRID_SHADER, SIMULATE_SHADER, DENSITY_SHADER } from './shaders.wgsl.js';
import { RENDER_SHADER } from './render.wgsl.js';

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------

const PARTICLE_STRIDE = 32;          // bytes per particle (8 x f32/u32)
const MAX_SPECIES = 8;
const MAX_PARTICLES_PER_CELL = 1024;
const WORKGROUP_SIZE = 256;
const WORKGROUP_SIZE_FF = 64; // buildForceField uses smaller workgroup

const SIM_UNIFORM_SIZE = 128;        // bytes
const RENDER_UNIFORM_SIZE = 160;     // bytes
const ATTRACTION_BUFFER_SIZE = MAX_SPECIES * MAX_SPECIES * 4; // 8x8 f32 = 256 bytes

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function ceilDiv(n, d) {
  return Math.ceil(n / d);
}

// ---------------------------------------------------------------------------
// GPUEngine
// ---------------------------------------------------------------------------

export class GPUEngine {

  constructor() {
    // Device / context
    this.device = null;
    this.context = null;
    this.canvasFormat = null;
    this.canvas = null;

    // Particle state
    this.particleCount = 0;
    this.pingPong = 0;            // 0 or 1 — index of the buffer last *written* to

    // Buffers
    this.particlesA = null;       // storage (ping-pong pair)
    this.particlesB = null;
    this.gridCounts = null;
    this.gridEntries = null;
    this.densityGrid = null;
    this.forceField = null;
    this.simUniforms = null;
    this.renderUniforms = null;
    this.attractionBuffer = null;
    this.quadVertexBuffer = null;
    this.readbackBuffer = null;   // MAP_READ staging buffer

    // Grid dimensions (cached so we know buffer sizes)
    this.gridCols = 0;
    this.gridRows = 0;
    this.lrGridW = 0;
    this.lrGridH = 0;

    // Pipelines
    this.clearGridPipeline = null;
    this.assignCellsPipeline = null;
    this.clearDensityPipeline = null;
    this.buildDensityPipeline = null;
    this.buildForceFieldPipeline = null;
    this.simulatePipeline = null;
    this.renderPipeline = null;
    this.glowPipeline = null;

    // Layouts
    this.computeBindGroupLayout = null;
    this.renderBindGroupLayout = null;

    // Bind groups (recreated when buffers change)
    this.computeBindGroups = [null, null]; // indexed by pingPong direction
    this.renderBindGroups = [null, null];

    // Frame counter (used for LR field cadence)
    this.frameIndex = 0;

    // Background clear colour (overwritten by uploadRenderParams)
    this.clearColor = { r: 0, g: 0, b: 0, a: 1 };

    // Glow intensity (cached from uploadRenderParams for render())
    this.glowIntensity = 0;
  }

  // -----------------------------------------------------------------------
  // Initialisation
  // -----------------------------------------------------------------------

  get isReady() {
    return this.device !== null;
  }

  /**
   * Request adapter + device, configure canvas context.
   * Returns true on success, false if WebGPU is unavailable.
   */
  async init(canvas) {
    if (!navigator.gpu) {
      console.warn('WebGPU is not supported in this browser.');
      return false;
    }

    const adapter = await navigator.gpu.requestAdapter({ powerPreference: 'high-performance' });
    if (!adapter) {
      console.warn('Failed to obtain a WebGPU adapter.');
      return false;
    }

    // Log GPU info
    try {
      const info = await adapter.requestAdapterInfo();
      console.log(`WebGPU adapter: ${info.vendor} — ${info.description || info.device || 'unknown'}`);
    } catch (_) {
      // requestAdapterInfo may not be available everywhere; non-critical
    }

    this.device = await adapter.requestDevice();

    // Handle device loss
    this.device.lost.then((info) => {
      console.error(`WebGPU device lost: ${info.message} (reason: ${info.reason})`);
      this.device = null;
    });

    this.canvas = canvas;
    this.canvasFormat = navigator.gpu.getPreferredCanvasFormat();
    this.context = canvas.getContext('webgpu');
    this.context.configure({
      device: this.device,
      format: this.canvasFormat,
      alphaMode: 'opaque',
    });

    // Static resources
    this._createQuadVertexBuffer();
    this._createUniformBuffers();
    this._createAttractionBuffer();
    this._buildLayouts();
    this._buildComputePipelines();
    this._buildRenderPipeline();

    return true;
  }

  /** Reconfigure the canvas context for this engine's device. Call when switching to 2D mode. */
  activateCanvas() {
    if (!this.device || !this.context) return;
    this.context.configure({
      device: this.device,
      format: this.canvasFormat,
      alphaMode: 'opaque',
    });
  }

  // -----------------------------------------------------------------------
  // Buffer management
  // -----------------------------------------------------------------------

  /**
   * (Re)create particle buffers and grid buffers for the given count.
   * Also recreates bind groups.
   */
  setParticleCount(count) {
    if (!this.device) return;
    if (count === this.particleCount && this.particlesA) return; // no change

    this.particleCount = count;
    const size = count * PARTICLE_STRIDE;

    // Destroy old buffers
    if (this.particlesA) this.particlesA.destroy();
    if (this.particlesB) this.particlesB.destroy();
    if (this.readbackBuffer) this.readbackBuffer.destroy();

    this.particlesA = this.device.createBuffer({
      label: 'particlesA',
      size,
      usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_SRC | GPUBufferUsage.COPY_DST,
    });
    this.particlesB = this.device.createBuffer({
      label: 'particlesB',
      size,
      usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_SRC | GPUBufferUsage.COPY_DST,
    });

    // Readback staging buffer
    this.readbackBuffer = this.device.createBuffer({
      label: 'readback',
      size,
      usage: GPUBufferUsage.MAP_READ | GPUBufferUsage.COPY_DST,
    });

    this.pingPong = 0;

    // Bind groups depend on particle buffers, rebuild later (after grid buffers exist)
    this._dirtyBindGroups = true;
  }

  /**
   * Ensure grid buffers match the current grid dimensions.
   * Called internally from uploadSimParams.
   */
  _ensureGridBuffers(gridCols, gridRows) {
    if (gridCols === this.gridCols && gridRows === this.gridRows && this.gridCounts) return;

    this.gridCols = gridCols;
    this.gridRows = gridRows;
    const totalCells = gridCols * gridRows;

    if (this.gridCounts) this.gridCounts.destroy();
    if (this.gridEntries) this.gridEntries.destroy();

    this.gridCounts = this.device.createBuffer({
      label: 'gridCounts',
      size: totalCells * 4,
      usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST,
    });

    this.gridEntries = this.device.createBuffer({
      label: 'gridEntries',
      size: totalCells * MAX_PARTICLES_PER_CELL * 4,
      usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST,
    });

    this._dirtyBindGroups = true;
  }

  /**
   * Ensure density / force-field buffers match LR grid dimensions.
   */
  _ensureDensityBuffers(lrGridW, lrGridH) {
    if (lrGridW === this.lrGridW && lrGridH === this.lrGridH && this.densityGrid) return;

    this.lrGridW = lrGridW;
    this.lrGridH = lrGridH;
    const totalCells = lrGridW * lrGridH;

    if (this.densityGrid) this.densityGrid.destroy();
    if (this.forceField) this.forceField.destroy();

    // densityGrid: u32[totalCells * MAX_SPECIES]
    this.densityGrid = this.device.createBuffer({
      label: 'densityGrid',
      size: totalCells * MAX_SPECIES * 4,
      usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST,
    });

    // forceField: f32[totalCells * MAX_SPECIES * 2] (fx, fy per species per cell)
    this.forceField = this.device.createBuffer({
      label: 'forceField',
      size: totalCells * MAX_SPECIES * 2 * 4,
      usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST,
    });

    this._dirtyBindGroups = true;
  }

  // -----------------------------------------------------------------------
  // Static / one-time buffer creation
  // -----------------------------------------------------------------------

  _createQuadVertexBuffer() {
    const quadData = new Float32Array([
      -1, -1,   1, -1,  -1,  1,
      -1,  1,   1, -1,   1,  1,
    ]);
    this.quadVertexBuffer = this.device.createBuffer({
      label: 'quadVertices',
      size: quadData.byteLength,
      usage: GPUBufferUsage.VERTEX | GPUBufferUsage.COPY_DST,
    });
    this.device.queue.writeBuffer(this.quadVertexBuffer, 0, quadData);
  }

  _createUniformBuffers() {
    this.simUniforms = this.device.createBuffer({
      label: 'simUniforms',
      size: SIM_UNIFORM_SIZE,
      usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST,
    });
    this.renderUniforms = this.device.createBuffer({
      label: 'renderUniforms',
      size: RENDER_UNIFORM_SIZE,
      usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST,
    });
  }

  _createAttractionBuffer() {
    this.attractionBuffer = this.device.createBuffer({
      label: 'attractionMatrix',
      size: ATTRACTION_BUFFER_SIZE,
      usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST,
    });
  }

  // -----------------------------------------------------------------------
  // Layouts & pipelines
  // -----------------------------------------------------------------------

  _buildLayouts() {
    // Compute bind group layout — shared across all compute pipelines.
    // Binding indices:
    //  0  simUniforms      (uniform)
    //  1  particlesRead    (read-only-storage)
    //  2  particlesWrite   (storage)
    //  3  gridCounts       (storage)
    //  4  gridEntries      (storage)
    //  5  attractionMatrix (read-only-storage)
    //  6  densityGrid      (storage)
    //  7  forceField       (storage)
    this.computeBindGroupLayout = this.device.createBindGroupLayout({
      label: 'computeBindGroupLayout',
      entries: [
        { binding: 0, visibility: GPUShaderStage.COMPUTE, buffer: { type: 'uniform' } },
        { binding: 1, visibility: GPUShaderStage.COMPUTE, buffer: { type: 'read-only-storage' } },
        { binding: 2, visibility: GPUShaderStage.COMPUTE, buffer: { type: 'storage' } },
        { binding: 3, visibility: GPUShaderStage.COMPUTE, buffer: { type: 'storage' } },
        { binding: 4, visibility: GPUShaderStage.COMPUTE, buffer: { type: 'storage' } },
        { binding: 5, visibility: GPUShaderStage.COMPUTE, buffer: { type: 'read-only-storage' } },
        { binding: 6, visibility: GPUShaderStage.COMPUTE, buffer: { type: 'storage' } },
        { binding: 7, visibility: GPUShaderStage.COMPUTE, buffer: { type: 'storage' } },
      ],
    });

    this.computePipelineLayout = this.device.createPipelineLayout({
      label: 'computePipelineLayout',
      bindGroupLayouts: [this.computeBindGroupLayout],
    });

    // Render bind group layout:
    //  0  renderUniforms   (uniform)
    //  1  particles        (read-only-storage)
    this.renderBindGroupLayout = this.device.createBindGroupLayout({
      label: 'renderBindGroupLayout',
      entries: [
        { binding: 0, visibility: GPUShaderStage.VERTEX | GPUShaderStage.FRAGMENT, buffer: { type: 'uniform' } },
        { binding: 1, visibility: GPUShaderStage.VERTEX | GPUShaderStage.FRAGMENT, buffer: { type: 'read-only-storage' } },
      ],
    });

    this.renderPipelineLayout = this.device.createPipelineLayout({
      label: 'renderPipelineLayout',
      bindGroupLayouts: [this.renderBindGroupLayout],
    });
  }

  /** Create a compute pipeline from a WGSL source string and entry point. */
  _makeComputePipeline(label, code, entryPoint) {
    const module = this.device.createShaderModule({ label, code });
    return this.device.createComputePipeline({
      label,
      layout: this.computePipelineLayout,
      compute: { module, entryPoint },
    });
  }

  _buildComputePipelines() {
    // Grid shaders (clearGrid, assignCells) live in BUILD_GRID_SHADER
    this.clearGridPipeline      = this._makeComputePipeline('clearGrid',      BUILD_GRID_SHADER, 'clearGrid');
    this.assignCellsPipeline    = this._makeComputePipeline('assignCells',    BUILD_GRID_SHADER, 'assignCells');

    // Density shaders
    this.clearDensityPipeline   = this._makeComputePipeline('clearDensity',   DENSITY_SHADER, 'clearDensity');
    this.buildDensityPipeline   = this._makeComputePipeline('buildDensity',   DENSITY_SHADER, 'buildDensity');
    this.buildForceFieldPipeline = this._makeComputePipeline('buildForceField', DENSITY_SHADER, 'buildForceField');

    // Main simulation
    this.simulatePipeline       = this._makeComputePipeline('simulate',       SIMULATE_SHADER, 'simulate');
  }

  _buildRenderPipeline() {
    const module = this.device.createShaderModule({ label: 'renderShader', code: RENDER_SHADER });

    const vertexBuffers = [
      {
        arrayStride: 2 * 4,
        stepMode: 'vertex',
        attributes: [
          { shaderLocation: 0, offset: 0, format: 'float32x2' },
        ],
      },
    ];

    // Solid particle pass — standard alpha blending
    this.renderPipeline = this.device.createRenderPipeline({
      label: 'renderPipeline',
      layout: this.renderPipelineLayout,
      vertex: { module, entryPoint: 'vs_main', buffers: vertexBuffers },
      fragment: {
        module,
        entryPoint: 'fs_main',
        targets: [
          {
            format: this.canvasFormat,
            blend: {
              color: {
                srcFactor: 'src-alpha',
                dstFactor: 'one-minus-src-alpha',
                operation: 'add',
              },
              alpha: {
                srcFactor: 'one',
                dstFactor: 'one-minus-src-alpha',
                operation: 'add',
              },
            },
          },
        ],
      },
      primitive: { topology: 'triangle-list' },
    });

    // Additive glow pass — adds light on top of existing pixels
    this.glowPipeline = this.device.createRenderPipeline({
      label: 'glowPipeline',
      layout: this.renderPipelineLayout,
      vertex: { module, entryPoint: 'vs_glow', buffers: vertexBuffers },
      fragment: {
        module,
        entryPoint: 'fs_glow',
        targets: [
          {
            format: this.canvasFormat,
            blend: {
              color: {
                srcFactor: 'src-alpha',
                dstFactor: 'one',
                operation: 'add',
              },
              alpha: {
                srcFactor: 'zero',
                dstFactor: 'one',
                operation: 'add',
              },
            },
          },
        ],
      },
      primitive: { topology: 'triangle-list' },
    });
  }

  // -----------------------------------------------------------------------
  // Bind group (re)creation
  // -----------------------------------------------------------------------

  /**
   * Build both compute and render bind groups for both ping-pong directions.
   * Must be called after all buffers exist.
   */
  _rebuildBindGroups() {
    if (!this.particlesA || !this.gridCounts || !this.densityGrid) return;

    const bufs = [this.particlesA, this.particlesB];

    for (let dir = 0; dir < 2; dir++) {
      const readBuf  = bufs[dir];
      const writeBuf = bufs[1 - dir];

      this.computeBindGroups[dir] = this.device.createBindGroup({
        label: `computeBindGroup_dir${dir}`,
        layout: this.computeBindGroupLayout,
        entries: [
          { binding: 0, resource: { buffer: this.simUniforms } },
          { binding: 1, resource: { buffer: readBuf } },
          { binding: 2, resource: { buffer: writeBuf } },
          { binding: 3, resource: { buffer: this.gridCounts } },
          { binding: 4, resource: { buffer: this.gridEntries } },
          { binding: 5, resource: { buffer: this.attractionBuffer } },
          { binding: 6, resource: { buffer: this.densityGrid } },
          { binding: 7, resource: { buffer: this.forceField } },
        ],
      });

      // Render reads from the buffer that was most recently *written* to.
      // After simulate with dir=d, writeBuf (bufs[1-d]) is the fresh data.
      // We index render bind groups by the pingPong value *after* the flip,
      // which equals 1-dir.
      this.renderBindGroups[1 - dir] = this.device.createBindGroup({
        label: `renderBindGroup_pp${1 - dir}`,
        layout: this.renderBindGroupLayout,
        entries: [
          { binding: 0, resource: { buffer: this.renderUniforms } },
          { binding: 1, resource: { buffer: writeBuf } },
        ],
      });
    }

    this._dirtyBindGroups = false;
  }

  // -----------------------------------------------------------------------
  // Data upload helpers
  // -----------------------------------------------------------------------

  /**
   * Upload the attraction matrix (flat Float32Array or nested array) to GPU.
   * @param {number[][]|Float32Array} matrix — up to 8x8 values
   * @param {number} numSpecies
   */
  uploadAttractions(matrix, numSpecies) {
    if (!this.device) return;
    const buf = new Float32Array(MAX_SPECIES * MAX_SPECIES);
    if (matrix instanceof Float32Array || Array.isArray(matrix) && typeof matrix[0] === 'number') {
      // flat
      buf.set(matrix.slice(0, MAX_SPECIES * MAX_SPECIES));
    } else {
      // nested array
      for (let i = 0; i < numSpecies; i++) {
        for (let j = 0; j < numSpecies; j++) {
          buf[i * MAX_SPECIES + j] = matrix[i][j];
        }
      }
    }
    this.device.queue.writeBuffer(this.attractionBuffer, 0, buf);
  }

  /**
   * Upload render uniforms.
   * @param {Object} params — { resolution:[w,h], camera:[cx,cy], zoom, pointSize, glow, speedColor, colors:[[r,g,b,a],...] }
   */
  uploadRenderParams(params) {
    if (!this.device) return;
    const data = new ArrayBuffer(RENDER_UNIFORM_SIZE);
    const f = new Float32Array(data);
    const u = new Uint32Array(data);

    // resolution (vec2<f32>) — offset 0
    f[0] = params.resolution[0];
    f[1] = params.resolution[1];
    // camera (vec2<f32>) — offset 8
    f[2] = params.camera[0];
    f[3] = params.camera[1];
    // zoom (f32) — offset 16
    f[4] = params.zoom;
    // pointSize (f32) — offset 20
    f[5] = params.pointSize;
    // glow (f32) — offset 24
    f[6] = params.glow || 0;
    // speedColor (f32) — offset 28
    f[7] = params.speedColor;

    // Cache glow intensity for render() to decide whether to run the glow pass
    this.glowIntensity = params.glow || 0;

    // 8 colours as vec4<f32> (rgba) starting at offset 32
    const colors = params.colors || [];
    for (let i = 0; i < MAX_SPECIES; i++) {
      const c = colors[i] || [1, 1, 1, 1];
      f[8 + i * 4 + 0] = c[0];
      f[8 + i * 4 + 1] = c[1];
      f[8 + i * 4 + 2] = c[2];
      f[8 + i * 4 + 3] = c[3];
    }

    this.device.queue.writeBuffer(this.renderUniforms, 0, new Uint8Array(data));

    // Store clear color from first color or background param
    if (params.background) {
      this.clearColor = {
        r: params.background[0] || 0,
        g: params.background[1] || 0,
        b: params.background[2] || 0,
        a: 1,
      };
    }
  }

  /**
   * Upload simulation uniforms.
   * Also ensures grid / density buffers are sized correctly.
   * @param {Object} p
   */
  uploadSimParams(p) {
    if (!this.device) return;

    const gridCols = p.gridCols || ceilDiv(p.worldW, p.cellSize);
    const gridRows = p.gridRows || ceilDiv(p.worldH, p.cellSize);
    this._ensureGridBuffers(gridCols, gridRows);
    this._ensureDensityBuffers(p.lrGridW || 1, p.lrGridH || 1);

    // Rebuild bind groups if any buffers changed
    if (this._dirtyBindGroups) this._rebuildBindGroups();

    // Pack into 128 bytes
    const data = new ArrayBuffer(SIM_UNIFORM_SIZE);
    const f = new Float32Array(data);
    const u = new Uint32Array(data);

    f[0]  = p.worldW;
    f[1]  = p.worldH;
    f[2]  = p.cellSize;
    u[3]  = gridCols;
    u[4]  = gridRows;
    u[5]  = p.particleCount;
    u[6]  = p.numSpecies;
    u[7]  = p.wrap ? 1 : 0;
    f[8]  = p.forceRange;
    f[9]  = p.repelDist;
    f[10] = p.friction;
    f[11] = p.timeScale;
    f[12] = p.longRange || 0;
    f[13] = p.dt;
    u[14] = p.lrGridW || 0;
    u[15] = p.lrGridH || 0;

    // Remaining bytes are available for future expansion (zeroed)

    this.device.queue.writeBuffer(this.simUniforms, 0, new Uint8Array(data));
  }

  /**
   * Upload a pre-computed long-range force field to the GPU.
   * @param {Float32Array} field — f32[lrGridW * lrGridH * numSpecies * 2]
   * @param {number} lrGridW
   * @param {number} lrGridH
   * @param {number} numSpecies
   */
  uploadLongRangeField(field, lrGridW, lrGridH, numSpecies) {
    if (!this.device) return;
    this._ensureDensityBuffers(lrGridW, lrGridH);
    if (this._dirtyBindGroups) this._rebuildBindGroups();

    // Write directly into forceField buffer (matches STORAGE layout)
    const totalFloats = lrGridW * lrGridH * MAX_SPECIES * 2;
    const padded = new Float32Array(totalFloats);
    padded.set(field.subarray(0, Math.min(field.length, totalFloats)));
    this.device.queue.writeBuffer(this.forceField, 0, padded);
  }

  // -----------------------------------------------------------------------
  // Particle spawn
  // -----------------------------------------------------------------------

  /**
   * Upload particle data from CPU.
   * @param {Array<{x:number, y:number, vx:number, vy:number, species:number}>} particleArray
   */
  spawnParticles(particleArray) {
    if (!this.device) return;

    const count = particleArray.length;
    this.setParticleCount(count);

    // Ensure grid/density buffers exist before rebuilding bind groups
    // (they may not yet exist on first spawn)
    if (!this.gridCounts) this._ensureGridBuffers(1, 1);
    if (!this.densityGrid) this._ensureDensityBuffers(1, 1);
    if (this._dirtyBindGroups) this._rebuildBindGroups();

    const data = new ArrayBuffer(count * PARTICLE_STRIDE);
    const f = new Float32Array(data);
    const u = new Uint32Array(data);

    for (let i = 0; i < count; i++) {
      const p = particleArray[i];
      const base = i * 8; // 8 u32/f32 per particle
      f[base + 0] = p.x;
      f[base + 1] = p.y;
      f[base + 2] = p.vx;
      f[base + 3] = p.vy;
      u[base + 4] = p.species;
      u[base + 5] = 0; // pad
      u[base + 6] = 0; // pad
      u[base + 7] = 0; // pad
    }

    // Write to the buffer that will be *read* on the next simulate dispatch.
    // pingPong indicates the buffer last written to; the *read* buffer is the
    // opposite. But since we're seeding, write to buffer A and reset pingPong.
    this.pingPong = 0;
    this.device.queue.writeBuffer(this.particlesA, 0, new Uint8Array(data));
  }

  // -----------------------------------------------------------------------
  // Simulate
  // -----------------------------------------------------------------------

  /**
   * Run one simulation step. Dispatches all compute shaders.
   * @param {Object} params — must include dt, timeScale, friction, longRange, etc.
   *   These are expected to already be uploaded via uploadSimParams — this method
   *   only uses params.longRange to decide whether to run the density passes.
   */
  simulate(params) {
    if (!this.device || !this.particleCount) return;
    if (this._dirtyBindGroups) this._rebuildBindGroups();

    const encoder = this.device.createCommandEncoder({ label: 'simulate' });

    // Current direction: read from pingPong, write to 1-pingPong
    const bg = this.computeBindGroups[this.pingPong];
    if (!bg) return;

    const particleDispatches = ceilDiv(this.particleCount, WORKGROUP_SIZE);
    const totalCells = this.gridCols * this.gridRows;
    const cellDispatches = ceilDiv(totalCells, WORKGROUP_SIZE);

    // ----- Long-range density / force field (every 3rd frame) -----
    if (params && params.longRange > 0 && this.frameIndex % 3 === 0) {
      const lrTotalCells = this.lrGridW * this.lrGridH;
      const lrCellDispatches = ceilDiv(lrTotalCells * MAX_SPECIES, WORKGROUP_SIZE);

      // Clear density grid
      const passClearDensity = encoder.beginComputePass({ label: 'clearDensity' });
      passClearDensity.setPipeline(this.clearDensityPipeline);
      passClearDensity.setBindGroup(0, bg);
      passClearDensity.dispatchWorkgroups(lrCellDispatches);
      passClearDensity.end();

      // Build density
      const passBuildDensity = encoder.beginComputePass({ label: 'buildDensity' });
      passBuildDensity.setPipeline(this.buildDensityPipeline);
      passBuildDensity.setBindGroup(0, bg);
      passBuildDensity.dispatchWorkgroups(particleDispatches);
      passBuildDensity.end();

      // Build force field
      const lrFieldDispatches = ceilDiv(lrTotalCells, WORKGROUP_SIZE_FF);
      const passBuildField = encoder.beginComputePass({ label: 'buildForceField' });
      passBuildField.setPipeline(this.buildForceFieldPipeline);
      passBuildField.setBindGroup(0, bg);
      passBuildField.dispatchWorkgroups(lrFieldDispatches);
      passBuildField.end();
    }

    // ----- Clear grid -----
    const passClear = encoder.beginComputePass({ label: 'clearGrid' });
    passClear.setPipeline(this.clearGridPipeline);
    passClear.setBindGroup(0, bg);
    passClear.dispatchWorkgroups(cellDispatches);
    passClear.end();

    // ----- Assign cells -----
    const passAssign = encoder.beginComputePass({ label: 'assignCells' });
    passAssign.setPipeline(this.assignCellsPipeline);
    passAssign.setBindGroup(0, bg);
    passAssign.dispatchWorkgroups(particleDispatches);
    passAssign.end();

    // ----- Simulate -----
    const passSim = encoder.beginComputePass({ label: 'simulate' });
    passSim.setPipeline(this.simulatePipeline);
    passSim.setBindGroup(0, bg);
    passSim.dispatchWorkgroups(particleDispatches);
    passSim.end();

    this.device.queue.submit([encoder.finish()]);

    // Flip ping-pong — the write buffer is now the "current" data
    this.pingPong = 1 - this.pingPong;
    this.frameIndex++;
  }

  // -----------------------------------------------------------------------
  // Render
  // -----------------------------------------------------------------------

  render() {
    if (!this.device || !this.particleCount) return;
    if (this._dirtyBindGroups) this._rebuildBindGroups();

    let texture;
    try {
      texture = this.context.getCurrentTexture();
    } catch (e) {
      console.warn('Failed to get current texture:', e);
      return;
    }

    const view = texture.createView();
    const encoder = this.device.createCommandEncoder({ label: 'render' });
    const bg = this.renderBindGroups[this.pingPong];

    // Pass 1: Solid particles (clear background, alpha blend)
    const pass = encoder.beginRenderPass({
      label: 'renderPass',
      colorAttachments: [{
        view,
        clearValue: this.clearColor,
        loadOp: 'clear',
        storeOp: 'store',
      }],
    });
    pass.setPipeline(this.renderPipeline);
    pass.setBindGroup(0, bg);
    pass.setVertexBuffer(0, this.quadVertexBuffer);
    pass.draw(6, this.particleCount, 0, 0);
    pass.end();

    // Pass 2: Additive glow (load existing, add light on top)
    if (this.glowIntensity > 0) {
      const glowPass = encoder.beginRenderPass({
        label: 'glowPass',
        colorAttachments: [{
          view,
          loadOp: 'load',
          storeOp: 'store',
        }],
      });
      glowPass.setPipeline(this.glowPipeline);
      glowPass.setBindGroup(0, bg);
      glowPass.setVertexBuffer(0, this.quadVertexBuffer);
      glowPass.draw(6, this.particleCount, 0, 0);
      glowPass.end();
    }

    this.device.queue.submit([encoder.finish()]);
  }

  // -----------------------------------------------------------------------
  // Readback
  // -----------------------------------------------------------------------

  /**
   * Copy current particle data back to CPU.
   * Returns a Float32Array with the raw particle buffer contents.
   */
  async readbackParticles() {
    if (!this.device || !this.particleCount) return null;

    // The current "front" buffer is the one indicated by this.pingPong.
    // After simulate, pingPong was flipped to point at the freshly written buffer.
    const srcBuffer = this.pingPong === 0 ? this.particlesA : this.particlesB;
    const size = this.particleCount * PARTICLE_STRIDE;

    // Ensure readback buffer exists and is the right size
    if (!this.readbackBuffer || this.readbackBuffer.size < size) {
      if (this.readbackBuffer) this.readbackBuffer.destroy();
      this.readbackBuffer = this.device.createBuffer({
        label: 'readback',
        size,
        usage: GPUBufferUsage.MAP_READ | GPUBufferUsage.COPY_DST,
      });
    }

    const encoder = this.device.createCommandEncoder({ label: 'readback' });
    encoder.copyBufferToBuffer(srcBuffer, 0, this.readbackBuffer, 0, size);
    this.device.queue.submit([encoder.finish()]);

    await this.readbackBuffer.mapAsync(GPUMapMode.READ);
    const data = new Float32Array(this.readbackBuffer.getMappedRange().slice(0));
    this.readbackBuffer.unmap();

    return data;
  }
}

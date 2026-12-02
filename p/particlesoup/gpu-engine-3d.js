/**
 * gpu-engine-3d.js — WebGPU compute + render engine for 3D Particle Life simulation.
 *
 * Same architecture as gpu-engine.js (2D) but extended for three dimensions.
 *
 * Shader sources are imported from sibling modules:
 *   - ./shaders3d.wgsl.js  exports BUILD_GRID_SHADER_3D, SIMULATE_SHADER_3D, DENSITY_SHADER_3D
 *   - ./render3d.wgsl.js   exports RENDER_SHADER_3D
 */

import { BUILD_GRID_SHADER_3D, SIMULATE_SHADER_3D, DENSITY_SHADER_3D } from './shaders3d.wgsl.js';
import { RENDER_SHADER_3D } from './render3d.wgsl.js';

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------

const PARTICLE_STRIDE = 48;          // bytes per particle (12 x f32/u32)
const MAX_SPECIES = 8;
const MAX_PARTICLES_PER_CELL = 1024;
const WORKGROUP_SIZE = 256;
const WORKGROUP_SIZE_FF = 64;        // buildForceField uses smaller workgroup

const SIM_UNIFORM_SIZE = 160;        // bytes (extended for 3D)
const RENDER_UNIFORM_SIZE = 256;     // bytes (3D render params)
const ATTRACTION_BUFFER_SIZE = MAX_SPECIES * MAX_SPECIES * 4; // 8x8 f32 = 256 bytes

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function ceilDiv(n, d) {
  return Math.ceil(n / d);
}

// ---------------------------------------------------------------------------
// GPUEngine3D
// ---------------------------------------------------------------------------

export class GPUEngine3D {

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
    this.gridLayers = 0;
    this.lrGridW = 0;
    this.lrGridH = 0;
    this.lrGridD = 0;

    // Depth texture for 3D rendering
    this.depthTexture = null;
    this.depthTextureView = null;
    this.depthTextureWidth = 0;
    this.depthTextureHeight = 0;

    // Pipelines
    this.clearGridPipeline = null;
    this.assignCellsPipeline = null;
    this.clearDensityPipeline = null;
    this.buildDensityPipeline = null;
    this.buildForceFieldPipeline = null;
    this.simulatePipeline = null;
    this.renderPipeline = null;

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
    // Don't configure context here — it will be configured when this engine becomes active
    // via activateCanvas(), to avoid conflicting with the 2D engine.

    // Static resources
    this._createQuadVertexBuffer();
    this._createUniformBuffers();
    this._createAttractionBuffer();
    this._buildLayouts();
    this._buildComputePipelines();
    this._buildRenderPipeline();

    return true;
  }

  /** Reconfigure the canvas context for this engine's device. Call when switching to 3D mode. */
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
   * (Re)create particle buffers for the given count.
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
   * Ensure grid buffers match the current 3D grid dimensions.
   * Called internally from uploadSimParams.
   */
  _ensureGridBuffers(gridCols, gridRows, gridLayers) {
    if (gridCols === this.gridCols && gridRows === this.gridRows && gridLayers === this.gridLayers && this.gridCounts) return;

    this.gridCols = gridCols;
    this.gridRows = gridRows;
    this.gridLayers = gridLayers;
    const totalCells = gridCols * gridRows * gridLayers;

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
   * Ensure density / force-field buffers match LR grid dimensions (3D).
   */
  _ensureDensityBuffers(lrGridW, lrGridH, lrGridD) {
    if (lrGridW === this.lrGridW && lrGridH === this.lrGridH && lrGridD === this.lrGridD && this.densityGrid) return;

    this.lrGridW = lrGridW;
    this.lrGridH = lrGridH;
    this.lrGridD = lrGridD;
    const totalCells = lrGridW * lrGridH * lrGridD;

    if (this.densityGrid) this.densityGrid.destroy();
    if (this.forceField) this.forceField.destroy();

    // densityGrid: u32[totalCells * MAX_SPECIES]
    this.densityGrid = this.device.createBuffer({
      label: 'densityGrid',
      size: totalCells * MAX_SPECIES * 4,
      usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST,
    });

    // forceField: f32[totalCells * MAX_SPECIES * 3] (fx, fy, fz per species per cell)
    this.forceField = this.device.createBuffer({
      label: 'forceField',
      size: totalCells * MAX_SPECIES * 3 * 4,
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
  // Depth texture management
  // -----------------------------------------------------------------------

  _ensureDepthTexture() {
    const w = this.canvas.width;
    const h = this.canvas.height;
    if (this.depthTexture && this.depthTextureWidth === w && this.depthTextureHeight === h) return;

    if (this.depthTexture) this.depthTexture.destroy();

    this.depthTexture = this.device.createTexture({
      label: 'depthTexture',
      size: [w, h],
      format: 'depth24plus',
      usage: GPUTextureUsage.RENDER_ATTACHMENT,
    });
    this.depthTextureView = this.depthTexture.createView();
    this.depthTextureWidth = w;
    this.depthTextureHeight = h;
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
    // Grid shaders (clearGrid, assignCells) live in BUILD_GRID_SHADER_3D
    this.clearGridPipeline      = this._makeComputePipeline('clearGrid',      BUILD_GRID_SHADER_3D, 'clearGrid');
    this.assignCellsPipeline    = this._makeComputePipeline('assignCells',    BUILD_GRID_SHADER_3D, 'assignCells');

    // Density shaders
    this.clearDensityPipeline   = this._makeComputePipeline('clearDensity',   DENSITY_SHADER_3D, 'clearDensity');
    this.buildDensityPipeline   = this._makeComputePipeline('buildDensity',   DENSITY_SHADER_3D, 'buildDensity');
    this.buildForceFieldPipeline = this._makeComputePipeline('buildForceField', DENSITY_SHADER_3D, 'buildForceField');

    // Main simulation
    this.simulatePipeline       = this._makeComputePipeline('simulate',       SIMULATE_SHADER_3D, 'simulate');
  }

  _buildRenderPipeline() {
    const module = this.device.createShaderModule({ label: 'renderShader3D', code: RENDER_SHADER_3D });

    this.renderPipeline = this.device.createRenderPipeline({
      label: 'renderPipeline3D',
      layout: this.renderPipelineLayout,
      vertex: {
        module,
        entryPoint: 'vs_main',
        buffers: [
          {
            // Quad vertex positions (vec2<f32>)
            arrayStride: 2 * 4,
            stepMode: 'vertex',
            attributes: [
              { shaderLocation: 0, offset: 0, format: 'float32x2' },
            ],
          },
        ],
      },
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
      depthStencil: {
        format: 'depth24plus',
        depthWriteEnabled: true,
        depthCompare: 'less',
      },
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
   * Upload 3D render uniforms.
   * @param {Object} params — { viewProjMatrix: Float32Array(16), cameraPos: [x,y,z],
   *   fogDensity, lightDir: [x,y,z], pointSize, resolution: [w,h], glow, speedColor,
   *   colors: [[r,g,b,a],...], background: [r,g,b] }
   */
  uploadRenderParams(params) {
    if (!this.device) return;
    const data = new ArrayBuffer(RENDER_UNIFORM_SIZE);
    const f = new Float32Array(data);

    // offset 0: viewProj mat4x4 (16 floats = 64 bytes)
    if (params.viewProjMatrix) {
      for (let i = 0; i < 16; i++) {
        f[i] = params.viewProjMatrix[i];
      }
    }

    // offset 64: cameraPos vec3f (3 floats)
    const cp = params.cameraPos || [0, 0, 0];
    f[16] = cp[0];
    f[17] = cp[1];
    f[18] = cp[2];

    // offset 76: fogDensity f32
    f[19] = params.fogDensity || 0;

    // offset 80: lightDir vec3f (3 floats)
    const ld = params.lightDir || [0, -1, 0];
    f[20] = ld[0];
    f[21] = ld[1];
    f[22] = ld[2];

    // offset 92: pointSize f32
    f[23] = params.pointSize || 2.0;

    // offset 96: resolution vec2f
    const res = params.resolution || [1, 1];
    f[24] = res[0];
    f[25] = res[1];

    // offset 104: glow f32
    f[26] = params.glow || 0;

    // offset 108: speedColor f32
    f[27] = params.speedColor || 0;

    // offset 112: 8 x vec4f colors (128 bytes)
    const colors = params.colors || [];
    for (let i = 0; i < MAX_SPECIES; i++) {
      const c = colors[i] || [1, 1, 1, 1];
      f[28 + i * 4 + 0] = c[0];
      f[28 + i * 4 + 1] = c[1];
      f[28 + i * 4 + 2] = c[2];
      f[28 + i * 4 + 3] = c[3];
    }

    // Total used: 28 + 32 = 60 floats = 240 bytes, padded to 256

    this.device.queue.writeBuffer(this.renderUniforms, 0, new Uint8Array(data));

    // Store clear color from background param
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
   * Upload 3D simulation uniforms.
   * Also ensures grid / density buffers are sized correctly.
   * @param {Object} p
   */
  uploadSimParams(p) {
    if (!this.device) return;

    const gridCols = p.gridCols || ceilDiv(p.worldW, p.cellSize);
    const gridRows = p.gridRows || ceilDiv(p.worldH, p.cellSize);
    const gridLayers = p.gridLayers || ceilDiv(p.worldD, p.cellSize);
    this._ensureGridBuffers(gridCols, gridRows, gridLayers);
    this._ensureDensityBuffers(p.lrGridW || 1, p.lrGridH || 1, p.lrGridD || 1);

    // Rebuild bind groups if any buffers changed
    if (this._dirtyBindGroups) this._rebuildBindGroups();

    // Pack into 160 bytes
    const data = new ArrayBuffer(SIM_UNIFORM_SIZE);
    const f = new Float32Array(data);
    const u = new Uint32Array(data);

    f[0]  = p.worldW;
    f[1]  = p.worldH;
    f[2]  = p.worldD;
    f[3]  = p.cellSize;
    u[4]  = gridCols;
    u[5]  = gridRows;
    u[6]  = gridLayers;
    u[7]  = p.particleCount;
    u[8]  = p.numSpecies;
    u[9]  = p.wrap ? 1 : 0;
    f[10] = p.forceRange;
    f[11] = p.repelDist;
    f[12] = p.friction;
    f[13] = p.timeScale;
    f[14] = p.longRange || 0;
    f[15] = p.dt;
    u[16] = p.lrGridW || 0;
    u[17] = p.lrGridH || 0;
    u[18] = p.lrGridD || 0;

    // Remaining bytes are padding (zeroed)

    this.device.queue.writeBuffer(this.simUniforms, 0, new Uint8Array(data));
  }

  // -----------------------------------------------------------------------
  // Particle spawn
  // -----------------------------------------------------------------------

  /**
   * Upload particle data from CPU.
   * @param {Array<{x:number, y:number, z:number, vx:number, vy:number, vz:number, species:number}>} particleArray
   */
  spawnParticles(particleArray) {
    if (!this.device) return;

    const count = particleArray.length;
    this.setParticleCount(count);

    // Ensure grid/density buffers exist before rebuilding bind groups
    if (!this.gridCounts) this._ensureGridBuffers(1, 1, 1);
    if (!this.densityGrid) this._ensureDensityBuffers(1, 1, 1);
    if (this._dirtyBindGroups) this._rebuildBindGroups();

    const data = new ArrayBuffer(count * PARTICLE_STRIDE);
    const f = new Float32Array(data);
    const u = new Uint32Array(data);

    for (let i = 0; i < count; i++) {
      const p = particleArray[i];
      const base = i * 12; // 12 u32/f32 per particle
      f[base + 0]  = p.x;
      f[base + 1]  = p.y;
      f[base + 2]  = p.z;
      f[base + 3]  = p.vx;
      f[base + 4]  = p.vy;
      f[base + 5]  = p.vz;
      u[base + 6]  = p.species;
      f[base + 7]  = 1.0;  // ao — fully exposed initially
      u[base + 8]  = 0;    // padding
      u[base + 9]  = 0;    // padding
      u[base + 10] = 0;    // padding
      u[base + 11] = 0;    // padding
    }

    // Write to buffer A and reset pingPong
    this.pingPong = 0;
    this.device.queue.writeBuffer(this.particlesA, 0, new Uint8Array(data));
  }

  // -----------------------------------------------------------------------
  // Simulate
  // -----------------------------------------------------------------------

  /**
   * Run one simulation step. Dispatches all compute shaders.
   * @param {Object} params — must include longRange to decide whether to run density passes.
   */
  simulate(params) {
    if (!this.device || !this.particleCount) return;
    if (this._dirtyBindGroups) this._rebuildBindGroups();

    const encoder = this.device.createCommandEncoder({ label: 'simulate' });

    // Current direction: read from pingPong, write to 1-pingPong
    const bg = this.computeBindGroups[this.pingPong];
    if (!bg) return;

    const particleDispatches = ceilDiv(this.particleCount, WORKGROUP_SIZE);
    const totalCells = this.gridCols * this.gridRows * this.gridLayers;
    const cellDispatches = ceilDiv(totalCells, WORKGROUP_SIZE);

    // ----- Long-range density / force field (every 3rd frame) -----
    if (params && params.longRange > 0 && this.frameIndex % 3 === 0) {
      const lrTotalCells = this.lrGridW * this.lrGridH * this.lrGridD;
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
      // Canvas might be resized or context lost
      console.warn('Failed to get current texture:', e);
      return;
    }

    // Ensure depth texture matches canvas size
    this._ensureDepthTexture();

    const view = texture.createView();
    const encoder = this.device.createCommandEncoder({ label: 'render' });

    const passDesc = {
      label: 'renderPass',
      colorAttachments: [
        {
          view,
          clearValue: this.clearColor,
          loadOp: 'clear',
          storeOp: 'store',
        },
      ],
      depthStencilAttachment: {
        view: this.depthTextureView,
        depthClearValue: 1.0,
        depthLoadOp: 'clear',
        depthStoreOp: 'store',
      },
    };

    const pass = encoder.beginRenderPass(passDesc);
    pass.setPipeline(this.renderPipeline);
    pass.setBindGroup(0, this.renderBindGroups[this.pingPong]);
    pass.setVertexBuffer(0, this.quadVertexBuffer);
    pass.draw(6, this.particleCount, 0, 0);
    pass.end();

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

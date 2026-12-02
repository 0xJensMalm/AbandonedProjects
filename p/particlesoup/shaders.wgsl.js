// WebGPU WGSL Shaders for ParticleSoup
// Particle Life simulation — spatial grid, physics, long-range density

// ---------------------------------------------------------------------------
// SHADER 1: Spatial hash grid construction
// ---------------------------------------------------------------------------
export const BUILD_GRID_SHADER = /* wgsl */`

struct Uniforms {
  worldW: f32,
  worldH: f32,
  cellSize: f32,
  gridCols: u32,
  gridRows: u32,
  particleCount: u32,
  numSpecies: u32,
  wrap: u32,
  forceRange: f32,
  repelDist: f32,
  friction: f32,
  timeScale: f32,
  longRange: f32,
  dt: f32,
  lrGridW: u32,
  lrGridH: u32,
}

struct Particle {
  x: f32,
  y: f32,
  vx: f32,
  vy: f32,
  species: u32,
  _p1: u32,
  _p2: u32,
  _p3: u32,
}

const MAX_PER_CELL: u32 = 1024u;

@group(0) @binding(0) var<uniform> u: Uniforms;
@group(0) @binding(1) var<storage, read> particles: array<Particle>;
@group(0) @binding(3) var<storage, read_write> gridCounts: array<atomic<u32>>;
@group(0) @binding(4) var<storage, read_write> gridEntries: array<u32>;

@compute @workgroup_size(256)
fn clearGrid(@builtin(global_invocation_id) gid: vec3u) {
  let totalCells = u.gridCols * u.gridRows;
  let idx = gid.x;
  if (idx >= totalCells) {
    return;
  }
  atomicStore(&gridCounts[idx], 0u);
}

@compute @workgroup_size(256)
fn assignCells(@builtin(global_invocation_id) gid: vec3u) {
  let idx = gid.x;
  if (idx >= u.particleCount) {
    return;
  }
  let p = particles[idx];
  let cx = u32(floor(p.x / u.cellSize));
  let cy = u32(floor(p.y / u.cellSize));
  let cellX = min(cx, u.gridCols - 1u);
  let cellY = min(cy, u.gridRows - 1u);
  let cellIdx = cellY * u.gridCols + cellX;

  let slot = atomicAdd(&gridCounts[cellIdx], 1u);
  if (slot < MAX_PER_CELL) {
    gridEntries[cellIdx * MAX_PER_CELL + slot] = idx;
  }
}
`;

// ---------------------------------------------------------------------------
// SHADER 2: Main physics simulation (ping-pong)
// ---------------------------------------------------------------------------
export const SIMULATE_SHADER = /* wgsl */`

struct Uniforms {
  worldW: f32,
  worldH: f32,
  cellSize: f32,
  gridCols: u32,
  gridRows: u32,
  particleCount: u32,
  numSpecies: u32,
  wrap: u32,
  forceRange: f32,
  repelDist: f32,
  friction: f32,
  timeScale: f32,
  longRange: f32,
  dt: f32,
  lrGridW: u32,
  lrGridH: u32,
}

struct Particle {
  x: f32,
  y: f32,
  vx: f32,
  vy: f32,
  species: u32,
  _p1: u32,
  _p2: u32,
  _p3: u32,
}

const MAX_PER_CELL: u32 = 1024u;

@group(0) @binding(0) var<uniform> u: Uniforms;
@group(0) @binding(1) var<storage, read> particlesA: array<Particle>;
@group(0) @binding(2) var<storage, read_write> particlesB: array<Particle>;
@group(0) @binding(3) var<storage, read_write> gridCounts: array<u32>;
@group(0) @binding(4) var<storage, read_write> gridEntries: array<u32>;
@group(0) @binding(5) var<storage, read> attraction: array<f32>;
@group(0) @binding(7) var<storage, read_write> forceField: array<f32>;

@compute @workgroup_size(256)
fn simulate(@builtin(global_invocation_id) gid: vec3u) {
  let idx = gid.x;
  if (idx >= u.particleCount) {
    return;
  }

  let p = particlesA[idx];
  let mySpecies = p.species;

  var fx = 0.0;
  var fy = 0.0;

  let halfW = u.worldW * 0.5;
  let halfH = u.worldH * 0.5;
  let forceRange2 = u.forceRange * u.forceRange;

  // Grid cell of this particle
  let pcx = i32(floor(p.x / u.cellSize));
  let pcy = i32(floor(p.y / u.cellSize));
  let iGridCols = i32(u.gridCols);
  let iGridRows = i32(u.gridRows);

  // ---- Short-range: 3x3 neighbor grid cells ----
  for (var dy_cell = -1; dy_cell <= 1; dy_cell = dy_cell + 1) {
    for (var dx_cell = -1; dx_cell <= 1; dx_cell = dx_cell + 1) {
      var nx = pcx + dx_cell;
      var ny = pcy + dy_cell;

      if (u.wrap != 0u) {
        nx = ((nx % iGridCols) + iGridCols) % iGridCols;
        ny = ((ny % iGridRows) + iGridRows) % iGridRows;
      } else {
        if (nx < 0 || nx >= iGridCols || ny < 0 || ny >= iGridRows) {
          continue;
        }
      }

      let cellIdx = u32(ny) * u.gridCols + u32(nx);
      let count = min(gridCounts[cellIdx], MAX_PER_CELL);

      for (var k = 0u; k < count; k = k + 1u) {
        let qIdx = gridEntries[cellIdx * MAX_PER_CELL + k];
        if (qIdx == idx) {
          continue;
        }

        let q = particlesA[qIdx];
        var dx = q.x - p.x;
        var ddy = q.y - p.y;

        if (u.wrap != 0u) {
          if (dx > halfW) { dx = dx - u.worldW; }
          if (dx < -halfW) { dx = dx + u.worldW; }
          if (ddy > halfH) { ddy = ddy - u.worldH; }
          if (ddy < -halfH) { ddy = ddy + u.worldH; }
        }

        let distSq = dx * dx + ddy * ddy;
        if (distSq > forceRange2) {
          continue;
        }

        let safeDist = max(sqrt(distSq), 0.5);
        let ndx = dx / safeDist;
        let ndy = ddy / safeDist;

        var force = 0.0;
        if (safeDist < u.repelDist) {
          // 1/dist repulsion: creates impenetrable barrier at close range
          force = -(u.repelDist / safeDist - 1.0);
        } else {
          let attr = attraction[mySpecies * 8u + q.species];
          let t = (safeDist - u.repelDist) / (u.forceRange - u.repelDist);
          force = attr * (1.0 - abs(2.0 * t - 1.0));
        }

        fx = fx + ndx * force;
        fy = fy + ndy * force;
      }
    }
  }

  // ---- Long-range force field (bilinear interpolation) ----
  let lrGridW = u.lrGridW;
  let lrGridH = u.lrGridH;
  if (lrGridW > 0u && lrGridH > 0u && u.longRange != 0.0) {
    let lrCellW = u.worldW / f32(lrGridW);
    let lrCellH = u.worldH / f32(lrGridH);

    let fcx = p.x / lrCellW - 0.5;
    let fcy = p.y / lrCellH - 0.5;

    let ix0 = i32(floor(fcx));
    let iy0 = i32(floor(fcy));
    let ix1 = ix0 + 1;
    let iy1 = iy0 + 1;

    let sx = fcx - f32(ix0);
    let sy = fcy - f32(iy0);

    let w00 = (1.0 - sx) * (1.0 - sy);
    let w10 = sx * (1.0 - sy);
    let w01 = (1.0 - sx) * sy;
    let w11 = sx * sy;

    var lrFx = 0.0;
    var lrFy = 0.0;

    let iLrW = i32(lrGridW);
    let iLrH = i32(lrGridH);
    let ns = u.numSpecies;

    // Helper: clamp or wrap cell indices then sample
    var cx0 = ix0;
    var cy0 = iy0;
    var cx1 = ix1;
    var cy1 = iy1;

    if (u.wrap != 0u) {
      cx0 = ((cx0 % iLrW) + iLrW) % iLrW;
      cy0 = ((cy0 % iLrH) + iLrH) % iLrH;
      cx1 = ((cx1 % iLrW) + iLrW) % iLrW;
      cy1 = ((cy1 % iLrH) + iLrH) % iLrH;
    } else {
      cx0 = clamp(cx0, 0, iLrW - 1);
      cy0 = clamp(cy0, 0, iLrH - 1);
      cx1 = clamp(cx1, 0, iLrW - 1);
      cy1 = clamp(cy1, 0, iLrH - 1);
    }

    let stride = ns * 2u;
    let specOff = mySpecies * 2u;

    let i00 = u32(cy0) * lrGridW + u32(cx0);
    let i10 = u32(cy0) * lrGridW + u32(cx1);
    let i01 = u32(cy1) * lrGridW + u32(cx0);
    let i11 = u32(cy1) * lrGridW + u32(cx1);

    lrFx = lrFx + w00 * forceField[i00 * stride + specOff + 0u];
    lrFy = lrFy + w00 * forceField[i00 * stride + specOff + 1u];
    lrFx = lrFx + w10 * forceField[i10 * stride + specOff + 0u];
    lrFy = lrFy + w10 * forceField[i10 * stride + specOff + 1u];
    lrFx = lrFx + w01 * forceField[i01 * stride + specOff + 0u];
    lrFy = lrFy + w01 * forceField[i01 * stride + specOff + 1u];
    lrFx = lrFx + w11 * forceField[i11 * stride + specOff + 0u];
    lrFy = lrFy + w11 * forceField[i11 * stride + specOff + 1u];

    let lrMult = u.longRange * 0.15;
    fx = fx + lrFx * lrMult;
    fy = fy + lrFy * lrMult;
  }

  // ---- Velocity update ----
  var nvx = (p.vx + fx * u.dt * u.timeScale * 25.0) * (1.0 - u.friction);
  var nvy = (p.vy + fy * u.dt * u.timeScale * 25.0) * (1.0 - u.friction);

  // Clamp max velocity to prevent teleportation
  let speed = sqrt(nvx * nvx + nvy * nvy);
  let maxSpeed = 8.0;
  if (speed > maxSpeed) {
    let scale = maxSpeed / speed;
    nvx = nvx * scale;
    nvy = nvy * scale;
  }

  // ---- Position update ----
  var nx = p.x + nvx;
  var ny = p.y + nvy;

  if (u.wrap != 0u) {
    nx = ((nx % u.worldW) + u.worldW) % u.worldW;
    ny = ((ny % u.worldH) + u.worldH) % u.worldH;
  } else {
    if (nx < 5.0) {
      nx = 5.0;
      nvx = nvx * -0.5;
    } else if (nx > u.worldW - 5.0) {
      nx = u.worldW - 5.0;
      nvx = nvx * -0.5;
    }
    if (ny < 5.0) {
      ny = 5.0;
      nvy = nvy * -0.5;
    } else if (ny > u.worldH - 5.0) {
      ny = u.worldH - 5.0;
      nvy = nvy * -0.5;
    }
  }

  // Write out
  var out: Particle;
  out.x = nx;
  out.y = ny;
  out.vx = nvx;
  out.vy = nvy;
  out.species = p.species;
  out._p1 = 0u;
  out._p2 = 0u;
  out._p3 = 0u;
  particlesB[idx] = out;
}
`;

// ---------------------------------------------------------------------------
// SHADER 3: Long-range density field and force field
// ---------------------------------------------------------------------------
export const DENSITY_SHADER = /* wgsl */`

struct Uniforms {
  worldW: f32,
  worldH: f32,
  cellSize: f32,
  gridCols: u32,
  gridRows: u32,
  particleCount: u32,
  numSpecies: u32,
  wrap: u32,
  forceRange: f32,
  repelDist: f32,
  friction: f32,
  timeScale: f32,
  longRange: f32,
  dt: f32,
  lrGridW: u32,
  lrGridH: u32,
}

struct Particle {
  x: f32,
  y: f32,
  vx: f32,
  vy: f32,
  species: u32,
  _p1: u32,
  _p2: u32,
  _p3: u32,
}

@group(0) @binding(0) var<uniform> u: Uniforms;
@group(0) @binding(1) var<storage, read> particles: array<Particle>;
@group(0) @binding(5) var<storage, read> attraction: array<f32>;
@group(0) @binding(6) var<storage, read_write> density: array<atomic<u32>>;
@group(0) @binding(7) var<storage, read_write> forceField: array<f32>;

@compute @workgroup_size(256)
fn clearDensity(@builtin(global_invocation_id) gid: vec3u) {
  let totalSlots = u.lrGridW * u.lrGridH * u.numSpecies;
  let idx = gid.x;
  if (idx >= totalSlots) {
    return;
  }
  atomicStore(&density[idx], 0u);
}

@compute @workgroup_size(256)
fn buildDensity(@builtin(global_invocation_id) gid: vec3u) {
  let idx = gid.x;
  if (idx >= u.particleCount) {
    return;
  }

  let p = particles[idx];
  let lrCellW = u.worldW / f32(u.lrGridW);
  let lrCellH = u.worldH / f32(u.lrGridH);

  let cx = min(u32(floor(p.x / lrCellW)), u.lrGridW - 1u);
  let cy = min(u32(floor(p.y / lrCellH)), u.lrGridH - 1u);

  let cellIdx = cy * u.lrGridW + cx;
  let slot = cellIdx * u.numSpecies + p.species;
  atomicAdd(&density[slot], 1u);
}

@compute @workgroup_size(64)
fn buildForceField(@builtin(global_invocation_id) gid: vec3u) {
  let cellIdx = gid.x;
  let totalCells = u.lrGridW * u.lrGridH;
  if (cellIdx >= totalCells) {
    return;
  }

  let myCX = i32(cellIdx % u.lrGridW);
  let myCY = i32(cellIdx / u.lrGridW);
  let ns = u.numSpecies;

  let lrCellW = u.worldW / f32(u.lrGridW);
  let lrCellH = u.worldH / f32(u.lrGridH);

  // Center of my cell
  let myX = (f32(myCX) + 0.5) * lrCellW;
  let myY = (f32(myCY) + 0.5) * lrCellH;

  let iLrW = i32(u.lrGridW);
  let iLrH = i32(u.lrGridH);
  let halfW = u.worldW * 0.5;
  let halfH = u.worldH * 0.5;

  // Accumulate force per species for this cell
  var forcesX: array<f32, 8>;
  var forcesY: array<f32, 8>;
  for (var s = 0u; s < 8u; s = s + 1u) {
    forcesX[s] = 0.0;
    forcesY[s] = 0.0;
  }

  // Iterate all source cells
  for (var sy = 0; sy < iLrH; sy = sy + 1) {
    for (var sx = 0; sx < iLrW; sx = sx + 1) {
      let dcx = sx - myCX;
      let dcy = sy - myCY;

      // Skip adjacent cells (including self)
      if (abs(dcx) <= 1 && abs(dcy) <= 1) {
        continue;
      }

      // Physical distance between cell centers
      var dx = f32(dcx) * lrCellW;
      var dy = f32(dcy) * lrCellH;

      if (u.wrap != 0u) {
        if (dx > halfW) { dx = dx - u.worldW; }
        if (dx < -halfW) { dx = dx + u.worldW; }
        if (dy > halfH) { dy = dy - u.worldH; }
        if (dy < -halfH) { dy = dy + u.worldH; }
      }

      let dist = sqrt(dx * dx + dy * dy);
      if (dist < 0.001) {
        continue;
      }

      let nx = dx / dist;
      let ny = dy / dist;
      let falloff = 1.0 / (1.0 + dist * dist * 0.00005);

      let srcCell = u32(sy) * u.lrGridW + u32(sx);

      // For each target species, accumulate from all source species
      for (var myS = 0u; myS < ns; myS = myS + 1u) {
        var cellForce = 0.0;
        for (var srcS = 0u; srcS < ns; srcS = srcS + 1u) {
          let attr = attraction[myS * 8u + srcS];
          let dens = f32(atomicLoad(&density[srcCell * ns + srcS]));
          cellForce = cellForce + attr * dens;
        }
        forcesX[myS] = forcesX[myS] + nx * cellForce * falloff;
        forcesY[myS] = forcesY[myS] + ny * cellForce * falloff;
      }
    }
  }

  // Write results into force field
  let stride = ns * 2u;
  let base = cellIdx * stride;
  for (var s = 0u; s < ns; s = s + 1u) {
    forceField[base + s * 2u + 0u] = forcesX[s];
    forceField[base + s * 2u + 1u] = forcesY[s];
  }
}
`;

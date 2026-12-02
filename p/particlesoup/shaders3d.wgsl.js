// WebGPU WGSL Shaders for ParticleSoup — 3D extension
// Particle Life simulation — spatial grid, physics, long-range density (3D)

// ---------------------------------------------------------------------------
// SHADER 1: Spatial hash grid construction (3D)
// ---------------------------------------------------------------------------
export const BUILD_GRID_SHADER_3D = /* wgsl */`

struct Uniforms {
  worldW: f32,
  worldH: f32,
  worldD: f32,
  cellSize: f32,
  gridCols: u32,
  gridRows: u32,
  gridLayers: u32,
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
  lrGridD: u32,
  _pad: u32,
}

struct Particle {
  x: f32,
  y: f32,
  z: f32,
  vx: f32,
  vy: f32,
  vz: f32,
  species: u32,
  ao: f32,
  _p1: u32,
  _p2: u32,
  _p3: u32,
  _p4: u32,
}

const MAX_PER_CELL: u32 = 1024u;

@group(0) @binding(0) var<uniform> u: Uniforms;
@group(0) @binding(1) var<storage, read> particles: array<Particle>;
@group(0) @binding(3) var<storage, read_write> gridCounts: array<atomic<u32>>;
@group(0) @binding(4) var<storage, read_write> gridEntries: array<u32>;

@compute @workgroup_size(256)
fn clearGrid(@builtin(global_invocation_id) gid: vec3u) {
  let totalCells = u.gridCols * u.gridRows * u.gridLayers;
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
  let cx = min(u32(floor(p.x / u.cellSize)), u.gridCols - 1u);
  let cy = min(u32(floor(p.y / u.cellSize)), u.gridRows - 1u);
  let cz = min(u32(floor(p.z / u.cellSize)), u.gridLayers - 1u);
  let cellIdx = cz * u.gridCols * u.gridRows + cy * u.gridCols + cx;

  let slot = atomicAdd(&gridCounts[cellIdx], 1u);
  if (slot < MAX_PER_CELL) {
    gridEntries[cellIdx * MAX_PER_CELL + slot] = idx;
  }
}
`;

// ---------------------------------------------------------------------------
// SHADER 2: Main physics simulation (ping-pong, 3D)
// ---------------------------------------------------------------------------
export const SIMULATE_SHADER_3D = /* wgsl */`

struct Uniforms {
  worldW: f32,
  worldH: f32,
  worldD: f32,
  cellSize: f32,
  gridCols: u32,
  gridRows: u32,
  gridLayers: u32,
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
  lrGridD: u32,
  _pad: u32,
}

struct Particle {
  x: f32,
  y: f32,
  z: f32,
  vx: f32,
  vy: f32,
  vz: f32,
  species: u32,
  ao: f32,
  _p1: u32,
  _p2: u32,
  _p3: u32,
  _p4: u32,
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
  var fz = 0.0;

  let halfW = u.worldW * 0.5;
  let halfH = u.worldH * 0.5;
  let halfD = u.worldD * 0.5;
  let forceRange2 = u.forceRange * u.forceRange;

  // Grid cell of this particle
  let pcx = i32(floor(p.x / u.cellSize));
  let pcy = i32(floor(p.y / u.cellSize));
  let pcz = i32(floor(p.z / u.cellSize));
  let iGridCols = i32(u.gridCols);
  let iGridRows = i32(u.gridRows);
  let iGridLayers = i32(u.gridLayers);

  // Track neighbor count for ambient occlusion
  var neighborCount = 0u;

  // ---- Short-range: 3x3x3 neighbor grid cells ----
  for (var dz_cell = -1; dz_cell <= 1; dz_cell = dz_cell + 1) {
    for (var dy_cell = -1; dy_cell <= 1; dy_cell = dy_cell + 1) {
      for (var dx_cell = -1; dx_cell <= 1; dx_cell = dx_cell + 1) {
        var nx = pcx + dx_cell;
        var ny = pcy + dy_cell;
        var nz = pcz + dz_cell;

        if (u.wrap != 0u) {
          nx = ((nx % iGridCols) + iGridCols) % iGridCols;
          ny = ((ny % iGridRows) + iGridRows) % iGridRows;
          nz = ((nz % iGridLayers) + iGridLayers) % iGridLayers;
        } else {
          if (nx < 0 || nx >= iGridCols || ny < 0 || ny >= iGridRows || nz < 0 || nz >= iGridLayers) {
            continue;
          }
        }

        let cellIdx = u32(nz) * u.gridCols * u.gridRows + u32(ny) * u.gridCols + u32(nx);
        let count = min(gridCounts[cellIdx], MAX_PER_CELL);

        neighborCount = neighborCount + count;

        for (var k = 0u; k < count; k = k + 1u) {
          let qIdx = gridEntries[cellIdx * MAX_PER_CELL + k];
          if (qIdx == idx) {
            continue;
          }

          let q = particlesA[qIdx];
          var dx = q.x - p.x;
          var dy = q.y - p.y;
          var dz = q.z - p.z;

          if (u.wrap != 0u) {
            if (dx > halfW) { dx = dx - u.worldW; }
            if (dx < -halfW) { dx = dx + u.worldW; }
            if (dy > halfH) { dy = dy - u.worldH; }
            if (dy < -halfH) { dy = dy + u.worldH; }
            if (dz > halfD) { dz = dz - u.worldD; }
            if (dz < -halfD) { dz = dz + u.worldD; }
          }

          let distSq = dx * dx + dy * dy + dz * dz;
          if (distSq > forceRange2) {
            continue;
          }

          let safeDist = max(sqrt(distSq), 0.5);
          let ndx = dx / safeDist;
          let ndy = dy / safeDist;
          let ndz = dz / safeDist;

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
          fz = fz + ndz * force;
        }
      }
    }
  }

  // Compute ambient occlusion from neighbor count
  let ao = 1.0 - clamp(f32(neighborCount) / 60.0, 0.0, 1.0);

  // ---- Long-range force field (trilinear interpolation) ----
  let lrGridW = u.lrGridW;
  let lrGridH = u.lrGridH;
  let lrGridD = u.lrGridD;
  if (lrGridW > 0u && lrGridH > 0u && lrGridD > 0u && u.longRange != 0.0) {
    let lrCellW = u.worldW / f32(lrGridW);
    let lrCellH = u.worldH / f32(lrGridH);
    let lrCellD = u.worldD / f32(lrGridD);

    let fcx = p.x / lrCellW - 0.5;
    let fcy = p.y / lrCellH - 0.5;
    let fcz = p.z / lrCellD - 0.5;

    let ix0 = i32(floor(fcx));
    let iy0 = i32(floor(fcy));
    let iz0 = i32(floor(fcz));
    let ix1 = ix0 + 1;
    let iy1 = iy0 + 1;
    let iz1 = iz0 + 1;

    let sx = fcx - f32(ix0);
    let sy = fcy - f32(iy0);
    let sz = fcz - f32(iz0);

    // 8 trilinear weights
    let w000 = (1.0 - sx) * (1.0 - sy) * (1.0 - sz);
    let w100 = sx * (1.0 - sy) * (1.0 - sz);
    let w010 = (1.0 - sx) * sy * (1.0 - sz);
    let w110 = sx * sy * (1.0 - sz);
    let w001 = (1.0 - sx) * (1.0 - sy) * sz;
    let w101 = sx * (1.0 - sy) * sz;
    let w011 = (1.0 - sx) * sy * sz;
    let w111 = sx * sy * sz;

    var lrFx = 0.0;
    var lrFy = 0.0;
    var lrFz = 0.0;

    let iLrW = i32(lrGridW);
    let iLrH = i32(lrGridH);
    let iLrD = i32(lrGridD);
    let ns = u.numSpecies;

    // Clamp or wrap cell indices
    var cx0 = ix0;
    var cy0 = iy0;
    var cz0 = iz0;
    var cx1 = ix1;
    var cy1 = iy1;
    var cz1 = iz1;

    if (u.wrap != 0u) {
      cx0 = ((cx0 % iLrW) + iLrW) % iLrW;
      cy0 = ((cy0 % iLrH) + iLrH) % iLrH;
      cz0 = ((cz0 % iLrD) + iLrD) % iLrD;
      cx1 = ((cx1 % iLrW) + iLrW) % iLrW;
      cy1 = ((cy1 % iLrH) + iLrH) % iLrH;
      cz1 = ((cz1 % iLrD) + iLrD) % iLrD;
    } else {
      cx0 = clamp(cx0, 0, iLrW - 1);
      cy0 = clamp(cy0, 0, iLrH - 1);
      cz0 = clamp(cz0, 0, iLrD - 1);
      cx1 = clamp(cx1, 0, iLrW - 1);
      cy1 = clamp(cy1, 0, iLrH - 1);
      cz1 = clamp(cz1, 0, iLrD - 1);
    }

    let stride = ns * 3u;
    let specOff = mySpecies * 3u;

    let sliceStride = lrGridW;
    let layerStride = lrGridW * lrGridH;

    let i000 = u32(cz0) * layerStride + u32(cy0) * sliceStride + u32(cx0);
    let i100 = u32(cz0) * layerStride + u32(cy0) * sliceStride + u32(cx1);
    let i010 = u32(cz0) * layerStride + u32(cy1) * sliceStride + u32(cx0);
    let i110 = u32(cz0) * layerStride + u32(cy1) * sliceStride + u32(cx1);
    let i001 = u32(cz1) * layerStride + u32(cy0) * sliceStride + u32(cx0);
    let i101 = u32(cz1) * layerStride + u32(cy0) * sliceStride + u32(cx1);
    let i011 = u32(cz1) * layerStride + u32(cy1) * sliceStride + u32(cx0);
    let i111 = u32(cz1) * layerStride + u32(cy1) * sliceStride + u32(cx1);

    lrFx = lrFx + w000 * forceField[i000 * stride + specOff + 0u];
    lrFy = lrFy + w000 * forceField[i000 * stride + specOff + 1u];
    lrFz = lrFz + w000 * forceField[i000 * stride + specOff + 2u];

    lrFx = lrFx + w100 * forceField[i100 * stride + specOff + 0u];
    lrFy = lrFy + w100 * forceField[i100 * stride + specOff + 1u];
    lrFz = lrFz + w100 * forceField[i100 * stride + specOff + 2u];

    lrFx = lrFx + w010 * forceField[i010 * stride + specOff + 0u];
    lrFy = lrFy + w010 * forceField[i010 * stride + specOff + 1u];
    lrFz = lrFz + w010 * forceField[i010 * stride + specOff + 2u];

    lrFx = lrFx + w110 * forceField[i110 * stride + specOff + 0u];
    lrFy = lrFy + w110 * forceField[i110 * stride + specOff + 1u];
    lrFz = lrFz + w110 * forceField[i110 * stride + specOff + 2u];

    lrFx = lrFx + w001 * forceField[i001 * stride + specOff + 0u];
    lrFy = lrFy + w001 * forceField[i001 * stride + specOff + 1u];
    lrFz = lrFz + w001 * forceField[i001 * stride + specOff + 2u];

    lrFx = lrFx + w101 * forceField[i101 * stride + specOff + 0u];
    lrFy = lrFy + w101 * forceField[i101 * stride + specOff + 1u];
    lrFz = lrFz + w101 * forceField[i101 * stride + specOff + 2u];

    lrFx = lrFx + w011 * forceField[i011 * stride + specOff + 0u];
    lrFy = lrFy + w011 * forceField[i011 * stride + specOff + 1u];
    lrFz = lrFz + w011 * forceField[i011 * stride + specOff + 2u];

    lrFx = lrFx + w111 * forceField[i111 * stride + specOff + 0u];
    lrFy = lrFy + w111 * forceField[i111 * stride + specOff + 1u];
    lrFz = lrFz + w111 * forceField[i111 * stride + specOff + 2u];

    let lrMult = u.longRange * 0.15;
    fx = fx + lrFx * lrMult;
    fy = fy + lrFy * lrMult;
    fz = fz + lrFz * lrMult;
  }

  // ---- Velocity update ----
  var nvx = (p.vx + fx * u.dt * u.timeScale * 25.0) * (1.0 - u.friction);
  var nvy = (p.vy + fy * u.dt * u.timeScale * 25.0) * (1.0 - u.friction);
  var nvz = (p.vz + fz * u.dt * u.timeScale * 25.0) * (1.0 - u.friction);

  // Clamp max velocity to prevent teleportation
  let speed = sqrt(nvx * nvx + nvy * nvy + nvz * nvz);
  let maxSpeed = 8.0;
  if (speed > maxSpeed) {
    let scale = maxSpeed / speed;
    nvx = nvx * scale;
    nvy = nvy * scale;
    nvz = nvz * scale;
  }

  // ---- Position update ----
  var npx = p.x + nvx;
  var npy = p.y + nvy;
  var npz = p.z + nvz;

  if (u.wrap != 0u) {
    npx = ((npx % u.worldW) + u.worldW) % u.worldW;
    npy = ((npy % u.worldH) + u.worldH) % u.worldH;
    npz = ((npz % u.worldD) + u.worldD) % u.worldD;
  } else {
    if (npx < 5.0) {
      npx = 5.0;
      nvx = nvx * -0.5;
    } else if (npx > u.worldW - 5.0) {
      npx = u.worldW - 5.0;
      nvx = nvx * -0.5;
    }
    if (npy < 5.0) {
      npy = 5.0;
      nvy = nvy * -0.5;
    } else if (npy > u.worldH - 5.0) {
      npy = u.worldH - 5.0;
      nvy = nvy * -0.5;
    }
    if (npz < 5.0) {
      npz = 5.0;
      nvz = nvz * -0.5;
    } else if (npz > u.worldD - 5.0) {
      npz = u.worldD - 5.0;
      nvz = nvz * -0.5;
    }
  }

  // Write out
  var out: Particle;
  out.x = npx;
  out.y = npy;
  out.z = npz;
  out.vx = nvx;
  out.vy = nvy;
  out.vz = nvz;
  out.species = p.species;
  out.ao = ao;
  out._p1 = 0u;
  out._p2 = 0u;
  out._p3 = 0u;
  out._p4 = 0u;
  particlesB[idx] = out;
}
`;

// ---------------------------------------------------------------------------
// SHADER 3: Long-range density field and force field (3D)
// ---------------------------------------------------------------------------
export const DENSITY_SHADER_3D = /* wgsl */`

struct Uniforms {
  worldW: f32,
  worldH: f32,
  worldD: f32,
  cellSize: f32,
  gridCols: u32,
  gridRows: u32,
  gridLayers: u32,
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
  lrGridD: u32,
  _pad: u32,
}

struct Particle {
  x: f32,
  y: f32,
  z: f32,
  vx: f32,
  vy: f32,
  vz: f32,
  species: u32,
  ao: f32,
  _p1: u32,
  _p2: u32,
  _p3: u32,
  _p4: u32,
}

@group(0) @binding(0) var<uniform> u: Uniforms;
@group(0) @binding(1) var<storage, read> particles: array<Particle>;
@group(0) @binding(5) var<storage, read> attraction: array<f32>;
@group(0) @binding(6) var<storage, read_write> density: array<atomic<u32>>;
@group(0) @binding(7) var<storage, read_write> forceField: array<f32>;

@compute @workgroup_size(256)
fn clearDensity(@builtin(global_invocation_id) gid: vec3u) {
  let totalSlots = u.lrGridW * u.lrGridH * u.lrGridD * u.numSpecies;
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
  let lrCellD = u.worldD / f32(u.lrGridD);

  let cx = min(u32(floor(p.x / lrCellW)), u.lrGridW - 1u);
  let cy = min(u32(floor(p.y / lrCellH)), u.lrGridH - 1u);
  let cz = min(u32(floor(p.z / lrCellD)), u.lrGridD - 1u);

  let cellIdx = cz * u.lrGridW * u.lrGridH + cy * u.lrGridW + cx;
  let slot = cellIdx * u.numSpecies + p.species;
  atomicAdd(&density[slot], 1u);
}

@compute @workgroup_size(64)
fn buildForceField(@builtin(global_invocation_id) gid: vec3u) {
  let cellIdx = gid.x;
  let totalCells = u.lrGridW * u.lrGridH * u.lrGridD;
  if (cellIdx >= totalCells) {
    return;
  }

  let sliceSize = u.lrGridW * u.lrGridH;
  let myCZ = i32(cellIdx / sliceSize);
  let remainder = cellIdx % sliceSize;
  let myCY = i32(remainder / u.lrGridW);
  let myCX = i32(remainder % u.lrGridW);
  let ns = u.numSpecies;

  let lrCellW = u.worldW / f32(u.lrGridW);
  let lrCellH = u.worldH / f32(u.lrGridH);
  let lrCellD = u.worldD / f32(u.lrGridD);

  let iLrW = i32(u.lrGridW);
  let iLrH = i32(u.lrGridH);
  let iLrD = i32(u.lrGridD);
  let halfW = u.worldW * 0.5;
  let halfH = u.worldH * 0.5;
  let halfD = u.worldD * 0.5;

  // Accumulate force per species for this cell
  var forcesX: array<f32, 8>;
  var forcesY: array<f32, 8>;
  var forcesZ: array<f32, 8>;
  for (var s = 0u; s < 8u; s = s + 1u) {
    forcesX[s] = 0.0;
    forcesY[s] = 0.0;
    forcesZ[s] = 0.0;
  }

  // Iterate all source cells in 3D
  for (var sz = 0; sz < iLrD; sz = sz + 1) {
    for (var sy = 0; sy < iLrH; sy = sy + 1) {
      for (var sx = 0; sx < iLrW; sx = sx + 1) {
        let dcx = sx - myCX;
        let dcy = sy - myCY;
        let dcz = sz - myCZ;

        // Skip adjacent cells (including self)
        if (abs(dcx) <= 1 && abs(dcy) <= 1 && abs(dcz) <= 1) {
          continue;
        }

        // Physical distance between cell centers
        var dx = f32(dcx) * lrCellW;
        var dy = f32(dcy) * lrCellH;
        var dz = f32(dcz) * lrCellD;

        if (u.wrap != 0u) {
          if (dx > halfW) { dx = dx - u.worldW; }
          if (dx < -halfW) { dx = dx + u.worldW; }
          if (dy > halfH) { dy = dy - u.worldH; }
          if (dy < -halfH) { dy = dy + u.worldH; }
          if (dz > halfD) { dz = dz - u.worldD; }
          if (dz < -halfD) { dz = dz + u.worldD; }
        }

        let dist = sqrt(dx * dx + dy * dy + dz * dz);
        if (dist < 0.001) {
          continue;
        }

        let dirX = dx / dist;
        let dirY = dy / dist;
        let dirZ = dz / dist;
        let falloff = 1.0 / (1.0 + dist * dist * 0.00005);

        let srcCell = u32(sz) * u.lrGridW * u.lrGridH + u32(sy) * u.lrGridW + u32(sx);

        // For each target species, accumulate from all source species
        for (var myS = 0u; myS < ns; myS = myS + 1u) {
          var cellForce = 0.0;
          for (var srcS = 0u; srcS < ns; srcS = srcS + 1u) {
            let attr = attraction[myS * 8u + srcS];
            let dens = f32(atomicLoad(&density[srcCell * ns + srcS]));
            cellForce = cellForce + attr * dens;
          }
          forcesX[myS] = forcesX[myS] + dirX * cellForce * falloff;
          forcesY[myS] = forcesY[myS] + dirY * cellForce * falloff;
          forcesZ[myS] = forcesZ[myS] + dirZ * cellForce * falloff;
        }
      }
    }
  }

  // Write results into force field
  let stride = ns * 3u;
  let base = cellIdx * stride;
  for (var s = 0u; s < ns; s = s + 1u) {
    forceField[base + s * 3u + 0u] = forcesX[s];
    forceField[base + s * 3u + 1u] = forcesY[s];
    forceField[base + s * 3u + 2u] = forcesZ[s];
  }
}
`;

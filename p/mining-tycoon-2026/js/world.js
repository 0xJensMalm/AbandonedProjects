// --- World: terrain, minerals, overlays (plan/ladder/lamp), lighting -------

class World {
  constructor(seed) {
    this.w = WORLD_W;
    this.h = WORLD_H;
    this.rng = mulberry32(seed);
    this.tiles = new Uint8Array(this.w * this.h);
    this.ladder = new Uint8Array(this.w * this.h);
    this.lamp = new Uint8Array(this.w * this.h);
    this.plan = new Uint8Array(this.w * this.h);
    this.light = new Float32Array(this.w * this.h);
    this.heightMap = new Int16Array(this.w);
    this.generate();
    this.computeLight();
  }

  idx(x, y) { return y * this.w + x; }
  inBounds(x, y) { return x >= 0 && x < this.w && y >= 0 && y < this.h; }
  tile(x, y) { return this.inBounds(x, y) ? this.tiles[this.idx(x, y)] : T_BEDROCK; }
  solid(x, y) { return this.tile(x, y) !== T_AIR; }
  mineable(x, y) {
    const t = this.tile(x, y);
    return t !== T_AIR && t !== T_BEDROCK;
  }

  generate() {
    const rng = this.rng;
    // Rolling hills via layered sines with random phases
    const p1 = rng() * 100, p2 = rng() * 100, p3 = rng() * 100;
    for (let x = 0; x < this.w; x++) {
      const h = SURFACE_Y
        + Math.sin(x * 0.05 + p1) * 6
        + Math.sin(x * 0.13 + p2) * 3
        + Math.sin(x * 0.31 + p3) * 1.5;
      this.heightMap[x] = Math.round(h);
    }
    // Flatten the building yard
    this.busX = 30; this.adminX = 42; this.storeX = 54;
    const flatY = this.heightMap[this.adminX];
    const yardL = this.busX - 8, yardR = this.storeX + 10;
    for (let x = yardL; x <= yardR; x++) this.heightMap[x] = flatY;
    // Ramp hills away from the yard, limiting every slope to 1 tile per
    // column so all terrain is walkable (workers step up max 1)
    for (let x = yardL - 1; x >= 0; x--) {
      this.heightMap[x] = clamp(this.heightMap[x], this.heightMap[x + 1] - 1, this.heightMap[x + 1] + 1);
    }
    for (let x = yardR + 1; x < this.w; x++) {
      this.heightMap[x] = clamp(this.heightMap[x], this.heightMap[x - 1] - 1, this.heightMap[x - 1] + 1);
    }
    this.surfaceFlatY = this.heightMap[this.adminX];

    // Strata
    for (let x = 0; x < this.w; x++) {
      const surf = this.heightMap[x];
      const dirtDepth = 4 + Math.floor(rng() * 3);
      const deepStart = surf + 55 + Math.floor(rng() * 12);
      for (let y = 0; y < this.h; y++) {
        let t = T_AIR;
        if (y === this.h - 1 || y === this.h - 2) t = T_BEDROCK;
        else if (y > deepStart) t = T_DEEP;
        else if (y > surf + dirtDepth) t = T_STONE;
        else if (y > surf) t = T_DIRT;
        else if (y === surf) t = T_GRASS;
        this.tiles[this.idx(x, y)] = t;
      }
    }

    // Mineral veins: random walks, deeper -> rarer types allowed
    const veinSpecs = [
      { type: T_COAL,    count: 90, minD: 3,   maxD: 150, len: [4, 12] },
      { type: T_COPPER,  count: 60, minD: 10,  maxD: 150, len: [3, 9] },
      { type: T_IRON,    count: 48, minD: 25,  maxD: 150, len: [3, 8] },
      { type: T_SILVER,  count: 28, minD: 55,  maxD: 150, len: [2, 6] },
      { type: T_GOLD,    count: 18, minD: 85,  maxD: 150, len: [2, 5] },
      { type: T_DIAMOND, count: 10, minD: 115, maxD: 150, len: [1, 4] },
    ];
    for (const spec of veinSpecs) {
      for (let i = 0; i < spec.count; i++) {
        let x = Math.floor(rng() * this.w);
        const depth = spec.minD + rng() * rng() * (spec.maxD - spec.minD);
        let y = Math.floor(this.heightMap[x] + depth);
        const len = spec.len[0] + Math.floor(rng() * (spec.len[1] - spec.len[0] + 1));
        for (let s = 0; s < len; s++) {
          if (this.inBounds(x, y)) {
            const cur = this.tiles[this.idx(x, y)];
            if (cur === T_STONE || cur === T_DEEP || cur === T_DIRT) {
              this.tiles[this.idx(x, y)] = spec.type;
            }
          }
          x += Math.floor(rng() * 3) - 1;
          y += Math.floor(rng() * 3) - 1;
        }
      }
    }
  }

  // Remove a block; returns mineral key or null. Recomputes lighting.
  mine(x, y) {
    if (!this.mineable(x, y)) return null;
    const def = TILE_DEFS[this.tile(x, y)];
    this.tiles[this.idx(x, y)] = T_AIR;
    this.plan[this.idx(x, y)] = 0;
    this.computeLight();
    return def.mineral || null;
  }

  depthOf(x, y) { return Math.max(0, y - this.heightMap[clamp(x, 0, this.w - 1)]); }

  // Light: 0..1 per tile. Sources: open sky columns, lamps. BFS flood with
  // attenuation per tile (heavy through solid rock, light through air).
  computeLight() {
    const { w, h, tiles, light } = this;
    light.fill(0);
    // Bucket queue by light level (quantized) for a cheap priority flood
    const LEVELS = 64;
    const buckets = [];
    for (let i = 0; i < LEVELS; i++) buckets.push([]);
    const push = (idx, val) => {
      if (val <= light[idx]) return;
      light[idx] = val;
      buckets[Math.min(LEVELS - 1, Math.floor(val * (LEVELS - 1)))].push(idx);
    };
    // Sky light: everything above first solid tile in a column
    for (let x = 0; x < w; x++) {
      for (let y = 0; y < h; y++) {
        if (tiles[y * w + x] !== T_AIR) { push(y * w + x, 0.9); break; }
        push(y * w + x, 1.0);
      }
    }
    // Lamps
    for (let i = 0; i < this.lamp.length; i++) {
      if (this.lamp[i]) push(i, 1.0);
    }
    // Flood, highest levels first
    for (let b = LEVELS - 1; b >= 0; b--) {
      const bucket = buckets[b];
      for (let qi = 0; qi < bucket.length; qi++) {
        const idx = bucket[qi];
        const val = light[idx];
        if (Math.floor(val * (LEVELS - 1)) > b) continue; // stale entry
        if (val < 0.03) continue;
        const x = idx % w, y = (idx / w) | 0;
        const nbrs = [idx - 1, idx + 1, idx - w, idx + w];
        const ok = [x > 0, x < w - 1, y > 0, y < h - 1];
        for (let n = 0; n < 4; n++) {
          if (!ok[n]) continue;
          const ni = nbrs[n];
          const atten = tiles[ni] === T_AIR ? 0.09 : 0.28;
          push(ni, val - atten);
        }
      }
    }
  }

  lightAt(x, y) { return this.inBounds(x, y) ? this.light[this.idx(x, y)] : 0; }

  canPlaceLadder(x, y) {
    return this.inBounds(x, y) && !this.solid(x, y) && !this.ladder[this.idx(x, y)];
  }
  canPlaceLamp(x, y) {
    if (!this.inBounds(x, y) || this.solid(x, y) || this.lamp[this.idx(x, y)]) return false;
    return this.solid(x - 1, y) || this.solid(x + 1, y) || this.solid(x, y - 1) || this.solid(x, y + 1);
  }
}

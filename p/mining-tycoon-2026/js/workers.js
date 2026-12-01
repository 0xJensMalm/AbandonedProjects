// --- Miners: locomotion (walk / step-up / fall / ladders), BFS pathfinding,
// --- autonomous mining behavior --------------------------------------------

// A miner "stands" at a feet tile: feet+head must be air, supported by ground
// below or a ladder in the feet/head tile.
function canStand(world, x, y) {
  if (!world.inBounds(x, y) || !world.inBounds(x, y - 1)) return false;
  if (world.solid(x, y) || world.solid(x, y - 1)) return false;
  if (world.solid(x, y + 1)) return true;
  const i = world.idx(x, y);
  return !!(world.ladder[i] || world.ladder[world.idx(x, y - 1)]);
}

const MAX_FALL = 24;

// Enumerate movement edges from a feet position. cb(nx, ny, kind)
function forEachMove(world, x, y, cb) {
  const onLadder = world.ladder[world.idx(x, y)] || (world.inBounds(x, y - 1) && world.ladder[world.idx(x, y - 1)]);
  // Horizontal / step-up / fall
  for (const dx of [-1, 1]) {
    const nx = x + dx;
    if (!world.inBounds(nx, y)) continue;
    if (canStand(world, nx, y)) { cb(nx, y, 'walk'); continue; }
    // Step up one tile (needs headroom above current head)
    if (canStand(world, nx, y - 1) && !world.solid(x, y - 2)) { cb(nx, y - 1, 'walk'); continue; }
    // Scramble up two tiles (slow hoist; vertical shafts still need ladders)
    if (canStand(world, nx, y - 2) && !world.solid(x, y - 2) && !world.solid(x, y - 3) &&
        !world.solid(nx, y - 1)) { cb(nx, y - 2, 'climb'); continue; }
    // Walk off the edge and fall
    if (!world.solid(nx, y) && !world.solid(nx, y - 1)) {
      let ly = y;
      while (ly - y < MAX_FALL && world.inBounds(nx, ly + 1) && !canStand(world, nx, ly)) ly++;
      if (canStand(world, nx, ly)) cb(nx, ly, 'fall');
    }
  }
  // Ladder up
  if (onLadder && canStand(world, x, y - 1)) cb(x, y - 1, 'climb');
  // Ladder / drop down
  if (!world.solid(x, y + 1)) {
    if (world.ladder[world.idx(x, y + 1)] && canStand(world, x, y + 1)) cb(x, y + 1, 'climb');
    else {
      let ly = y + 1;
      while (ly - y < MAX_FALL && world.inBounds(x, ly + 1) && !canStand(world, x, ly)) ly++;
      if (canStand(world, x, ly)) cb(x, ly, 'fall');
    }
  }
}

// BFS from (sx,sy) over standing positions until goalTest(x,y) returns truthy.
// Returns { path: [{x,y}], goal: <goalTest result> } or null.
function findPath(world, sx, sy, goalTest) {
  const w = world.w, h = world.h;
  const prev = new Int32Array(w * h).fill(-1);
  const start = sy * w + sx;
  prev[start] = start;
  const queue = [start];
  let qi = 0;
  while (qi < queue.length) {
    const idx = queue[qi++];
    const x = idx % w, y = (idx / w) | 0;
    const goal = goalTest(x, y);
    if (goal) {
      const path = [];
      let cur = idx;
      while (cur !== start) { path.push({ x: cur % w, y: (cur / w) | 0 }); cur = prev[cur]; }
      path.reverse();
      return { path, goal };
    }
    forEachMove(world, x, y, (nx, ny) => {
      const ni = ny * w + nx;
      if (prev[ni] === -1) { prev[ni] = idx; queue.push(ni); }
    });
  }
  return null;
}

// Blocks a miner standing at feet (x,y) can reach with a pickaxe
function blocksInReach(x, y) {
  const out = [];
  for (let bx = x - 1; bx <= x + 1; bx++) {
    for (let by = y - 2; by <= y + 1; by++) {
      if (bx === x && (by === y || by === y - 1)) continue; // own body
      out.push([bx, by]);
    }
  }
  return out;
}

const MinerState = {
  ARRIVING: 'arriving', SEEKING: 'seeking', WALKING: 'walking', MINING: 'mining',
  IDLE: 'idle', RETURNING: 'returning', INJURED: 'injured', STUCK: 'stuck', GONE: 'gone',
};

class Miner {
  constructor(person, spawnX, spawnY, id) {
    this.person = person;         // roster entry (persistent stats)
    this.id = id;
    this.tx = spawnX; this.ty = spawnY;   // current feet tile
    this.px = spawnX * TILE + TILE / 2;   // pixel position (feet center)
    this.py = (spawnY + 1) * TILE;
    this.state = MinerState.ARRIVING;
    this.path = [];
    this.target = null;           // {x, y} block being mined
    this.mineProgress = 0;
    this.mineNeeded = 1;
    this.facing = 1;
    this.animT = Math.random() * 10;
    this.idleT = 0;
    this.stuckT = 0;
    this.arriveDelay = 0;
    // Shift stats
    this.blocksMined = 0;
    this.minerals = {};
    this.accident = null;
  }

  efficiency() {
    const p = this.person;
    return p.skill * (0.75 + p.morale / 250) * (0.8 + p.health / 500);
  }

  // Find nearest unclaimed planned block reachable from here; claim it.
  seekWork(game) {
    const world = game.world;
    const res = findPath(world, this.tx, this.ty, (x, y) => {
      for (const [bx, by] of blocksInReach(x, y)) {
        if (!world.inBounds(bx, by)) continue;
        const bi = world.idx(bx, by);
        if (world.plan[bi] && world.mineable(bx, by) && !game.claims.has(bi)) {
          return { bx, by };
        }
      }
      return null;
    });
    if (res) {
      const bi = world.idx(res.goal.bx, res.goal.by);
      game.claims.set(bi, this.id);
      this.target = { x: res.goal.bx, y: res.goal.by };
      this.path = res.path;
      this.state = MinerState.WALKING;
      return true;
    }
    this.state = MinerState.IDLE;
    this.idleT = 1.5 + Math.random();
    return false;
  }

  startMining(game) {
    const world = game.world;
    const t = world.tile(this.target.x, this.target.y);
    if (!world.plan[world.idx(this.target.x, this.target.y)] || !world.mineable(this.target.x, this.target.y)) {
      this.dropClaim(game);
      this.state = MinerState.SEEKING;
      return;
    }
    this.mineProgress = 0;
    this.mineNeeded = TILE_DEFS[t].hardness;
    this.state = MinerState.MINING;
    this.facing = Math.sign(this.target.x - this.tx) || this.facing;
  }

  dropClaim(game) {
    if (this.target) {
      const bi = game.world.idx(this.target.x, this.target.y);
      if (game.claims.get(bi) === this.id) game.claims.delete(bi);
      this.target = null;
    }
  }

  goHome(game) {
    this.dropClaim(game);
    if (this.state === MinerState.INJURED || this.state === MinerState.GONE) return;
    const home = game.busStopTile;
    const res = findPath(game.world, this.tx, this.ty, (x, y) =>
      Math.abs(x - home.x) <= 1 && y === home.y ? true : null);
    if (res) {
      this.path = res.path;
      this.state = MinerState.RETURNING;
    } else {
      this.state = MinerState.STUCK;
      this.stuckT = 4;
    }
  }

  update(game, dt) {
    this.animT += dt;
    const world = game.world;
    switch (this.state) {
      case MinerState.ARRIVING:
        this.arriveDelay -= dt;
        if (this.arriveDelay <= 0) this.state = MinerState.SEEKING;
        break;

      case MinerState.SEEKING:
        this.seekWork(game);
        break;

      case MinerState.IDLE:
        this.idleT -= dt;
        if (this.idleT <= 0 && game.plansDirty !== this.lastPlanStamp) {
          this.lastPlanStamp = game.plansDirty;
          this.state = MinerState.SEEKING;
        } else if (this.idleT <= 0) {
          this.idleT = 1.2;
          this.state = MinerState.SEEKING; // periodic re-check
        }
        break;

      case MinerState.WALKING:
      case MinerState.RETURNING: {
        const arrived = this.followPath(world, dt);
        if (arrived === 'blocked') {
          if (this.state === MinerState.RETURNING) this.goHome(game);
          else { this.dropClaim(game); this.state = MinerState.SEEKING; }
        } else if (arrived) {
          if (this.state === MinerState.RETURNING) this.state = MinerState.GONE;
          else this.startMining(game);
        }
        break;
      }

      case MinerState.MINING: {
        const { x, y } = this.target;
        if (!world.plan[world.idx(x, y)] || !world.mineable(x, y)) {
          this.dropClaim(game); this.state = MinerState.SEEKING; break;
        }
        const light = clamp(world.lightAt(x, y) + game.headlampBonus(), 0, 1);
        const lightFactor = 0.35 + 0.65 * light;
        const eventMul = (game.todayEvent && game.todayEvent.effMul) || 1;
        this.mineProgress += this.efficiency() * lightFactor * eventMul * dt;
        if (this.mineProgress >= this.mineNeeded) {
          game.blockMined(this, x, y);
          this.dropClaim(game);
          if (this.state !== MinerState.INJURED) {
            // Ground may have vanished under our feet -> settle/fall
            this.settle(world);
            this.state = MinerState.SEEKING;
          }
        }
        break;
      }

      case MinerState.STUCK:
        this.stuckT -= dt;
        if (this.stuckT <= 0) { this.state = MinerState.GONE; this.wasStuck = true; }
        break;
    }
    // Gravity outside path-following states
    if (this.state === MinerState.SEEKING || this.state === MinerState.IDLE ||
        this.state === MinerState.INJURED || this.state === MinerState.MINING) {
      this.settle(world);
    }
  }

  settle(world) {
    let fell = 0;
    while (!canStand(world, this.tx, this.ty) && this.ty < world.h - 3 && fell < MAX_FALL) {
      this.ty++; fell++;
    }
    if (fell > 0) { this.px = this.tx * TILE + TILE / 2; this.py = (this.ty + 1) * TILE; }
  }

  // Move along this.path; returns true when done, 'blocked' if invalid
  followPath(world, dt) {
    if (this.path.length === 0) return true;
    const node = this.path[0];
    const gx = node.x * TILE + TILE / 2;
    const gy = (node.y + 1) * TILE;
    const falling = gy > this.py + TILE * 0.5 && !world.ladder[world.idx(node.x, node.y)];
    const climbing = Math.abs(gx - this.px) < 1 && !falling;
    const speed = falling ? 90 : climbing ? 20 : 30; // px/s
    const dx = gx - this.px, dy = gy - this.py;
    const dist = Math.hypot(dx, dy);
    if (dx !== 0) this.facing = Math.sign(dx);
    const step = speed * dt;
    if (dist <= step) {
      this.px = gx; this.py = gy;
      this.tx = node.x; this.ty = node.y;
      this.path.shift();
      if (this.path.length === 0) return true;
      // Validate next node is still traversable
      const nxt = this.path[0];
      if (world.solid(nxt.x, nxt.y) || world.solid(nxt.x, nxt.y - 1)) return 'blocked';
    } else {
      this.px += (dx / dist) * step;
      this.py += (dy / dist) * step;
    }
    return false;
  }
}

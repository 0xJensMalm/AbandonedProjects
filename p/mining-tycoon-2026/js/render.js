// --- Renderer: camera, procedural pixel-art tiles, buildings, miners,
// --- soft lighting overlay ---------------------------------------------------

const TILE_COLORS = {
  [T_GRASS]: ['#4f8f3a', '#468234', '#57a041'],
  [T_DIRT]:  ['#7a5a3a', '#6f5134', '#846242'],
  [T_STONE]: ['#6f7076', '#65666c', '#7a7b82'],
  [T_DEEP]:  ['#4c4d55', '#44454c', '#54555e'],
  [T_BEDROCK]: ['#26262c', '#222228', '#2a2a30'],
};
const MINERAL_HOST = { // base rock color behind mineral specks
  [T_COAL]: TILE_COLORS[T_STONE], [T_COPPER]: TILE_COLORS[T_STONE],
  [T_IRON]: TILE_COLORS[T_STONE], [T_SILVER]: TILE_COLORS[T_DEEP],
  [T_GOLD]: TILE_COLORS[T_DEEP], [T_DIAMOND]: TILE_COLORS[T_DEEP],
};
const MINERAL_SPECK = {
  [T_COAL]: '#26262a', [T_COPPER]: '#d08040', [T_IRON]: '#d8c4b4',
  [T_SILVER]: '#e8f0fa', [T_GOLD]: '#ffd84a', [T_DIAMOND]: '#8ef4ff',
};

class Renderer {
  constructor(canvas, game) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.game = game;
    this.zoom = 2.2;
    const bx = game.world.adminX * TILE;
    this.camX = bx - 300;
    this.camY = (game.world.surfaceFlatY - 22) * TILE;
    this.darkCanvas = document.createElement('canvas');
    this.darkCtx = this.darkCanvas.getContext('2d');
    this.hoverTile = null;
    this.time = 0;
  }

  resize() {
    const wrap = this.canvas.parentElement;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.canvas.width = wrap.clientWidth * dpr;
    this.canvas.height = wrap.clientHeight * dpr;
    this.dpr = dpr;
  }

  screenToWorld(sx, sy) {
    return {
      x: sx / this.zoom + this.camX,
      y: sy / this.zoom + this.camY,
    };
  }
  screenToTile(sx, sy) {
    const w = this.screenToWorld(sx, sy);
    return { x: Math.floor(w.x / TILE), y: Math.floor(w.y / TILE) };
  }

  clampCamera() {
    const vw = this.canvas.width / this.dpr / this.zoom;
    const vh = this.canvas.height / this.dpr / this.zoom;
    this.camX = clamp(this.camX, -TILE * 10, WORLD_W * TILE - vw + TILE * 10);
    this.camY = clamp(this.camY, -TILE * 30, WORLD_H * TILE - vh + TILE * 4);
  }

  draw(dt) {
    this.time += dt;
    const { ctx, game } = this;
    const world = game.world;
    const cw = this.canvas.width / this.dpr, ch = this.canvas.height / this.dpr;
    this.clampCamera();

    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.imageSmoothingEnabled = false;

    // Sky
    const grad = ctx.createLinearGradient(0, 0, 0, ch);
    grad.addColorStop(0, '#7ec4ea');
    grad.addColorStop(0.7, '#b8dcf0');
    grad.addColorStop(1, '#d8ecf8');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, cw, ch);

    // World transform
    ctx.setTransform(this.dpr * this.zoom, 0, 0, this.dpr * this.zoom, -this.camX * this.dpr * this.zoom, -this.camY * this.dpr * this.zoom);

    this.drawBackdrop(ctx, world);

    // Visible tile range
    const x0 = clamp(Math.floor(this.camX / TILE) - 1, 0, world.w - 1);
    const y0 = clamp(Math.floor(this.camY / TILE) - 1, 0, world.h - 1);
    const x1 = clamp(Math.ceil((this.camX + cw / this.zoom) / TILE) + 1, 0, world.w - 1);
    const y1 = clamp(Math.ceil((this.camY + ch / this.zoom) / TILE) + 1, 0, world.h - 1);

    this.drawTiles(ctx, world, x0, y0, x1, y1);
    this.drawBuildings(ctx, world);
    this.drawBus(ctx, game, world);
    for (const m of game.miners) this.drawMiner(ctx, m, world);
    this.drawDarkness(ctx, game, world, x0, y0, x1, y1);
    this.drawOverlays(ctx, game, world, x0, y0, x1, y1);
    this.drawHover(ctx, game);

    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
  }

  drawBackdrop(ctx, world) {
    // Distant hills behind the terrain
    const surfPx = world.surfaceFlatY * TILE;
    ctx.fillStyle = '#9fc4d8';
    ctx.beginPath();
    ctx.moveTo(-200, surfPx);
    for (let x = -200; x < world.w * TILE + 200; x += 90) {
      ctx.lineTo(x + 45, surfPx - 60 - hash2(x, 7) * 80);
      ctx.lineTo(x + 90, surfPx);
    }
    ctx.lineTo(world.w * TILE + 200, surfPx + 40);
    ctx.lineTo(-200, surfPx + 40);
    ctx.fill();
    // Sun
    ctx.fillStyle = '#fff3c0';
    ctx.beginPath();
    ctx.arc(world.w * TILE * 0.75, surfPx - 180, 22, 0, Math.PI * 2);
    ctx.fill();
    // Clouds
    ctx.fillStyle = 'rgba(255,255,255,0.8)';
    for (let i = 0; i < 5; i++) {
      const cx = ((i * 271 + this.time * 4) % (world.w * TILE + 300)) - 150;
      const cy = surfPx - 150 - (i % 3) * 40;
      ctx.fillRect(cx, cy, 60 + (i % 3) * 20, 10);
      ctx.fillRect(cx + 12, cy - 7, 36 + (i % 2) * 16, 8);
    }
  }

  drawTiles(ctx, world, x0, y0, x1, y1) {
    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        const t = world.tiles[world.idx(x, y)];
        if (t === T_AIR) {
          // Cave background behind open underground air
          if (y > world.heightMap[x]) {
            ctx.fillStyle = '#2e2622';
            ctx.fillRect(x * TILE, y * TILE, TILE, TILE);
          }
          continue;
        }
        const px = x * TILE, py = y * TILE;
        const shades = TILE_COLORS[t] || MINERAL_HOST[t];
        ctx.fillStyle = shades[Math.floor(hash2(x, y) * shades.length)];
        ctx.fillRect(px, py, TILE, TILE);
        // Pixel noise: 2 darker sub-pixels per tile
        ctx.fillStyle = 'rgba(0,0,0,0.13)';
        const n1 = hash2(x * 3 + 1, y), n2 = hash2(x, y * 5 + 2);
        ctx.fillRect(px + Math.floor(n1 * 4) * 2, py + Math.floor(n2 * 4) * 2, 2, 2);
        ctx.fillRect(px + Math.floor(n2 * 4) * 2, py + Math.floor(n1 * 4) * 2, 1, 1);
        // Grass top blades
        if (t === T_GRASS) {
          ctx.fillStyle = '#66b84c';
          ctx.fillRect(px, py, TILE, 3);
          ctx.fillRect(px + Math.floor(hash2(x, 3) * 6), py - 2, 2, 2);
        }
        // Mineral specks
        const speck = MINERAL_SPECK[t];
        if (speck) {
          ctx.fillStyle = speck;
          for (let s = 0; s < 4; s++) {
            const sx = Math.floor(hash2(x * 7 + s, y * 11) * (TILE - 2));
            const sy = Math.floor(hash2(x * 13, y * 5 + s) * (TILE - 2));
            ctx.fillRect(px + sx, py + sy, 2, 2);
          }
        }
      }
    }
  }

  drawOverlays(ctx, game, world, x0, y0, x1, y1) {
    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        const i = world.idx(x, y);
        const px = x * TILE, py = y * TILE;
        if (world.plan[i]) {
          ctx.fillStyle = 'rgba(242,180,55,0.28)';
          ctx.fillRect(px, py, TILE, TILE);
          ctx.strokeStyle = 'rgba(242,180,55,0.85)';
          ctx.lineWidth = 0.5;
          ctx.strokeRect(px + 0.5, py + 0.5, TILE - 1, TILE - 1);
        }
        if (world.ladder[i]) {
          ctx.fillStyle = '#a87c48';
          ctx.fillRect(px + 1, py, 1.5, TILE);
          ctx.fillRect(px + TILE - 2.5, py, 1.5, TILE);
          ctx.fillRect(px + 1, py + 1.5, TILE - 2, 1.2);
          ctx.fillRect(px + 1, py + 5, TILE - 2, 1.2);
        }
        if (world.lamp[i]) {
          const flick = 0.9 + 0.1 * Math.sin(this.time * 7 + x * 3);
          ctx.fillStyle = '#54513e';
          ctx.fillRect(px + 2.5, py + 1, 3, 2);
          ctx.fillStyle = `rgba(255,225,120,${flick})`;
          ctx.fillRect(px + 2, py + 3, 4, 4);
        }
      }
    }
    // Mining cracks + progress on active targets
    for (const m of game.miners) {
      if (m.state === MinerState.MINING && m.target) {
        const frac = clamp(m.mineProgress / m.mineNeeded, 0, 1);
        const px = m.target.x * TILE, py = m.target.y * TILE;
        ctx.strokeStyle = `rgba(10,10,10,${0.3 + frac * 0.5})`;
        ctx.lineWidth = 0.6;
        ctx.beginPath();
        const cx = px + TILE / 2, cy = py + TILE / 2;
        const cracks = 1 + Math.floor(frac * 3);
        for (let c = 0; c < cracks; c++) {
          const a = hash2(m.target.x + c, m.target.y) * Math.PI * 2;
          ctx.moveTo(cx, cy);
          ctx.lineTo(cx + Math.cos(a) * TILE * 0.5 * frac * 1.2, cy + Math.sin(a) * TILE * 0.5 * frac * 1.2);
        }
        ctx.stroke();
      }
    }
  }

  drawBuildings(ctx, world) {
    const gy = (world.surfaceFlatY) * TILE; // ground top (grass tile top)
    // Bus stop: pole + sign + shelter
    const bx = world.busX * TILE;
    ctx.fillStyle = '#888c94';
    ctx.fillRect(bx + 2, gy - 22, 2, 22);
    ctx.fillStyle = '#3a70c0';
    ctx.fillRect(bx - 3, gy - 28, 12, 7);
    ctx.fillStyle = '#fff';
    ctx.fillRect(bx - 1, gy - 26, 8, 1.5);
    ctx.fillRect(bx - 1, gy - 23.5, 6, 1.5);
    // bench
    ctx.fillStyle = '#8a6238';
    ctx.fillRect(bx + 8, gy - 5, 14, 2);
    ctx.fillRect(bx + 9, gy - 3, 2, 3);
    ctx.fillRect(bx + 19, gy - 3, 2, 3);

    this.drawShed(ctx, world.adminX * TILE, gy, 34, 24, '#7a5a34', '#5a4226', 'HQ');
    this.drawShed(ctx, world.storeX * TILE, gy, 44, 20, '#6a6e78', '#4c5058', 'STORE');
    // Crates by the storage shed
    ctx.fillStyle = '#9a7444';
    ctx.fillRect(world.storeX * TILE + 48, gy - 7, 7, 7);
    ctx.fillRect(world.storeX * TILE + 56, gy - 6, 6, 6);
    ctx.fillStyle = 'rgba(0,0,0,0.25)';
    ctx.fillRect(world.storeX * TILE + 48, gy - 4, 7, 1);
  }

  drawShed(ctx, x, groundY, w, h, wall, roof, label) {
    const y = groundY - h;
    ctx.fillStyle = wall;
    ctx.fillRect(x, y, w, h);
    // plank lines
    ctx.fillStyle = 'rgba(0,0,0,0.18)';
    for (let i = 1; i < h / 5; i++) ctx.fillRect(x, y + i * 5, w, 1);
    // roof
    ctx.fillStyle = roof;
    ctx.beginPath();
    ctx.moveTo(x - 3, y);
    ctx.lineTo(x + w / 2, y - 9);
    ctx.lineTo(x + w + 3, y);
    ctx.closePath();
    ctx.fill();
    // door
    ctx.fillStyle = '#3a2c1c';
    ctx.fillRect(x + 4, groundY - 12, 8, 12);
    ctx.fillStyle = '#c8a03a';
    ctx.fillRect(x + 10, groundY - 7, 1.5, 1.5);
    // window
    ctx.fillStyle = '#bcd8e8';
    ctx.fillRect(x + w - 12, y + 6, 7, 6);
    ctx.strokeStyle = 'rgba(0,0,0,0.3)';
    ctx.lineWidth = 0.8;
    ctx.strokeRect(x + w - 12, y + 6, 7, 6);
    // sign
    ctx.fillStyle = '#2a2c34';
    ctx.font = 'bold 5px monospace';
    ctx.fillStyle = '#f2e0b0';
    ctx.fillRect(x + w / 2 - label.length * 1.8 - 2, y + 3, label.length * 3.6 + 4, 8);
    ctx.fillStyle = '#4a3820';
    ctx.textAlign = 'center';
    ctx.fillText(label, x + w / 2, y + 9);
    ctx.textAlign = 'left';
  }

  drawBus(ctx, game, world) {
    if (!game.busAnim) return;
    const t = Math.min(game.busAnim.t / 2, 1);
    const ease = 1 - (1 - t) * (1 - t);
    const gy = world.surfaceFlatY * TILE;
    const targetX = world.busX * TILE - 40;
    const x = lerp(-80, targetX, ease);
    // Leave after unloading
    let bx = x;
    if (game.busAnim.t > 4) {
      const t2 = Math.min((game.busAnim.t - 4) / 2, 1);
      bx = lerp(targetX, world.w * TILE + 100, t2 * t2);
      if (t2 >= 1) return;
    }
    ctx.fillStyle = '#d8a020';
    ctx.fillRect(bx, gy - 14, 36, 11);
    ctx.fillStyle = '#f0e8d0';
    for (let i = 0; i < 4; i++) ctx.fillRect(bx + 3 + i * 8, gy - 12, 5, 4);
    ctx.fillStyle = '#222';
    ctx.beginPath();
    ctx.arc(bx + 7, gy - 2, 2.5, 0, Math.PI * 2);
    ctx.arc(bx + 29, gy - 2, 2.5, 0, Math.PI * 2);
    ctx.fill();
  }

  drawMiner(ctx, m, world) {
    if (m.state === MinerState.GONE) return;
    if (m.state === MinerState.ARRIVING && m.arriveDelay > 0.3) return; // still on the bus
    const x = m.px, y = m.py; // feet center bottom
    const w = 5, h = 13;
    const walking = (m.state === MinerState.WALKING || m.state === MinerState.RETURNING);
    const swing = m.state === MinerState.MINING ? Math.sin(m.animT * 9) : 0;
    const bob = walking ? Math.abs(Math.sin(m.animT * 8)) * 1 : 0;
    const p = m.person;

    ctx.save();
    ctx.translate(x, y - bob);
    if (m.facing < 0) ctx.scale(-1, 1);

    if (m.state === MinerState.INJURED) {
      // Sitting down, holding arm
      ctx.fillStyle = `hsl(${p.hue},40%,45%)`;
      ctx.fillRect(-3, -6, 6, 6);
      ctx.fillStyle = '#e8b890';
      ctx.fillRect(-2, -10, 4, 4);
      ctx.fillStyle = '#f2b437';
      ctx.fillRect(-2.5, -11, 5, 2);
      ctx.fillStyle = '#e04040';
      ctx.font = 'bold 6px monospace';
      ctx.fillText('!', 4, -10);
      ctx.restore();
      return;
    }

    // Legs (walk cycle)
    ctx.fillStyle = '#3a3e50';
    const legSwing = walking ? Math.sin(m.animT * 8) * 2 : 0;
    ctx.fillRect(-2.5 + legSwing * 0.5, -4, 2, 4);
    ctx.fillRect(0.5 - legSwing * 0.5, -4, 2, 4);
    // Body
    ctx.fillStyle = `hsl(${p.hue},45%,42%)`;
    ctx.fillRect(-2.5, -9, 5, 5.5);
    // Hi-vis stripe
    ctx.fillStyle = '#e8e050';
    ctx.fillRect(-2.5, -7.5, 5, 1);
    // Arm + pickaxe
    if (m.state === MinerState.MINING) {
      ctx.save();
      ctx.translate(1.5, -8);
      ctx.rotate(-0.9 + swing * 0.9);
      ctx.fillStyle = '#e8b890';
      ctx.fillRect(0, -0.8, 4, 1.6);       // arm
      ctx.fillStyle = '#8a6238';
      ctx.fillRect(3.5, -3.5, 1.2, 6);     // handle
      ctx.fillStyle = '#9aa0aa';
      ctx.fillRect(2.2, -4.5, 4, 1.6);     // head
      ctx.restore();
    } else {
      ctx.fillStyle = '#e8b890';
      ctx.fillRect(1.5, -8.5, 1.6, 4);
    }
    // Head
    ctx.fillStyle = '#e8b890';
    ctx.fillRect(-2, -12.5, 4, 4);
    // Helmet + headlamp
    ctx.fillStyle = '#f2b437';
    ctx.fillRect(-2.5, -13.8, 5, 2.2);
    ctx.fillStyle = '#fffbe0';
    ctx.fillRect(1.8, -13.4, 1.4, 1.4);
    ctx.restore();

    // Name tag (small, above head)
    ctx.fillStyle = 'rgba(255,255,255,0.75)';
    ctx.font = '4px monospace';
    ctx.textAlign = 'center';
    ctx.fillText(p.name, x, y - 16 - bob);
    ctx.textAlign = 'left';
  }

  drawDarkness(ctx, game, world, x0, y0, x1, y1) {
    const RES = 2; // dark-canvas pixels per tile
    const dw = (x1 - x0 + 1) * RES, dh = (y1 - y0 + 1) * RES;
    if (this.darkCanvas.width !== dw || this.darkCanvas.height !== dh) {
      this.darkCanvas.width = dw;
      this.darkCanvas.height = dh;
    }
    const dctx = this.darkCtx;
    dctx.globalCompositeOperation = 'source-over';
    dctx.clearRect(0, 0, dw, dh);
    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        const l = world.light[world.idx(x, y)];
        const dark = (1 - l) * 0.94;
        if (dark <= 0.02) continue;
        dctx.fillStyle = `rgba(4,4,10,${dark})`;
        dctx.fillRect((x - x0) * RES, (y - y0) * RES, RES, RES);
      }
    }
    // Worker headlamps punch soft holes in the darkness
    dctx.globalCompositeOperation = 'destination-out';
    for (const m of game.miners) {
      if (m.state === MinerState.GONE) continue;
      const mx = (m.px / TILE - x0) * RES;
      const my = ((m.py - TILE) / TILE - y0) * RES;
      const r = 4.5 * RES;
      const g = dctx.createRadialGradient(mx, my, 0, mx, my, r);
      g.addColorStop(0, 'rgba(0,0,0,0.85)');
      g.addColorStop(1, 'rgba(0,0,0,0)');
      dctx.fillStyle = g;
      dctx.fillRect(mx - r, my - r, r * 2, r * 2);
    }
    // Lamp glow (soft halo beyond the flood-fill light)
    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        if (!world.lamp[world.idx(x, y)]) continue;
        const mx = (x - x0 + 0.5) * RES, my = (y - y0 + 0.5) * RES;
        const r = 6 * RES;
        const g = dctx.createRadialGradient(mx, my, 0, mx, my, r);
        g.addColorStop(0, 'rgba(0,0,0,0.9)');
        g.addColorStop(1, 'rgba(0,0,0,0)');
        dctx.fillStyle = g;
        dctx.fillRect(mx - r, my - r, r * 2, r * 2);
      }
    }
    dctx.globalCompositeOperation = 'source-over';

    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(this.darkCanvas, x0 * TILE, y0 * TILE, (x1 - x0 + 1) * TILE, (y1 - y0 + 1) * TILE);
    ctx.imageSmoothingEnabled = false;

    // Warm tint over lamp areas
    ctx.globalCompositeOperation = 'overlay';
    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        if (!world.lamp[world.idx(x, y)]) continue;
        const g = ctx.createRadialGradient(
          (x + 0.5) * TILE, (y + 0.5) * TILE, 0,
          (x + 0.5) * TILE, (y + 0.5) * TILE, 5 * TILE);
        g.addColorStop(0, 'rgba(255,190,90,0.45)');
        g.addColorStop(1, 'rgba(255,190,90,0)');
        ctx.fillStyle = g;
        ctx.fillRect((x - 5) * TILE, (y - 5) * TILE, 10 * TILE, 10 * TILE);
      }
    }
    ctx.globalCompositeOperation = 'source-over';
  }

  drawHover(ctx, game) {
    if (!this.hoverTile || game.activeTool === 'pan') return;
    const { x, y } = this.hoverTile;
    if (!game.world.inBounds(x, y)) return;
    ctx.strokeStyle = 'rgba(255,255,255,0.8)';
    ctx.lineWidth = 0.8;
    ctx.strokeRect(x * TILE + 0.4, y * TILE + 0.4, TILE - 0.8, TILE - 0.8);
  }
}

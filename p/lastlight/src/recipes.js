// Top-down drawings for the few things that still lie flat on the ground and have no 3D model
// (everything that stands up is a model in models.js, drawn by stand.js). Recipes draw centred on
// (0,0) in world px; render.js caches them as sprites.
import { shape } from './ink.js';
import { K, cs, disc } from './craft.js';

// a loose pile: a sack-cloth heap with a couple of things showing
function pile(ctx, w, h, r) {
  const pts = [];
  for (let k = 0; k < 9; k++) {
    const a = (k / 9) * Math.PI * 2;
    pts.push({ x: Math.cos(a) * 7.5 * (0.9 + r() * 0.2) - 1.5, y: Math.sin(a) * 6.5 * (0.9 + r() * 0.2) });
  }
  shape(ctx, pts, cs({ fill: K.burlap, lw: 1.3, smoothed: true }), r);
  disc(ctx, 5, -3, 3, 'rgba(176,128,52,0.85)', r, 1, 10);
  disc(ctx, 4, 5, 2.4, '#8a8982', r, 1, 8);
}

// ---------- registry: drawing only (data lives in types.js) ----------
export const ART = {
  pile: { draw: pile, pad: 3 },
  wheel: { dynamic: true },
  pawn: { dynamic: true },
  stranger: { dynamic: true },
  tracks: { dynamic: true },
};

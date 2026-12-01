// What the ground is like, tile by tile (DAYTIME.md A2): fertility and wetness, read from the land itself.
//   riverbank   the strip along the stream: rich and wet, far from the cabin and seen from the path
//   bog         the soft hollow south-west, by the stream: waterlogged, only wet crops thrive
//   meadow      the old clearing: middling
//   stony       under and near the trees: poor and dry
// Deterministic from coordinates, never saved. What a crop has taken out lives on the plot (food.js).
import { TILE, nearestByY, forestDensity, smoothstep } from './terrain.js';
import { fbm } from './noise.js';

export const BOG = { x: 1270, y: 1345, rx: 130, ry: 80 };
const clamp = (v) => Math.max(0, Math.min(1, v));

export function soilAt(tx, ty) {
  const x = tx * TILE + TILE / 2, y = ty * TILE + TILE / 2;
  const s = nearestByY(y), bank = Math.abs(x - s.x) - s.hw; // px from the water's edge
  const river = 1 - smoothstep(16, 90, bank);
  const bog = 1 - smoothstep(0.7, 1.05, Math.hypot((x - BOG.x) / BOG.rx, (y - BOG.y) / BOG.ry));
  const woods = forestDensity(x, y);
  const n = fbm(x / 240, y / 240, 31, 3) - 0.5;
  const fert = clamp(0.56 + n * 0.4 + river * 0.34 - woods * 0.5 - bog * 0.05);
  const wet = clamp(0.42 + n * 0.15 + river * 0.36 + bog * 0.7 - woods * 0.12);
  const kind = bog > 0.5 ? 'bog' : river > 0.5 ? 'riverbank' : woods > 0.25 || fert < 0.38 ? 'stony' : 'meadow';
  return { fert, wet, kind };
}

// the wetter the ground, the damper it stays: a bucket can't dry a bog, and the bank never quite dries out
export const dampFloor = (wet) => clamp((wet - 0.5) / 0.4);

export const SOIL_WORDS = { riverbank: 'Riverbank: rich and wet', bog: 'Bog: waterlogged', meadow: 'Meadow: middling', stony: 'Stony: poor and dry' };
export const fertWord = (f) => (f >= 0.75 ? 'rich' : f >= 0.5 ? 'good' : f >= 0.3 ? 'thin' : 'worn out');

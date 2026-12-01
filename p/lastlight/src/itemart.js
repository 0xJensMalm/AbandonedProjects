// Item icons for inventory grids, drawn in the same craft style as the furniture. Cached per item.
import { ITEMS } from './items.js';
import { rng } from './rng.js';
import { K, OUT, planks, nail, speckle, tint, ring, disc } from './craft.js';

export const CELL = 30; // px per grid cell in the UI
const cache = new Map();

const ICONS = {
  wire(ctx, w, h) {
    ctx.lineCap = 'round';
    for (let i = 0; i < 4; i++) {
      ctx.beginPath();
      ctx.ellipse(w / 2, h / 2 - 3 + i * 2, w * .32, h * .2, -.2, 0, Math.PI * 2);
      ctx.strokeStyle = OUT; ctx.lineWidth = 2.6; ctx.stroke();
      ctx.strokeStyle = K.copper; ctx.lineWidth = 1.4; ctx.stroke();
    }
    ctx.beginPath(); ctx.moveTo(w * .8, h * .55); ctx.quadraticCurveTo(w * .9, h * .85, w * .6, h * .85);
    ctx.stroke();
  },
  wood(ctx, w, h, r) {
    for (let i = 0; i < 3; i++) {
      const y = 6 + i * ((h - 12) / 3), lh = (h - 12) / 3 - 1;
      ctx.fillStyle = tint('#7b5a3a', 0.9 + i * 0.06);
      ctx.fillRect(6 + i * 2, y, w - 14, lh);
      ctx.strokeStyle = OUT; ctx.lineWidth = 1.1; ctx.strokeRect(6 + i * 2, y, w - 14, lh);
      ctx.strokeStyle = 'rgba(40,24,12,0.5)'; ctx.lineWidth = 0.8;
      ctx.beginPath(); ctx.moveTo(10 + i * 2, y + lh / 2); ctx.lineTo(w - 10, y + lh / 2 + (r() - 0.5)); ctx.stroke();
      disc(ctx, w - 8 + i * 2 - 4, y + lh / 2, lh / 2, '#c9a56f', r, 1, 10);
      ring(ctx, w - 8 + i * 2 - 4, y + lh / 2, lh / 4, 'rgba(90,60,30,0.6)', 0.8);
    }
  },
  scrap(ctx, w, h, r) {
    const pts = [[5, 9], [13, 4], [24, 8], [22, 17], [26, 24], [14, 26], [6, 21]];
    ctx.beginPath(); pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y))); ctx.closePath();
    ctx.fillStyle = K.ironL; ctx.fill(); ctx.strokeStyle = OUT; ctx.lineWidth = 1.2; ctx.stroke();
    speckle(ctx, 4, 4, 22, 22, K.rust, 18, r, 1.6);
    ctx.strokeStyle = 'rgba(30,26,20,0.6)'; ctx.beginPath(); ctx.moveTo(9, 12); ctx.lineTo(20, 20); ctx.stroke();
    nail(ctx, 17, 9); nail(ctx, 11, 19);
  },
  cloth(ctx, w, h) {
    ctx.fillStyle = K.wool; ctx.fillRect(4, 8, w - 8, h - 14);
    ctx.fillStyle = K.woolRed; ctx.fillRect(4, 12, w - 8, 2.5);
    ctx.strokeStyle = OUT; ctx.lineWidth = 1.2; ctx.strokeRect(4, 8, w - 8, h - 14);
    ctx.strokeStyle = 'rgba(20,12,6,0.35)'; ctx.beginPath(); ctx.moveTo(4, 18); ctx.quadraticCurveTo(w / 2, 22, w - 4, 18); ctx.stroke();
  },
  grain(ctx, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(w * 0.3, h * 0.2); ctx.quadraticCurveTo(w * 0.5, h * 0.12, w * 0.7, h * 0.2);
    ctx.quadraticCurveTo(w * 0.92, h * 0.55, w * 0.78, h * 0.86); ctx.quadraticCurveTo(w * 0.5, h * 0.95, w * 0.22, h * 0.86);
    ctx.quadraticCurveTo(w * 0.08, h * 0.55, w * 0.3, h * 0.2); ctx.closePath();
    ctx.fillStyle = K.burlap; ctx.fill(); ctx.strokeStyle = OUT; ctx.lineWidth = 1.4; ctx.stroke();
    ctx.save(); ctx.clip(); ctx.strokeStyle = 'rgba(60,40,20,0.22)'; ctx.lineWidth = 0.7;
    for (let t = -w; t < w * 2; t += 4) { ctx.beginPath(); ctx.moveTo(t, 0); ctx.lineTo(t + h, h); ctx.stroke(); }
    ctx.restore();
    ctx.fillStyle = '#6b5a3a'; ctx.fillRect(w * 0.42, h * 0.2, w * 0.16, 4);
  },
  jars(ctx, w, h, r) {
    ctx.fillStyle = 'rgba(176,128,52,0.85)'; ctx.fillRect(8, 9, w - 16, h - 13);
    ctx.strokeStyle = OUT; ctx.lineWidth = 1.2; ctx.strokeRect(8, 9, w - 16, h - 13);
    ctx.fillStyle = K.ironL; ctx.fillRect(7, 5, w - 14, 4); ctx.strokeRect(7, 5, w - 14, 4);
    ctx.strokeStyle = 'rgba(255,245,220,0.6)'; ctx.beginPath(); ctx.moveTo(11, 12); ctx.lineTo(11, h - 7); ctx.stroke();
  },
  fish(ctx, w, h, r) {
    ctx.beginPath(); ctx.moveTo(5, h / 2); ctx.quadraticCurveTo(w / 2, 6, w - 9, h / 2); ctx.quadraticCurveTo(w / 2, h - 6, 5, h / 2); ctx.closePath();
    ctx.fillStyle = '#9a8f7c'; ctx.fill(); ctx.strokeStyle = OUT; ctx.lineWidth = 1.2; ctx.stroke();
    ctx.beginPath(); ctx.moveTo(w - 10, h / 2); ctx.lineTo(w - 4, h / 2 - 5); ctx.lineTo(w - 4, h / 2 + 5); ctx.closePath(); ctx.fillStyle = '#857a68'; ctx.fill(); ctx.stroke();
    speckle(ctx, 8, h / 2 - 4, w - 20, 8, '#f3eee2', 10, r, 1.2);
    ctx.fillStyle = OUT; ctx.beginPath(); ctx.arc(9, h / 2 - 1, 1, 0, 6.3); ctx.fill();
  },
  berries(ctx, w, h, r) {
    ctx.fillStyle = K.wood[1]; ctx.beginPath(); ctx.ellipse(w / 2, h / 2 + 4, w / 2 - 4, h / 3 - 2, 0, 0, Math.PI); ctx.fill(); ctx.strokeStyle = OUT; ctx.lineWidth = 1.1; ctx.stroke();
    for (let i = 0; i < 7; i++) disc(ctx, 8 + r() * (w - 16), h / 2 - 2 + r() * 6, 2.6, '#b8423a', r, 0.8, 8);
  },
  axe(ctx, w, h) {
    ctx.fillStyle = '#8a6440'; ctx.fillRect(w / 2 - 2.5, 14, 5, h - 18); ctx.strokeStyle = OUT; ctx.lineWidth = 1.1; ctx.strokeRect(w / 2 - 2.5, 14, 5, h - 18);
    ctx.beginPath(); ctx.moveTo(w / 2 - 3, 6); ctx.lineTo(w - 4, 4); ctx.quadraticCurveTo(w - 1, 13, w - 4, 22); ctx.lineTo(w / 2 - 3, 18); ctx.closePath();
    ctx.fillStyle = K.iron; ctx.fill(); ctx.stroke();
    ctx.fillStyle = K.rust; ctx.globalAlpha = 0.6; ctx.fillRect(w / 2 + 2, 8, 6, 8); ctx.globalAlpha = 1;
  },
  hammer(ctx, w, h) {
    ctx.fillStyle = '#8a6440'; ctx.fillRect(w / 2 - 2.5, 12, 5, h - 15); ctx.strokeStyle = OUT; ctx.lineWidth = 1.1; ctx.strokeRect(w / 2 - 2.5, 12, 5, h - 15);
    ctx.fillStyle = K.iron; ctx.fillRect(5, 5, w - 10, 8); ctx.strokeRect(5, 5, w - 10, 8);
  },
  shovel(ctx, w, h) {
    ctx.fillStyle = '#8a6440'; ctx.fillRect(w / 2 - 2.5, 4, 5, h - 30); ctx.strokeStyle = OUT; ctx.lineWidth = 1.1; ctx.strokeRect(w / 2 - 2.5, 4, 5, h - 30);
    ctx.fillStyle = '#8a6440'; ctx.fillRect(w / 2 - 7, 3, 14, 4); ctx.strokeRect(w / 2 - 7, 3, 14, 4);
    ctx.beginPath(); ctx.moveTo(w / 2 - 9, h - 28); ctx.lineTo(w / 2 + 9, h - 28); ctx.lineTo(w / 2 + 8, h - 10); ctx.quadraticCurveTo(w / 2, h - 2, w / 2 - 8, h - 10); ctx.closePath();
    ctx.fillStyle = K.iron; ctx.fill(); ctx.stroke();
    ctx.fillStyle = K.rust; ctx.globalAlpha = 0.5; ctx.fillRect(w / 2 - 6, h - 20, 7, 6); ctx.globalAlpha = 1;
  },
  rawfish(ctx, w, h, r) {
    ctx.beginPath(); ctx.moveTo(5, h / 2); ctx.quadraticCurveTo(w / 2, 6, w - 9, h / 2); ctx.quadraticCurveTo(w / 2, h - 6, 5, h / 2); ctx.closePath();
    ctx.fillStyle = '#9fb0b0'; ctx.fill(); ctx.strokeStyle = OUT; ctx.lineWidth = 1.2; ctx.stroke();
    ctx.beginPath(); ctx.moveTo(w - 10, h / 2); ctx.lineTo(w - 4, h / 2 - 5); ctx.lineTo(w - 4, h / 2 + 5); ctx.closePath(); ctx.fillStyle = '#8a9a9a'; ctx.fill(); ctx.stroke();
    ctx.strokeStyle = 'rgba(180,90,80,0.6)'; ctx.beginPath(); ctx.moveTo(8, h / 2 + 1); ctx.lineTo(w - 12, h / 2 + 1); ctx.stroke();
    ctx.fillStyle = OUT; ctx.beginPath(); ctx.arc(9, h / 2 - 1, 1, 0, 6.3); ctx.fill();
  },
  potatoes(ctx, w, h, r) {
    for (const [x, y, s] of [[12, 16, 8], [27, 13, 9], [43, 17, 8], [20, 21, 6]]) {
      ctx.fillStyle = tint('#b08a58', 0.9 + r() * 0.2); ctx.beginPath(); ctx.ellipse(x, y, s, s * 0.75, r(), 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = OUT; ctx.lineWidth = 1.1; ctx.stroke();
      ctx.fillStyle = 'rgba(60,40,20,0.6)'; ctx.fillRect(x - 2, y - 1, 1.5, 1.5); ctx.fillRect(x + 2, y + 2, 1.5, 1.5);
    }
  },
  beans(ctx, w, h, r) {
    for (const [x, y, a] of [[10, 12, 0.5], [18, 16, -0.4], [14, 21, 0.2]]) {
      ctx.save(); ctx.translate(x, y); ctx.rotate(a);
      ctx.fillStyle = '#9c8a52'; ctx.beginPath(); ctx.ellipse(0, 0, 8, 3, 0, 0, Math.PI * 2); ctx.fill(); ctx.strokeStyle = OUT; ctx.lineWidth = 1; ctx.stroke();
      ctx.fillStyle = 'rgba(60,44,20,0.5)'; for (const bx of [-4, 0, 4]) { ctx.beginPath(); ctx.arc(bx, 0, 1.4, 0, 6.3); ctx.fill(); }
      ctx.restore();
    }
  },
  seedpotato(ctx, w, h, r) {
    ctx.fillStyle = '#a88452'; ctx.beginPath(); ctx.ellipse(w / 2, h / 2 + 3, 9, 7, 0.3, 0, Math.PI * 2); ctx.fill(); ctx.strokeStyle = OUT; ctx.lineWidth = 1.1; ctx.stroke();
    ctx.strokeStyle = '#7f9a52'; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.moveTo(w / 2 + 2, h / 2 - 3); ctx.quadraticCurveTo(w / 2 + 5, h / 2 - 9, w / 2 + 2, h / 2 - 12); ctx.stroke();
  },
  turnips(ctx, w, h, r) {
    for (const [x, y] of [[13, 17], [24, 14]]) {
      ctx.fillStyle = '#e4dbe6'; ctx.beginPath(); ctx.arc(x, y, 6.5, 0, 6.3); ctx.fill();
      ctx.fillStyle = '#8a5a8e'; ctx.beginPath(); ctx.arc(x, y - 2, 6.5, Math.PI * 1.05, Math.PI * 1.95); ctx.fill();
      ctx.strokeStyle = OUT; ctx.lineWidth = 1.1; ctx.beginPath(); ctx.arc(x, y, 6.5, 0, 6.3); ctx.stroke();
      ctx.strokeStyle = '#5c8f3e'; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.moveTo(x, y - 6); ctx.lineTo(x - 3 + r(), y - 12); ctx.moveTo(x, y - 6); ctx.lineTo(x + 3, y - 11); ctx.stroke();
    }
  },
  watercress(ctx, w, h, r) {
    for (let i = 0; i < 9; i++) { ctx.fillStyle = i % 2 ? '#3f7a36' : '#5a9440'; ctx.beginPath(); ctx.ellipse(8 + r() * (w - 16), 8 + r() * (h - 14), 4, 3, r() * 3, 0, 6.3); ctx.fill(); ctx.strokeStyle = OUT; ctx.lineWidth = 0.8; ctx.stroke(); }
  },
  flax(ctx, w, h) {
    ctx.strokeStyle = '#b8a060'; ctx.lineWidth = 1.4;
    for (let i = 0; i < 7; i++) { ctx.beginPath(); ctx.moveTo(w / 2 - 6 + i * 2, h - 5); ctx.lineTo(w / 2 - 9 + i * 3, 5); ctx.stroke(); }
    ctx.fillStyle = '#8c4e40'; ctx.fillRect(w / 2 - 8, h / 2 + 2, 16, 4); ctx.strokeStyle = OUT; ctx.lineWidth = 1; ctx.strokeRect(w / 2 - 8, h / 2 + 2, 16, 4);
  },
  turnipseed(ctx, w, h) { seedPacket(ctx, w, h, '#8a5a8e'); },
  cressseed(ctx, w, h) { seedPacket(ctx, w, h, '#3f7a36'); },
  flaxseed(ctx, w, h) { seedPacket(ctx, w, h, '#6f8fc4'); },
  beanseed(ctx, w, h) {
    ctx.fillStyle = '#d8c9a2'; ctx.fillRect(7, 5, w - 14, h - 10); ctx.strokeStyle = OUT; ctx.lineWidth = 1.1; ctx.strokeRect(7, 5, w - 14, h - 10);
    ctx.fillStyle = '#7f9a52'; ctx.beginPath(); ctx.ellipse(w / 2, h / 2 + 1, 4, 6, 0.4, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#8c4e40'; ctx.fillRect(7, 5, w - 14, 3);
  },
  rod(ctx, w, h) {
    ctx.strokeStyle = '#8a6440'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(w / 2 + 2, h - 4); ctx.lineTo(w / 2 - 3, 6); ctx.stroke();
    ctx.strokeStyle = OUT; ctx.lineWidth = 0.8; ctx.stroke();
    ctx.strokeStyle = 'rgba(230,226,214,0.8)'; ctx.lineWidth = 0.7; ctx.beginPath(); ctx.moveTo(w / 2 - 3, 6); ctx.quadraticCurveTo(w - 4, 20, w - 6, h - 20); ctx.stroke();
    ctx.fillStyle = K.ironL; ctx.beginPath(); ctx.arc(w - 6, h - 19, 1.6, 0, 6.3); ctx.fill();
    ctx.fillStyle = '#5e432a'; ctx.fillRect(w / 2 - 1, h - 22, 6, 6);
  },
  matches(ctx, w, h) {
    ctx.fillStyle = '#c7b07a'; ctx.fillRect(5, 8, w - 10, h - 15); ctx.strokeStyle = OUT; ctx.lineWidth = 1.1; ctx.strokeRect(5, 8, w - 10, h - 15);
    ctx.fillStyle = '#8c3b2c'; ctx.fillRect(5, h - 12, w - 10, 3);
    for (let i = 0; i < 3; i++) { ctx.fillStyle = '#e7d9b4'; ctx.fillRect(9 + i * 4, 4, 1.6, 6); ctx.fillStyle = '#a8392b'; ctx.fillRect(8.6 + i * 4, 3, 2.4, 2.4); }
  },
  candles(ctx, w, h) {
    for (const [x, hh] of [[9, 16], [17, 12]]) {
      ctx.fillStyle = '#efe6cf'; ctx.fillRect(x, h - 5 - hh, 6, hh); ctx.strokeStyle = OUT; ctx.lineWidth = 1; ctx.strokeRect(x, h - 5 - hh, 6, hh);
      ctx.strokeStyle = '#2b2118'; ctx.beginPath(); ctx.moveTo(x + 3, h - 5 - hh); ctx.lineTo(x + 3, h - 8 - hh); ctx.stroke();
    }
  },
  cells(ctx, w, h, r) {
    // a dented tin with four fat cells standing in it
    ctx.fillStyle = K.ironL; ctx.fillRect(3, 9, w - 6, h - 12); ctx.strokeStyle = OUT; ctx.lineWidth = 1.2; ctx.strokeRect(3, 9, w - 6, h - 12);
    for (let i = 0; i < 4; i++) {
      const x = 5 + i * 5.5;
      ctx.fillStyle = i % 2 ? '#3b4a3a' : '#5a3a2c'; ctx.fillRect(x, 5, 4.5, 16); ctx.strokeStyle = OUT; ctx.lineWidth = 0.9; ctx.strokeRect(x, 5, 4.5, 16);
      ctx.fillStyle = '#c9c2ae'; ctx.fillRect(x + 1.3, 3, 2, 2.5);
    }
    speckle(ctx, 3, 18, w - 6, h - 21, K.rust, 10, r, 1.4);
  },
  radiopack(ctx, w, h, r) {
    // a leather-strapped battery box with two brass terminals
    ctx.fillStyle = '#4a3b2c'; ctx.fillRect(4, 7, w - 8, h - 11); ctx.strokeStyle = OUT; ctx.lineWidth = 1.3; ctx.strokeRect(4, 7, w - 8, h - 11);
    ctx.fillStyle = '#7a5a36'; ctx.fillRect(14, 7, 5, h - 11); ctx.fillRect(w - 19, 7, 5, h - 11);
    ctx.strokeStyle = OUT; ctx.lineWidth = 0.9; ctx.strokeRect(14, 7, 5, h - 11); ctx.strokeRect(w - 19, 7, 5, h - 11);
    for (const x of [w / 2 - 7, w / 2 + 3]) { ctx.fillStyle = '#c9a24a'; ctx.fillRect(x, 3, 4, 5); ctx.strokeStyle = OUT; ctx.strokeRect(x, 3, 4, 5); }
    ctx.fillStyle = '#d8c9a3'; ctx.fillRect(w / 2 - 8, h / 2, 16, 5);
    speckle(ctx, 4, 7, w - 8, h - 11, 'rgba(20,12,6,0.4)', 12, r, 1.2);
  },
  longwire(ctx, w, h) {
    // a coil of aerial wire with two white insulators
    ctx.lineCap = 'round';
    for (let i = 0; i < 5; i++) {
      ctx.beginPath(); ctx.ellipse(w / 2, h * 0.58 - 4 + i * 2.2, w * 0.36, h * 0.13, 0, 0, Math.PI * 2);
      ctx.strokeStyle = OUT; ctx.lineWidth = 2.4; ctx.stroke(); ctx.strokeStyle = K.copper; ctx.lineWidth = 1.2; ctx.stroke();
    }
    for (const y of [8, 20]) { ctx.fillStyle = '#ece6d6'; ctx.beginPath(); ctx.ellipse(w / 2, y, 5, 4, 0, 0, Math.PI * 2); ctx.fill(); ctx.strokeStyle = OUT; ctx.lineWidth = 1.1; ctx.stroke(); }
    ctx.strokeStyle = K.copper; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.moveTo(w / 2, 12); ctx.lineTo(w / 2, 16); ctx.moveTo(w / 2, 24); ctx.lineTo(w / 2, h * 0.45); ctx.stroke();
  },
  alternator(ctx, w, h, r) {
    // a cast body with cooling fins, a pulley at the front and two terminals
    const cx = w / 2 + 2, cy = h / 2 + 1, R = w * 0.3;
    disc(ctx, cx, cy, R, K.ironL, r, 1.4, 24);
    ctx.strokeStyle = 'rgba(30,26,20,0.65)'; ctx.lineWidth = 1;
    for (let a = 0; a < Math.PI * 2; a += Math.PI / 7) { ctx.beginPath(); ctx.moveTo(cx + Math.cos(a) * R * 0.45, cy + Math.sin(a) * R * 0.45); ctx.lineTo(cx + Math.cos(a) * R * 0.92, cy + Math.sin(a) * R * 0.92); ctx.stroke(); }
    speckle(ctx, cx - R, cy - R, R * 2, R * 2, K.rust, 14, r, 1.5);
    disc(ctx, cx, cy, R * 0.38, K.iron, r, 1.2, 14);
    ctx.fillStyle = '#3a3631'; ctx.fillRect(5, cy - 4, cx - R - 3, 8); ctx.strokeStyle = OUT; ctx.lineWidth = 1.1; ctx.strokeRect(5, cy - 4, cx - R - 3, 8);
    for (const [tx, ty] of [[cx + R * 0.6, cy - R - 2], [cx - R * 0.3, cy - R - 3]]) { ctx.fillStyle = K.copper; ctx.fillRect(tx - 2, ty, 4, 5); ctx.strokeStyle = OUT; ctx.strokeRect(tx - 2, ty, 4, 5); }
  },
};

// clothes: one drawing per slot, in the item's own colour
const WEAR_ICON = {
  head(ctx, w, h, r, col, id) {
    ctx.beginPath(); ctx.moveTo(5, 21); ctx.quadraticCurveTo(6, 6, w / 2, 5); ctx.quadraticCurveTo(w - 6, 6, w - 5, 21); ctx.closePath();
    ctx.fillStyle = col; ctx.fill(); ctx.strokeStyle = OUT; ctx.lineWidth = 1.4; ctx.stroke();
    ctx.fillStyle = tint(col, id === 'furhat' ? 1.35 : 0.72); ctx.fillRect(5, 19, w - 10, 6); ctx.strokeRect(5, 19, w - 10, 6);
    if (id === 'furhat') { ctx.fillStyle = tint(col, 0.8); ctx.fillRect(3, 23, 5, 5); ctx.fillRect(w - 8, 23, 5, 5); }
    else disc(ctx, w / 2, 5, 3, tint(col, 1.25), r, 1, 8);
    ctx.strokeStyle = 'rgba(20,12,6,0.3)'; for (let x = 9; x < w - 8; x += 4) { ctx.beginPath(); ctx.moveTo(x, 9); ctx.lineTo(x - 1, 18); ctx.stroke(); }
  },
  torso(ctx, w, h, r, col, id) {
    const pad = id === 'winterjacket';
    ctx.fillStyle = col; ctx.strokeStyle = OUT; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.moveTo(18, 8); ctx.lineTo(w / 2, 12); ctx.lineTo(w - 18, 8); ctx.lineTo(w - 4, 22); ctx.lineTo(w - 11, 50); ctx.lineTo(w - 17, 48); ctx.lineTo(w - 18, 54); ctx.lineTo(18, 54); ctx.lineTo(17, 48); ctx.lineTo(11, 50); ctx.lineTo(4, 22); ctx.closePath();
    ctx.fill(); ctx.stroke();
    ctx.strokeStyle = 'rgba(20,12,6,0.45)'; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(w / 2, 12); ctx.lineTo(w / 2, 54); ctx.stroke(); // zip
    if (pad) for (const y of [24, 34, 44]) { ctx.beginPath(); ctx.moveTo(19, y); ctx.lineTo(w - 19, y); ctx.stroke(); }
    ctx.fillStyle = tint(col, 0.78); ctx.fillRect(21, 40, 8, 6); ctx.fillRect(w - 29, 40, 8, 6);
    ctx.fillStyle = tint(col, 0.7); ctx.beginPath(); ctx.moveTo(22, 8); ctx.lineTo(w / 2, 15); ctx.lineTo(w - 22, 8); ctx.lineTo(w - 24, 6); ctx.lineTo(24, 6); ctx.closePath(); ctx.fill();
  },
  legs(ctx, w, h, r, col, id) {
    ctx.fillStyle = col; ctx.strokeStyle = OUT; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.moveTo(14, 6); ctx.lineTo(w - 14, 6); ctx.lineTo(w - 14, 16); ctx.lineTo(w - 16, 56); ctx.lineTo(w / 2 + 3, 56); ctx.lineTo(w / 2, 22); ctx.lineTo(w / 2 - 3, 56); ctx.lineTo(16, 56); ctx.lineTo(14, 16); ctx.closePath();
    ctx.fill(); ctx.stroke();
    ctx.fillStyle = tint(col, 0.75); ctx.fillRect(14, 6, w - 28, 5);
    if (id === 'woolpants') { ctx.strokeStyle = 'rgba(230,220,190,0.45)'; for (let y = 16; y < 54; y += 4) { ctx.beginPath(); ctx.moveTo(17, y); ctx.lineTo(w / 2 - 4, y); ctx.moveTo(w / 2 + 4, y); ctx.lineTo(w - 17, y); ctx.stroke(); } }
    else { ctx.fillStyle = tint(col, 1.15); ctx.fillRect(18, 34, 9, 7); ctx.fillRect(w - 27, 34, 9, 7); }
  },
  feet(ctx, w, h, r, col, id) {
    ctx.fillStyle = col; ctx.strokeStyle = OUT; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.moveTo(9, 3); ctx.lineTo(24, 3); ctx.lineTo(26, 14); ctx.lineTo(49, 18); ctx.lineTo(53, 25); ctx.lineTo(8, 26); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.fillStyle = id === 'winterboots' ? '#d8d2c0' : tint(col, 0.55); ctx.fillRect(8, 22, 45, 5); ctx.strokeRect(8, 22, 45, 5);
    if (id === 'winterboots') { ctx.fillStyle = '#d8d2c0'; ctx.fillRect(8, 3, 16, 5); ctx.strokeRect(8, 3, 16, 5); }
    ctx.fillStyle = '#e8e0c8'; for (const y of [9, 14]) { ctx.fillRect(18, y, 5, 1.6); }
  },
};
// a paper twist of seed with a mark for what it is
function seedPacket(ctx, w, h, mark) {
  ctx.fillStyle = '#e2d6b4'; ctx.beginPath(); ctx.moveTo(8, 6); ctx.lineTo(w - 8, 6); ctx.lineTo(w - 10, h - 5); ctx.lineTo(10, h - 5); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = OUT; ctx.lineWidth = 1.1; ctx.stroke();
  ctx.fillStyle = mark; ctx.beginPath(); ctx.arc(w / 2, h / 2 + 1, 4, 0, 6.3); ctx.fill();
}
// Painted icons (assets/icons/items/<id>.webp, assets/icons/objects/<type>.webp) are what the interface shows once
// they have loaded; the drawn ones above stay as the fallback, and for things lying in the world.
const paintedItem = new Map(), paintedObject = new Map();
function preload(dir, ids, into) {
  if (typeof Image === 'undefined') return Promise.resolve(); // headless
  return Promise.all(ids.map((id) => new Promise((ok) => {
    const img = new Image();
    img.onload = () => { into.set(id, img); ok(); };
    img.onerror = () => ok(); // no file: the drawn icon it is
    img.src = `assets/icons/${dir}/${id}.webp`;
  })));
}
const paintedPart = new Map(); // radio parts: assets/icons/radio/<part id>.webp
export const preloadIcons = (itemIds, typeIds, partIds = []) => Promise.all([preload('items', itemIds, paintedItem), preload('objects', typeIds, paintedObject), preload('radio', partIds, paintedPart)]);
export const partPicture = (id) => paintedPart.get(id) || null;
export const objectPicture = (type) => paintedObject.get(type) || null; // an Image, or null when there is no painted one
export const itemIcon = (id) => (paintedItem.has(id) ? paintedItem.get(id).src : itemArt(id).url);
export const itemCanvas = (id) => itemArt(id).canvas;
function itemArt(id) {
  if (cache.has(id)) return cache.get(id);
  const [cw, ch] = ITEMS[id].size;
  const w = cw * CELL, h = ch * CELL, S = 2;
  const c = document.createElement('canvas');
  c.width = w * S; c.height = h * S;
  const ctx = c.getContext('2d');
  ctx.scale(S, S);
  ctx.lineJoin = 'round';
  const wr = ITEMS[id].wear;
  (ICONS[id] || (wr && ((g, a, b, q) => WEAR_ICON[wr.slot](g, a, b, q, wr.color, id))) || ((g) => { g.fillStyle = '#888'; g.fillRect(4, 4, w - 8, h - 8); }))(ctx, w, h, rng(id.length * 97 + 3));
  const art = { url: c.toDataURL(), canvas: c };
  cache.set(id, art);
  return art;
}

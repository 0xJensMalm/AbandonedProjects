// What a survivor wears: one item each on head, torso, legs and feet (p.worn = { head, torso, legs, feet }, each a
// stack { id, qty: 1, cond } or missing). Clothes keep you warm (cold hurts less) and good shoes make you quicker.
// Worn things wear out slowly, and a worn-out coat warms less. Plain data, so saves and tests just work.
import { ITEMS } from './items.js';
import { add } from './inventory.js';

export const SLOTS = ['head', 'torso', 'legs', 'feet'];
export const SLOT_NAME = { head: 'Head', torso: 'Torso', legs: 'Legs', feet: 'Feet' };
const WEAR_PER_HOUR = 0.4; // % of condition lost per waking hour

export const wornOf = (p) => (p.worn ||= {});
const worth = (s) => 0.5 + 0.5 * ((s.cond ?? 100) / 100); // a ragged coat gives half its warmth

// °C of comfort the clothes add (how much colder it can be before the cold bites)
export const warmthOf = (p) => SLOTS.reduce((a, k) => { const s = wornOf(p)[k]; return a + (s ? ITEMS[s.id].wear.warmth * worth(s) : 0); }, 0);
// walking speed as a multiple of the usual
export const speedOf = (p) => 1 + SLOTS.reduce((a, k) => { const s = wornOf(p)[k]; return a + (s ? (ITEMS[s.id].wear.speed || 0) * worth(s) : 0); }, 0);
export const isWearable = (id) => !!ITEMS[id] && !!ITEMS[id].wear;

// Put on the stack at inventory index i. What was in that slot goes back to the pack (nothing happens if it will not fit).
export function putOn(p, i) {
  const s = p.inv.items[i];
  if (!s || !isWearable(s.id)) return { ok: false, reason: 'That is not something to wear' };
  const slot = ITEMS[s.id].wear.slot, worn = wornOf(p), old = worn[slot];
  const item = { id: s.id, qty: 1, cond: s.cond ?? ITEMS[s.id].cond ?? 100 };
  p.inv.items.splice(i, 1); // clothes are one per stack
  if (old) {
    const left = add(p.inv, old.id, 1, { cond: old.cond });
    if (left > 0) { add(p.inv, item.id, 1, { cond: item.cond }); return { ok: false, reason: 'No room in the pack for what you are taking off' }; }
  }
  worn[slot] = item;
  p.inv.rev++;
  return { ok: true, slot };
}

// Take the item in a slot off, into the pack.
export function takeOff(p, slot) {
  const worn = wornOf(p), s = worn[slot];
  if (!s) return { ok: false, reason: 'Nothing there' };
  if (add(p.inv, s.id, 1, { cond: s.cond }) > 0) return { ok: false, reason: 'No room in the pack' };
  delete worn[slot];
  p.inv.rev++;
  return { ok: true };
}

// Clothes wear out with use: dh game hours awake.
export function wearTick(p, dh) {
  if (p.asleep) return;
  const worn = wornOf(p);
  for (const k of SLOTS) { const s = worn[k]; if (s) s.cond = Math.max(0, (s.cond ?? 100) - WEAR_PER_HOUR * dh); }
}

export const wearLine = (id) => {
  const w = ITEMS[id].wear, bits = [`+${w.warmth} °C warmth`];
  if (w.speed) bits.push(`${Math.round(w.speed * 100)}% faster on foot`);
  return bits.join(' · ');
};

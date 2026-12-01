// Who speaks in the dialogue box, and the picture beside them (DIALOGUE.md). Portraits are the only
// image files in the game besides the intro stills, and every one has a fallback drawn in code:
//   'person' a flat ink bust in the person's colours, 'radio' / 'radio-signal' the set; both drawn in SVG.
// The world never depends on these files; a missing one just shows the fallback.
import { STATIONS } from './radio.js';
import { ROSTER, DRIFTER } from './strangers.js';
import { TRADERS } from './traders.js';

const cap = (s) => s[0].toUpperCase() + s.slice(1);

const freq = (id) => { const s = STATIONS.find((q) => q.id === id); return s ? `${s.freq} MHz` : ''; };

// voice: 'radio' (typewriter face, the set beside it) | 'person' | 'thought' (Elias, italic)
export const SPEAKERS = {
  es: { name: 'Emergency service', station: freq('es'), portrait: 'radio', voice: 'radio' },
  tor: { name: 'Tor', station: `hunters' channel · ${freq('tor')}`, portrait: 'radio', voice: 'radio' },
  kv7: { name: 'An automatic signal', station: freq('kv7'), portrait: 'radio-signal', voice: 'radio' },
  elias: { name: 'Elias', portrait: 'elias', voice: 'person' },
  ...Object.fromEntries([...ROSTER, DRIFTER].map((r) => [r.id, { name: cap(r.name), portrait: r.id, voice: 'person' }])), // the people on the road
  ...Object.fromEntries(Object.values(TRADERS).map((t) => [t.id, { name: t.name, portrait: t.id, voice: 'person' }])),
};
const UNKNOWN = { name: 'Someone', portrait: 'stranger', voice: 'person' };
export const speaker = (id) => SPEAKERS[id] || UNKNOWN;

// the placeholder busts' hair and hats, after the portrait prompts in DIALOGUE.md
const BUST = { sigrid: { hat: '#5c4636', hair: '#2e2420' }, boy: { hair: '#7a5a3c' }, greycoat: { hair: '#8a8478' }, dogman: { hair: '#5a3e2a' }, watchers: { hat: '#3e4450' }, drifter: { hat: '#4a4238' }, ragnhild: { hair: '#9a958a', hat: '#8a3a2e' } };

// file: tried first (assets/…); fallback: drawn in code when the file is missing; flip: mirror the painting so it faces the box
const FLIP = new Set(['elias', 'sigrid', 'drifter', 'watchers', 'nils']); // painted turned a little to the right
export const PORTRAITS = {
  radio: { file: 'assets/portraits/radio.webp', fallback: 'radio' },
  'radio-signal': { file: 'assets/portraits/radio-signal.webp', fallback: 'radio-signal' },
  elias: { file: 'assets/portraits/elias.webp', flip: true, fallback: 'person', model: { coat: '#b0623a', hair: '#8a6a44' } }, // the faded orange lineman's jacket (items.js 'jacket', assets/PROMPTS.md)
  stranger: { file: null, fallback: 'person', model: { coat: '#5a5248', hat: '#3f3a33' } },
  nils: { file: 'assets/portraits/nils.webp', flip: true, fallback: 'person', model: { coat: '#4a4a48' } }, // the tinker, a trader still to come (DIALOGUE.md)
  ...Object.fromEntries([...ROSTER, DRIFTER].map((r) => [r.id, { file: `assets/portraits/${r.id}.webp`, flip: FLIP.has(r.id), fallback: 'person', model: { coat: r.coat, ...(BUST[r.id] || {}) } }])),
  ...Object.fromEntries(Object.values(TRADERS).map((t) => [t.id, { file: `assets/portraits/${t.id}.webp`, fallback: 'person', model: { coat: t.coat, ...(BUST[t.id] || {}) } }])),
};

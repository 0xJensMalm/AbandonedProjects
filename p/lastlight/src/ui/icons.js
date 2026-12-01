// Small ink glyphs, drawn in code like everything else: monoline, 24-unit grid, drawn with currentColor.
// icon('wood') returns an <svg> string. Add a glyph here and it is available everywhere.
const P = {
  wood: '<path d="M4 8h12M4 16h12"/><ellipse cx="16" cy="12" rx="3.2" ry="4"/><path d="M4 8a3.2 4 0 0 0 0 8"/><path d="M15 12h2"/>',
  scrap: '<path d="M4 17l5-11 11 2-5 11z"/><circle cx="9.5" cy="9.5" r=".9"/><circle cx="15.5" cy="15" r=".9"/>',
  cloth: '<path d="M4 6c3-2 5 2 8 0s5-2 8 0v12c-3 2-5-2-8 0s-5 2-8 0z"/><path d="M9 7v11"/>',
  copper: '<path d="M5 5h14M5 19h14M8 5v14M16 5v14M8 9h8M8 12h8M8 15h8"/>',
  water: '<path d="M12 3c4 5 6 8 6 11a6 6 0 0 1-12 0c0-3 2-6 6-11z"/>',
  jar: '<path d="M8 4h8v3H8zM7 7h10v13H7zM7 11h10"/>',
  bread: '<path d="M4 17v-4a5 5 0 0 1 4-5h8a5 5 0 0 1 4 5v4z"/><path d="M9 9l1.5 3M13 9l1.5 3"/>',
  bolt: '<path d="M13 3L5 13h6l-1 8 8-11h-6z"/>',
  battery: '<path d="M3 8h15v8H3zM18 10.5h2.5v3H18zM6 10v4M9 10v4"/>',
  lamp: '<path d="M9 18h6M10 21h4M8 14a5 5 0 1 1 8 0c-1 1-1 2-1 4H9c0-2 0-3-1-4z"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M19 5l-2 2M7 17l-2 2"/>',
  moon: '<path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z"/>',
  cloud: '<path d="M7 18a4 4 0 0 1 0-8 5 5 0 0 1 9.5-1A4.5 4.5 0 0 1 17 18z"/>',
  rain: '<path d="M7 15a4 4 0 0 1 0-8 5 5 0 0 1 9.5-1A4.5 4.5 0 0 1 17 15z"/><path d="M8 18l-1 3M12 18l-1 3M16 18l-1 3"/>',
  snow: '<path d="M12 3v18M4 7.5l16 9M4 16.5l16-9"/>',
  pause: '<path d="M8 5v14M16 5v14"/>',
  play: '<path d="M7 5l12 7-12 7z"/>',
  ff: '<path d="M4 5l8 7-8 7zM12 5l8 7-8 7z"/>',
  fff: '<path d="M2 6l6 6-6 6zM9 6l6 6-6 6zM16 6l6 6-6 6z"/>',
  axe: '<path d="M5 20L15 7"/><path d="M13 5c3-2 6-1 7 1l-3 5-5-3z"/>',
  hammer: '<path d="M4 20l9-9"/><path d="M10 6l3-3 8 8-3 3z"/>',
  leaf: '<path d="M5 19c0-8 5-13 14-14 0 9-5 14-13 14z"/><path d="M5 19l8-8"/>',
  shovel: '<path d="M12 3v11M9 3h6"/><path d="M8 14h8l-2 7h-4z"/>',
  crate: '<path d="M4 8h16v12H4zM4 8l3-4h10l3 4M12 8v12"/>',
  zzz: '<path d="M5 6h6l-6 7h6M13 12h5l-5 6h5"/>',
  walk: '<circle cx="12" cy="5" r="2.4"/><path d="M12 8v6M8 10h8M12 14l-4 6M12 14l4 6"/>',
  heart: '<path d="M12 20S4 14.5 4 9a4 4 0 0 1 8-1 4 4 0 0 1 8 1c0 5.500-8 11-8 11z"/>',
  bed: '<path d="M3 19V6M3 15h18v4M21 15v-3a3 3 0 0 0-3-3h-7v6"/>',
  build: '<path d="M3 21l8-8"/><path d="M9 7l3-3 4 1 4 4 1 4-3 3-4-4z"/>',
  work: '<path d="M4 5h16v14H4zM4 10h16M10 5v14"/>',
  eye: '<path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
  book: '<path d="M4 5h7a1 1 0 0 1 1 1v13a2 2 0 0 0-1-1H4zM20 5h-7a1 1 0 0 0-1 1v13a2 2 0 0 1 1-1h7z"/>',
  map: '<path d="M3 6l6-2 6 2 6-2v14l-6 2-6-2-6 2zM9 4v14M15 6v14"/>',
  more: '<circle cx="5" cy="12" r="1.2"/><circle cx="12" cy="12" r="1.2"/><circle cx="19" cy="12" r="1.2"/>',
  alert: '<path d="M12 3l10 18H2zM12 10v5M12 18v.5"/>',
  radio: '<path d="M3 9h18v11H3zM7 9l10-5"/><circle cx="8.5" cy="14.5" r="2.5"/><path d="M14 13h4M14 16h4"/>',
  lock: '<path d="M6 11h12v9H6zM8 11V8a4 4 0 0 1 8 0v3"/>',
  unlock: '<path d="M6 11h12v9H6zM8 11V8a4 4 0 0 1 7-2.500"/>',
  flag: '<path d="M6 21V4M6 5h12l-3 4 3 4H6"/>',
  x: '<path d="M6 6l12 12M18 6L6 18"/>',
  pin: '<path d="M12 21s-6-6-6-11a6 6 0 0 1 12 0c0 5-6 11-6 11z"/><circle cx="12" cy="10" r="2"/>',
  move: '<path d="M12 3v18M3 12h18M12 3l-3 3M12 3l3 3M12 21l-3-3M12 21l3-3M3 12l3-3M3 12l3 3M21 12l-3-3M21 12l-3 3"/>',
  trash: '<path d="M5 7h14M9 7V4h6v3M7 7l1 13h8l1-13"/>',
  home: '<path d="M3 12l9-8 9 8M6 11v9h12v-9M10 20v-5h4v5"/>',
  key: '<circle cx="8" cy="12" r="3.5"/><path d="M11.500 12H21M18 12v3"/>',
  check: '<path d="M5 12l5 5 9-10"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  fire: '<path d="M12 3c1 4 5 5 5 10a5 5 0 0 1-10 0c0-2 1-3 2-4 0 2 1 3 2 3 0-3-1-5 1-9z"/>',
  shield: '<path d="M12 3l8 3v6c0 5-4 8-8 9-4-1-8-4-8-9V6z"/>',
  list: '<path d="M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01"/>',
  sleep: '<path d="M5 6h6l-6 7h6M13 12h5l-5 6h5"/>',
  up: '<path d="M6 15l6-6 6 6"/>', down: '<path d="M6 9l6 6 6-6"/>',
  stranger: '<circle cx="12" cy="7" r="3"/><path d="M5 21v-3a7 7 0 0 1 14 0v3"/>',
  wrench: '<path d="M14 6a4 4 0 0 0 5 5l-9 9a2.100 2.100 0 0 1-3-3z"/><path d="M14 6l3-3 3 3"/>',
  hand: '<path d="M7 12V6a1.500 1.500 0 0 1 3 0v5M10 11V4.500a1.500 1.500 0 0 1 3 0V11M13 11V6a1.500 1.500 0 0 1 3 0v6M16 11v-1a1.500 1.500 0 0 1 3 0v4c0 4-3 7-7 7s-6-3-6-6v-1a1.500 1.500 0 0 1 1-1.500z"/>',
  gear: '<circle cx="12" cy="12" r="3"/><path d="M12 3v3M12 18v3M3 12h3M18 12h3M5.500 5.500l2 2M16.500 16.500l2 2M18.500 5.500l-2 2M7.500 16.500l-2 2"/>',
};
export const icon = (name, cls = '') => `<svg class="ic ${cls}" viewBox="0 0 24 24" aria-hidden="true">${P[name] || P.more}</svg>`;
export const ICONS = Object.keys(P);

// the same glyph as an Image for canvas drawing (lenses); cached per name and colour, ready once it has loaded
const imgs = new Map();
export function iconImage(name, color = '#2b2118') {
  const k = `${name}|${color}`;
  let im = imgs.get(k);
  if (!im) {
    im = new Image();
    im.src = `data:image/svg+xml;utf8,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="${color}" stroke-width="2" stroke-linejoin="round" stroke-linecap="round">${P[name] || P.more}</svg>`)}`;
    imgs.set(k, im);
  }
  return im;
}

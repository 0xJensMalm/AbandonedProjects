// Tiny DOM helpers shared by the UI modules.
export const $ = (id) => document.getElementById(id);
export const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');

// A slip of paper under the strip: short, stacks up to three, fades on its own.
export function toast(msg) {
  const slips = $('slips');
  const el = document.createElement('div');
  el.className = 'slip'; el.textContent = msg;
  slips.appendChild(el);
  while (slips.children.length > 3) slips.firstChild.remove();
  setTimeout(() => el.remove(), 3600);
}

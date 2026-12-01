// The intro player (DIALOGUE.md, V5): the paintings full screen, one at a time, fading through black with a
// slow push into the picture, and the story in a few lines over each, fading in one after the other.
// Click, Space or Enter goes on; Esc or "Skip" ends it. The pictures are files in assets/intro/ when they
// exist; until then each still draws its own ink picture (ART below). When it ends, the game comes up at
// 07:00, Elias speaks through the dialogue box, and his notebook opens on the plan.
import { $, esc } from './dom.js';
import { STILLS, HANDOVER, HANDOVER_TITLE, holdOf } from '../intro.js';
import { say } from '../dialogue.js';

const FADE = 1200; // ms through black

// ---------- the ink pictures, drawn in code (640 × 360, greys only: it is newsprint) ----------
const INK = '#1f1a14';
const house = (x, w, h, lit) => `<path d="M${x} 300 V${300 - h} L${x + w / 2} ${300 - h - w * 0.45} L${x + w} ${300 - h} V300 Z" fill="${lit ? '#6b655c' : '#2a2622'}" stroke="${INK}" stroke-width="3"/>`
  + (lit ? [0.25, 0.6].map((f) => `<rect x="${x + w * f}" y="${300 - h * 0.65}" width="${w * 0.18}" height="${h * 0.28}" fill="#e8e0c8"/>`).join('') : '');
const ART = {
  town: () => `<rect width="640" height="360" fill="#8e8a82"/><rect y="0" width="640" height="190" fill="#5f5b55"/>
${[[30, 70, 70, true], [110, 60, 90, true], [180, 80, 60, true], [270, 60, 80, true], [350, 70, 70, false], [430, 60, 95, false], [500, 80, 65, false], [585, 60, 80, false]].map(([x, w, h, l]) => house(x, w, h, l)).join('')}
<path d="M400 300 V120 L415 70 L430 120 V300" fill="#2a2622" stroke="${INK}" stroke-width="3"/>
${[60, 200, 330].map((x) => `<circle cx="${x}" cy="250" r="34" fill="#f2ead6" opacity=".35"/><path d="M${x} 300 V250" stroke="${INK}" stroke-width="3"/><circle cx="${x}" cy="248" r="5" fill="#f6efdc"/>`).join('')}
${[470, 600].map((x) => `<path d="M${x} 300 V250" stroke="${INK}" stroke-width="3"/><circle cx="${x}" cy="248" r="5" fill="#2a2622" stroke="${INK}" stroke-width="2"/>`).join('')}
<rect y="300" width="640" height="60" fill="#d8d4ca"/><path d="M0 312 Q320 304 640 314" stroke="#a9a49a" stroke-width="2" fill="none"/>`,
  buses: () => `<rect width="640" height="360" fill="#3a3733"/><path d="M320 30 L130 300 H510 Z" fill="#cfc9bc" opacity=".35"/>
<path d="M320 30 V300" stroke="${INK}" stroke-width="5"/><rect x="304" y="22" width="32" height="12" fill="#f4eedf" stroke="${INK}" stroke-width="3"/>
${[[40, 150], [250, 160], [455, 150]].map(([x, y]) => `<rect x="${x}" y="${y}" width="150" height="80" rx="8" fill="#7a756c" stroke="${INK}" stroke-width="3"/>${[0, 1, 2, 3, 4].map((i) => `<rect x="${x + 10 + i * 27}" y="${y + 12}" width="20" height="22" fill="#aaa497" stroke="${INK}" stroke-width="2"/>`).join('')}<circle cx="${x + 30}" cy="${y + 82}" r="11" fill="${INK}"/><circle cx="${x + 120}" cy="${y + 82}" r="11" fill="${INK}"/>`).join('')}
${Array.from({ length: 11 }, (_, i) => { const x = 140 + i * 34, h = i === 6 ? 30 : 46; return `<rect x="${x}" y="${300 - h}" width="18" height="${h}" rx="7" fill="#2a2622"/><circle cx="${x + 9}" cy="${292 - h}" r="8" fill="#2a2622"/>${i % 3 === 0 ? `<rect x="${x + 16}" y="282" width="16" height="14" fill="#5f5b55" stroke="${INK}" stroke-width="2"/>` : ''}`; }).join('')}
<rect y="300" width="640" height="60" fill="#bdb8ad"/>${Array.from({ length: 40 }, (_, i) => `<circle cx="${(i * 97) % 640}" cy="${(i * 53) % 290}" r="1.6" fill="#e8e2d2"/>`).join('')}`,
  substation: () => `<rect width="640" height="360" fill="#2f2c29"/><path d="M0 230 L160 150 L320 210 L480 140 L640 200 V360 H0 Z" fill="#4a4640"/>
${[120, 260, 400].map((x) => `<path d="M${x} 290 V120 M${x + 70} 290 V120 M${x - 10} 130 H${x + 80} M${x} 170 L${x + 70} 130 M${x} 130 L${x + 70} 170" stroke="#8d877c" stroke-width="4" fill="none"/>${[x + 5, x + 35, x + 65].map((ix) => `<path d="M${ix} 130 V146" stroke="#d6d0c2" stroke-width="5"/>`).join('')}`).join('')}
<path d="M0 135 H640 M0 128 H640" stroke="#8d877c" stroke-width="1.5"/>
${[150, 300].map((x) => `<rect x="${x}" y="240" width="60" height="50" fill="#5f5b55" stroke="${INK}" stroke-width="3"/><path d="M${x + 10} 240 V226 M${x + 50} 240 V226" stroke="#d6d0c2" stroke-width="4"/>`).join('')}
<rect x="500" y="220" width="100" height="80" fill="#55514b" stroke="${INK}" stroke-width="3"/><path d="M495 222 L550 196 L605 222" fill="#3d3a35" stroke="${INK}" stroke-width="3"/>
<rect x="520" y="240" width="26" height="60" fill="#f0e8d2"/><rect x="560" y="240" width="26" height="22" fill="#d8d0b8"/>
<path d="M527 300 V266 Q533 256 539 266 V300 Z" fill="${INK}"/><circle cx="533" cy="258" r="6" fill="${INK}"/><path d="M533 300 L470 345" stroke="#1a1714" stroke-width="10" opacity=".6"/>
<rect y="300" width="640" height="60" fill="#cfc9bc"/>${Array.from({ length: 33 }, (_, i) => `<path d="M${i * 20} 288 V310" stroke="#7a756c" stroke-width="1.5"/>`).join('')}<path d="M0 292 H640 M0 304 H640" stroke="#7a756c" stroke-width="1.2"/>`,
  busstop: () => `<rect width="640" height="360" fill="#b6b1a6"/><rect y="0" width="640" height="150" fill="#8e8a82"/>
<path d="M0 230 H640 M300 360 L320 150" stroke="#e2ddd1" stroke-width="40" fill="none"/><path d="M0 230 H640" stroke="#a49f93" stroke-width="2"/>
<path d="M330 360 Q350 260 520 236 M352 360 Q372 266 540 240" stroke="#7a756c" stroke-width="3" fill="none"/>
${[40, 70, 560, 600].map((x) => `<path d="M${x} 230 V60" stroke="#e8e2d2" stroke-width="7"/><path d="M${x} 230 V60" stroke="${INK}" stroke-width="1.5" stroke-dasharray="6 14"/><path d="M${x - 24} 100 L${x} 70 L${x + 22} 96" stroke="#5f5b55" stroke-width="2" fill="none"/>`).join('')}
<rect x="130" y="150" width="110" height="80" fill="none" stroke="${INK}" stroke-width="4"/><path d="M122 150 H248" stroke="${INK}" stroke-width="7"/><rect x="140" y="160" width="40" height="28" fill="#e8e2d2" stroke="${INK}" stroke-width="2"/>
<rect x="268" y="248" width="46" height="34" rx="4" fill="#5a4f44" stroke="${INK}" stroke-width="3"/><path d="M282 248 Q291 236 300 248" stroke="${INK}" stroke-width="3" fill="none"/><path d="M262 284 H322" stroke="#7a756c" stroke-width="4" opacity=".6"/>`,
  table: () => `<rect width="640" height="360" fill="#3a332b"/><rect x="430" y="20" width="150" height="120" fill="#cfc6b0"/><path d="M505 20 V140 M430 80 H580" stroke="#3a332b" stroke-width="6"/>
<path d="M430 140 L250 360 H560 L580 140 Z" fill="#e7dcc0" opacity=".18"/>
<rect y="210" width="640" height="150" fill="#6b5844"/>${[230, 262, 294, 326].map((y) => `<path d="M0 ${y} H640" stroke="#4a3b2c" stroke-width="2"/>`).join('')}
<path d="M110 250 L330 236 L344 312 L118 326 Z" fill="#d9d2c0" stroke="${INK}" stroke-width="3"/><path d="M220 243 L231 319" stroke="#a49f93" stroke-width="2"/>
${[0, 1, 2, 3, 4, 5].map((i) => `<path d="M${128 + 0} ${264 + i * 9} L${210} ${259 + i * 9}" stroke="#8e8a82" stroke-width="2.5"/><path d="M${240} ${257 + i * 9} L${326} ${252 + i * 9}" stroke="#8e8a82" stroke-width="2.5"/>`).join('')}
<path d="M128 256 L210 251" stroke="${INK}" stroke-width="6"/>
<rect x="380" y="180" width="160" height="104" rx="8" fill="#5a4636" stroke="${INK}" stroke-width="4"/><rect x="460" y="196" width="66" height="34" rx="3" fill="#cfc6b0" stroke="${INK}" stroke-width="3"/>
<circle cx="476" cy="258" r="11" fill="#b8ae95" stroke="${INK}" stroke-width="3"/><circle cx="510" cy="258" r="11" fill="#b8ae95" stroke="${INK}" stroke-width="3"/>${[0, 1, 2, 3].map((i) => `<path d="M394 ${200 + i * 12} H446" stroke="#3d3026" stroke-width="3"/>`).join('')}
<path d="M392 182 Q460 120 528 182" stroke="${INK}" stroke-width="5" fill="none"/>
<rect x="584" y="236" width="20" height="44" fill="#ece6d6" stroke="${INK}" stroke-width="3"/><path d="M594 236 V226" stroke="${INK}" stroke-width="2"/><rect x="574" y="278" width="40" height="8" fill="#8e8a82" stroke="${INK}" stroke-width="2"/>`,
};
const art = (name) => `<svg class="ink" viewBox="0 0 640 360" preserveAspectRatio="xMidYMid slice" aria-hidden="true">${ART[name] ? ART[name]() : ''}</svg>`;

export function createIntro(app) {
  const el = $('intro');
  let list = [], i = -1, timer = 0, busy = false, done = null, drawn = false;

  // which pictures exist: a file that loads replaces the drawing; an optional still without one is left out.
  // A painting can take a few seconds to come from the server, so a slow one is not taken for a missing one:
  // the drawing waits underneath and the painting covers it when it arrives (picture, below).
  function check(s) {
    return new Promise((ok) => {
      const img = new Image();
      const t = setTimeout(() => ok({ ...s, has: !s.optional }), 12000);
      img.onload = () => { clearTimeout(t); ok({ ...s, has: true }); };
      img.onerror = () => { clearTimeout(t); ok({ ...s, has: false }); };
      img.src = `${s.image}`;
    });
  }
  const picture = (s) => (drawn || !s.has ? art(s.art) : `${s.art ? art(s.art) : ''}<img src="${s.image}" alt="" onerror="this.remove()">`);
  function stillHtml(s) {
    const hold = holdOf(s);
    return `<figure class="still" style="--hold:${hold}s">${picture(s)}<figcaption class="story">${s.lines.map((l, k) => `<p style="animation-delay:${0.6 + k * 1.7}s">${esc(l)}</p>`).join('')}</figcaption></figure>`;
  }
  function show(k, first = false) {
    clearTimeout(timer);
    busy = true;
    el.classList.add('dark');
    setTimeout(() => {
      i = k;
      if (i >= list.length) return finish();
      el.querySelector('.stage').innerHTML = stillHtml(list[i]);
      el.classList.remove('dark');
      busy = false;
      timer = setTimeout(() => show(i + 1), holdOf(list[i]) * 1000);
    }, first ? 300 : FADE);
  }
  function finish() {
    clearTimeout(timer);
    el.classList.add('dark', 'gone');
    setTimeout(() => {
      el.hidden = true;
      el.classList.remove('gone');
      document.body.classList.remove('intro');
      app.setSpeed(1);
      say(app.world, { kind: 'person', title: HANDOVER_TITLE, then: 'plan', lines: HANDOVER.map((text) => ({ who: 'elias', text, thought: true })) }); // then the notebook opens on the plan
      if (done) done();
    }, FADE);
  }

  el.addEventListener('click', (e) => {
    if (e.target.closest('[data-skip]')) return finish();
    if (!busy) show(i + 1);
  });

  return {
    isOpen: () => !el.hidden,
    next() { if (!busy) show(i + 1); },
    skip: finish,
    // from: start at this still (dev); drawn: show the ink placeholders even where paintings exist (dev)
    async play({ from = 0, drawn: dr = false } = {}) {
      drawn = dr;
      app.setSpeed(0);
      document.body.classList.add('intro');
      el.innerHTML = '<div class="stage"></div><button class="skip" data-skip>Skip ›</button>';
      el.classList.add('dark');
      el.hidden = false;
      list = (await Promise.all(STILLS.map(check))).filter((s) => !s.optional || s.has);
      i = Math.max(0, Math.min(from, list.length - 1)) - 1;
      show(i + 1, true);
      return new Promise((ok) => { done = ok; });
    },
  };
}

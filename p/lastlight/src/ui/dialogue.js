// The dialogue box (DIALOGUE.md, V1): a pale paper box at the bottom, the speaker's name small at the top
// left, large text typed in, a ▼ to go on, and a painted bust overlapping the box's right edge. The world
// dims behind it and pauses (the radio can be set to play over the world instead).
// Reads w.talk (src/dialogue.js); portraits come from files when they exist, else are drawn in code.
import { $, esc } from './dom.js';
import { current, advance, finish, choose } from '../dialogue.js';
import { speaker, PORTRAITS } from '../portraits.js';
import { C } from '../models.js';

const CPS = 45; // letters a second
const KEY = 'clearing.radioPauses';

export function createDialogue(app) {
  const el = $('talk');
  let shown = null, typed = 0, full = '', timer = 0, autoTimer = 0, resume = null, portraitKey = '';
  let radioPauses = true;
  try { radioPauses = localStorage.getItem(KEY) !== 'off'; } catch (e) { /* private window: the default */ }

  // ---------- portraits ----------
  const cache = new Map(); // portrait id → element, or a promise of one
  function radioSvg(signal) {
    const dial = signal ? '#2a2c2e' : '#f2c46a', glow = signal ? 'none' : 'url(#dglow)';
    return `<svg viewBox="0 0 260 260" class="pfb"><defs><radialGradient id="dglow"><stop offset="0" stop-color="#ffd98a" stop-opacity=".9"/><stop offset="1" stop-color="#ffd98a" stop-opacity="0"/></radialGradient></defs>
<path d="M60 92 Q130 18 200 92" fill="none" stroke="#2b2118" stroke-width="7" stroke-linecap="round"/><path d="M60 92 Q130 26 200 92" fill="none" stroke="#6a4a2c" stroke-width="3"/>
<path d="M196 96 L248 20" stroke="#2b2118" stroke-width="2.5"/>
<rect x="30" y="92" width="200" height="150" rx="10" fill="#6b4c32" stroke="#2b2118" stroke-width="5"/>
<rect x="38" y="100" width="184" height="134" rx="6" fill="#7d5b3c"/>
<g stroke="#4a3322" stroke-width="3">${[0, 1, 2, 3, 4, 5, 6].map((i) => `<path d="M50 ${150 + i * 11}h86"/>`).join('')}</g>
<ellipse cx="185" cy="132" rx="46" ry="34" fill="${glow}"/>
<rect x="148" y="112" width="74" height="40" rx="4" fill="${dial}" stroke="#2b2118" stroke-width="4"/>
<path d="M156 140h58M166 124v6M181 124v6M196 124v6M211 124v6" stroke="#2b2118" stroke-width="2"/><path d="M${signal ? 175 : 190} 116v32" stroke="#a5452c" stroke-width="3"/>
<circle cx="162" cy="196" r="15" fill="#d8c9a3" stroke="#2b2118" stroke-width="4"/><circle cx="204" cy="196" r="15" fill="#d8c9a3" stroke="#2b2118" stroke-width="4"/>
${signal ? '<circle cx="183" cy="226" r="6" fill="#d8402c" stroke="#2b2118" stroke-width="2.5"/><circle cx="183" cy="226" r="14" fill="#d8402c" opacity=".25"/>' : ''}
</svg>`;
  }
  // a placeholder bust in ink and flat colour, three-quarters to the left, until a painted one exists
  function bustSvg({ coat = C.coat, hair = C.hair, skin = C.skin, hat = null } = {}) {
    const ink = '#2b2118';
    return `<svg viewBox="0 0 260 260" class="pfb">
<path d="M18 262 C22 196 58 172 104 166 L156 166 C206 172 240 200 244 262 Z" fill="${coat}" stroke="${ink}" stroke-width="5" stroke-linejoin="round"/>
<path d="M104 166 L128 206 L156 166" fill="none" stroke="${ink}" stroke-width="4" stroke-linejoin="round" opacity=".7"/>
<path d="M60 206 C70 230 72 246 70 262 M200 206 C192 230 190 246 192 262" stroke="${ink}" stroke-width="3" opacity=".35" fill="none"/>
<path d="M112 128 L112 170 C122 178 140 178 150 170 L150 128 Z" fill="${skin}" stroke="${ink}" stroke-width="4.5"/>
<path d="M150 150 C140 156 124 156 114 148" stroke="${ink}" stroke-width="3" opacity=".25" fill="none"/>
<path d="M90 96 C88 58 112 38 140 38 C168 40 184 62 180 98 C178 120 168 142 146 150 L130 152 C112 150 96 136 92 116 Z" fill="${skin}" stroke="${ink}" stroke-width="5" stroke-linejoin="round"/>
<path d="M94 118 C98 136 110 148 130 151 L146 150 C160 144 170 132 174 118 C160 128 112 130 94 118 Z" fill="${ink}" opacity=".16"/>
<path d="M90 98 L82 108 L90 112" fill="none" stroke="${ink}" stroke-width="4" stroke-linejoin="round"/>
<path d="M100 86 L122 84" stroke="${ink}" stroke-width="5" stroke-linecap="round"/>
<path d="M104 96 L116 95" stroke="${ink}" stroke-width="3.5" stroke-linecap="round"/><circle cx="109" cy="96" r="2.6" fill="${ink}"/>
<path d="M100 132 L116 131" stroke="${ink}" stroke-width="3.5" stroke-linecap="round"/>
<path d="M164 94 C170 90 176 96 175 104 C174 112 168 115 164 111" fill="${skin}" stroke="${ink}" stroke-width="4"/>
${hat ? `<path d="M84 74 C86 36 120 22 146 26 C172 30 188 52 184 78 Z" fill="${hat}" stroke="${ink}" stroke-width="5" stroke-linejoin="round"/>`
    : `<path d="M86 84 C82 44 116 26 146 30 C176 34 190 60 182 96 C176 80 166 70 150 66 C130 64 108 70 96 80 Z" fill="${hair}" stroke="${ink}" stroke-width="5" stroke-linejoin="round"/>`}
</svg>`;
  }
  function fallback(id) {
    const p = PORTRAITS[id] || PORTRAITS.stranger;
    if (p.fallback === 'radio' || p.fallback === 'radio-signal') { const d = document.createElement('div'); d.innerHTML = radioSvg(p.fallback === 'radio-signal'); return d.firstChild; }
    const d = document.createElement('div'); d.innerHTML = bustSvg(p.model || {}); return d.firstChild;
  }
  let drawn = false; // dev: show the code-drawn fallbacks instead of the paintings
  function portrait(id) {
    if (drawn) return fallback(id);
    if (cache.has(id)) return cache.get(id);
    const p = PORTRAITS[id] || PORTRAITS.stranger;
    const made = fallback(id);
    cache.set(id, made);
    if (p.file) { // the painted portrait replaces the fallback once it has loaded
      const img = new Image();
      img.className = `pimg${p.flip ? ' flip' : ''}`; // flip: a painting that looks the other way, mirrored to face the box
      img.alt = '';
      img.onload = () => { cache.set(id, img); if (portraitKey === id) { portraitKey = ''; paint(); } };
      img.src = `${p.file}`;
    }
    return made;
  }

  // ---------- the box ----------
  el.innerHTML = `<div class="tw"><div class="tbox"><p class="ttag"></p><p class="who"></p><p class="text"></p><div class="choices"></div><span class="more" aria-hidden="true"></span></div><div class="bust"></div></div>`;
  const tag = el.querySelector('.ttag'), who = el.querySelector('.who'), text = el.querySelector('.text'), bust = el.querySelector('.bust'), box = el.querySelector('.tbox'), opts = el.querySelector('.choices');

  const blocked = () => ['wake', 'report', 'journey', 'bedtime'].some((id) => $(id) && !$(id).hidden);
  const pausing = (c) => c.pause && (c.kind !== 'radio' || radioPauses);

  function type() {
    clearInterval(timer);
    typed = 0;
    text.textContent = '';
    opts.innerHTML = '';
    box.classList.remove('asking');
    box.classList.add('typing');
    timer = setInterval(() => {
      typed = Math.min(full.length, typed + Math.max(1, Math.round(CPS / 30)));
      text.textContent = full.slice(0, typed);
      if (typed >= full.length) done();
    }, 1000 / 30);
  }
  function done() {
    clearInterval(timer);
    typed = full.length;
    text.textContent = full;
    box.classList.remove('typing');
    const ch = shown && shown.choices;
    opts.innerHTML = ch ? ch.map((c, i) => `<button data-choice="${i}"><kbd>${i + 1}</kbd><b>${esc(c.label)}</b>${c.sub ? `<em>${esc(c.sub)}</em>` : ''}</button>`).join('') : '';
    box.classList.toggle('asking', !!ch);
    if (shown && !ch && !pausing(shown.convo)) { clearTimeout(autoTimer); autoTimer = setTimeout(next, 2200 + full.length * 45); } // playing over the world: it reads itself on
  }
  function paint() {
    const cur = current(app.world);
    if (!cur) return;
    const s = speaker(cur.line.who), c = cur.convo;
    el.dataset.voice = cur.line.thought ? 'thought' : s.voice;
    tag.textContent = c.title || '';
    who.innerHTML = `${esc(s.name)}${s.station && s.voice === 'radio' ? ` <small>· ${esc(s.station)}</small>` : ''}`;
    if (portraitKey !== s.portrait) {
      portraitKey = s.portrait;
      bust.replaceChildren(portrait(s.portrait));
      bust.classList.remove('in'); void bust.offsetWidth; bust.classList.add('in');
    }
  }
  function show(cur) {
    shown = cur;
    full = cur.line.text;
    paint();
    el.hidden = false;
    document.body.classList.toggle('talking', pausing(cur.convo));
    el.classList.toggle('over', !pausing(cur.convo)); // playing over the world: raised above the belt
    if (pausing(cur.convo) && resume == null) { resume = app.state.speed || app.state.lastSpeed || 1; app.setSpeed(0); }
    type();
  }
  function close() {
    clearInterval(timer); clearTimeout(autoTimer);
    shown = null; portraitKey = '';
    el.hidden = true;
    document.body.classList.remove('talking');
    if (resume != null) { app.setSpeed(resume); resume = null; }
  }
  // a conversation that asks for a screen after it (say({ then })) opens it once it has been read
  function after(was, cur) {
    if (!was || !was.then || (cur && cur.convo === was)) return;
    if (was.then === 'plan') app.book.open('plans');
  }
  function next() {
    clearTimeout(autoTimer);
    if (!shown) return;
    if (typed < full.length) return done(); // first click finishes the page
    if (shown.choices) return; // a question waits for its answer
    const was = shown.convo, cur = advance(app.world);
    if (!cur) close(); else show(cur);
    after(was, cur);
  }
  function answer(i) {
    if (!shown || !shown.choices || typed < full.length || !shown.choices[i]) return;
    const cur = choose(app.world, i);
    if (cur) show(cur); else close();
  }
  el.addEventListener('click', (e) => {
    const b = e.target.closest('[data-choice]');
    if (b) return answer(+b.dataset.choice);
    if (e.target.closest('.tbox')) next();
  });

  return {
    isOpen: () => !!shown,
    next,
    skip() { if (!shown || shown.choices) return; const was = shown.convo, cur = finish(app.world); if (cur) show(cur); else close(); after(was, cur); },
    answer,
    asking: () => !!(shown && shown.choices),
    setDrawn(v) { drawn = !!v; portraitKey = ''; if (shown) paint(); },
    radioPauses: () => radioPauses,
    setRadioPauses(v) { radioPauses = v; try { localStorage.setItem(KEY, v ? 'on' : 'off'); } catch (e) { /* not saved: fine */ } },
    update() {
      if (shown || blocked()) return;
      const cur = current(app.world);
      if (cur) show(cur);
    },
  };
}

// The radio page: the hunters' set as an object you handle. A wooden case with a lit dial window, a needle,
// a tuning knob, red and green signal lamps and a meter; below it what this set is (receiver, aerial, power,
// battery), what it could become, and the logbook of everything heard. Reads world.radio and world.power;
// tuning writes w.radio.freq (and marks far stations found). The dial moves every frame; the rest redraws on change.
import { $, esc } from './dom.js';
import { icon } from './icons.js';
import { TYPES } from '../types.js';
import { fmtClock } from '../clock.js';
import { away } from '../trips.js';
import { BAND, STATIONS, SLOTS, PARTS, SLOT_NAMES, SET_NAME, signalAt, tune, tunedTo, kitOf, part, reachKm, stationStrength, gradeOf, onAirYet, radioOn, slotIndex, fitPart } from '../radio.js';
import { stored } from '../world.js';
import { partPicture } from '../itemart.js';

const SPAN = BAND[1] - BAND[0];
const pct = (f) => ((f - BAND[0]) / SPAN) * 100;
const GRADE = { clear: 'Clear', fair: 'Fair', weak: 'Weak', none: 'Nothing' };
const STATIC = ['kssh…', 'fffshhh…', '…krrk… shhh…', 'hiss, and a whistle that rises and falls'];
// who speaks on which station, for the "on air" line
const FROM = { es: 'Emergency service', tor: 'Tor, on the hunters\' channel', kv7: 'An automatic signal' };

// Parts as drawn objects, in the inventory's hand: natural colours, dark outline.
const SV = (b) => `<svg viewBox="0 0 40 40" class="art">${b}</svg>`;
// a part's picture: the painted icon when there is one (assets/icons/radio/<id>.webp), else the drawing
export const partArt = (id) => { const im = partPicture(id); return im ? `<img class="art" src="${im.src}" alt="">` : ART[id]; };
export const ART = {
  kurer: SV('<path d="M11 11V6h18v5" fill="none" stroke="#2b2118" stroke-width="2"/><rect x="4" y="11" width="32" height="22" rx="2" fill="#7a4f2e" stroke="#2b2118" stroke-width="1.6"/><rect x="7" y="14" width="12" height="16" fill="#b49a68" stroke="#2b2118"/><path d="M7 18h12M7 22h12M7 26h12" stroke="#7d6a45" stroke-width=".8"/><rect x="21" y="14" width="12" height="6" fill="#e9d49a" stroke="#2b2118"/><path d="M26 14v6" stroke="#b0301e" stroke-width="1.2"/><circle cx="24" cy="26" r="2.6" fill="#3a2a1e" stroke="#2b2118"/><circle cx="31" cy="26" r="2" fill="#3a2a1e" stroke="#2b2118"/>'),
  comms: SV('<rect x="3" y="11" width="34" height="19" rx="1.5" fill="#5f6058" stroke="#2b2118" stroke-width="1.6"/><rect x="6" y="14" width="13" height="7" fill="#e9d49a" stroke="#2b2118"/><path d="M8 21l4-5" stroke="#2b2118"/><circle cx="25" cy="18" r="3" fill="#2f302c" stroke="#2b2118"/><circle cx="32" cy="18" r="3" fill="#2f302c" stroke="#2b2118"/><path d="M6 25h28" stroke="#2b2118" stroke-dasharray="2 2"/><path d="M6 30v3M34 30v3" stroke="#2b2118" stroke-width="2"/>'),
  builtin: SV('<rect x="4" y="8" width="15" height="22" fill="#a9c9dc" stroke="#2b2118" stroke-width="1.8"/><path d="M11.5 8v22M4 19h15" stroke="#2b2118" stroke-width="1.4"/><path d="M19 15c8 -2 12 -6 17 -12" fill="none" stroke="#4a4849" stroke-width="1.4"/><circle cx="19" cy="15" r="1.4" fill="#2b2118"/>'),
  longwire: SV('<path d="M7 34V14M33 34V12" stroke="#6b4a32" stroke-width="2"/><path d="M7 8l-5 12h10zM33 6l-5 12h10z" fill="#3b6439" stroke="#2b2118"/><path d="M7 12Q20 21 33 10" fill="none" stroke="#4a4849" stroke-width="1.3"/><path d="M20 16.5V30" stroke="#4a4849" stroke-dasharray="1.5 1.5"/>'),
  mast: SV('<path d="M20 5L13 36M20 5L27 36M15.5 26h9M17 18h6M18.5 11h3M15.5 26L23 18M17 18l4.5 -7" fill="none" stroke="#4a4849" stroke-width="1.5"/><path d="M6 7h28" stroke="#2b2118" stroke-width="2"/><circle cx="20" cy="7" r="1.6" fill="#b5543c"/>'),
  none: SV('<rect x="9" y="12" width="22" height="18" rx="1.5" fill="none" stroke="#8b7a60" stroke-width="1.4" stroke-dasharray="3 2"/><path d="M14 12V9h4v3M22 12V9h4v3" fill="none" stroke="#8b7a60" stroke-dasharray="2 1.5"/>'),
  pack: SV('<rect x="8" y="12" width="24" height="19" rx="1.5" fill="#3c3d3f" stroke="#2b2118" stroke-width="1.6"/><rect x="13" y="8" width="4" height="4" fill="#a5452c" stroke="#2b2118"/><rect x="23" y="8" width="4" height="4" fill="#2f302c" stroke="#2b2118"/><rect x="11" y="18" width="18" height="7" fill="#d1a536" stroke="#2b2118"/>'),
};

// what a part adds, in a few words
export function partStat(slot, p) {
  if (slot === 'receiver') return `Sensitivity ×${p.sens}`;
  if (slot === 'antenna') return `Gain ×${p.gain}`;
  return p.hours ? `${p.hours} h without the line` : 'No reserve';
}

export function createRadioPage(app) {
  const el = $('radiopage');
  let built = false, key = '', unread = 0, drag = null, shown = { needle: -1, meter: 0 };

  const isOpen = () => !el.hidden;
  function open() { app.closePages('radio'); el.hidden = false; unread = 0; key = ''; build(); update(); app.syncButtons(); }
  function close() { el.hidden = true; app.syncButtons(); }
  function toggle() { if (isOpen()) close(); else open(); }
  const isOn = () => radioOn(app.world) && !away(app.world);
  const known = (w, s) => {
    const r = w.radio || {};
    if (s.far) return !!(r.found && r.found[s.id]);
    return (r.heard || []).some((e) => e.lines.some((l) => l.from === FROM[s.id]));
  };

  function setFreq(f) { tune(app.world, f); }
  // ---------- input: drag the knob, scroll the dial, click the scale, nudge buttons ----------
  el.addEventListener('pointerdown', (e) => {
    const k = e.target.closest('.knob');
    if (k) { drag = { y: e.clientY, x: e.clientX, f: tunedTo(app.world) }; k.setPointerCapture(e.pointerId); e.preventDefault(); return; }
    const sc = e.target.closest('.scale');
    if (sc) { const r = sc.getBoundingClientRect(); setFreq(BAND[0] + ((e.clientX - r.left) / r.width) * SPAN); }
  });
  el.addEventListener('pointermove', (e) => {
    if (!drag) return;
    setFreq(drag.f + ((e.clientX - drag.x) - (e.clientY - drag.y)) * 0.006);
  });
  el.addEventListener('pointerup', () => { drag = null; });
  el.addEventListener('wheel', (e) => {
    if (!e.target.closest('.set')) return;
    e.preventDefault();
    setFreq(tunedTo(app.world) + (e.deltaY < 0 ? 1 : -1) * (e.shiftKey ? 0.1 : 0.01));
  }, { passive: false });
  el.addEventListener('click', (e) => {
    if (e.target.closest('[data-close]')) return close();
    const n = e.target.closest('[data-nudge]');
    if (n) setFreq(tunedTo(app.world) + +n.dataset.nudge);
    const ft = e.target.closest('[data-fit]');
    if (ft) { const [slot, id] = ft.dataset.fit.split('|'); if (fitPart(app.world, slot, id)) { app.toast(`Fitted: ${part(slot, id).name}`); key = ''; } return; }
    const pt = e.target.closest('[data-part]');
    if (pt) { const [slot, id] = pt.dataset.part.split('|'); focus = focus && focus.slot === slot && (focus.id ?? '') === id ? null : { slot, id: id || null }; key = ''; }
    const j = e.target.closest('[data-jump]');
    if (j) setFreq(+j.dataset.jump);
  });

  function build() {
    if (built) return;
    built = true;
    let ticks = '', labels = '';
    for (let f = BAND[0]; f <= BAND[1] + 1e-9; f += 0.25) {
      const major = Math.abs(f - Math.round(f)) < 1e-9, x = pct(f).toFixed(2);
      ticks += `<line x1="${x}" x2="${x}" y1="0" y2="${major ? 10 : 5}" />`;
      if (major) labels += `<span style="left:${x}%">${f}</span>`;
    }
    el.innerHTML = `<div class="rhead"><h2>${icon('radio')} The radio</h2><span class="sub">${SET_NAME}, the hunters' old set, on the table by the fuse box</span><span class="sp"></span><button class="x" data-close aria-label="Close">×</button></div>
<div class="rbody">
  <div class="set">
    <div class="grille" aria-hidden="true"><span class="brand">Radionette</span><span class="model">Kurér</span><div class="bands"><span>LANG</span><span>MELLOM</span><span>FISKE</span><span class="on">KORT</span></div></div>
    <div class="face">
      <div class="window">
        <div class="scale" title="Click to tune here">
          <svg viewBox="0 0 100 10" preserveAspectRatio="none" class="ticks">${ticks}</svg><div class="nums">${labels}</div>
          <div class="marks"></div>
          <div class="needle"></div>
          <span class="unit">MHz</span>
        </div>
      </div>
      <div class="controls">
        <div class="lamps"><span class="lamp red" title="Static, or nothing"></span><span class="lamp green" title="A clear signal"></span><small>Signal</small></div>
        <div class="meter"><svg viewBox="0 0 60 34"><path d="M6 30A26 26 0 0 1 54 30" fill="none" stroke="#2b2118" stroke-width="1.2"/><path d="M42 12.5A26 26 0 0 1 54 30" fill="none" stroke="#5d7f39" stroke-width="3"/><path d="M6 30A26 26 0 0 1 14 13" fill="none" stroke="#a5452c" stroke-width="3"/><line class="mneedle" x1="30" y1="30" x2="30" y2="7" stroke="#2b2118" stroke-width="1.4"/><circle cx="30" cy="30" r="2.4" fill="#2b2118"/></svg><small>Strength</small></div>
        <div class="tuner">
          <button data-nudge="-0.1" title="Down 0.1 MHz">«</button><button data-nudge="-0.01" title="Down 0.01 MHz">‹</button>
          <div class="knob" title="Drag, or scroll over the set, to tune (Shift: faster)"><i></i></div>
          <button data-nudge="0.01" title="Up 0.01 MHz">›</button><button data-nudge="0.1" title="Up 0.1 MHz">»</button>
        </div>
      </div>
      <div class="readout"><b class="freq"></b><span class="what"></span><p class="hear"></p></div>
    </div>
  </div>
  <div class="cols">
    <section class="bay"></section>
    <section class="range"></section>
    <section class="log"><h3>${icon('book')} Logbook <span class="cnt"></span></h3><div class="entries"></div></section>
  </div>
</div>`;
  }

  // ---------- the set's insides: one slot per component, and what could go in it ----------
  let focus = null; // { slot, id } of the part under inspection
  const km = (v) => `${Math.round(v / 5) * 5} km`;
  function tile(slot, p, k, big) {
    const fitted = (k[slot] ?? null) === p.id, empty = p.id == null;
    const cls = `${big ? 'slot' : 'ghost'} ${fitted ? 'fit' : ''} ${empty ? 'empty' : ''} ${focus && focus.slot === slot && focus.id === p.id ? 'sel' : ''}`;
    const inStore = !fitted && p.item && stored(app.world, p.item) >= 1; // bought or found: ready to fit
    return `<button class="${cls} ${inStore ? 'have' : ''}" data-part="${slot}|${p.id ?? ''}" title="${esc(p.name)}${inStore ? ' (in store)' : ''}">${partArt(p.id ?? 'none')}${!fitted && !empty ? `<i class="lk">${icon(inStore ? 'wrench' : 'lock')}</i>` : ''}</button>`;
  }
  function bayHtml(w) {
    const k = kitOf(w), on = isOn(), wired = w.derived && w.derived.wire && w.derived.wire.radios && w.derived.wire.radios.length;
    const k1 = slotIndex(w.clock.min) + 1, next = Math.floor(k1 / 2) * 1440 + SLOTS[k1 % 2] * 60, inMin = next - w.clock.min;
    const status = away(w) ? 'Nobody home' : on ? 'On, listening' : wired ? 'No power on the line' : 'Not hooked up';
    const rows = ['receiver', 'antenna', 'battery'].map((slot) => {
      const cur = part(slot, k[slot]), i = PARTS[slot].indexOf(cur), later = PARTS[slot].slice(i + 1);
      return `<div class="brow"><span class="slab">${SLOT_NAMES[slot]}</span>${tile(slot, cur, k, true)}
<div class="bname"><b>${esc(cur.name)}</b><span class="chip ${cur.id == null ? 'bad' : ''}">${partStat(slot, cur)}</span></div>
${later.length ? `<span class="arr">›</span><div class="ghosts">${later.map((p) => tile(slot, p, k, false)).join('')}</div>` : ''}</div>`;
    }).join('');
    const f = focus && PARTS[focus.slot].find((p) => (p.id ?? '') === (focus.id ?? ''));
    let detail = '<p class="hint">Click a part to look at it. Locked parts are what this set could take, once found.</p>';
    if (f) {
      const fitted = (k[focus.slot] ?? null) === f.id;
      const kit2 = { ...k, [focus.slot]: f.id }, dayMin = Math.floor(w.clock.min / 1440) * 1440;
      const d = reachKm(w, { kit: kit2, min: dayMin + 12 * 60 }), n = reachKm(w, { kit: kit2, min: dayMin + 23 * 60 });
      const effect = focus.slot === 'battery' ? (f.hours ? `Listens ${f.hours} h on its own` : 'Nothing when the line is dead') : `Reach ${km(d)} by day, ${km(n)} after dark`;
      const inStore = !fitted && f.item && stored(w, f.item) >= 1;
      const pack = focus.slot === 'battery' && fitted && f.hours ? ` Charge: ${Math.round(w.radio.pack || 0)} of ${f.hours} h.` : '';
      detail = `<div class="dt"><b>${esc(f.name)}</b><span class="tag ${fitted || inStore ? 'ok' : 'lock'}">${fitted ? 'Fitted' : inStore ? 'In store' : f.id == null ? '' : `${icon('lock')} Not found yet`}</span></div><p>${esc(f.note)}${esc(pack)}</p><p class="eff">${fitted ? effect : `With this: ${effect[0].toLowerCase()}${effect.slice(1)}`}</p>${inStore ? `<button class="act fit" data-fit="${focus.slot}|${f.id}">${icon('wrench')} Fit it to the set</button>` : ''}`;
    }
    return `<h3>${icon('wrench')} The set</h3>
<div class="pwr ${on ? 'on' : 'off'}"><i class="led"></i><b>${status}</b><span>${icon('bolt')}${TYPES.radio.power} W, mains</span><span>${icon('radio')}Next ${fmtClock(next)} · in ${Math.floor(inMin / 60)} h ${String(Math.round(inMin % 60)).padStart(2, '0')}</span></div>
<div class="rows">${rows}</div><div class="detail">${detail}</div>`;
  }

  // ---------- range: the cabin at the middle, what the set can reach, the stations Elias knows ----------
  const R = 92, LOG0 = Math.log10(10), LOG1 = Math.log10(2000);
  const rad = (v) => R * Math.max(0, (Math.log10(Math.max(10, v)) - LOG0) / (LOG1 - LOG0));
  const GCOL = { clear: '#5d7f39', fair: '#b3801f', weak: '#a5452c', none: '#8b7a60' };
  function rangeHtml(w) {
    const dayMin = Math.floor(w.clock.min / 1440) * 1440, now = reachKm(w), d = reachKm(w, { min: dayMin + 12 * 60 }), n = reachKm(w, { min: dayMin + 23 * 60 });
    const k = kitOf(w), fp = focus && focus.slot !== 'battery' && (k[focus.slot] ?? null) !== focus.id ? { ...k, [focus.slot]: focus.id } : null;
    const pre = fp ? reachKm(w, { kit: fp }) : 0;
    const ring = (v, label) => `<circle r="${rad(v).toFixed(1)}" class="ring"/><text y="${(-rad(v) + 9).toFixed(1)}" class="rl">${label}</text>`;
    let mtn = '';
    for (let a = 0; a < 360; a += 24) { const r0 = rad(320), x = Math.sin(a * Math.PI / 180) * r0, y = -Math.cos(a * Math.PI / 180) * r0; mtn += `<path d="M${(x - 4).toFixed(1)} ${(y + 2.5).toFixed(1)}l4 -5 4 5" class="mt"/>`; }
    const dots = STATIONS.filter((s) => known(w, s) && onAirYet(w, s)).map((s) => {
      const g = gradeOf(stationStrength(w, s)), r0 = rad(s.km), a = s.bearing * Math.PI / 180, x = Math.sin(a) * r0, y = -Math.cos(a) * r0;
      return `<g class="st" data-jump="${s.freq}"><title>${esc(s.name)} · ${s.km} km · ${GRADE[g]} now</title><circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="4.2" fill="${GCOL[g]}"/><text x="${(x + 6).toFixed(1)}" y="${(y + 3).toFixed(1)}" class="sl">${s.far ? '?' : esc(s.name.split(' ')[0])}</text></g>`;
    }).join('');
    return `<h3>${icon('map')} Range</h3>
<svg viewBox="-104 -104 208 208" class="rmap">
  <circle r="${R + 6}" class="sea"/>
  <circle r="${rad(n).toFixed(1)}" class="night"/><circle r="${rad(d).toFixed(1)}" class="day"/>
  <circle r="${rad(now).toFixed(1)}" class="now"/>${pre ? `<circle r="${rad(pre).toFixed(1)}" class="pre"/>` : ''}
  ${ring(50, '50 km')}${ring(200, '200 km')}${ring(800, '800 km')}${mtn}
  <path d="M0 -${R + 3}l-3 6h6z" class="n"/><text y="-${R - 9}" class="rl">N</text>
  <path d="M-5 3v-5l5 -4 5 4v5z" class="cab"/>
  ${dots}
</svg>
<div class="rleg"><span><i class="sw day"></i>Day ${km(d)}</span><span><i class="sw night"></i>Dark ${km(n)}</span><span><b>Now ${km(now)}</b></span>${pre ? `<span class="prel">With it: ${km(pre)}</span>` : ''}</div>
<p class="rnote">The valley, the next valleys, then the mountains. Past them, only a better aerial reaches.</p>`;
  }
  function logHtml(w) {
    const r = w.radio;
    if (!r || !r.alive) return '<p class="open">The set is dead. Nothing written yet.</p>';
    if (!r.heard.length && !r.missed) return '<p class="open">Nothing written down yet. The next broadcast goes in here.</p>';
    return `${[...r.heard].reverse().map((e, i) => `<div class="bc ${i < unreadShown ? 'new' : ''}"><span class="when">Day ${e.day} · ${esc(e.time)}</span>${e.lines.map((l) => `<p><i>${esc(l.from)}</i><br>${esc(l.text)}</p>${l.note ? `<p class="note">${esc(l.note)}</p>` : ''}`).join('')}</div>`).join('')}`;
  }
  let unreadShown = 0;

  // ---------- the live dial ----------
  function onAir(w, sig) { // what is being said right now on this station, just after a broadcast
    if (!sig.station || !sig.readable) return '';
    const last = (w.radio.heard || []).at(-1), h = (w.clock.min % 1440) / 60;
    const live = last && SLOTS.some((s) => h >= s && h < s + 0.34) && Math.floor(w.clock.min / 1440) + 1 === last.day;
    const line = live && last.lines.find((l) => l.from === FROM[sig.station.id]);
    return line ? `“${line.text}”` : '';
  }
  function frame() {
    const w = app.world, f = tunedTo(w), on = isOn(), sig = signalAt(w, f);
    el.classList.toggle('dead', !on);
    const needle = pct(f);
    if (needle !== shown.needle) { el.querySelector('.needle').style.left = `${needle}%`; el.querySelector('.knob i').style.transform = `rotate(${(f - BAND[0]) * 140}deg)`; shown.needle = needle; }
    const jit = on ? (Math.random() - 0.5) * (sig.grade === 'clear' ? 0.03 : 0.12) : 0;
    const v = on ? Math.max(0, Math.min(1, sig.strength + jit + (sig.grade === 'none' ? Math.random() * 0.06 : 0))) : 0;
    shown.meter += ((v) - shown.meter) * 0.25;
    el.querySelector('.mneedle').setAttribute('transform', `rotate(${(-62 + shown.meter * 124).toFixed(1)} 30 30)`);
    el.querySelector('.lamp.red').classList.toggle('lit', on && !sig.readable);
    el.querySelector('.lamp.green').classList.toggle('lit', on && sig.readable);
    el.querySelector('.lamp.green').classList.toggle('flicker', on && sig.grade === 'fair');
    // the readout changes only when what you hear changes
    const r = w.radio || {};
    if (on && sig.station && sig.station.far && sig.grade !== 'none' && !(r.found && r.found[sig.station.id])) { (r.found ||= {})[sig.station.id] = true; key = ''; }
    const air = on ? onAir(w, sig) : '';
    const rk = `${f}|${on}|${sig.grade}|${sig.station && sig.station.id}|${air}`;
    if (rk !== shown.read) {
      shown.read = rk;
      el.querySelector('.freq').textContent = `${f.toFixed(2)} MHz`;
      el.querySelector('.what').innerHTML = !on ? 'Dead' : `${sig.station && sig.readable ? esc(sig.station.name) : sig.station ? 'Something there' : 'Static'} · <span class="g ${sig.grade}">${GRADE[sig.grade]}</span>`;
      el.querySelector('.hear').textContent = !on ? (away(w) ? 'Nobody is home to listen.' : 'No power. The dial is dark and the speaker is silent.')
        : air || (sig.station && (sig.readable || sig.station.far) ? sig.station.idle : sig.station ? `${STATIC[2]} A signal, but too weak to read.` : STATIC[Math.floor(f * 37) % 2 ? 0 : 3]);
    }
  }

  function update() {
    const w = app.world;
    $('radiobtn').classList.toggle('unread', unread > 0 && !isOpen());
    if (!isOpen()) return;
    frame();
    const r = w.radio || {};
    const k = `${(r.heard || []).length}|${r.missed}|${isOn()}|${Math.floor(w.clock.min / 10)}|${JSON.stringify(kitOf(w))}|${JSON.stringify(r.found || {})}|${PARTS.antenna.concat(PARTS.battery).map((p) => (p.item ? stored(w, p.item) : 0)).join(',')}`;
    if (k === key) return;
    key = k;
    el.querySelector('.marks').innerHTML = STATIONS.filter((s) => known(w, s)).map((s) => `<button class="mk ${s.far ? 'far' : ''}" style="left:${pct(s.freq)}%" data-jump="${s.freq}" title="${esc(s.far ? `${s.name}, ${s.freq} MHz` : `${s.name}, ${s.freq} MHz`)}">${s.far ? '?' : esc(s.name.split(' ')[0])}</button>`).join('');
    el.querySelector('.bay').innerHTML = bayHtml(w);
    el.querySelector('.range').innerHTML = rangeHtml(w);
    const ent = el.querySelector('.entries'), top = ent.scrollTop;
    ent.innerHTML = logHtml(w);
    el.querySelector('.log .cnt').textContent = `${(r.heard || []).length} heard${r.missed ? ` · ${r.missed} missed` : ''}`;
    ent.scrollTop = top;
  }

  return {
    open, close, toggle, isOpen, update,
    heard() { if (!isOpen()) { unread++; unreadShown = unread; } else { unreadShown = 1; key = ''; } },
  };
}

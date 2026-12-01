// The book: Elias's notebook as pages (the Plan, Strangers; the radio logbook lives on the radio page), opened on purpose.
// It looks like the thing itself: ruled paper, a margin, a cloth spine, his handwriting, boxes he ticks.
// Reads world.notes, world.radio, world.moments. Radio talk itself goes through the dialogue box (ui/dialogue.js).
import { $, esc } from './dom.js';
import { icon } from './icons.js';
import { GOALS, PLAN, CHAPTERS, chapterOf, openGoals, isDone, planDone, devComplete } from '../notebook.js';
import { SKILL } from '../skills.js';
import { ROSTER, DRIFTER, memOf, labelOf, OUTCOME_TEXT } from '../strangers.js';

export function createNotebook(app) {
  const el = $('book');
  let tab = 'plans', key = '';

  el.addEventListener('click', (e) => {
    const t = e.target.closest('button');
    if (!t) return;
    if (t.dataset.tab) tab = t.dataset.tab;
    if (t.dataset.close != null) return close();
    if (t.dataset.dev) { devComplete(app.world, t.dataset.dev); app.toast('Done (dev)'); }
    key = '';
    update();
  });
  const isOpen = () => !el.hidden;
  function open(t) { if (t === 'radio') return app.radio.open(); if (t) tab = t; app.closePages('book'); el.hidden = false; key = ''; update(); app.syncButtons(); }
  function close() { el.hidden = true; app.syncButtons(); }
  function toggle() { if (isOpen()) close(); else open(); }

  // a box drawn by hand, ticked in pen when done
  const box = (on) => `<svg class="cb" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 5.2 L19.4 4.1 L19.9 19.6 L4.5 19.9 Z" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/>${on ? '<path d="M7 12.6 L10.4 16.6 L21.5 2.8" fill="none" stroke="#2f4f86" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>' : ''}</svg>`;
  const GOAL = Object.fromEntries(GOALS.map((g) => [g.id, g]));
  function plans(w) {
    const openList = openGoals(w), open = new Set(openList.map((g) => g.id)), first = openList[0] && openList[0].id, dev = !$('devbar').hidden;
    const item = (it) => {
      const done = planDone(w, it) || it.steps.every((id) => isDone(w, id)), active = !done && it.steps.some((id) => open.has(id));
      const steps = active ? it.steps.map((id) => {
        const g = GOAL[id];
        if (isDone(w, id)) return `<li class="done">${esc(g.title)}</li>`;
        if (!open.has(id)) return `<li class="later">${esc(g.title)}</li>`;
        return `<li class="now"><b>${esc(g.title)}</b><span class="why">${esc(g.why)}</span>${id === first ? `<span class="how">${esc(g.hint)}</span>` : ''}${dev ? `<button class="mini" data-dev="${id}">Complete (dev)</button>` : ''}</li>`;
      }).join('') : '';
      return `<div class="pi ${done ? 'done' : ''} ${active ? 'active' : ''}"><div class="pr">${box(done)}<span class="pt">${esc(it.title)}</span>${it.skill ? `<span class="xp" title="What finishing it teaches him">${esc(SKILL[it.skill].name)} +${it.xp}</span>` : ''}</div>${steps ? `<ul>${steps}</ul>` : ''}</div>`;
    };
    // chapter by chapter; the ones ahead show only their heading until he gets there
    const now = chapterOf(w);
    const chapters = CHAPTERS.map((ch) => ch.n > now
      ? `<h3 class="chap later">${esc(ch.title)}<span>Comes later.</span></h3>`
      : `<h3 class="chap">${esc(ch.title)}<span>${esc(ch.sub)}</span></h3>${PLAN.filter((it) => it.chapter === ch.n).map(item).join('')}`).join('');
    return `<h2 class="ph">Plan</h2><p class="open">I need a plan to survive.</p>${chapters}`;
  }
  function people(w) { // everyone who has come up the path: what Elias knows, in his words
    const known = [...ROSTER, DRIFTER].filter((r) => memOf(w, r.id).visits || memOf(w, r.id).seen);
    if (!known.length) return '<p class="open">Nobody has come up the path. Yet.</p>';
    return known.map((r) => {
      const m = memOf(w, r.id), name = labelOf(w, r.id);
      return `<div class="bc"><span class="when">${esc(name)}</span>${m.seen ? `<p class="note">${esc(r.note)}</p>` : ''}<p>${m.visits} visit${m.visits === 1 ? '' : 's'}${m.outcome ? `; last time ${esc(OUTCOME_TEXT[m.outcome] || m.outcome)}` : ''}.${m.took.length ? ` Took: ${esc([...new Set(m.took)].join(', '))}.` : ''}${m.helped ? ` Helped ${m.helped}×.` : ''}${m.turnedAway ? ` Sent away ${m.turnedAway}×.` : ''}</p></div>`;
    }).join('');
  }
  function update() {
    const w = app.world;
    if (!isOpen()) return;
    const k = `${tab}|${w.notes ? Object.keys(w.notes.done).length : 0}|${w.notes && w.notes.plan ? Object.keys(w.notes.plan).length : 0}|${$('devbar').hidden}|${JSON.stringify(w.strangers || {})}`;
    if (k === key) return;
    key = k;
    const T = (id, label, ic) => `<button class="tab ${tab === id ? 'on' : ''}" data-tab="${id}">${icon(ic)} ${label}</button>`;
    el.innerHTML = `<div class="tabs">${T('plans', 'Plan', 'flag')}${T('people', 'Strangers', 'stranger')}<span class="sp"></span><button class="x" data-close aria-label="Close">×</button></div>
<div class="pgbody">${tab === 'plans' ? plans(w) : people(w)}</div>`;
  }

  return {
    open, close, toggle, isOpen, update,
    take(moments) { // world.moments: goals reached, broadcasts heard, firsts
      for (const m of moments) {
        if (m.kind === 'radio-first' || m.kind === 'radio') app.radio.heard(); // the words themselves come through the dialogue box
        key = '';
      }
    },
  };
}

// The night's waking card, which pauses the game: the bell, a dog, a sound in the house: go out with a
// lamp, shout from the window, or lie still. Meeting a desperate stranger is a conversation in the
// dialogue box now (encounterTalk in strangers.js).
import { $, esc } from './dom.js';
import { fmtClock } from '../clock.js';
import { wakePending, encounterOpen, respondWake, encounterTalk } from '../strangers.js';
import { say, talkOf } from '../dialogue.js';

export function createEncounter(app) {
  const el = $('wake');
  let shown = '';

  el.addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    const w = app.world;
    if (b.dataset.wake) {
      respondWake(w, b.dataset.wake);
      app.setSpeed(b.dataset.wake === 'out' ? 1 : app.state.lastSpeed || 1); // going out: watch it at normal speed
    }
    el.hidden = true;
    shown = '';
  });

  function wakeCard(w) {
    const k = w.night.wake;
    return `<p class="tag">${fmtClock(k.min)} · woken</p><h2>${esc(k.text)}</h2>
<p class="sub">Someone is ${esc(k.where)}.</p>
<div class="opts">
  <button data-wake="out"><b>Go out with a lamp</b><em>See who it is. It costs sleep.</em></button>
  <button data-wake="shout"><b>Shout from the window</b><em>Most people run. Not everyone.</em></button>
  <button data-wake="still"><b>Lie still and listen</b><em>Keep your rest. Let it play out.</em></button>
</div>`;
  }
  return {
    update() {
      const w = app.world;
      if (encounterOpen(w) && !talkOf(w).some((c) => c.choices && c.choices[0].action === 'encounter')) say(w, encounterTalk(w), { next: true }); // a save from before the dialogue box
      const which = wakePending(w) ? `wake${w.night.wake.min}` : '';
      if (which === shown) return;
      shown = which;
      if (!which) { el.hidden = true; return; }
      el.innerHTML = wakeCard(w);
      el.hidden = false;
      app.setSpeed(0);
    },
  };
}

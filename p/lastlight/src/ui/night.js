// The night, as the player sees it: the bedtime card (how the evening feels, and one choice: the lamps), the dark screen while everyone sleeps,
// and the morning report.
import { away } from '../trips.js';
import { $, esc } from './dom.js';
import { icon } from './icons.js';
import { hourOf, dayOf, fmtClock } from '../clock.js';
import { inventory } from '../world.js';
import { order, JOBS } from '../sim.js';
import { repWord, nightOf } from '../night.js';
import { exposure } from '../exposure.js';
import { ITEMS } from '../items.js';
import { CROPS, CAUSES, healthWord } from '../food.js';
import { OUTCOME_TEXT, encounterOpen, wakePending } from '../strangers.js';
import { outsideLoot } from '../strangers.js';
import { TYPES } from '../types.js';
import { roomTemp, outdoorTemp } from '../climate.js';
import { roomAt, tileOf } from '../world.js';
import { nextGoal } from '../notebook.js';
import { frostKnown } from '../radio.js';

const EV_ICON = { farm: 'leaf', theft: 'hand', alarm: 'alert', night: 'stranger', sleep: 'zzz', bell: 'radio', health: 'heart' };
const f1 = (n) => (Math.round(n * 10) / 10).toFixed(1);

export function createNight(app) {
  const card = $('bedtime'), veil = $('veil'), rep = $('report');
  let dismissed = 0, cardKey = '', shown = null;

  card.addEventListener('click', (e) => {
    const p = app.world.objects.find((o) => o.type === 'pawn');
    if (e.target.closest('[data-bed]')) {
      const bed = app.world.objects.find((o) => o.type === 'bed' && !o.bp);
      if (p && bed) order(app.world, p, JOBS.sleep(bed));
      dismissed = dayOf(app.world.clock.min);
    }
    if (e.target.closest('[data-later]')) dismissed = dayOf(app.world.clock.min);
    if (e.target.closest('[data-lamps]')) { const n = app.world.night, tonight = nightOf(app.world.clock.min); n.lampsOut = n.lampsOut === tonight ? null : tonight; cardKey = ''; }
  });
  veil.addEventListener('click', (e) => {
    if (!e.target.closest('[data-wake]')) return;
    for (const p of app.world.objects.filter((o) => o.type === 'pawn' && o.asleep)) { p.asleep = false; p.job = null; p.queue = []; }
    app.toast('You shook him awake. He will go back to bed when he is tired.');
  });
  rep.addEventListener('click', (e) => {
    if (!e.target.closest('[data-done]')) return;
    rep.hidden = true;
    if (app.world.night.report) app.world.night.report.seen = true;
    app.setSpeed(app.state.lastSpeed || 1);
  });

  // The bedtime card: not a checklist but how the evening feels, in Elias's words. The few things that
  // matter most tonight, picked from what the road can see and hear and how ready the house is.
  const WORDS = ['no', 'one', 'two', 'three', 'four', 'five', 'six'];
  function bedtime(w) {
    const e = exposure(w), inv = inventory(w), p = w.objects.find((o) => o.type === 'pawn');
    const lines = []; // [weight, text]
    const lamps = w.power.wiredLamps > 0, out = w.night.lampsOut === nightOf(w.clock.min);
    if (lamps && out) lines.push([5, 'The lamps are out. From the road, the cabin could be empty.']);
    else if (e.windows >= 1) lines.push([4 + e.windows, `Lamplight shows in ${WORDS[Math.min(6, Math.round(e.windows))]} window${Math.round(e.windows) === 1 ? '' : 's'}. From the road it is the only light for miles.`]);
    if (e.smoke > 0.35) lines.push([3 + 4 * e.smoke, 'Smoke hung over the trees most of the afternoon.']);
    if (e.noise > 0.35) lines.push([3 + 4 * e.noise, 'There was a lot of noise today. Sound carries up here.']);
    if (w.night.rep >= 2) lines.push([7, 'Someone did well here not long ago. They will have told someone.']);
    else if (w.night.rep >= 1) lines.push([5, 'Word is getting around.']);
    const loose = outsideLoot(w);
    if (loose.length) { const it = loose[0].inv.items[0]; lines.push([4, `The ${ITEMS[it.id].name.toLowerCase()} is lying out in the open.`]); }
    if (!w.objects.some((o) => TYPES[o.type].alarm && !o.bp) && dayOf(w.clock.min) >= 3) lines.push([3, 'Nothing on the path would wake me.']);
    if (w.objects.some((o) => o.type === 'tracks')) lines.push([6, 'The footprints from last night are still out there.']);
    const bed = w.objects.find((o) => o.type === 'bed' && !o.bp), room = bed && roomAt(w, ...tileOf(bed.x, bed.y));
    if (room && roomTemp(w, room) < 8) lines.push([6, 'It will be a cold night in here.']);
    if (inv.food.days < 1.5) lines.push([7, 'There is almost nothing left to eat.']);
    if (w.radio && w.radio.alive && !w.power.radio) lines.push([6, 'The radio is silent. If anyone calls tonight, I will not hear it.']);
    if (p && p.health < 0.6) lines.push([6, 'I am not well.']);
    const pick = lines.sort((a, b) => b[0] - a[0]).slice(0, 3).map((l) => l[1]);
    const feel = e.total >= 70 ? 'Too many people know about this place.' : e.total >= 45 ? 'The clearing feels watched.' : e.total < 18 ? 'The valley is quiet tonight.' : '';
    const sky = { clear: 'Clear', cloudy: 'Overcast', rain: 'Light rain', downpour: 'Heavy rain' }[w.weather.kind] || 'Still';
    return { head: `${fmtClock(w.clock.min)} · ${sky}, ${Math.round(outdoorTemp(w))} °C`, pick, feel, lamps, out };
  }

  // every morning ends on a hook: what Elias means to do today
  function hook(w) {
    const g = nextGoal(w);
    const r = w.radio;
    const radio = r && r.alive ? (w.power.radio ? ' The radio speaks at eight.' : ' The radio has no power: I will miss the morning broadcast.') : '';
    const n = frostKnown(w);
    const frost = n === 0 ? ' Frost tonight: whatever is planted and young will die unless I harvest it.' : n === 1 ? ' Frost tomorrow night. The garden has a day.' : '';
    const text = g ? `${g.title}. ${g.why}${radio}${frost}` : frost.trim();
    return text ? `<div class="rsec"><h3>Today</h3><p class="quiet">${esc(text)}</p></div>` : '';
  }
  function visitors(r) {
    const rows = (r.visitors || []).map((v) => `<div class="ev night"><span>who</span>${esc(v.label[0].toUpperCase() + v.label.slice(1))}: ${esc(OUTCOME_TEXT[v.outcome] || v.outcome)}${v.gave && v.gave.length ? ` (with ${esc(v.gave.map((g) => g.name.toLowerCase()).join(', '))})` : ''}</div>`);
    if (r.woke) rows.push(`<div class="ev alarm"><span>woke</span>${esc({ bell: 'The bell', dog: 'A dog', inside: 'A sound in the house' }[r.woke.cause])}. ${esc({ out: 'Went out with a lamp.', shout: 'Shouted from the window.', still: 'Lay still and listened.' }[r.woke.choice] || '')}</div>`);
    if (r.met) rows.push(`<div class="ev night"><span>met</span>${esc(r.met.who)}: ${esc({ let: 'let her go with it', give: 'gave food instead', send: 'sent away' }[r.met.choice] || '')}</div>`);
    if (r.tracks && r.tracks.length) rows.push(`<div class="ev"><span>tracks</span>${esc(r.tracks.join('; '))}. Still there this morning.</div>`);
    return rows.length ? `<div class="rsec"><h3>In the night</h3>${rows.join('')}</div>` : '';
  }
  // one line per field: how it is, and why when it struggles
  function garden(r) {
    const rows = (r.garden || []).map((f) => {
      const name = CROPS[f.crop].name, state = f.ready ? `${f.ready} bed${f.ready > 1 ? 's' : ''} ready to harvest` : `${healthWord(f.health)}${f.cause && f.health < 85 ? `, ${CAUSES[f.cause].word}` : ''} · ready in about ${f.days} days`;
      return `<div class="ev ${f.health < 40 ? 'theft' : 'farm'}"><span>${f.health}%</span>${esc(name)} (${f.beds} bed${f.beds > 1 ? 's' : ''}): ${esc(state)}</div>`;
    });
    return rows.length ? `<div class="rsec"><h3>The garden</h3>${rows.join('')}</div>` : '';
  }
  function reportHtml(r, w) {
    const name = esc(r.who);
    const events = r.events.filter((e) => !/woke up$/.test(e.text) || r.interrupted);
    const b = r.before, a = r.after;
    const mats = Object.keys(a.materials).filter((k) => a.materials[k] !== b.materials[k]).map((k) => `${k} ${b.materials[k]} → ${a.materials[k]}`);
    return `<div class="rhead"><p class="tag">Morning report</p><h2>Day ${r.day}</h2><p class="sub">${name} slept ${fmtClock(r.from)}–${fmtClock(r.to)} · ${r.interrupted ? 'woken in the night' : 'slept through'} · rest ${Math.round(r.rest.from * 100)}% → ${Math.round(r.rest.to * 100)}%</p></div>
<div class="rsec"><h3>During the night</h3>${events.length ? events.map((e) => `<div class="ev ${e.kind}"><span>${e.time}</span>${esc(e.text)}</div>`).join('') : '<p class="quiet">A quiet night. Wind, the stream, nothing else.</p>'}</div>
${visitors(r)}
${garden(r)}
<div class="rsec"><h3>Missing</h3>${r.stolen.length ? r.stolen.map((s) => `<div class="ev theft"><span>gone</span>${esc(s.name)}${s.qty > 1 ? ` ×${Math.round(s.qty)}` : ''}</div>`).join('') : '<p class="quiet">Nothing missing.</p>'}</div>
<div class="rgrid">
  <div><h3>Power</h3><p>${b.cap ? `Battery ${Math.round((b.battery / b.cap) * 100)}% → ${Math.round((a.battery / a.cap) * 100)}%` : 'No battery: the lamps ran straight off the line.'}${r.lightsOut ? '<br><b class="bad">The lights went out in the night.</b>' : ''}</p></div>
  <div><h3>Stores</h3><p>Food ${f1(b.food)} → ${f1(a.food)} days<br>Water ${b.water} → ${a.water} L${mats.length ? `<br>${esc(mats.join(', '))}` : ''}</p></div>
  <div><h3>Weather</h3><p>Coldest ${Math.round(r.coldest)} °C outside${r.slept_cold ? '<br><b class="bad">He slept cold.</b>' : ''}<br>Word on the road: ${esc(r.word)}</p></div>
</div>
${hook(w)}
<button class="act" data-done>Start the day</button>`;
  }

  return {
    update() {
      const { world: w, state } = app;
      const h = hourOf(w.clock.min), day = dayOf(w.clock.min);
      const p = w.objects.find((o) => o.type === 'pawn');
      // bedtime card
      const busy = w.objects.some((o) => o.type === 'stranger') || encounterOpen(w) || wakePending(w); // up in the night: no bedtime card
      const showCard = p && h >= 21 && h < 23.5 && !p.asleep && dismissed !== day && !(p.job && p.job.kind === 'sleep') && rep.hidden && !busy;
      if (showCard) {
        const b = bedtime(w);
        const k = JSON.stringify(b);
        if (k !== cardKey) {
          cardKey = k;
          card.innerHTML = `<div class="bh"><p class="tag">${esc(b.head)}</p><button class="x" data-later aria-label="Close">×</button></div>
<div class="mood">${b.pick.map((t) => `<p>${esc(t)}</p>`).join('') || '<p>A still evening. The stream, the wheel, nothing else.</p>'}${b.feel ? `<p class="feel">${esc(b.feel)}</p>` : ''}</div>
<div class="bb"><button class="act" data-bed>Go to bed</button>${b.lamps ? `<button class="act ghostbtn" data-lamps>${b.out ? 'Leave the lamps burning' : 'Put the lamps out tonight'}</button>` : ''}</div>`;
        }
      }
      card.hidden = !showCard;
      // the dark screen while everyone sleeps
      veil.classList.toggle('on', !!state.sleepFF);
      if (state.sleepFF) $('veilclock').textContent = fmtClock(w.clock.min);
      // the morning report
      const r = w.night.report;
      if (!away(w) && r && !r.seen && r !== shown) {
        shown = r;
        rep.innerHTML = reportHtml(r, w).replace(/<div class="ev( [a-z]+)?">/g, (m, k) => `${m}${icon(EV_ICON[(k || '').trim()] || 'check')}`);
        rep.hidden = false;
        app.setSpeed(0);
      }
    },
  };
}

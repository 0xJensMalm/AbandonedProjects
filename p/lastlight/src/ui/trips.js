import { $, esc } from './dom.js';
import { away, busKnown, tripReadiness, chooseTrip, revealTrip, continueTrip, journeyProgress, CHOICES } from '../trips.js';
import { JOBS, order } from '../sim.js';
import { fmtClock, dayOf } from '../clock.js';
import { ITEMS } from '../items.js';
import { itemIcon } from '../itemart.js';

import { atlasMarkup } from './atlas.js';
import { createAtlasCamera } from './atlas-camera.js';
const BUS = 'assets/expeditions/bus-encounter-v2.png';
// Coordinates follow the southwestern valley and the road on the authored map.
const ROUTE = [[165,870],[207,862],[245,839],[273,815],[304,796],[337,776],[373,769],[389,737],[409,708],[429,678],[438,650]];
const HOME = ROUTE[0], DEST = ROUTE.at(-1);
const stamp = min => `Day ${dayOf(min)} · ${fmtClock(min)}`;
const duration = min => `${Math.floor(Math.max(0,min)/60)}h ${Math.floor(Math.max(0,min)%60)}m`;
const paths = {
  home:'M3 11 12 3l9 8M5 10v11h14V10M10 21v-7h4v7',
  bus:'M5 17V5q7-4 14 0v12ZM5 11h14M8 5v6M16 5v6M8 17v3M16 17v3M7 14h2M15 14h2',
  clock:'M12 8v5l3 2M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0',
  walk:'M13 5a2 2 0 1 0 0-.1M9 21l3-7 4 7M7 13l3-5 4 1 3 4M12 9v5',
  lock:'M6 10h12v11H6ZM8 10V6a4 4 0 0 1 8 0v4M12 14v3',
  paper:'M5 2h10l4 4v16H5ZM14 2v5h5M8 11h8M8 15h7M8 18h4',
  tools:'m4 20 10-10M14 10c-4-4-1-8 3-7l-2 4 3 2 3-3c1 5-3 8-7 4M3 19l2 2',
  tent:'M2 20 12 3l10 17ZM8 20l4-8 4 8M12 3V1',
  dice:'M4 3h16v18H4ZM8 7h.1M16 7h.1M12 12h.1M8 17h.1M16 17h.1',
  pack:'M5 8h14v13H5ZM8 8V5h8v3M5 13h14M10 13v3h4v-3',
};
const icon = (name, cls='') => `<svg class="ex-icon ${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${paths[name]}"/></svg>`;
function position(progress) {
  const lengths=ROUTE.slice(1).map((p,i)=>Math.hypot(p[0]-ROUTE[i][0],p[1]-ROUTE[i][1]));
  let distance=lengths.reduce((a,b)=>a+b,0)*progress;
  for(let i=0;i<lengths.length;i++) {
    if(distance<=lengths[i]) { const f=distance/lengths[i]; return [ROUTE[i][0]+(ROUTE[i+1][0]-ROUTE[i][0])*f,ROUTE[i][1]+(ROUTE[i+1][1]-ROUTE[i][1])*f]; }
    distance-=lengths[i];
  }
  return DEST;
}
const items = reward => Object.entries(reward || {}).map(([id,n])=>`<div class="ex-item"><img src="${itemIcon(id)}" alt=""><span>${esc(ITEMS[id].name)}</span><b>×${n}</b></div>`).join('');

export function createTrips(app) {
  const el=$('journey');
  const camera=createAtlasCamera(el);
  let mapLocal=false;
  let open=false, selected=false, local=false, lastKey='', previousSpeed=1, fast=false, seenPhase='', previousFocus=null,lastPlanCheck=0;
  const travelling=()=>['outbound','camp','returning'].includes(app.world.trip?.phase);
  function show() {
    if(!open) { previousSpeed=app.state.speed; previousFocus=document.activeElement; }
    open=true;
    if(!travelling()) app.setSpeed(0);
    draw(true);
    el.querySelector('button')?.focus({preventScroll:true});
  }
  function close() {
    if(['choice','reveal'].includes(app.world.trip?.phase)) return;
    if(app.world.trip?.phase==='complete'&&!app.world.trip.seen) {
      app.world.trip.seen=true;app.save('autosave');previousSpeed=1;
    }
    if(away(app.world)) app.save('autosave');
    open=false; el.hidden=true;
    if(!travelling()) app.setSpeed(previousSpeed);
    previousFocus?.focus?.({preventScroll:true});
  }
  function mapMarkup(w) {
    const active=away(w), known=busKnown(w), route=selected||active, r=18, fs=28;
    const marker=(p,name,kind)=>`<g transform="translate(${p})" ${kind==='bus'?'data-bus role="button" tabindex="0" aria-label="Select abandoned bus"':''} class="ex-map-pin ${kind}"><g data-map-symbol><rect x="${-r*2}" y="${-r*2}" width="${r*4+fs*7}" height="${r*4}" fill="transparent"/><circle r="${r+3}"/><path transform="translate(${-r*.65},${-r*.65}) scale(${r*1.3/24})" d="${paths[kind]}"/><text x="${r+7}" y="4" font-size="${fs}">${name}</text></g></g>`;
    return `<div class="ex-map"><svg class="ex-atlas" viewBox="${camera.viewBox()}" tabindex="0" role="group" aria-describedby="atlas-help" aria-label="Map of the northern valleys, with the cabin and the abandoned bus">
      ${atlasMarkup()}
      ${route?`<polyline class="ex-route-halo" points="${ROUTE.map(p=>p.join(',')).join(' ')}"/><polyline class="ex-route" points="${ROUTE.map(p=>p.join(',')).join(' ')}"/>`:''}
      ${marker(HOME,'The cabin','home')}${known?marker(DEST,'Abandoned bus','bus'):''}
      <g class="ex-player" transform="translate(${active?position(journeyProgress(w)):HOME})"><g data-map-symbol><circle class="ex-pulse" r="${r+5}"/><circle r="${r*.8}"/><path transform="translate(${-r*.65},${-r*.65}) scale(${r*1.3/24})" d="${paths.walk}"/><text y="${-r-9}" font-size="${fs}" text-anchor="middle">Elias</text></g></g>
    </svg><div class="ex-map-title"><span>FIELD MAP / NORTHERN VALLEYS</span><strong>${local?'The Storvatn road':'Beyond the valley'}</strong></div>
    <div class="ex-map-zoom"><button data-map-out aria-label="Zoom out">−</button><button data-map-in aria-label="Zoom in">+</button><button data-zoom>${local?'Entire region':'First journey'}</button></div><span id="atlas-help" class="ex-map-help">Drag to explore · Scroll to zoom · Arrow keys to pan, + / − to zoom, 0 to reset</span>
    <div class="ex-map-key"><i></i> ${active?'Elias on the road':'Your current location'}${route?' <span>— Walking route</span>':''}</div></div>`;
  }
  function header(title,mode) {
    return `<header class="ex-header"><div class="ex-brand">${icon('walk')}<span>THE CLEARING <small>EXPEDITIONS</small></span></div><span class="ex-heading">${title}</span><div><time data-trip-clock>${stamp(app.world.clock.min)}</time>${!['choice','reveal'].includes(mode)?'<button class="ex-close" data-close aria-label="Close expedition">×</button>':''}</div></header>`;
  }
  function planning(w,r) {
    if(!selected) return `<aside class="ex-sidebar ex-intro"><span class="ex-eyebrow">A wider world</span><h1>Follow the road.</h1><p>Somewhere beyond these hills, people kept moving north.</p><div class="ex-rule"></div>${busKnown(w)?`<button class="ex-destination" data-bus><img src="${BUS}" alt="An abandoned red bus beside a lake"><span><small>DISCOVERED · TOR’S BROADCAST</small><b>Abandoned bus</b><em>Storvatn road · 6 hours on foot →</em></span></button><p class="ex-muted">Select the bus on the map to plan the journey.</p>`:'<p>Keep the radio running. A voice on the hunters’ channel may point the way.</p>'}</aside>`;
    const preparing=r.p?.job?.kind==='trip';
    return `<aside class="ex-sidebar"><img class="ex-place-image" src="${BUS}" alt="The red bus in a roadside ditch"><div class="ex-side-content"><span class="ex-eyebrow">Storvatn road</span><h1>Abandoned bus</h1><p>Tor saw an evacuation bus by the lake. Nobody inside. Papers scattered in the heather.</p><div class="ex-stats"><div>${icon('walk')}<b>6 hours</b><small>each way</small></div><div>${icon('tent')}<b>One night</b><small>away from home</small></div></div>
      <div class="ex-requirement">${icon('pack')}<span><b>1½ days of food · 4 L water</b><small>Collected before departure</small></span></div>
      <div class="ex-requirement ${r.security.ready?'ready':'warning'}">${icon('lock')}<span><b>${r.security.ready?'Indoor stores secured':'Cabin needs securing'}</b><small>${r.security.outside?`${r.security.outside} outdoor cache${r.security.outside===1?'':'s'} still exposed`:'No outdoor supplies left behind'}</small></span></div>
      <p class="ex-muted">Leave before noon. Return tomorrow around midday; a difficult search can delay you.</p>
      <p class="ex-status" role="status">${esc(preparing?'Elias is preparing his pack.':r.reason||'The key is in your pocket. You can leave.')}</p>
      <button class="ex-primary" data-depart ${r.reason||preparing?'disabled':''}>${preparing?'Preparing…':'Prepare & leave'} <span>→</span></button><button class="ex-text-button" data-deselect>Back to the region</button></div></aside>`;
  }
  function travel(w) {
    const t=w.trip,camp=t.phase==='camp',back=t.phase==='returning';
    return `<aside class="ex-sidebar ex-travel"><span class="ex-eyebrow">${camp?'Shelter by the road':back?'Homeward':'On foot · Storvatn road'}</span><h1>${camp?'A night away.':back?'The way home.':'Beyond the ridge.'}</h1>
      <div class="ex-travel-symbol">${icon(camp?'tent':'walk')}</div><p>${camp?'Elias shelters near the bus until morning. Far to the north, a light holds steady.':back?'The pack is heavier. The key is still in his pocket.':'The cabin disappears behind the pines. At home, the wheel keeps turning.'}</p>
      <div class="ex-progress"><i data-progress></i></div><div class="ex-progress-label"><span data-leg>${camp?'Resting':'Walking'}</span><b data-remaining></b></div>
      <div class="ex-arrival">${icon('clock')}<span>${camp?'Leave shelter':back?'Home at':'Reach the bus'}<b>${stamp(camp?t.homewardAt:back?t.returnAt:t.eventAt)}</b></span></div>
      <div class="ex-travel-controls"><button data-pause>${app.state.speed?'Pause':'Resume'}</button><button data-fast class="${fast?'selected':''}">${fast?'Fast · 120×':camp?'Rest · 60×':'Travel · 20×'}</button></div><p class="ex-muted">Time passes at home too. Your locks, lights and stores are on their own.</p></aside>`;
  }
  function encounter(w) {
    return `<main class="ex-encounter"><div class="ex-encounter-art"><img src="${BUS}" alt="An abandoned bus leaning into heather beside the main road"><div><span class="ex-eyebrow">Arrival · Storvatn road</span><h1>The bus in the ditch.</h1><p>Rain crosses the lake. There is time for one search before you find shelter.</p></div></div><div class="ex-choices"><div class="ex-choice-intro"><span class="ex-eyebrow">Make your choice</span><h2>What is worth the risk?</h2><p>Each search leaves the other behind. A poor result still leaves a trace of where the buses went.</p></div>
      <button class="ex-choice" data-choice="papers">${icon('paper')}<small>THE PASSENGER PAPERS</small><h2>Follow the names</h2><p>Gather the sheets before the rain washes away the ink.</p><div class="ex-odds">85% <span>recover a readable page</span></div><p class="ex-choice-cost">Find a family clue, 3 cloth & 2 scrap.<br>Otherwise: a route slip, 1 cloth, +30 min.</p><b>Search the papers →</b></button>
      <button class="ex-choice risky" data-choice="tools">${icon('tools')}<small>THE LUGGAGE HOLD</small><h2>Force the catch</h2><p>Pry open the jammed compartment beneath the seats.</p><div class="ex-odds">55% <span>recover the full salvage</span></div><p class="ex-choice-cost">Find 8 scrap & 4 copper wire.<br>Otherwise: 2 scrap, +1 hour${w.trip.pawn.inv.items.some(s=>s.id==='hammer')?', hammer −8 condition':''}.</p><b>Try the luggage hold →</b></button></div></main>`;
  }
  function reveal(w) {
    const t=w.trip,n=t.revealed||0;
    return `<main class="ex-reveal"><div class="ex-reveal-backdrop" style="background-image:url('${BUS}')"></div><div class="ex-reveal-content"><span class="ex-eyebrow">${esc(CHOICES[t.choice].title)} · outcome</span><div class="ex-die ${n?'settled':''}">${n?t.roll:icon('dice')}</div><h1>${n?esc(t.outcome):'You commit to the search.'}</h1><p>${n?`Rolled ${t.roll} / 100 · ${CHOICES[t.choice].chance} or lower succeeds`:'The rain closes in. Turn over what you found.'}</p><div class="ex-findings">
      <article class="ex-finding ${n>=1?'revealed':''}">${n>=1?`${icon('paper')}<small>DISCOVERY</small><h2>A direction north</h2><p>${esc(t.story)}</p>`:'<span class="ex-card-back">I<small>A trace</small></span>'}</article>
      <article class="ex-finding ${n>=2?'revealed':''}">${n>=2?`${icon('pack')}<small>IN YOUR PACK</small><h2>Recovered supplies</h2>${items(t.reward)}`:'<span class="ex-card-back">II<small>Something carried</small></span>'}</article>
      <article class="ex-finding ${n>=3?'revealed':''}">${n>=3?`${icon('clock')}<small>THE COST</small><h2>${t.delay?'Daylight lost':'Time to find shelter'}</h2><p>${t.delay?`The difficult search delays your return by ${duration(t.delay)}.`:'You finish the search without a delay.'}${t.wear?` Your hammer loses ${t.wear} condition.`:''}</p><p>Expected home: ${stamp(t.returnAt)}.</p>`:'<span class="ex-card-back">III<small>What it cost</small></span>'}</article></div>
      <div class="ex-reveal-actions">${n<3?'<button class="ex-primary" data-reveal>Reveal next finding →</button><button class="ex-text-button" data-reveal-all>Reveal all</button>':'<button class="ex-primary" data-continue>Find shelter & head home →</button>'}</div></div></main>`;
  }
  function complete(w) {
    const t=w.trip,r=t.report;
    const lost={};
    for(const s of r?.stolen||[]) lost[s.id]=(lost[s.id]||0)+s.qty;
    return `<main class="ex-homecoming"><div class="ex-home-title">${icon('home')}<span class="ex-eyebrow">Back at the cabin · ${stamp(t.returnAt)}</span><h1>The key still fits.</h1><p>A road to Isfossen. A light beyond the northern ridge.</p></div><div class="ex-home-columns"><section><h2>Brought home</h2>${items(t.reward)}<p class="ex-muted">Left at the trailhead, ready to haul inside.</p></section><section><h2>The cost of the journey</h2><div class="ex-item">${icon('pack')}<span>Provisions</span><b>1½ days · 4 L</b></div><p>${t.delay?`${duration(t.delay)} extra time on the road.`:'Returned on schedule.'} ${t.wear?`Hammer condition −${t.wear}.`:''}</p></section><section><h2>While you were away</h2><p>${Object.keys(lost).length?`${Object.keys(lost).length} kind${Object.keys(lost).length===1?'':'s'} of supplies taken.`:'Nothing was taken.'}</p>${items(lost)}<p class="ex-muted">${r?.visitors?.length||0} visitor(s) recorded.</p></section></div><details class="ex-log"><summary>Read the home report</summary>${(r?.events||[]).map(e=>`<p><time>${e.time}</time>${esc(e.text)}</p>`).join('')}</details><button class="ex-primary" data-done>Back to the clearing →</button></main>`;
  }
  function draw(force=false) {
    if(!open) return;
    const w=app.world,t=w.trip,phase=t?.phase||'plan';
    const r=phase==='plan'?tripReadiness(w):null;
    const key=[phase,selected,local,t?.revealed,fast,!!app.state.speed,r?.reason,r?.security.outside,r?.p?.job?.kind].join('|');
    if(!force&&lastKey===key) return;
    lastKey=key;el.hidden=false;
    if(mapLocal!==local){camera.focus(local);mapLocal=local;}
    el.innerHTML=header(phase==='plan'?'The northern valleys':phase==='complete'?'Homecoming':'The first journey',phase)+
      (phase==='choice'?encounter(w):phase==='reveal'?reveal(w):phase==='complete'?complete(w):`<main class="ex-map-layout">${mapMarkup(w)}${phase==='plan'?planning(w,r):travel(w)}</main>`);
    camera.paint();
  }
  function updateTravel() {
    if(!open||!travelling()) return;
    const w=app.world,t=w.trip,p=position(journeyProgress(w));
    el.querySelector('.ex-player')?.setAttribute('transform',`translate(${p})`);
    el.querySelector('[data-trip-clock]').textContent=stamp(w.clock.min);
    const end=t.phase==='outbound'?t.eventAt:t.phase==='camp'?t.homewardAt:t.returnAt;
    el.querySelector('[data-remaining]').textContent=duration(end-w.clock.min);
    const start=t.phase==='outbound'?t.departed:t.phase==='camp'?t.eventAt:(t.homewardAt??t.eventAt);
    el.querySelector('[data-progress]').style.width=`${Math.max(0,Math.min(100,(w.clock.min-start)/(end-start)*100))}%`;
    const h=(w.clock.min/60)%24;
    el.querySelector('.ex-map').classList.toggle('at-night',h>=20||h<6);
  }
  el.addEventListener('keydown',e=>{
    if((e.key==='Enter'||e.key===' ')&&e.target.matches('[data-bus]')) {e.preventDefault();selected=true;local=true;camera.focus(true);draw(true);}
    if(e.key==='Escape')close();
    if(e.key==='Tab') {
      const targets=[...el.querySelectorAll('button:not(:disabled),[tabindex="0"],summary')];
      const first=targets[0],last=targets.at(-1);
      if(e.shiftKey&&document.activeElement===first){e.preventDefault();last?.focus();}
      else if(!e.shiftKey&&document.activeElement===last){e.preventDefault();first?.focus();}
    }
  });
  el.addEventListener('click',e=>{
    const b=e.target.closest('button,[data-bus]');if(!b)return;
    const w=app.world;
    if(b.hasAttribute('data-bus')) {selected=true;local=true;camera.focus(true);draw(true);}
    else if(b.hasAttribute('data-deselect')) {selected=false;local=false;draw(true);}
    else if(b.hasAttribute('data-zoom')) {local=!local;camera.focus(local);draw(true);}
    else if(b.hasAttribute('data-map-in')) camera.zoom(.8);
    else if(b.hasAttribute('data-map-out')) camera.zoom(1.25);
    else if(b.dataset.choice) {if(chooseTrip(w,b.dataset.choice)){app.save('autosave');draw(true);}}
    else if(b.hasAttribute('data-reveal')||b.hasAttribute('data-reveal-all')) {revealTrip(w,b.hasAttribute('data-reveal-all'));app.save('autosave');draw(true);}
    else if(b.hasAttribute('data-continue')) {if(continueTrip(w)){app.save('autosave');local=true;app.setSpeed(1);draw(true);}}
    else if(b.hasAttribute('data-depart')) {const r=tripReadiness(w);if(r.reason)return;order(w,r.p,JOBS.trip(w));previousSpeed=3;close();}
    else if(b.hasAttribute('data-pause')) {app.setSpeed(app.state.speed?0:1);draw(true);}
    else if(b.hasAttribute('data-fast')) {fast=!fast;draw(true);}
    else if(b.hasAttribute('data-done')) {w.trip.seen=true;app.save('autosave');previousSpeed=1;close();}
    else if(b.hasAttribute('data-close')) close();
  });
  $('trips').addEventListener('click',show);
  return {show,isOpen:()=>open,blocksTime:()=>open&&!travelling(),travelSpeed:()=>fast?120:app.world.trip?.phase==='camp'?60:20,update(){
    const t=app.world.trip,phase=t?.phase;
    if(phase!==seenPhase) {
      seenPhase=phase;
      if(phase && (phase!=='complete'||!t.seen)) { if(travelling())local=true;show(); }
    }
    if(phase || performance.now()-lastPlanCheck>500) { draw(); lastPlanCheck=performance.now(); }
    updateTravel();
  }};
}

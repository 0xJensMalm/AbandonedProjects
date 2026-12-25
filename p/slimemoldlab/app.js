// The page: panel, tools, camera, building, and the main loop. The lab itself runs in a worker (sim.js) and answers messages.
const $=i=>document.getElementById(i), clamp=(v,a,b)=>Math.max(a,Math.min(b,v)), WS=[220,152*Math.sqrt(3)/2], press=(b,on)=>b.setAttribute('aria-pressed',!!on);
const SPEC=[ // what to look for, in a few words
 ['Many-headed slime','Physarum polycephalum','Fine web, strong trunks. Loves oats.'],
 ['Badhamia','Badhamia utricularis','Broad orange fans. Prefers leaves.'],
 ['Dog vomit slime','Fuligo septica','Slow yellow foam with a lacy edge. Keeps its bulk.'],
 ['Didymium','Didymium iridis','Quick, pale and thin. A lacy web.'],
 ['Rosy Physarum','Physarum roseum','Sparse branches, few loops.']];
const DOTS=['#f6c313','#ee7a10','#f0e545','#d9d3c6','#c4162c'];
const STAGE=[
 ['trunk','Rotting trunk','Two species on wet wood, with leaves and oats. They never fuse, so watch the border when they meet.'],
 ['rings','Tree rings','A sawn trunk. Watch the damp drying cracks fill with veins.'],
 ['bark','Tree bark','Deep, damp furrows between dry plates. Trunk veins settle in the cracks.'],
 ['mud','Cracked mud','A dried pond. The cracks still hold water, so they become the streets.'],
 ['stones','Stone wall','Dry stones, moss and damp joints. A slower, orange species.'],
 ['crumbs','Crumbs','Someone ate here. Big and small crumbs on a wooden board.'],
 ['board','Plain board','Ten oats on a plank. Watch which routes survive.'],
 ['dish','Petri dish','A ring of oats on agar. Does it keep the ring or cut across?'],
 ['culture','Agar dish','A big culture and five piles of oats on dark agar.'],
 ['bridges','Two bridges','A short and a long way between two meals. It fills both, then lets go of one.'],
 ['tokyo','Tokyo train network','An oat on each of 35 stations, the slime in Tokyo. It can feel the mountains but not the railway. Does it draw the same lines?'],
 ['norway','Norway’s railways','It starts in Oslo, with an oat on 40 towns. Five of them have no railway: Haugesund, Florø, Sogndal, Ålesund and Kristiansund. North is to the right.'],
 ['maze','Maze','It fills the maze, then withdraws from every dead end.'],
 ['rivals','Five species','Strangers never fuse. Who gets the middle?'],
 ['blank','Clean slate','Empty. Place slime, food and walls.']];
// writing on the bench: text, x, y, size, turn
const TEXT={rivals:[['P. polycephalum',16,12,5.6,-.03],['P. roseum',176,12,5.6,.04],['Didymium iridis',14,121,5.6,.02],['Badhamia utricularis',160,122,5.6,-.03],['Fuligo septica',95,125,5.6,.02]],dish:[['P. polycephalum',110,65.8,4.4,2.05,53.5],['oat agar 2%',110,65.8,4.4,1.05,53.5]],culture:[['P. polycephalum',110,65.8,4.4,2.05,53.5],['dark agar, day 3',110,65.8,4.4,1.05,53.5]]};
// name, what it changes, low, high, usual, and the live number that shows it
const DIAL=[
 ['roam','Curiosity','How far the body spreads, and how often it sends out scouts.',.35,2,1,s=>['Area covered now',(s.area/100).toFixed(1)+' cm²']],
 ['sense','Smell','How sharply growing threads turn towards food.',.2,2,1,s=>['Meals joined now',s.joined+' of '+frame.all]],
 ['mesh','Net or trunks','Left: the web thins out and a few thick trunks take over. Right: the fine net stays.',.2,2.2,1,s=>['Vein length now',cm(s.len)]],
 ['speed','Metabolism','Warmer grows faster, but burns more just to stay alive.',.4,1.8,1,s=>['Energy burned now',hour(s.keep+s.grow+s.pump).toFixed(1)+'% an hour']],
 ['grip','Feel for the ground','How strongly it keeps to damp cracks and valleys, and avoids dry ridges.',0,2,1,s=>['Thick veins in the lowest third',s.fat?pct(s.deep/s.fat):'–']]];
let S={rail:1,mode:'live',stage:'trunk',board:null,own:null,draft:null,list:'presets',who:null,tool:'oat',size:1,look:0,spd:1,run:true,seed:3,p:{},flow:false,rate:20,pick:-1,see:{dye:1,bits:1,beat:1},guide:false}, hand=0, due=0, hist={}, open=false;
// phones and weak computers get a slightly coarser net
const small=Math.min(screen.width,screen.height)<600||(navigator.hardwareConcurrency||8)<4;
const cv=$('cv'), phone=matchMedia('(max-width:760px) and (min-height:501px)'); let gfx=new GFX(cv,WS), Q=1; if (!gfx.ok) $('stop').hidden=false; let W=1,H=1,D=1,frame=null,w,local,busy=false,id=0,min=0,make=null,np=null,acts=[],mark=0,undo=0,fresh=true,spare=null,ghost=null,snap=null,cam={x:WS[0]/2,y:WS[1]/2,z:1,d:1};
const film=new Film(small?30e6:90e6), F={on:false,play:true,pos:0,len:10,rec:null,late:false};
const building=()=>S.mode==='build', preset=()=>STAGE.find(s=>s[0]===S.stage), ground=()=>S.board?S.board.g:GROUND_OF[S.stage], many=()=>!S.board&&S.stage==='rivals', mask=()=>S.board?GROUNDS[S.board.g].mask:STAGES[S.stage](S.who??undefined).mask;
const store={get(k){ try { return localStorage.getItem(k); } catch { return null; } },set(k,v){ try { localStorage.setItem(k,v); } catch {} }};

// ---------- talking to the lab
const hint=()=>{ $('gnote').textContent=GROUNDS[S.board.g].note+(S.board.i.length?'':' Place slime, then food, and run it.'); };
const got=r=>{ busy=false; if (r.id<min) return; spare=frame?.c; frame=r; if (r.trail) gfx.setTrail(220,152,r.trail); if (r.bite) gfx.setBite(660,395,r.bite); if (r.items&&S.board) { S.board.i=r.items; if (building()) hint(); } read(); if (!building()) film.add(r); if (r.flow) current(); $('t-undo').disabled=!r.undos; };
const send=m=>{ busy=true; if (w) w.postMessage(m,m.buf?[m.buf.buffer]:[]); else got(local.ask(m)); };
const ask=(m={})=>{ send({id:++id,steps:0,make,p:make?S.p:np,acts,mark,undo,pick:S.pick,look:S.see,buf:spare,...m}); make=np=spare=null; acts=[]; mark=undo=0; };
try { w=new Worker('sim.js?v=12'); w.onmessage=e=>got(e.data); w.onerror=()=>{ w=null; local=new Host; busy=false; boot(); }; } catch { local=new Host; }
// one change by hand; the first of a stroke is where undo returns to
const act=(...a)=>{ if (fresh) { mark=1; fresh=false; } acts.push(a); };
// set the bench: a preset, or a board being built or run
const paper=()=>{ const g=GROUNDS[ground()]; gfx.above=S.rail===2; gfx.stage(g.mat,mask(),g.relief,S.rail===1,S.board?null:TEXT[S.stage],g.photo); };
function boot() { if (F.on) reel(false); film.clear(); S.pick=-1; const g=S.board&&GROUNDS[S.board.g]; make=S.board?{cell:small?1.6:0,board:S.board,seed:building()?S.board.s:S.seed,build:building()}:{cell:small?1.6:0,stage:S.stage,who:S.who??undefined,seed:S.seed}; min=id+1; acts=[]; mark=undo=0; frame=null; spare=null; ghost=null; hist={}; due=0; if (gfx.ok) paper(); ui(); }
let before=0;
function tick() { if (F.on||busy||!(frame||make)) return; const now=performance.now(), dt=Math.min(.06,(now-before)/1000), want=make||np||acts.length||undo; before=now;
  if (building()) { if (want) ask(); return; }
  if (S.flow) { if (S.run||want||!frame?.flow||S.dirty) { S.dirty=false; ask({flow:S.run?dt*S.rate*S.spd**.7:0}); } return; }
  if (frame?.flow&&!make) { ask(); return; }
  if (S.run&&!make) due+=S.spd; const steps=Math.floor(due); due-=steps; if (steps||want) ask({steps:make?1:steps}); }

// ---------- camera
function size() { if (F.rec) { F.late=true; return; } const r=cv.getBoundingClientRect(); W=Math.max(1,r.width); H=Math.max(1,r.height); D=Math.min(2,devicePixelRatio||1,Math.max(1,Math.sqrt(3.4e6/(W*H))))*Q; if (gfx.ok) gfx.size(W,H,D); cam.d=D; const o=W>H; fit(!cam.z0||(cam.o!==o&&!open)); if (!open) cam.o=o; }
const base=()=>Math.max(W/WS[0],H/WS[1]), low=()=>Math.min(W/WS[0],H/WS[1]);
function fit(reset) { const b=base(), l=low(), g=ground(), whole=['pale','dark','maze','map','rings','bridges','norway'].includes(g); if (reset||!cam.z0) { cam.z=whole?Math.min(b,H/(g==='map'||g==='norway'?133:128),W/({maze:172,bridges:166,map:154,norway:222}[g]||132)):Math.max(l,b*(W<H?.74:.62)); cam.x=WS[0]/2; cam.y=WS[1]/2; if (g==='map') cam.x=101; if (g==='rings') cam.x=104; const a=W<H&&!S.board&&!whole&&!['rivals'].includes(S.stage)&&STAGES[S.stage]().start; if (a?.length) cam.x=a[0][1]+(S.stage==='board'?30:0); cam.z0=1; } cam.z=clamp(cam.z,Math.min(l,b),b*9); const mx=Math.max(0,WS[0]/2-W/2/cam.z), my=Math.max(0,WS[1]/2-H/2/cam.z); cam.x=clamp(cam.x,WS[0]/2-mx,WS[0]/2+mx); cam.y=clamp(cam.y,WS[1]/2-my,WS[1]/2+my); }
const zoom=(f,x=W/2,y=H/2)=>{ const a=cam.x+(x-W/2)/cam.z, b=cam.y+(y-H/2)/cam.z; cam.z=clamp(cam.z*f,Math.min(low(),base()),base()*9); cam.x=a-(x-W/2)/cam.z; cam.y=b-(y-H/2)/cam.z; fit(); };
$('in').addEventListener('click',()=>zoom(1.5)); $('out').addEventListener('click',()=>zoom(1/1.5));

// ---------- live data
const pct=v=>Math.round(v*100)+'%', big=v=>v>=1e9?(v/1e9).toFixed(1)+' bn':v>=1e8?Math.round(v/1e6)+' M':(v/1e6).toFixed(1)+' M', hour=v=>v*144/1.6*100, cm=v=>v>=1000?(v/1000).toFixed(1)+' m':(v/10).toFixed(0)+' cm', when=t=>{ const h=t*25/3600; return h<48?`${Math.floor(h)} h ${String(Math.floor(h%1*60)).padStart(2,'0')} min`:`${Math.floor(h/24)} d ${Math.floor(h%24)} h`; };
const LINES=[['E','Energy reserve',s=>s.E/1.6,pct,1],['nuclei','Nuclei',s=>s.nuclei,big],['len','Vein length',s=>s.len,cm],['tips','Seekers out',s=>s.tips,v=>Math.round(v)]];
$('lines').innerHTML=LINES.map(([k,n])=>`<figure class="line" id="l-${k}"><figcaption>${n}<b id="lv-${k}">–</b></figcaption><svg viewBox="0 0 300 54" preserveAspectRatio="none" role="img" aria-label="${n} over time"><path class="fill"/><path class="ln"/><line y1="0" y2="54" hidden/></svg><div class="tip" hidden></div></figure>`).join('');
const seen={}; for (const [k] of LINES) { const f=$('l-'+k); f.addEventListener('pointermove',e=>{ seen[k]=clamp((e.clientX-f.getBoundingClientRect().left)/f.clientWidth,0,1); data(); }); f.addEventListener('pointerleave',()=>{ delete seen[k]; data(); }); }
function read() { $('clock').textContent=when(frame.t); if (building()) return; for (const s of frame.stats) { let h=hist[s.s]??=[]; if (h.length&&h.at(-1).t>frame.t) h=hist[s.s]=h.filter(q=>q.t<frame.t); if (h.at(-1)?.t===frame.t) continue; h.push({t:frame.t,...s}); if (h.length>300) hist[s.s]=h.filter((_,i)=>i%2===0||i>h.length-20); } data(); }
// the map: how much of the real railway the slime found. One millimetre is 1.67 km
const rails=()=>{ const M=RELIEF.MAPS[ground()], on=M&&!S.flow, B=building(), q=frame?.rail; $('track').hidden=!on; if (!on) return; $('src').textContent=M.credit; [0,1,2].forEach(k=>press($('r-'+k),S.rail===k)); $('score').hidden=B; if (B||!q) return; const some=q.len>60, km=v=>(Math.round(v*M.km/10)*10).toLocaleString('en')+' km'; $('hit').style.width=q.hit*100+'%'; $('luck').style.left=q.luck*100+'%'; $('luck').hidden=!some; $('hitn').textContent=some?pct(q.hit)+' of the railway matched.':'No main veins yet.'; $('luckn').textContent=some?`The line marks ${pct(q.luck)}, what veins laid at random would reach.`:'Let it grow first.'; $('km').textContent=some?`Main veins ${km(q.len)}, railway ${km(q.rail)}. A match is within ${Math.round(M.km*3)} km.`:''; };
[0,1,2].forEach(k=>$('r-'+k).addEventListener('click',()=>{ S.rail=k; paper(); ui(); }));
function data() { rails(); if (!frame||building()) return; const st=frame.stats, none=!st.length; if (!none&&!st.some(s=>s.s===S.look)) S.look=st[0].s; const s=st.find(s=>s.s===S.look), h=hist[S.look]||[];
  for (const [k,,,,,,live] of DIAL) { const [a,b]=s?live(s):['No slime yet','']; $('fa-'+k).textContent=a; $('fb-'+k).textContent=b; }
  $('who').hidden=st.length<2; const key=st.map(s=>s.s).join(); if ($('who').dataset.k!==key) { $('who').dataset.k=key; $('who').innerHTML=st.map(s=>`<button data-s="${s.s}" aria-label="${SPEC[s.s][0]}" title="${SPEC[s.s][0]}"><i style="background:${DOTS[s.s]}"></i></button>`).join(''); } $('who').querySelectorAll('button').forEach(b=>press(b,+b.dataset.s===S.look)); if (none) { for (const [k] of LINES) $('lv-'+k).textContent='–'; return; }
  for (const [k,,get,fmt,top] of LINES) { const f=$('l-'+k), v=h.map(get), hi=(top||Math.max(...v,1)*1.08), n=Math.max(1,v.length-1), P=v.map((y,i)=>`${(i/n*300).toFixed(1)},${(52-y/hi*48).toFixed(1)}`); if (v.length) { f.querySelector('.ln').setAttribute('d','M'+P.join('L')); f.querySelector('.fill').setAttribute('d','M0,54L'+P.join('L')+'L300,54Z'); } $('lv-'+k).textContent=fmt(get(s)); const c=f.querySelector('line'), t=f.querySelector('.tip'), on=k in seen&&v.length>1; t.hidden=!on; c.toggleAttribute('hidden',!on); if (on) { const i=Math.round(seen[k]*n), x=i/n; c.setAttribute('x1',x*300); c.setAttribute('x2',x*300); t.textContent=`${fmt(v[i])} at ${when(h[i].t)}`; t.style.left=clamp(x*100,35,65)+'%'; } }
  const out=s.keep+s.grow+s.pump; $('mood').firstChild.textContent=s.E<.03?'Starving':s.in>out*1.1?'Gaining energy':s.in<out*.9?'Living off its reserve':'In balance'; $('mood').lastChild.textContent=`+${hour(s.in).toFixed(1)}  −${hour(out).toFixed(1)}% an hour`;
  for (const k of ['keep','pump','grow']) { $('b-'+k).style.width=(out?s[k]/out*100:0)+'%'; $('n-'+k).textContent=hour(s[k]).toFixed(1)+'%'; }
  const T={area:(s.area/100).toFixed(1)+' cm²',meals:s.joined+' of '+frame.all,loops:s.loops,thick:pct(s.len?s.fat/s.len:0),short:s.tree&&ground()!=='maze'?(s.len/s.tree).toFixed(1)+'×':'–'}; for (const k in T) $('s-'+k).textContent=T[k]; }
$('who').addEventListener('click',e=>{ const b=e.target.closest('button'); if (b) { S.look=+b.dataset.s; data(); } });

// ---------- circulation
const rgb=h=>`rgb(${h.map(v=>Math.round(255*v**.45)).join()})`; let told=0;
function current() { const f=frame, k=f.fed.length, all=f.fed.reduce((a,v)=>a+v,0), box=$('mix'); if (box.children.length!==k) { box.innerHTML=f.fed.map((_,i)=>`<button data-g="${i}" aria-label="Follow food group ${i+1}"></button>`).join(''); }
  f.fed.forEach((v,i)=>{ const b=box.children[i]; b.style.flexBasis=v*100+'%'; b.style.background=rgb(f.hues[i]); b.hidden=!f.met[i]&&v<.004; b.style.opacity=S.pick<0||S.pick===i?1:.3; press(b,S.pick===i); });
  if (performance.now()-told<350) return; told=performance.now(); const met=f.met.some(Boolean);
  $('fed').innerHTML=S.pick>=0?`This group feeds <b>${pct(f.fed[S.pick]||0)}</b>`:met||all>.01?`Dyed so far <b>${pct(all)}</b>`:'<b>No meal reached yet.</b> Let it grow first.'; $('rest').textContent=S.pick>=0?'Tap it again for all':met||all>.01?'Grey has no dye yet':'';
  $('vein').textContent=f.marks.vein?`In the thickest vein, fluid is ${Math.abs(f.out)<.02?'turning around':`moving ${f.out>0?'outwards':'towards the centre'} at ${Math.abs(f.out).toFixed(2)} mm a second`}. Shown ${Math.round(S.rate*S.spd**.7)}× faster than life, simplified.`:''; }
const follow=g=>{ S.pick=S.pick===g?-1:g; S.dirty=true; told=0; };
function flow(on) { S.flow=on; S.pick=-1; told=0; if (on) { S.kept=S.tool; S.tool='trace'; S.guide=!store.get('slime-guide'); $('card').classList.toggle('first',S.guide); } else { S.tool=S.kept||'oat'; S.guide=false; } open=false; ui(); }
$('circ').addEventListener('click',()=>flow(!S.flow)); $('mix').addEventListener('click',e=>{ const b=e.target.closest('button'); if (b) follow(+b.dataset.g); });
for (const k of ['dye','bits','beat']) $('y-'+k).addEventListener('click',()=>{ S.see={...S.see,[k]:S.see[k]?0:1}; S.dirty=true; ui(); });
$('help').addEventListener('click',()=>{ S.guide=!S.guide; ui(); }); $('got').addEventListener('click',()=>{ S.guide=false; $('card').classList.remove('first'); store.set('slime-guide','1'); ui(); });
$('card').addEventListener('click',e=>{ if (phone.matches&&!e.target.closest('button')) $('card').classList.toggle('full'); });
// labels tied to real spots in the picture: a meal, the thickest vein, and a place where two dyes meet
const TELL={meal:['A meal','Its dye marks fluid that has passed through this food.'],vein:['The thickest vein','The body squeezes in waves. The specks drift with the fluid, and turn back about every two minutes.'],mix:['Two dyes meet','This stretch is fed from more than one place.']}; let laid=0;
$('marks').insertAdjacentHTML('beforeend',Object.entries(TELL).map(([k,[a,b]])=>`<div class="mark pop" id="k-${k}" hidden><b>${a}</b>${b}</div>`).join('')); $('marks').firstElementChild.innerHTML=Object.keys(TELL).map(k=>`<g id="g-${k}"><line/><circle r="11"/></g>`).join('');
function labels(now) { const on=S.flow&&S.guide&&frame?.flow; $('marks').hidden=!on; $('got').hidden=!on||!frame.marks.meal; if ($('got').hidden) { $('marks').hidden=true; return; } const box=$('bench').getBoundingClientRect(), rect=e=>{ const r=e.getBoundingClientRect(); return [r.left-box.left,r.top-box.top,r.width,r.height]; }, taken=['bar','card','tray','got'].map(i=>rect($(i))), hits=(a,b)=>a[0]<b[0]+b[2]+8&&b[0]<a[0]+a[2]+8&&a[1]<b[1]+b[3]+8&&b[1]<a[1]+a[3]+8, spots=Object.keys(TELL).map(k=>frame.marks[k]).filter(Boolean).map(p=>[W/2+(p[0]-cam.x)*cam.z,H/2+(p[1]-cam.y)*cam.z]);
  const again=now-laid>900; if (again) laid=now; for (const k in TELL) { const p=frame.marks[k], e=$('k-'+k), g=$('g-'+k); const x=p&&W/2+(p[0]-cam.x)*cam.z, y=p&&H/2+(p[1]-cam.y)*cam.z, ok=p&&x>0&&y>0&&x<W&&y<H; if (!ok) { e.hidden=true; g.style.display='none'; continue; }
    if (again||!e.at||e.hidden) { e.hidden=false; const w=e.offsetWidth, h=e.offsetHeight; const free=(X,Y)=>{ const q=[X,Y,w,h]; return X>=6&&Y>=6&&X+w<=W-6&&Y+h<=H-6&&!taken.some(t=>hits(q,t))&&!spots.some(s=>hits(q,[s[0]-10,s[1]-10,20,20])); }; if (!(e.at&&free(...e.at)&&Math.hypot(e.at[0]+w/2-x,e.at[1]+h/2-y)<330)) { e.at=null; for (let r=60;r<380&&!e.at;r+=25) for (let a=0;a<12&&!e.at;a++) { const X=x+Math.cos(a*.5236)*(r+w/2)-w/2, Y=y+Math.sin(a*.5236)*(r+h/2)-h/2; if (free(X,Y)) e.at=[X,Y]; } } if (!e.at) { e.hidden=true; g.style.display='none'; continue; } taken.push([...e.at,w,h]); e.style.transform=`translate(${e.at[0]}px,${e.at[1]}px)`; }
    g.style.display=''; const w=e.offsetWidth, h=e.offsetHeight, [a,b]=e.at, l=g.firstChild, c=g.lastChild, ex=clamp(x,a,a+w), ey=clamp(y,b,b+h), d=Math.hypot(ex-x,ey-y)||1; l.setAttribute('x1',ex); l.setAttribute('y1',ey); l.setAttribute('x2',x+(ex-x)/d*11); l.setAttribute('y2',y+(ey-y)/d*11); c.setAttribute('cx',x); c.setAttribute('cy',y); } }

// ---------- experiments: presets, your own, and building
$('presets').innerHTML=STAGE.map(([k,n])=>`<button id="g-${k}"><img src="stage-${k}.jpg" alt=""><span>${n}</span></button>`).join(''); STAGE.forEach(([k])=>$('g-'+k).addEventListener('click',()=>{ stash(); S.stage=k; S.who=null; S.board=S.own=null; S.mode='live'; S.run=true; S.seed=3; if (k==='blank') S.tool='slime'; else if (S.tool==='slime') S.tool='oat'; open=false; boot(); fit(true); }));
$('grounds').innerHTML=Object.entries(GROUNDS).map(([k,g])=>`<button id="s-${k}"><img src="ground-${k}.jpg" alt=""><span>${g.name}</span></button>`).join(''); for (const k in GROUNDS) $('s-'+k).addEventListener('click',()=>{ S.board.g=k; boot(); fit(true); });
const stash=()=>{ if (S.board&&!S.own&&S.board.i.length&&!S.board.shared) S.draft=S.board; };
const load=(b,own,mode)=>{ stash(); S.board={...b,i:b.i.slice()}; S.own=own; S.p={...b.p}; S.mode=mode; S.seed=b.s; S.run=true; S.flow=false; S.guide=false; if (FTOOLS.includes(S.tool)) S.tool='oat'; open=false; boot(); fit(true); };
function mode(m) { if (m===S.mode) return; if (m==='build') { if (S.flow) flow(false); if (!S.board) { S.board=Boards.blank(S.stage); S.own=null; S.board.p=S.p; hand=S.who??hand; S.tool='slime'; } if (['cut','trace'].includes(S.tool)) S.tool='oat'; } else { S.run=true; S.seed=S.board.s; } S.mode=m; $('linkrow').hidden=true; $('said').textContent=''; boot(); if (m==='build') $('bname').value=S.board.n; }
$('m-live').addEventListener('click',()=>mode('live')); $('m-build').addEventListener('click',()=>mode('build')); $('run').addEventListener('click',()=>mode('live'));
for (const k of ['presets','mine']) $('q-'+k).addEventListener('click',()=>{ S.list=k; ui(); });
$('bname').addEventListener('input',()=>{ S.board.n=$('bname').value.slice(0,40); });
// a small picture of the bench, taken right after it is drawn
const photo=()=>new Promise(ok=>{ snap=()=>{ const c=document.createElement('canvas'), k=Math.min(cv.width/150,cv.height/130); c.width=150; c.height=130; c.getContext('2d').drawImage(cv,(cv.width-150*k)/2,(cv.height-130*k)/2,150*k,130*k,0,0,150,130); ok(c.toDataURL('image/jpeg',.72)); }; });
const packed=()=>({...S.board,p:S.p});
$('save').addEventListener('click',async()=>{ if (!S.board.n.trim()) { S.board.n='Experiment '+(Boards.list().length+1); $('bname').value=S.board.n; } const r=Boards.put(S.own,packed(),await photo()); S.own=r.id; S.draft=null; $('said').textContent=r.ok?'Saved on this device. Find it under Mine.':'This browser won’t let the lab save. Use a share link instead.'; mine(); });
$('share').addEventListener('click',async()=>{ if (!S.board.i.length) { $('said').textContent='Place something first.'; return; } try { $('link').value=await Boards.link(packed()); } catch { $('said').textContent='This browser can’t make links. Try a newer one.'; return; } $('linkrow').hidden=false; copy(); });
const copy=async()=>{ try { await navigator.clipboard.writeText($('link').value); $('said').textContent='Link copied. Anyone who opens it can run and change their own copy.'; } catch { $('link').focus(); $('link').select(); $('said').textContent='Copy this link. Anyone who opens it can run and change their own copy.'; } }; $('copy').addEventListener('click',copy);
let sure=null; function mine() { const L=Boards.list(), box=$('mine'); box.textContent=''; const row=(e,i)=>{ const d=document.createElement('div'); d.className='own'+(S.board&&S.own===e.id?' on':''); const img=document.createElement('img'); img.alt=''; img.src=e.pic||`ground-${e.b.g}.jpg`; const n=document.createElement('b'); n.textContent=e.b.n||'Unsaved experiment'; const t=document.createElement('div'); for (const [name,f] of [['Run',()=>load(e.b,e.id,'live')],['Edit',()=>{ load(e.b,e.id,'build'); $('bname').value=e.b.n; }],...(e.id?[[sure===e.id?'Sure?':'Delete',()=>{ if (sure!==e.id) { sure=e.id; mine(); return; } sure=null; Boards.cut(e.id); if (S.own===e.id) S.own=null; mine(); }]]:[])]) { const b=document.createElement('button'); b.textContent=name; b.addEventListener('click',f); t.append(b); } d.append(img,n,t); box.append(d); }; if (S.draft) row({id:null,b:S.draft}); L.forEach(row); }

// ---------- species and behaviour
$('kinds').innerHTML=SPEC.map(([n],i)=>`<button id="k-${i}" aria-label="${n}" title="${n}"><i style="background:${DOTS[i]}"></i></button>`).join('');
SPEC.forEach((_,i)=>$('k-'+i).addEventListener('click',()=>{ hand=i; if (S.tool!=='slime'&&!many()&&!S.board&&S.stage!=='blank') { S.who=i; boot(); } else { S.tool='slime'; ui(); } }));
$('dials').innerHTML=DIAL.map(([k,n,t,lo,hi])=>`<div class="dial"><b id="dn-${k}">${n}</b><output id="do-${k}" for="d-${k}"></output><p>${t}</p><input type="range" id="d-${k}" min="${lo}" max="${hi}" step=".05" aria-labelledby="dn-${k}"><div class="fx"><span id="fa-${k}"></span><b id="fb-${k}"></b></div></div>`).join('');
DIAL.forEach(([k])=>$('d-'+k).addEventListener('input',e=>{ S.p={...S.p,[k]:+e.target.value}; np={...np,[k]:+e.target.value}; ui(); })); $('reset').addEventListener('click',()=>{ S.p={}; np=Object.fromEntries(DIAL.map(d=>[d[0],d[5]])); ui(); });

// ---------- time
const PACE=[.25,1,3]; PACE.forEach((v,i)=>$('v-'+i).addEventListener('click',()=>{ S.spd=v; S.run=true; ui(); })); $('pace').addEventListener('click',()=>{ S.spd=PACE[(PACE.indexOf(S.spd)+1)%3]; ui(); });
const flip=()=>{ if (F.on) return playing(); if (building()) return mode('live'); S.run=!S.run; ui(); }; $('hold').addEventListener('click',flip); $('again').addEventListener('click',()=>{ S.seed=1+Math.random()*9999|0; S.run=true; boot(); });
const back=()=>{ if (!frame?.undos||undo) return; undo=1; if (S.flow) S.dirty=true; };
addEventListener('keydown',e=>{ const field=e.target.closest('input[type=text]'); if (e.key===' '&&!e.repeat&&!e.target.closest('button,input')) { flip(); e.preventDefault(); } if ((e.metaKey||e.ctrlKey)&&!e.shiftKey&&e.key.toLowerCase()==='z'&&!field&&!F.on) { back(); e.preventDefault(); } if (e.key==='Escape') { menu(false); if (F.on&&!F.rec) reel(false); if (S.guide) $('got').click(); } });
const menu=on=>{ $('menu').hidden=!on; $('more').setAttribute('aria-expanded',on); }; $('more').addEventListener('click',()=>menu($('menu').hidden)); addEventListener('pointerdown',e=>{ if (!e.target.closest('#menu,#more')) menu(false); });
$('clear').addEventListener('click',()=>{ fresh=true; act('empty'); if (!S.flow) S.tool='slime'; if (S.who!==null) hand=S.who; hist={}; menu(false); ui(); }); $('nofood').addEventListener('click',()=>{ fresh=true; act('nofood'); menu(false); });
['exp','slime','data'].forEach(t=>$('tab-'+t).addEventListener('click',()=>{ open=!(open&&document.body.dataset.tab===t); document.body.dataset.tab=t; ui(); data(); }));

// ---------- time-lapse: the run so far, to scrub through and save. The lab waits meanwhile
function reel(on) { if (on&&(building()||film.all.length<2)) { if (!building()) menu(false); return; } if (!on&&F.rec) { F.rec.quit=true; F.rec.stop(); } if (on) { if (S.flow) flow(false); if (frame&&!frame.flow) film.add(frame,true); F.pos=0; F.play=true; $('fsay').textContent='Drag to move through the run. Zoom and move the picture to frame your film.'; } else { gfx.setBite(660,395,film.bite||new Uint8Array(660*395)); gfx.setTrail(220,152,film.trail||new Uint8Array(220*152)); F.shown=null; } F.on=on; menu(false); ui(); }
const playing=()=>{ if (F.rec) return; if (!F.play&&F.pos>=1) F.pos=0; F.play=!F.play; ui(); };
// the moment to draw now
function moment(dt) { if (F.play) F.pos=Math.min(1,F.pos+dt/F.len); const i=Math.round(F.pos*(film.all.length-1)), f=film.at(i); if (F.shown!==f) { if (F.shown?.bite!==f.bite||!F.shown) gfx.setBite(330,197,f.bite||new Uint8Array(330*197)); if (F.shown?.trail!==f.trail||!F.shown) gfx.setTrail(220,152,f.trail||new Uint8Array(220*152)); F.shown=f; $('ftime').textContent=when(f.t); if (document.activeElement!==$('fpos')||F.play) $('fpos').value=F.pos*1000; }
  if (F.rec) { F.end=F.pos>=1?F.end+dt:0; $('fsave').textContent=`Filming ${Math.round(F.pos*100)}%`; if (F.end>.9&&F.rec.state==='recording') F.rec.stop(); } else if (F.play&&F.pos>=1) { F.play=false; ui(); } return f; }
function shoot() { const kind=Film.kind(); if (!kind||!cv.captureStream) { $('fsay').textContent='This browser can’t write films. Try a current Chrome, Edge or Safari.'; return; } const bits=[], v=cv.captureStream(30), rec=new MediaRecorder(v,{mimeType:kind,videoBitsPerSecond:24e6}); rec.ondataavailable=e=>{ if (e.data.size) bits.push(e.data); }; rec.onerror=()=>{ rec.quit=true; };
  rec.onstop=()=>{ v.getTracks().forEach(t=>t.stop()); F.rec=null; F.play=false; if (F.late) { F.late=false; size(); } const b=new Blob(bits,{type:kind.split(';')[0]}), say=$('fsay'); if (rec.quit||!b.size) say.textContent=F.on?'The film stopped before it was done. Try again.':''; else { if (F.url) URL.revokeObjectURL(F.url); F.url=URL.createObjectURL(b); const a=document.createElement('a'); a.href=F.url; a.download=`slime-${S.board?'experiment':S.stage}.${b.type.includes('mp4')?'mp4':'webm'}`; a.textContent='Save it again'; say.textContent=`Film ready, ${(b.size/1e6).toFixed(1)} MB. `; say.append(a); a.click(); } ui(); };
  F.rec=rec; F.pos=0; F.end=0; F.play=true; $('fsay').textContent='Filming what you see. Keep this page in front until it is done.'; rec.start(500); ui(); }
for (const k of ['tl','tl2']) $(k).addEventListener('click',()=>reel(true)); $('fclose').addEventListener('click',()=>reel(false)); $('fplay').addEventListener('click',playing); $('fsave').addEventListener('click',shoot);
$('fpos').addEventListener('input',e=>{ F.pos=e.target.value/1000; if (F.play) { F.play=false; ui(); } }); for (const n of [5,10,20]) $('fl-'+n).addEventListener('click',()=>{ F.len=n; ui(); });
document.addEventListener('visibilitychange',()=>{ if (F.rec) document.hidden?F.rec.pause():F.rec.resume(); });

// ---------- tools: a short row, and a strip of options for the one in hand
const ICON={trace:'<path d="M12 3c4 5 6 7.500 6 11a6 6 0 0 1-12 0c0-3.500 2-6 6-11Z"/><path d="M9 14.500a3 3 0 0 0 3 3"/>',food:'<path d="M4 12c0-4 4-7 9-6.500 5 .5 8 3.500 7.500 7S16 19 11.500 18.500 4 16 4 12Z"/><path d="M7 12.500c4-1 7-.5 10 .3"/>',slime:'<path d="M12 21v-6m0 0C8 14 6 11 5 5m7 10c0-5 0-8 1-11m-1 11c4-1 6-4 7-8M8.500 11.500 4 12m11.500-1 4.500 2"/>',block:'<path d="M3 6h18v12H3ZM3 12h18M9 6v6m6 0v6"/>',cut:'<path d="M4 20 15 9m0 0c1-3 3-5 5-5 0 3-2 6-5 8Z"/>',erase:'<path d="M9 19 4 14 14 4l6 6-9 9ZM8.500 9.500l6 6M9 19h11"/>',move:'<path d="M12 3v18M3 12h18M12 3 9.500 5.500M12 3l2.500 2.500M12 21l-2.500-2.500M12 21l2.500-2.500M3 12l2.500-2.500M3 12l2.500 2.500M21 12l-2.500-2.500M21 12l-2.500 2.500"/>',undo:'<path d="M8 5 4 9l4 4M4 9h10a6 6 0 0 1 0 12h-3"/>'};
const TOOLS=[['trace','Follow'],['food','Food'],['slime','Slime'],['block','Block'],['cut','Cut'],['erase','Erase'],['move','Move'],['undo','Undo']], SET={food:[['oat','Oat'],['leaf','Leaf'],['bread','Bread']],block:[['wall','Wall'],['gate','Gate'],['stone','Stone'],['salt','Salt']]}, last_={food:'oat',block:'wall'}, FTOOLS=['trace','cut','move'], group=t=>SET.food.some(q=>q[0]===t)?'food':SET.block.some(q=>q[0]===t)?'block':t;
$('tools').innerHTML=TOOLS.map(([k,n])=>`<button id="t-${k}"><svg viewBox="0 0 24 24" aria-hidden="true">${ICON[k]}</svg><span>${n}</span></button>`).join(''); TOOLS.forEach(([k])=>$('t-'+k).addEventListener('click',()=>{ if (k==='undo') return back(); S.tool=last_[k]||k; ui(); }));
const HINT={wall:'Drag to draw. Slime can’t cross.',gate:'Drag to place. Tap a gate to open or shut it.',stone:'',salt:'Slime keeps its distance.'};
$('opt').addEventListener('click',e=>{ const b=e.target.closest('button'); if (!b) return; if (b.dataset.t) last_[group(b.dataset.t)]=S.tool=b.dataset.t; if (b.dataset.z) S.size=+b.dataset.z; if (b.dataset.s) hand=+b.dataset.s; ui(); });
function strip() { const g=group(S.tool), b=(a,n,on,i='')=>`<button ${a} aria-pressed="${on}">${i}${n}</button>`; $('opt').hidden=!(SET[g]||g==='slime'); $('opt').innerHTML=g==='slime'?SPEC.map((q,i)=>`<button data-s="${i}" aria-pressed="${hand===i}" aria-label="${q[0]}" title="${q[0]}"><i style="background:${DOTS[i]};box-shadow:0 0 0 2px var(--panel)"></i>${hand===i?q[0]:''}</button>`).join(''):SET[g]?SET[g].map(([k,n])=>b(`data-t="${k}" id="o-${k}"`,n,S.tool===k)).join('')+(g==='food'?'<u></u>'+['Small','Medium','Large'].map((n,i)=>b(`data-z="${i}" id="z-${i}"`,n,S.size===i)).join(''):HINT[S.tool]&&!phone.matches?`<span class="tip2">${HINT[S.tool]}</span>`:''):''; }

function ui() { const B=building(), body=document.body; STAGE.forEach(([k])=>press($('g-'+k),!S.board&&k===S.stage)); press($('m-live'),!B); press($('m-build'),B); $('pickers').hidden=B; $('make').hidden=!B; for (const k of ['presets','mine']) { press($('q-'+k),S.list===k); $(k).hidden=S.list!==k; } mine();
  $('note').textContent=S.list==='mine'?(Boards.list().length||S.draft?'':'Nothing here yet. Switch to Build to make your own.'):S.board?`Running ${S.board.n?'“'+S.board.n+'”':'your experiment'}${S.board.shared?', shared by link':''}. Build lets you change it.`:preset()[2]; if (B) { for (const k in GROUNDS) press($('s-'+k),S.board.g===k); hint(); }
  for (const i of ['hold','clock','speed','again','circ','tl']) $(i).hidden=B; $('pace').hidden=B; $('run').hidden=$('still').hidden=!B; $('holdp').setAttribute('d',S.run?'M6 4h4v16H6zM14 4h4v16h-4z':'M7 4l13 8-13 8z'); $('hold').setAttribute('aria-label',S.run?'Pause':'Play'); $('hold').title=S.run?'Pause (space)':'Play (space)'; PACE.forEach((v,i)=>press($('v-'+i),v===S.spd)); $('pace').textContent=['¼×','1×','3×'][PACE.indexOf(S.spd)]||S.spd+'×'; $('pace').setAttribute('aria-label','Speed');
  $('film').hidden=!F.on; $('bar').hidden=$('tray').hidden=F.on; $('fplayp').setAttribute('d',F.play?'M6 4h4v16H6zM14 4h4v16h-4z':'M7 4l13 8-13 8z'); $('fplay').setAttribute('aria-label',F.play?'Pause':'Play'); for (const n of [5,10,20]) { press($('fl-'+n),F.len===n); $('fl-'+n).disabled=!!F.rec; } for (const k of ['fplay','fpos','fsave','fclose']) $(k).disabled=!!F.rec; if (!F.rec) $('fsave').textContent='Save film';
  press($('circ'),S.flow); $('card').hidden=!S.flow; $('more').hidden=S.flow; if (S.flow) $('tl').hidden=true; for (const k of ['dye','bits','beat']) press($('y-'+k),S.see[k]); press($('help'),S.guide);
  const placing=S.tool==='slime'||many()||S.board||S.stage==='blank', now=placing?hand:S.who??({stones:1}[S.stage]??0); $('pick').textContent=placing?'Species to place':'Species'; SPEC.forEach((_,i)=>press($('k-'+i),i===now)); $('kind').innerHTML=`<b>${SPEC[now][0]}</b> <em>${SPEC[now][1]}</em>${SPEC[now][2]}`;
  DIAL.forEach(([k,,,,,d])=>{ const v=S.p[k]??d; $('d-'+k).value=v; $('do-'+k).textContent=Math.abs(v-1)<.03?'Normal':v.toFixed(2).replace(/0$/,'')+'×'; $('fa-'+k).parentNode.hidden=B; }); $('d-grip').parentNode.hidden=!GROUNDS[ground()].relief; $('reset').disabled=!Object.keys(S.p).length; $('p-data').hidden=$('tab-data').hidden=B;
  TOOLS.forEach(([k])=>{ press($('t-'+k),k===group(S.tool)); $('t-'+k).hidden=S.flow?!FTOOLS.includes(k)&&k!=='undo':k==='trace'||(k==='cut'&&B); }); strip(); ['exp','slime','data'].forEach(t=>press($('tab-'+t),open&&body.dataset.tab===t)); body.classList.toggle('open',open); cv.className=F.on?'move':S.tool; data(); }

// ---------- hands
const pts=new Map; let last=null, two=null, wait=null, pinch=false; const at=e=>[cam.x+(e.offsetX-W/2)/cam.z,cam.y+(e.offsetY-H/2)/cam.z], on=([x,y])=>x>1&&y>1&&x<WS[0]-1&&y<WS[1]-1; let lawful=null, lawKey=''; const legal=p=>{ const k=S.board?'b'+S.board.g:S.stage; if (k!==lawKey) { lawKey=k; lawful=mask(); } return on(p)&&(!lawful||lawful(...p)); };
const gateAt=([x,y])=>{ const g=frame.salts.find(o=>o[2]>6&&Lab.off({x:o[0],y:o[1],r:o[3]-1.2,a:o[5]},x,y)<Math.max(1.6,14/cam.z)); return g?g[7]:-1; };
const trace=p=>{ let b=-1,bd=1e9; frame.foods.forEach((f,i)=>{ if (f[2]===2||f[6]<0||f[4]<=0) return; const d=Math.hypot(f[0]-p[0],f[1]-p[1])-f[3]; if (d<bd&&d<Math.max(2.5,16/cam.z)) { bd=d; b=i; } }); if (b>=0&&frame.of?.[b]!==undefined) follow(frame.of[b]); };
const put=p=>{ const T=S.tool; if (T==='trace') return trace(p); if (T==='erase') { last=p; act('erase',...p,3); return; } if (!legal(p)) return; last=p; const k=[.7,1,1.5][S.size], a=Math.random()*6.28; if (T==='oat') act('feed',...p,0,({map:2,norway:1.5,pale:2.1,dark:2.1}[ground()]||2.6)*k,a); if (T==='bread') act('feed',...p,9,2.6*k,a); if (T==='leaf') act('feed',...p,5,8*k,a); if (T==='salt') act('salt',...p,2.6); if (T==='slime') act('seed',hand,...p,5); if (T==='stone') act('stone',...p,3.4+Math.random()*1.4); };
const lines=t=>t==='wall'||t==='gate'||t==='cut', begin=p=>{ fresh=true; if (lines(S.tool)) last=p; else if (S.tool!=='move') put(p); };
const drag=p=>{ const T=S.tool; if (T==='cut') { if (last) act('cut',...last,...p,1.3); last=p; } else if (T==='wall') { if (last&&Math.hypot(p[0]-last[0],p[1]-last[1])>4&&on(p)) { act('wall',...last,...p,0,1); last=p; } } else if (T==='gate') { if (last) ghost=[last,p]; } else { const gap={oat:9,leaf:17,bread:9,salt:5,slime:14,stone:5.6,erase:2}[T]; if (last&&gap&&Math.hypot(p[0]-last[0],p[1]-last[1])>gap*(['oat','leaf','bread'].includes(T)?[.8,1,1.35][S.size]:1)) put(p); } };
const finish=p=>{ if (S.tool==='gate'&&last) { const q=ghost?.[1]||last, l=Math.hypot(q[0]-last[0],q[1]-last[1]); if (l>5) act('wall',...last,...q,1,1); else if (on(p||last)) act('wall',last[0],Math.max(1,last[1]-7),last[0],Math.min(WS[1]-1,last[1]+7),1,1); } ghost=null; };
const tap=p=>{ if (!frame||S.flow||['erase','cut','move'].includes(S.tool)) return false; const g=gateAt(p); if (g<0) return false; fresh=true; act('toggle',g); return true; };
cv.addEventListener('pointerdown',e=>{ cv.setPointerCapture(e.pointerId); pts.set(e.pointerId,[e.offsetX,e.offsetY]); two=null; last=null; ghost=null; pinch=pts.size>1; if (pinch) wait=null; if (!frame||pinch||e.button!==0||F.on) return; if (e.pointerType==='touch'&&S.tool!=='move') wait=[e.offsetX,e.offsetY,at(e)]; else if (!tap(at(e))) begin(at(e)); });
cv.addEventListener('pointermove',e=>{ if (!pts.has(e.pointerId)) return; if (F.rec) return; const o=pts.get(e.pointerId), dx=e.offsetX-o[0], dy=e.offsetY-o[1]; pts.set(e.pointerId,[e.offsetX,e.offsetY]);
  if (wait&&pts.size===1) { if (Math.hypot(e.offsetX-wait[0],e.offsetY-wait[1])<9) return; begin(wait[2]); wait=null; }
  if (pts.size===2) { const [a,b]=[...pts.values()], d=Math.hypot(a[0]-b[0],a[1]-b[1]), m=[(a[0]+b[0])/2,(a[1]+b[1])/2]; if (two) { zoom(d/two.d,...m); cam.x-=(m[0]-two.m[0])/cam.z; cam.y-=(m[1]-two.m[1])/cam.z; fit(); } two={d,m}; return; }
  if (F.on||S.tool==='move'||e.buttons===2||e.buttons===4) { cam.x-=dx/cam.z; cam.y-=dy/cam.z; fit(); return; } if (!pinch) drag(at(e)); });
for (const t of ['pointerup','pointercancel']) cv.addEventListener(t,e=>{ const up=t==='pointerup'; if (wait&&up&&!tap(wait[2])) { if (!['cut','wall'].includes(S.tool)) begin(wait[2]); } wait=null; pts.delete(e.pointerId); two=null; if (up&&!pinch&&!F.on) finish(at(e)); else ghost=null; last=null; });
cv.addEventListener('contextmenu',e=>e.preventDefault()); cv.addEventListener('wheel',e=>{ e.preventDefault(); if (!F.rec) zoom(Math.exp(-e.deltaY*.0016),e.offsetX,e.offsetY); },{passive:false});
cv.addEventListener('keydown',e=>{ const m={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]}[e.key]; if (m) { cam.x+=m[0]*40/cam.z; cam.y+=m[1]*40/cam.z; fit(); e.preventDefault(); } else if (e.key==='+'||e.key==='=') zoom(1.3); else if (e.key==='-') zoom(1/1.3); });

// ---------- go. A link can carry a whole experiment
new ResizeObserver(size).observe(cv); size(); boot(); document.fonts?.load('700 5px Caveat','P').then(()=>{ if (gfx.ok&&gfx.printed) { gfx.printed=''; paper(); } }).catch(()=>{}); window.lab={S,cam,film,F,get f(){return frame},get gfx(){return gfx}};
const hash=async()=>{ const m=location.hash.match(/^#b=([\w-]+)$/); if (!m) return; const b=await Boards.unpack(m[1]); if (b) { b.shared=true; load(b,null,'live'); } else $('note').textContent='That link is damaged, so here is a preset instead.'; }; hash(); addEventListener('hashchange',hash);
// phones drop the picture when the page sleeps, so draw everything again from scratch
cv.addEventListener('webglcontextlost',e=>e.preventDefault()); cv.addEventListener('webglcontextrestored',()=>{ gfx=new GFX(cv,WS); if (!gfx.ok) return; size(); paper(); });
// slow graphics: fewer pixels rather than fewer frames
let was=0, slow=0, seenN=0; (function loop(t) { const d=t-was; was=t; if (d<250) { slow+=d; if (++seenN===50) { if (slow/50>30&&Q>.55&&!F.rec) { Q=Math.max(.55,Q*.82); size(); } slow=seenN=0; } } tick();
  if (gfx.ok&&frame) { let f=F.on?moment(Math.min(.1,d/1000)):frame; if (ghost&&!F.on) { const [[a,b],[c,e]]=ghost; f={...f,salts:[...f.salts,[(a+c)/2,(b+e)/2,7,Math.hypot(c-a,e-b)/2+1.2,1,Math.atan2(e-b,c-a),-1]]}; } gfx.paint(f,cam,t/1000); if (snap) { snap(); snap=null; } } labels(t); requestAnimationFrame(loop); })(0);

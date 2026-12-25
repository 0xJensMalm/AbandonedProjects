// The first visit: a grown dish, one oat to give, then a quick tour. Everything here can be skipped, and is shown only once.
const I={on:false,step:'',rate:10,t0:0,from:null}, BAIT=[62,71]; // where the ring asks for an oat: bare agar beside the slime of grown.js
const seenIt=()=>store.get('slime-seen')==='1';
function intro() { I.on=true; I.step='look'; I.t0=0; I.rate=10; document.body.classList.add('intro'); $('intro').hidden=false; $('line').textContent=''; }
const line=t=>{ const e=$('line'); if (e.textContent===t) return; e.textContent=t; e.style.animation='none'; void e.offsetWidth; e.style.animation=''; };
// an oat always lands on the agar, however far out the tap was
function bait(p) { if (!frame||I.step==='done') return; const [cx,cy]=[WS[0]/2,WS[1]/2], d=Math.hypot(p[0]-cx,p[1]-cy), k=Math.min(1,55/(d||1)), q=[cx+(p[0]-cx)*k,cy+(p[1]-cy)*k]; fresh=true; act('feed',...q,0,2.1,Math.random()*6.28); if (I.step!=='fed') { I.step='fed'; I.t0=performance.now(); I.rate=50; $('bait').hidden=true; line('It can smell it.'); } I.oat=q; }
function reveal(tour) { if (!I.on) return; store.set('slime-seen','1'); const w0=W; I.on=false; $('intro').hidden=true; document.body.classList.remove('intro'); document.body.classList.add('arrive'); setTimeout(()=>document.body.classList.remove('arrive'),700); S.spd=1; size(); fit(true); I.from={x:cam.x,d:(W-w0)/2/cam.z,t:performance.now()}; ui(); if (tour) setTimeout(()=>guide(0),750); }
// runs with every picture
function stage(now) { if (I.from) { const k=Math.min(1,(now-I.from.t)/650), e=(1-k)**3; cam.x=I.from.x+I.from.d*e; fit(); if (k>=1) I.from=null; }
  if (!I.on||!frame) return; if (!I.t0) I.t0=now; const s=(now-I.t0)/1000;
  if (I.step==='look'&&s>1.7) { I.step='ask'; $('bait').hidden=false; line('It’s hungry. Tap to drop an oat.'); }
  if (I.step==='ask') { const b=$('bait').style; b.left=W/2+(BAIT[0]-cam.x)*cam.z+'px'; b.top=H/2+(BAIT[1]-cam.y)*cam.z+'px'; }
  if (I.step==='fed') { const f=frame.foods.find(f=>Math.hypot(f[0]-I.oat[0],f[1]-I.oat[1])<.1); if ((f?.[6]>=0&&s>2.4)||s>7) { I.step='done'; I.t0=now; I.rate=12; line('No brain, yet it finds the shortest route.'); } }
  if (I.step==='done'&&s>2.8) reveal(true); }
// called by app.js once the page is set up
function wire() {
  $('bait').addEventListener('click',()=>bait(BAIT)); $('skip').addEventListener('click',()=>reveal(false));
  $('next').addEventListener('click',e=>{ e.stopPropagation(); guide(at_+1); }); $('quit').addEventListener('click',e=>{ e.stopPropagation(); guide(-1); }); $('tour').addEventListener('click',()=>guide(at_+1)); addEventListener('resize',aim);
  $('tour').addEventListener('keydown',e=>{ if (e.key==='ArrowRight') guide(at_+1); else if (e.key==='ArrowLeft'&&at_>0) guide(at_-1); else if (e.key==='Escape') guide(-1); else if (e.key!=='Tab') return; else { e.preventDefault(); (document.activeElement===$('next')?$('quit'):$('next')).focus(); } e.stopPropagation(); });
  $('tourist').addEventListener('click',()=>{ menu(false); guide(0); });
}

// ---------- the tour: what to point at, a name, and one line
const TOUR=[
 [['t-food'],'Food','Oats, leaves and bread. Slime grows towards what it smells.'],
 [['t-slime'],'Slime','Five species. Place more, or grow another one here. Strangers never fuse.'],
 [['t-block'],'Block','Walls, gates, stones and salt. Make it find a way round.'],
 [['t-cut','t-erase','t-undo'],'Cut, erase, undo','Cut a vein and watch the net repair itself.'],
 [['bar'],'Time','Pause, speed up or start over. Then see what flows inside the veins, or save a time-lapse film.'],
 [['presets','tab-exp'],'Experiments','Mazes, maps, bark and stone, ready to run.'],
 [['mode','tab-exp'],'Live and Build','Build your own board from scratch, run it, and share it as a link.'],
 [['p-slime','p-data','tab-slime','tab-data'],'DNA and live data','Change how it behaves, and read how it is doing.']];
let at_=-1;
const box=ids=>{ const R=ids.map(i=>$(i).getBoundingClientRect()).filter(r=>r.width&&r.height); if (!R.length) return null; const x=Math.min(...R.map(r=>r.left)), y=Math.min(...R.map(r=>r.top)); return [Math.max(4,x-5),Math.max(4,y-5),Math.min(innerWidth-4,Math.max(...R.map(r=>r.right))+5),Math.min(innerHeight-4,Math.max(...R.map(r=>r.bottom))+5)]; };
function guide(i) { if (i<0||i>=TOUR.length) { at_=-1; $('tour').hidden=true; cv.focus({preventScroll:true}); return; } if (at_<0) { if (F.on) reel(false); if (S.flow) flow(false); if (building()) mode('live'); S.list='presets'; open=false; ui(); document.querySelector('aside').scrollTop=0; } at_=i; const [,n,t]=TOUR[i]; $('tour').hidden=false; $('tn').textContent=n; $('tt').textContent=t; $('tc').textContent=`${i+1} of ${TOUR.length}`; $('next').textContent=i===TOUR.length-1?'Start':'Next'; aim(); $('next').focus({preventScroll:true}); }
function aim() { if (at_<0) return; const r=box(TOUR[at_][0]); if (!r) return guide(at_+1); const [a,b,c,d]=r, s=$('ring').style, e=$('tip'); s.left=a+'px'; s.top=b+'px'; s.width=c-a+'px'; s.height=d-b+'px'; const w=e.offsetWidth, h=e.offsetHeight, side=a-w-14; let x=(a+c-w)/2, y=b-h-14; if (side>8&&c>innerWidth-60&&a>innerWidth*.5) { x=side; y=(b+d-h)/2; } else if (y<8) y=d+14; e.style.left=clamp(x,8,innerWidth-w-8)+'px'; e.style.top=clamp(y,8,innerHeight-h-8)+'px'; }

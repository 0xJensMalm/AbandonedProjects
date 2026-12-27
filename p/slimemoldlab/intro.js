// The first visit, and the cards that explain. A grown dish stands still until it gets an oat. When the slime has found the oat,
// the camera goes there and shows the circulation, then heads back to the whole lab. Shown once; the menu can show it again.
const I={on:false,step:'',rate:0,t0:0,card:null,oat:null,fly:null,tip:0}, BAIT=[62,71]; // where the ring asks for an oat: bare agar beside the slime of grown.js
const seenIt=()=>store.get('slime-opening-2')==='1', coarse=matchMedia('(pointer:coarse)').matches;
const PICTO=()=>({zoom:'<circle cx="10.500" cy="10.500" r="6.500"/><path d="m15.500 15.500 5 5M8 10.500h5M10.500 8v5"/>',move:ICON.move,tools:ICON.food,panel:'<path d="M3 5h18v14H3zM14 5v14"/>',ground:'<path d="M3 8l9-4 9 4-9 4zM3 13l9 4 9-4"/>',slime:ICON.slime,run:'<path d="M7 4l13 8-13 8z"/>'});
// title, one or two sentences, lines with a small picture, and the button
const SAY={
 wake:['Slime Mold Lab','A slime mold is one giant cell. It has no brain, but it grows a network of veins to find food. It is always hungry.',[],'Place an oat'],
 food:['Food becomes energy','Slime finds food, and spreads the energy back through the network. Each colour comes from its own meal.',[],'Back to normal view'],
 look:['Look around','',coarse?[['zoom','<b>Pinch</b> to zoom'],['move','<b>Drag with two fingers</b> to move around'],['tools','Pick a tool, then <b>tap the dish</b>'],['panel','More experiments, or build your own, under <b>Experiments</b>']]:[['zoom','<b>Scroll</b> to zoom'],['move','<b>Drag with the right button</b> to move around'],['tools','Pick a tool below, then <b>click the dish</b>'],['panel','More experiments, or build your own, <b>in the panel</b>']],'Got it'],
 build:['Build your own','Nothing grows until you run it.',[['ground','Pick a <b>surface</b>'],['slime','Place <b>slime</b>, then <b>food</b> and <b>walls</b>'],['run','Press <b>Run experiment</b>, then save it or share the link']],'Start building']};
let said='';
// the card that belongs to this moment
function say() { const k=S.flow?'food':F.on?null:I.card, e=$('say'), none=k==='food'&&frame?.flow&&!frame.met.some(Boolean), key=k+none; e.hidden=!k; if (!k||key===said) { if (!k) said=''; return; } said=key; const [h,p,l,b]=SAY[k]; e.dataset.k=k; $('sayh').textContent=h; $('sayp').textContent=none?'It has not reached any food yet. Let it grow first, then look again.':p; $('sayp').hidden=!p; $('says').hidden=!l.length; $('says').innerHTML=l.map(([i,t])=>`<li><svg viewBox="0 0 24 24" aria-hidden="true">${PICTO()[i]}</svg><span>${t}</span></li>`).join(''); $('ok').textContent=b; }
function okay() { const k=S.flow?'food':I.card; if (k==='wake') return bait(BAIT); if (k==='food') { if (I.on) reveal(true); else flow(false); return; } if (k==='build') store.set('slime-build','1'); I.card=null; say(); }

function intro() { did('hello'); Object.assign(I,{on:true,step:'wake',rate:0,card:'wake',oat:null,fly:null,tip:0}); document.body.classList.add('intro'); $('intro').hidden=$('bait').hidden=false; }
// the oat that starts it all. It always lands on the agar, however far out the tap was
function bait(p) { if (!frame||I.step!=='wake') return; const [cx,cy]=[WS[0]/2,WS[1]/2], d=Math.hypot(p[0]-cx,p[1]-cy), k=Math.min(1,55/(d||1)); I.oat=[cx+(p[0]-cx)*k,cy+(p[1]-cy)*k]; did('oat'); fresh=true; act('feed',...I.oat,0,2.1,Math.random()*6.28); Object.assign(I,{step:'fed',t0:performance.now(),from:frame.t,rate:50,card:null}); $('bait').hidden=true; say(); }
// move the camera so that zooming and moving feel like one motion
const fly=(to,ms)=>{ I.fly={a:{x:cam.x,y:cam.y,z:cam.z},b:to,t:performance.now(),ms}; };
// the whole lab, from wherever the first visit had come to
function reveal(tip) { if (!I.on) return; did(tip?'opening':'skip'); store.set('slime-opening-2','1'); I.on=false; I.card=null; I.step=''; S.rate=20; if (S.flow) flow(false); const {x,y,z}=cam, w=W, h=H; $('intro').hidden=true; document.body.classList.remove('intro'); document.body.classList.add('arrive'); setTimeout(()=>document.body.classList.remove('arrive'),700); S.spd=1; size(); fit(true); const to={x:cam.x,y:cam.y,z:cam.z}; Object.assign(cam,{x:x+(W-w)/2/z,y:y+(H-h)/2/z,z}); fly(to,z>to.z*1.2?1500:650); I.tip=tip?performance.now()+10000:0; ui(); }
// runs with every picture
function stage(now) {
  if (I.fly) { const {a,b,t,ms}=I.fly, k=clamp((now-t)/ms,0,1), e=k*k*(3-2*k), z=a.z*(b.z/a.z)**e, u=Math.abs(b.z/a.z-1)<.01?e:(1/z-1/a.z)/(1/b.z-1/a.z); cam.z=z; cam.x=a.x+(b.x-a.x)*u; cam.y=a.y+(b.y-a.y)*u; fit(); if (k>=1) I.fly=null; }
  if (I.tip&&now>I.tip&&!S.flow&&!building()&&!F.on&&!open&&$('track').hidden) { I.tip=0; I.card='look'; ui(); }
  if (!I.on||!frame) return; const s=(now-I.t0)/1000;
  if (I.step==='wake') { const b=$('bait').style; b.left=W/2+(BAIT[0]-cam.x)*cam.z+'px'; b.top=H/2+(BAIT[1]-cam.y)*cam.z+'px'; }
  if (I.step==='fed') { const f=frame.foods.find(f=>Math.hypot(f[0]-I.oat[0],f[1]-I.oat[1])<.1); if (f?.[6]>=0) I.met||=now; if ((I.met&&now-I.met>1200&&s>2.4)||frame.t-I.from>800) { I.met=0; Object.assign(I,{step:'zoom',rate:12}); fly({x:I.oat[0]+(W>H?12:0),y:I.oat[1]+(W>H?0:9),z:Math.max(cam.z*1.9,Math.min(W,H)/52)},1600); } }
  else if (I.step==='zoom'&&!I.fly) { I.step='flow'; S.rate=70; flow(true); } }
// called by app.js once the page is set up
function wire() { $('bait').addEventListener('click',()=>bait(BAIT)); $('skip').addEventListener('click',()=>reveal(false)); $('ok').addEventListener('click',okay);
  $('tourist').addEventListener('click',()=>{ menu(false); if (S.flow) flow(false); stash(); Object.assign(S,{stage:'culture',who:null,board:null,own:null,mode:'live',run:true,seed:3,spd:1,p:{},tool:'oat'}); first=true; open=false; intro(); boot(); size(); fit(true); }); }

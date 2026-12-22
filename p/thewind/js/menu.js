/* ---------- The menu: route cards, forecast and cargo; then pause, sound button and controls ---------- */
const windIcon=(a,w)=>`<svg viewBox="-12 -12 24 24" aria-hidden="true"><g transform="rotate(${a+180})"><path d="M0 9V-8M-5-3L0-9L5-3" fill="none" stroke="#1b1d24" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/></g></svg>`;
function skyIcon(wx,h){h%=24;const night=h>22.4||h<4.9,low=(h>18.4||h<7)&&!night;const sun=night?'<circle r="15" fill="#24356f"/><path d="M4-9a9 9 0 1 0 5 13A8 8 0 0 1 4-9z" fill="#ffeeb0"/>':`<circle r="8.5" fill="${low?'#ff9a52':'#ffd23f'}"/><path d="M0-15v3M0 12v3M-15 0h3M12 0h3M-10.6-10.6l2 2M8.6 8.6l2 2M-10.6 10.6l2-2M8.6-8.6l2-2"/>`,
  cl=c=>`<path d="M-13 9c-6 0-6-8 0-8c0-8 11-10 13-3c5-4 12 0 11 5c6 0 5 6 1 6z" fill="${c}"/>`;return `<svg viewBox="-18 -18 36 36" aria-hidden="true" fill="none" stroke="#1b1d24" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${wx<.7?sun:''}${wx<.15?'':cl(wx<.7?'#fff':night?'#3f4d63':'#7f8f96')}${wx<.7?'':'<path d="M-9 12l-2 5M7 12l-2 5"/><path d="M1 6l-5 6h4l-2 5 7-7h-4l3-4z" fill="#ffd23f" stroke-width="1.2"/>'}</svg>`}
const seaWord=v=>v<.15?'Calm':v<.4?'Light':v<.7?'Rough':'Heavy',risk=w=>w<.25?'Hardy':w<.6?'Dislikes water':'Ruined by water';
$('routes').innerHTML=ROUTES.map((r,i)=>`<article class="rc" data-i="${i}"><button class="hd" id="hd${i}" aria-expanded="false" aria-controls="bd${i}"><h2>${r.from} to ${r.to}</h2><span class="nm">${r.name}. ${r.when}</span><i aria-hidden="true"></i></button>
  <div class="bd" id="bd${i}" role="region" aria-labelledby="hd${i}" inert><div class="in"><div class="map">${mapSVG(r)}</div><div class="info"><p class="ab">${r.about}</p>
  <div class="fc" aria-label="Forecast">${[['Leaving',.03],['Under way',.3],[r.id=='stock'?'Stad':'Midway',.62],['Arriving',.95]].map(([n,s])=>{const w=key(r.wind,s,2);return`<div><span>${n}</span>${skyIcon(key(r.weather,s),key(r.hour,s))}<b>${windIcon(key(r.wind,s,1),w)}${Math.round(w)} m/s</b><span>${seaWord(key(r.sea,s))}</span></div>`}).join('')}</div>
  <div class="cg" role="group" aria-label="Cargo">${r.cargo.map((c,j)=>`<button data-c="${j}" aria-pressed="${!j}"><b>${c.name}</b><span>${c.price} dalers</span><span>${risk(c.wet)}</span></button>`).join('')}</div><button class="go">Cast off</button></div></div></div></article>`).join('');
let ri=0;const cards=[...document.querySelectorAll('.rc')];
function pick(i,j=-1){const same=i==ri;ri=i;ROUTE=ROUTES[i];const c=cards[i];if(j<0)j=[...c.querySelectorAll('[data-c]')].findIndex(b=>b.getAttribute('aria-pressed')=='true');c.querySelectorAll('[data-c]').forEach((b,n)=>b.setAttribute('aria-pressed',n==j));cargo=ROUTE.cargo[j];boat.load(cargo.look);if(!same||!town)scenery();if(!same&&mode=='title')reset()}
/* The cards lie closed until you choose one, and only one is open at a time. -1 closes them all. */
function showCard(i){openCard=i;cards.forEach((c,n)=>{c.classList.toggle('open',n==i);c.querySelector('.hd').setAttribute('aria-expanded',n==i);c.querySelector('.bd').inert=n!=i});$('routes').classList.toggle('any',i>=0);if(i>=0)pick(i)}
cards.forEach((c,i)=>{c.querySelector('.hd').onclick=()=>showCard(openCard==i?-1:i);c.querySelector('.go').onclick=()=>{pick(i);castOff()};c.querySelectorAll('[data-c]').forEach(b=>b.onclick=()=>pick(i,+b.dataset.c))});
addEventListener('keydown',e=>{if(mode!='title')return;if(/^Arrow(Left|Right)$/.test(e.key)){e.preventDefault();const n=openCard<0?(e.key=='ArrowRight'?0:cards.length-1):clamp(openCard+(e.key=='ArrowRight'?1:-1),0,cards.length-1);showCard(n);$('hd'+n).focus({preventScroll:true})}else if(e.key=='Escape'&&openCard>=0)showCard(-1)});
function castOff(){DEV.hold=false;$('d-hold').setAttribute('aria-pressed',false);audio();soundRun(true);reset();inp.helm=0;inp.brace=.6;mode='play';$('title').hidden=true;$('hud').hidden=false;$('choice').hidden=true;$('cap').classList.remove('on');
  const l=$('track').querySelectorAll('span');[ROUTE.from,ROUTE.hazard.replace(/^the /,'').replace(/^./,c=>c.toUpperCase()),ROUTE.to].forEach((t,i)=>l[i].textContent=t);$('choice').querySelector('p').textContent=ROUTE.ask;[['inside',ROUTE.near],['outside',ROUTE.far]].forEach(([i,[a,b]])=>$(i).innerHTML='<b>'+a+'</b>'+b)}
function toMenu(){pause(false);$('hud').hidden=true;$('choice').hidden=true;$('end').hidden=true;$('title').hidden=false;mode='title';reset();showCard(-1)}
$('again').onclick=$('quit').onclick=toMenu;
/* Pause stops the voyage and the sound. redraw lets a few frames through so the picture keeps up with a resized window. */
let paused=false,redraw=0;
function pause(on){on=on&&mode=='play';if(on==paused)return;paused=on;redraw=2;$('paused').hidden=!on;$('pause').setAttribute('aria-pressed',on);$('pause').setAttribute('aria-label',on?'Sail on':'Pause');for(const k in K)K[k]=0;inp.helm=0;soundRun(!on);if(on)$('resume').focus({preventScroll:true})}
function setSound(on){$('sound').setAttribute('aria-pressed',on);soundOn(on)}
$('pause').onclick=()=>pause(!paused);$('resume').onclick=()=>pause(false);$('sound').onclick=()=>setSound(!sound);$('sound').setAttribute('aria-pressed',sound);
addEventListener('keydown',e=>{if(e.repeat)return;if(e.key=='Escape'||(e.key==' '&&!e.target.closest('button,input')))pause(!paused);if(/^m$/i.test(e.key))setSound(!sound)});addEventListener('resize',()=>redraw=2);

/* controls: keys or mouse on a computer, two joysticks on a phone, and drag the picture to look around */
function slider(el,set,up){const mv=e=>{if(el.on!==e.pointerId)return;const r=el.getBoundingClientRect();set(clamp((e.clientX-r.left-30)/(r.width-60)));e.preventDefault()};el.addEventListener('pointerdown',e=>{el.setPointerCapture(e.pointerId);el.on=e.pointerId;mv(e)});el.addEventListener('pointermove',mv);for(const n of['pointerup','pointercancel','lostpointercapture'])el.addEventListener(n,()=>{el.on=null;up&&up()})}
slider($('helm'),v=>inp.helm=v*2-1,()=>inp.helm=0);slider($('brace'),v=>inp.brace=v);
function joystick(zone,joy,home,set){let id=null,ox=0,oy=0;const knob=joy.querySelector('s'),rest=()=>{id=null;joy.classList.remove('held');joy.style.left=home[0];joy.style.top=home[1];knob.style.transform='';set(0,0)};
  zone.addEventListener('pointerdown',e=>{if(id!==null)return;id=e.pointerId;joy.classList.add('held');zone.setPointerCapture(id);[ox,oy]=at2(e);ox=clamp(ox,66,W-66);oy=clamp(oy,66,H-62);joy.style.left=ox+'px';joy.style.top=oy+'px';e.preventDefault()});
  zone.addEventListener('pointermove',e=>{if(e.pointerId!==id)return;let[x,y]=at2(e);x-=ox;y-=oy;const l=Math.hypot(x,y),k=l>46?46/l:1;x*=k;y*=k;knob.style.transform=`translate(${x}px,${y}px)`;const dz=v=>Math.sign(v)*clamp((Math.abs(v)/46-.10)/.90);set(dz(x),dz(y))});
  for(const n of['pointerup','pointercancel','lostpointercapture'])zone.addEventListener(n,e=>{if(e.pointerId===id)rest()});rest()}
joystick($('zoneL'),$('joyL'),['92px','calc(100% - 84px)'],x=>inp.helm=x);
joystick($('zoneR'),$('joyR'),['calc(100% - 92px)','calc(100% - 84px)'],(x,y)=>inp.sail=Math.abs(x)>Math.abs(y)?x:-y);
addEventListener('pointerdown',e=>{if(e.pointerType=='touch'&&!touch){touch=true;size()}},true);
/* the camera: drag to look round, up and down; scroll or pinch to zoom; double-click to go back to the usual view */
{const c=$('c'),P=new Map();let gap=0,tap=[-1e9,0,0];const spread=()=>{const[a,b]=[...P.values()];return Math.hypot(a[0]-b[0],a[1]-b[1])};
 c.addEventListener('pointerdown',e=>{P.set(e.pointerId,at2(e));look=1;view.back=false;c.setPointerCapture(e.pointerId);if(P.size==2)gap=spread();
  const q=at2(e),n=e.timeStamp;if(mode=='play'&&P.size==1){if(n-tap[0]<320&&Math.hypot(q[0]-tap[1],q[1]-tap[2])<30){viewReset();tap=[-1e9,0,0]}else tap=[n,...q]}});
 c.addEventListener('pointermove',e=>{const p=P.get(e.pointerId);if(!p)return;const q=at2(e);P.set(e.pointerId,q);if(P.size==2){const g=spread();if(mode=='play'&&g>20&&gap>20)zoomBy(gap/g);gap=g;return}if(P.size>2)return;
  G.look=wrap(((G.look||0)-(q[0]-p[0])/W*4)/D2R)*D2R;lookT=2.5;if(mode=='play')view.want.tilt=clamp(view.want.tilt+(q[1]-p[1])/H*2,-.22,1.1)});
 for(const n of['pointerup','pointercancel','lostpointercapture'])c.addEventListener(n,e=>{P.delete(e.pointerId);if(!P.size)look=0});
 c.addEventListener('wheel',e=>{e.preventDefault();if(mode=='play'&&!paused)zoomBy(Math.exp(clamp(e.deltaY*(e.deltaMode?18:1),-120,120)*(e.ctrlKey?.010:.0022)))},{passive:false});
 $('zi').onclick=()=>zoomBy(.8);$('zo').onclick=()=>zoomBy(1.25);$('zr').onclick=viewReset;
 addEventListener('keydown',e=>{if(mode!='play'||e.repeat||e.ctrlKey||e.metaKey)return;if(e.key=='0')viewReset();else if(/^[+=]$/.test(e.key))zoomBy(.9);else if(/^[-_]$/.test(e.key))zoomBy(1.1)})}
const K={};addEventListener('keydown',e=>{if(e.target.type=='range'&&/^arrow/i.test(e.key))return;K[e.key.toLowerCase()]=1;if(mode=='play'&&/^arrow/i.test(e.key))e.preventDefault()});addEventListener('keyup',e=>{K[e.key.toLowerCase()]=0;if(/^(arrow(left|right)|a|d)$/i.test(e.key))inp.helm=0});addEventListener('blur',()=>{for(const k in K)K[k]=0;inp.helm=0});
function keys(dt){if(mode=='play'){const z=((K['-']||K['_'])?1:0)-((K['+']||K['='])?1:0),q=(K.e?1:0)-(K.q?1:0);if(z)zoomBy(Math.exp(z*dt*1.3));if(q){view.back=false;G.look=wrap(((G.look||0)+q*dt*1.3)/D2R)*D2R}}const h=((K.d||K.arrowright)?1:0)-((K.a||K.arrowleft)?1:0);if(h)inp.helm=clamp(inp.helm+h*dt*4,-1,1);const b=((K.w||K.arrowup)?1:0)-((K.s||K.arrowdown)?1:0);const c=b||inp.sail||0;if(c)inp.brace=clamp(inp.brace+c*dt*.65)}

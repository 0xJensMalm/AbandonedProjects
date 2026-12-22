/* ---------- Sound ----------
   The files are named in sound/list.js. MIX says how loud each loop is in the wind and sea of the moment, and cues() decides when a single sound plays.
   Loops without a file are covered by two stand-ins made here from noise: one for the wind, one for the water. */
let AC,master,sound=true;try{sound=localStorage.getItem('thewind-sound')!='off'}catch(e){}

/* w: wind in m/s, sea: 0 calm to 1 heavy, v: boat speed, move: how much the boat is working, 0 to 1 */
const MIX={
  wind_soft:   m=>smooth(1,7,m.w)*(1-.7*smooth(10,17,m.w)),
  wind_strong: m=>smooth(8,20,m.w),
  wind_rigging:m=>smooth(9,19,m.w),
  sea_calm:    m=>1-smooth(.3,.75,m.sea),
  sea_storm:   m=>smooth(.3,.9,m.sea),
  hull_slow:   m=>smooth(.5,4,m.v)*(1-.8*smooth(8,14,m.v)),
  hull_fast:   m=>smooth(6,16,m.v),
  wood_creak:  m=>.12+.88*m.move
};
const WIND=['wind_soft','wind_strong','wind_rigging'],WATER=['sea_calm','sea_storm','hull_slow','hull_fast'];
const FADE=2;                       // seconds a loop overlaps itself, so the join is never heard
const LOCAL=location.protocol=='file:'; // opened by double-click: the browser won't hand over the files, so plain audio players are used
const LOUD=LOCAL?1:1.9;            // overall volume; a plain audio player can't go above 1
const loops={},shots={},heard=[];
let standWind,standWater;

function audio(){if(AC)return;
  try{AC=new(window.AudioContext||webkitAudioContext)()}catch(e){AC=null;return}
  master=AC.createGain();master.gain.value=sound?LOUD:0;
  const limit=AC.createDynamicsCompressor();limit.threshold.value=-9;limit.ratio.value=12;limit.knee.value=6;limit.attack.value=.003;master.connect(limit).connect(AC.destination);
  // the stand-ins
  const b=AC.createBuffer(1,AC.sampleRate*4,AC.sampleRate),d=b.getChannelData(0);let l=0;for(let i=0;i<d.length;i++){l=l*.97+(Math.random()*2-1)*.03;d[i]=l*5+(Math.random()*2-1)*.12}
  const noise=(type,q)=>{const s=AC.createBufferSource(),f=AC.createBiquadFilter(),g=AC.createGain();s.buffer=b;s.loop=true;f.type=type;f.Q.value=q;g.gain.value=0;s.connect(f).connect(g).connect(master);s.start(0,Math.random()*3);return{f,g}};
  standWind=noise('bandpass',1.4);standWater=noise('lowpass',.4);
  // the files
  for(const name in SOUND_FILES)for(const file of SOUND_FILES[name]){const url='sound/mp3/'+file;
    if(name in MIX){if(!loops[name])loops[name]=LOCAL?localLoop(url):loop_(url)}
    else{const list=shots[name]=shots[name]||[];if(LOCAL){const el=new Audio(url);el.preload='auto';el.oncanplaythrough=()=>{if(!list.includes(el))list.push(el)}}else load(url).then(buf=>buf&&list.push(buf))}}
}
const load=url=>fetch(url).then(r=>{if(!r.ok)throw Error(r.status);return r.arrayBuffer()}).then(a=>new Promise((ok,no)=>AC.decodeAudioData(a,ok,no))).catch(e=>{console.warn('Sound file not loaded:',url,e.message);return null});
const curve=up=>Float32Array.from({length:33},(_,i)=>Math.sin((up?i:32-i)/32*Math.PI/2)),RISE=curve(true),FALL=curve(false);

/* A loop: the same recording started again and again, each start fading in over the end of the last. */
function loop_(url){const L={ready:false,level:0,next:0,out:AC.createGain(),pan:AC.createStereoPanner?AC.createStereoPanner():null};
  L.out.gain.value=0;L.pan?L.out.connect(L.pan).connect(master):L.out.connect(master);
  load(url).then(buf=>{if(buf&&buf.duration>FADE*3){L.buf=buf;L.ready=true}});
  const start=(at,from)=>{const s=AC.createBufferSource(),g=AC.createGain(),len=L.buf.duration-from;s.buffer=L.buf;g.gain.value=0;g.gain.setValueCurveAtTime(RISE,at,FADE);g.gain.setValueCurveAtTime(FALL,at+len-FADE,FADE);s.connect(g).connect(L.out);s.start(at,from);s.stop(at+len);L.next=at+len-FADE};
  L.set=(v,pan)=>{L.level=v;const n=AC.currentTime;if(!L.ready)return;
    if(!L.next)start(n+.05,Math.random()*(L.buf.duration-FADE*3));else if(n>L.next-1)start(Math.max(L.next,n+.02),0);
    L.out.gain.setTargetAtTime(v,n,.5);if(L.pan)L.pan.pan.setTargetAtTime(pan,n,.8)};
  return L}

/* The same loop with two plain audio players, for a game opened straight from the folder. */
function localLoop(url){const L={ready:false,level:0,now:0},P=[0,1].map(()=>{const e=new Audio(url);e.preload='auto';return e});let i=0,going=false;
  P[0].oncanplaythrough=()=>L.ready=true;
  L.set=(v,_,dt)=>{L.level=v;if(!L.ready||paused)return;L.now+=(v-L.now)*Math.min(1,dt*2);
    if(!going){going=true;P[0].play().catch(()=>going=false)}
    const a=P[i],b=P[1-i],left=a.duration-a.currentTime;if(left<FADE&&b.paused){b.currentTime=0;b.play().catch(()=>{})}
    if(a.ended||left<=.03){i=1-i}
    for(const e of P){const t=e.currentTime,k=Math.min(1,t/FADE,(e.duration-t)/FADE)||0;e.volume=sound?clamp(L.now*Math.sin(clamp(k)*Math.PI/2)):0}};
  L.run=on=>{for(const e of P)if(on){if(e.held)e.play().catch(()=>{});e.held=false}else if(!e.paused){e.held=true;e.pause()}};
  return L}

/* Play one of the recordings of a single sound, never the same one twice in a row, a little higher or lower each time. */
function shot(name,vol,pan=0){const list=shots[name];if(!list||!list.length||!sound||vol<.02)return;
  let k=Math.floor(Math.random()*list.length);if(list.length>1&&k==list.last)k=(k+1)%list.length;list.last=k;
  vol=clamp(vol*SOUND_LEVEL[name]);const rate=.93+Math.random()*.14;heard.push(name);if(heard.length>40)heard.shift();
  if(LOCAL){const e=list[k].cloneNode();e.volume=vol;e.playbackRate=rate;e.play().catch(()=>{});return}
  const s=AC.createBufferSource(),g=AC.createGain();s.buffer=list[k];s.playbackRate.value=rate;g.gain.value=vol;let o=s.connect(g);if(AC.createStereoPanner){const p=AC.createStereoPanner();p.pan.value=pan;o=o.connect(p)}o.connect(master);s.start()}

/* When the single sounds play. S remembers what was going on a moment ago. */
const S={wind:0,move:0,wait:{}};
function cues(dt,pan){const w=G.w.w,wait=S.wait,free=(n,secs)=>{if(wait[n]>0)return false;wait[n]=secs;return true};for(const n in wait)wait[n]-=dt;
  S.wind+=(w-S.wind)*Math.min(1,dt/4);if(w>6&&w-S.wind>w*.055&&free('gust',8))shot('gust',smooth(5,18,w),pan*1.6);
  if(G.vy<-2.4&&G.v>6&&free('bow',.9))shot('bow_splash',clamp((-G.vy-2)/4,.35,1)*(.6+.4*smooth(6,15,G.v)),(Math.random()-.5)*.3);
  for(const b of G.bigs)if(!b.heard&&b.q<26){b.heard=true;shot('wave_pass',b.g*smooth(1,7,b.A),(Math.random()-.5)*.4)}
  if(G.flap>.3&&free('flap',1.2+Math.random()*1.8))shot('sail_flap',clamp(G.flap)*smooth(2,12,w),pan);
  if(G.surf&&!S.surf&&free('surf',9))shot('surf_start',1);S.surf=G.surf}

/* Called once for every step of the voyage. */
function soundStep(dt){if(!AC)return;const n=AC.currentTime,quiet=mode=='title'?.35:1;
  const move=(Math.abs(G.pitch-(S.p??G.pitch))+Math.abs(G.roll+G.heel*D2R-(S.r??0)))/Math.max(dt,.001);S.p=G.pitch;S.r=G.roll+G.heel*D2R;S.move+=(smooth(.01,.2,move)-S.move)*Math.min(1,dt*1.5);
  const m={w:G.w.w,sea:U.uSea.value,v:G.v,move:S.move},from=G.w.a*D2R,E=cam.matrixWorld.elements,pan=clamp((Math.sin(from)*E[0]-Math.cos(from)*E[2])*.3,-.3,.3); // the wind is heard from the side it blows from
  if(mode=='play')cues(dt,pan);
  const all={},drift=i=>.88+.12*Math.sin(G.t*(.13+i*.031)+i*2);
  Object.keys(MIX).forEach((k,i)=>{const v=all[k]=MIX[k](m);if(loops[k])loops[k].set(v*SOUND_LEVEL[k]*drift(i)*quiet,WIND.includes(k)?pan:0,dt)});
  // the stand-ins fill in only for the loops that have no file yet
  const share=names=>{let a=0,b=1e-6;for(const k of names){const e=all[k]*all[k];b+=e;if(!loops[k]||!loops[k].ready)a+=e}return Math.sqrt(a/b)};
  standWind.g.gain.setTargetAtTime(clamp((m.w+m.v*.5)/26)*.17*quiet*share(WIND),n,.4);standWind.f.frequency.setTargetAtTime(230+m.w*24+m.v*22,n,.3);
  standWater.g.gain.setTargetAtTime((.03+m.sea*.09+m.v*m.v*.0005)*quiet*share(WATER),n,.4);standWater.f.frequency.setTargetAtTime(420+m.v*50+m.sea*500,n,.4)}

/* Pause and carry on; the Sound button. */
function soundRun(on){if(!AC)return;on?AC.resume():AC.suspend();for(const k in loops)if(loops[k].run)loops[k].run(on)}
function soundOn(on){sound=on;try{localStorage.setItem('thewind-sound',on?'on':'off')}catch(e){}if(on)audio();if(AC){if(on&&!paused)soundRun(true);master.gain.setTargetAtTime(on?LOUD:0,AC.currentTime,.05)}}
/* For the dev panel: how many files are in, and what is playing now. */
function soundInfo(){const names=Object.keys(SOUND_FILES),have=names.filter(n=>SOUND_FILES[n].length),on=Object.keys(loops).filter(k=>loops[k].ready);
  return `Sound files for ${have.length} of ${names.length}. `+(AC?on.map(k=>k+' '+Math.round(loops[k].level*100)+'%').join(', '):'')+(heard.length?'. Last: '+heard[heard.length-1]:'')}

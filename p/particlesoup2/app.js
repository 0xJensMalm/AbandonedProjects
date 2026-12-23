{
const $=i=>document.getElementById(i), clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
// how each world is drawn: particle radius, hue step between species, and what to watch for
const DRAW={
 veins:[1.7,0,'Slime mold. Everyone lays a trail and follows it, and each colour builds its own network.'],
 cells:[2.15,0,'Rings of membrane grow, stretch and split. Each cell keeps its own colour.'],
 embryos:[1.25,2.3,'Two kinds share a body: one builds the wall, the other the core.'],
 crowns:[1.25,0,'Gear-shaped bodies pulse, turn and reach for each other.'],
 weavers:[1.25,0,'Threads wrap around cores and knit into loops and ladders.'],
 caterpillars:[1.35,1.15,'Three kinds chase in a circle and stack into stripes.'],
 wheels:[.4,0,'Like seeks like, so the colours sort themselves into ribbons and rings.']};
const SIZES=[['Small',.5],['Medium',1],['Large',2]], LOOKS=[['night','Night'],['day','Day']];
let S={kind:'veins',tab:0,dial:{},size:1,look:'night',spd:1,run:!matchMedia('(prefers-reduced-motion:reduce)').matches,seed:11,wild:false,z:0,cx:0,cy:0};
let tool='move', w, local, busy=false, id=0, min=0, frame=null, spare=null, np=null, make=null, stir=null;
const got=r=>{ busy=false; if(r.id<min) return; const first=!frame; spare=frame?.c; frame=r; if(first) fit(); };
const send=m=>{ busy=true; if(w) w.postMessage(m,m.buf?[m.buf.buffer]:[]); else got(local.ask(m)); };
try{ w=new Worker('sim.js'); w.onmessage=e=>got(e.data); w.onerror=()=>{ w=null; local=new Host; busy=false; build(); }; }catch{ local=new Host; }
const cache={};
async function grown(k){ if(!cache[k]) cache[k]=fetch(`grown-${k}.json`).then(r=>r.json()).then(([g])=>{ const s=atob(g.data), b=new Uint8Array(s.length); for(let i=0;i<s.length;i++) b[i]=s.charCodeAt(i); return new Uint16Array(b.buffer); }).catch(()=>null); return cache[k]; }
let token=0;
async function build(){ // medium worlds open already grown; everything else grows before your eyes
  const t=++token, g=!S.wild&&S.size===1?await grown(S.kind):null; if(t!==token) return;
  make={kind:S.kind,scale:SIZES[S.size][1],seed:S.seed,p:{...S.dial},grown:g}; min=id+1; frame=null; spare=null; np=null; }
function tick(){ if(busy||!(frame||make)) return; const steps=S.run?S.spd:make?1:0; if(!steps&&!np&&!stir) return;
  const m={id:++id,steps,make,p:np,stir,buf:spare}; make=np=stir=spare=null; send(m); }

// ---------- light: particles melt into a height field, and the field is lit like wet tissue
const cv=$('cv'), gl=cv.getContext('webgl2',{alpha:false,antialias:false}), ok=gl&&(gl.getExtension('EXT_color_buffer_float')||gl.getExtension('EXT_color_buffer_half_float')); if(!ok) $('stop').hidden=false;
const V='#version 300 es\nprecision highp float;', PAL=`vec3 pal(float a){vec3 c[6]=vec3[6](vec3(1.,.13,.08),vec3(1.,.47,.03),vec3(.42,.70,.05),vec3(.01,.58,.40),vec3(.05,.22,1.),vec3(.75,.06,.36));float t=fract(a/6.2831853)*6.;int i=int(t);float f=smoothstep(.15,.85,fract(t));return mix(c[i%6],c[(i+1)%6],f);}`;
const prog=(v,f,names)=>{ const p=gl.createProgram(); for(const [t,s] of [[gl.VERTEX_SHADER,V+v],[gl.FRAGMENT_SHADER,V+f]]){ const h=gl.createShader(t); gl.shaderSource(h,s); gl.compileShader(h); if(!gl.getShaderParameter(h,gl.COMPILE_STATUS)) console.error(gl.getShaderInfoLog(h)); gl.attachShader(p,h); } gl.linkProgram(p); const u={p}; for(const n of names) u[n]=gl.getUniformLocation(p,n); return u; };
let A,B,vao,vao0,buf,tex,fbo,W=1,H=1,D=1;
if(ok){
 A=prog(PAL+`layout(location=0) in vec2 c;layout(location=1) in vec4 a;layout(location=2) in float l;uniform vec2 off,hs;uniform float z,rad,step_,cell;out vec2 v;out vec4 k;
 void main(){v=c;float s=rad*(cell>.5?.55+.6*l:1.);float r=max(s*z,1.6);gl_Position=vec4(((a.xy+off)*z+c*r)/hs*vec2(1,-1),0,1);k=vec4(pal(a.z+a.w*step_)*(cell>.5?1.:.72+.5*l),cell>.5?.35+.75*l:1.);}`,
 `in vec2 v;in vec4 k;out vec4 o;void main(){float d=dot(v,v);if(d>1.)discard;float g=(1.-d);g*=g*k.a;o=vec4(k.rgb*g,g);}`,['off','hs','z','rad','step_','cell']);
 B=prog(`out vec2 u;void main(){vec2 p=vec2(gl_VertexID&1,gl_VertexID>>1)*4.-1.;u=p*.5+.5;gl_Position=vec4(p,0,1);}`,
 `in vec2 u;out vec4 o;uniform sampler2D t;uniform vec2 px;uniform float day,relief;
 vec4 soft(vec2 p,float l){vec2 s=vec2(textureSize(t,int(l))),q=p*s-.5,f=fract(q);q-=f;vec2 a=f*f,w0=(1.-f)*(1.-f)*(1.-f)/6.,w1=(4.-6.*a+3.*a*f)/6.,w3=a*f/6.,w2=1.-w0-w1-w3,g0=w0+w1,g1=w2+w3,h0=(q-.5+w1/g0)/s,h1=(q+1.5+w3/g1)/s;
 return g0.y*(g0.x*textureLod(t,vec2(h0.x,h0.y),l)+g1.x*textureLod(t,vec2(h1.x,h0.y),l))+g1.y*(g0.x*textureLod(t,vec2(h0.x,h1.y),l)+g1.x*textureLod(t,vec2(h1.x,h1.y),l));}
 float h(vec2 p){float a=texture(t,p).a;return a/(a+.55);}
 void main(){vec4 f=texture(t,u);vec3 c=f.rgb/max(f.a,1e-3);float q=f.a,body=smoothstep(.16,.34,q),H=h(u);
 vec2 e=px*1.5;vec2 g=vec2(h(u+vec2(e.x,0))-h(u-vec2(e.x,0)),h(u+vec2(0,e.y))-h(u-vec2(0,e.y)))*relief;
 vec3 n=normalize(vec3(-g,1.));vec3 L=normalize(vec3(-.5,.65,.62));float dif=max(dot(n,L),0.),sp=pow(max(dot(reflect(-L,n),vec3(0,0,1)),0.),26.),rim=1.-n.z;
 vec4 b1=soft(u,4.),b2=soft(u,6.);vec3 glow=b1.rgb*.10+b2.rgb*.22;
 vec3 night,dayc;float vg=1.-.45*dot(u-.5,u-.5)*2.;
 vec3 deep=vec3(.0028,.0075,.013)*vg+glow*.55;vec3 lit=c*(.16+.95*dif)+c*rim*.5+vec3(1.,.96,.9)*sp*.55+c*c*.35*(1.-H);night=mix(deep,lit,body);
 vec3 paper=vec3(.86,.81,.73)*(.93+.07*vg);float sh=soft(u+px*vec2(-9.,13.),3.).a;paper*=1.-.42*smoothstep(.0,1.1,sh)*(1.-body*.5);paper=mix(paper,paper*(c*.6+.55),smoothstep(0.,.5,b1.a)*.35);
 vec3 gel=mix(c,vec3(1),.10)*(.38+.85*dif)+vec3(1)*sp*.6;gel=mix(gel,c*.35,smoothstep(.2,.75,rim)*.5);dayc=mix(paper,gel,body);
 vec3 r=mix(night,dayc,day);r=r/(1.+.18*r);r=pow(clamp(r,0.,1.),vec3(1./2.2));r+=(fract(sin(dot(gl_FragCoord.xy,vec2(12.9898,78.233)))*43758.5453)-.5)/200.;o=vec4(r,1);}`,['t','px','day','relief']);
 const quad=gl.createBuffer(); buf=gl.createBuffer(); vao0=gl.createVertexArray(); vao=gl.createVertexArray(); gl.bindVertexArray(vao);
 gl.bindBuffer(gl.ARRAY_BUFFER,quad); gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,1,-1,-1,1,1,1]),gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0,2,gl.FLOAT,false,0,0);
 gl.bindBuffer(gl.ARRAY_BUFFER,buf); gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1,4,gl.FLOAT,false,20,0); gl.vertexAttribDivisor(1,1); gl.enableVertexAttribArray(2); gl.vertexAttribPointer(2,1,gl.FLOAT,false,20,16); gl.vertexAttribDivisor(2,1);
 fbo=gl.createFramebuffer();
}
function resize(){ const r=cv.getBoundingClientRect(); W=Math.max(1,r.width); H=Math.max(1,r.height); D=Math.min(2,devicePixelRatio||1); cv.width=Math.round(W*D); cv.height=Math.round(H*D); if(!ok) return;
  if(tex) gl.deleteTexture(tex); tex=gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D,tex); gl.texStorage2D(gl.TEXTURE_2D,Math.floor(Math.log2(Math.max(cv.width,cv.height)))+1,gl.RGBA16F,cv.width,cv.height);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
  gl.bindFramebuffer(gl.FRAMEBUFFER,fbo); gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,tex,0); fit(); }
// the world wraps round, so one whole world is the furthest you can zoom out
function fit(){ if(!frame) return; const c=Math.max(W/frame.w,H/frame.h); if(!S.z){ S.z=c*1.35; S.cx=frame.w/2; S.cy=frame.h/2; } S.z=clamp(S.z,c,c*14); S.cx=(S.cx%frame.w+frame.w)%frame.w; S.cy=(S.cy%frame.h+frame.h)%frame.h; }
function paint(){ if(!ok||!frame) return; const f=frame, d=DRAW[f.kind], hw=W/2/S.z, hh=H/2/S.z, m=d[0]*1.2;
  gl.bindFramebuffer(gl.FRAMEBUFFER,fbo); gl.viewport(0,0,cv.width,cv.height); gl.clearColor(0,0,0,0); gl.clear(gl.COLOR_BUFFER_BIT); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE,gl.ONE);
  gl.useProgram(A.p); gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER,buf); gl.bufferData(gl.ARRAY_BUFFER,f.c,gl.DYNAMIC_DRAW); gl.uniform2f(A.hs,W/2,H/2); gl.uniform1f(A.z,S.z); gl.uniform1f(A.rad,d[0]); gl.uniform1f(A.step_,d[1]); gl.uniform1f(A.cell,f.kind==='cells'||f.kind==='veins'?1:0);
  for(let a=-1;a<2;a++) for(let b=-1;b<2;b++){ const x=a*f.w-S.cx, y=b*f.h-S.cy; if(x<hw+m&&x+f.w>-hw-m&&y<hh+m&&y+f.h>-hh-m){ gl.uniform2f(A.off,x,y); gl.drawArraysInstanced(gl.TRIANGLE_STRIP,0,4,f.n); } }
  gl.bindFramebuffer(gl.FRAMEBUFFER,null); gl.disable(gl.BLEND); gl.useProgram(B.p); gl.bindVertexArray(vao0); gl.bindTexture(gl.TEXTURE_2D,tex); gl.generateMipmap(gl.TEXTURE_2D);
  gl.uniform2f(B.px,D/cv.width,D/cv.height); gl.uniform1f(B.day,S.look==='day'?1:0); gl.uniform1f(B.relief,clamp(d[0]*S.z*.55,2,9)); gl.drawArrays(gl.TRIANGLES,0,3); }

// ---------- controls
const val=k=>S.dial[k]??WORLDS[S.kind].p[k];
const all=()=>Object.values(WORLDS[S.kind].dials).flat();
function dials(){ const G=WORLDS[S.kind].dials, K=Object.keys(G); S.tab=Math.min(S.tab,K.length-1);
  $('tabs').innerHTML=K.map((n,i)=>`<button id="tab-${i}" aria-pressed="${i===S.tab}">${n}</button>`).join(''); K.forEach((_,i)=>$('tab-'+i).addEventListener('click',()=>{ S.tab=i; dials(); $('tab-'+i).focus(); }));
  $('dials').innerHTML=G[K[S.tab]].map(([k,n,a,b,lo,hi])=>`<label for="d-${k}"><b>${n}</b><input type="range" id="d-${k}" min="${lo}" max="${hi}" step="${(hi-lo)/200}"><small>${a}</small><small>${b}</small></label>`).join('');
  G[K[S.tab]].forEach(([k])=>{ const e=$('d-'+k); e.value=val(k); e.addEventListener('input',()=>{ S.dial[k]=+e.value; np={...np,[k]:+e.value}; ui(); }); }); }
function ui(){ for(const k in WORLDS) $('w-'+k).setAttribute('aria-pressed',k===S.kind); $('note').textContent=DRAW[S.kind][2]; $('play').textContent=S.run?'Pause':'Play'; [1,2,4].forEach(v=>$('v-'+v).setAttribute('aria-pressed',v===S.spd)); $('reset').disabled=!Object.keys(S.dial).length;
  SIZES.forEach((_,i)=>$('s-'+i).setAttribute('aria-pressed',i===S.size)); LOOKS.forEach(([k])=>$('l-'+k).setAttribute('aria-pressed',k===S.look)); document.documentElement.dataset.look=S.look; for(const t of ['move','stir','paint']) $(t).setAttribute('aria-pressed',t===tool); cv.className=tool; $('tubs').hidden=tool!=='paint'; TUBS.forEach((_,i)=>$('c-'+i).setAttribute('aria-pressed',i===tub)); }
$('worlds').innerHTML=Object.entries(WORLDS).map(([k,v])=>`<button id="w-${k}"><img src="thumb-${k}.jpg" alt="" width="150" height="100"><span>${v.name}</span></button>`).join('');
for(const k in WORLDS) $('w-'+k).addEventListener('click',()=>{ Object.assign(S,{kind:k,dial:{},wild:false,seed:11,z:0}); build(); dials(); ui(); });
const TUBS=['Red','Orange','Lime','Teal','Blue','Magenta'], INK=['#ff6652','#ffb52e','#a9da3f','#1fc8a9','#3f83ff','#e0479e']; let tub=0;
$('tubs').innerHTML=TUBS.map((n,i)=>`<button id="c-${i}" aria-label="${n}" style="background:${INK[i]}"></button>`).join(''); TUBS.forEach((_,i)=>$('c-'+i).addEventListener('click',()=>{ tub=i; ui(); }));
$('pace').innerHTML=[['1','Normal'],['2','Fast'],['4','Fastest']].map(([v,n])=>`<button id="v-${v}">${n}</button>`).join(''); [1,2,4].forEach(v=>$('v-'+v).addEventListener('click',()=>{ S.spd=v; ui(); }));
$('size').innerHTML=SIZES.map(([n],i)=>`<button id="s-${i}">${n}</button>`).join(''); SIZES.forEach((_,i)=>$('s-'+i).addEventListener('click',()=>{ S.size=i; S.z=0; build(); ui(); }));
$('look').innerHTML=LOOKS.map(([k,n])=>`<button id="l-${k}">${n}</button>`).join(''); LOOKS.forEach(([k])=>$('l-'+k).addEventListener('click',()=>{ S.look=k; ui(); }));
$('go').addEventListener('click',()=>{ S.seed=Math.random()*1e9|0; S.wild=true; S.run=true; build(); ui(); });
$('reset').addEventListener('click',()=>{ np={...np}; for(const k in S.dial) np[k]=WORLDS[S.kind].p[k]; S.dial={}; dials(); ui(); });
$('play').addEventListener('click',()=>{ S.run=!S.run; ui(); });
$('wild').addEventListener('click',()=>{ for(const [k,,,,lo,hi] of all()){ const d=WORLDS[S.kind].p[k], t=Math.random(); S.dial[k]=d+(Math.random()<.5?lo-d:hi-d)*t*t; } np={...S.dial}; dials(); ui(); });
for(const t of ['move','stir','paint']) $(t).addEventListener('click',()=>{ tool=t; ui(); });
function zoom(x,y,f){ if(!frame) return; const a=(x-W/2)/S.z, b=(y-H/2)/S.z; S.z*=f; fit(); S.cx+=a-(x-W/2)/S.z; S.cy+=b-(y-H/2)/S.z; fit(); }
$('in').addEventListener('click',()=>zoom(W/2,H/2,1.4)); $('out').addEventListener('click',()=>zoom(W/2,H/2,1/1.4));
const pts=new Map(); let two=null;
const dab=e=>{ const x=(e.offsetX-W/2)/S.z+S.cx, y=(e.offsetY-H/2)/S.z+S.cy; (stir=stir?.dabs?stir:{hue:(tub+.02)*Math.PI/3,r:34/S.z,dabs:[]}).dabs.push([x,y]); };
cv.addEventListener('pointerdown',e=>{ cv.setPointerCapture(e.pointerId); pts.set(e.pointerId,[e.offsetX,e.offsetY]); two=null; if(tool==='paint'&&frame) dab(e); });
cv.addEventListener('pointermove',e=>{ const q=pts.get(e.pointerId); if(!q||!frame) return; const dx=e.offsetX-q[0], dy=e.offsetY-q[1]; q[0]=e.offsetX; q[1]=e.offsetY;
  if(pts.size===2){ const [a,b]=[...pts.values()], d=Math.hypot(a[0]-b[0],a[1]-b[1]), mx=(a[0]+b[0])/2, my=(a[1]+b[1])/2; if(two){ S.cx-=(mx-two[1])/S.z; S.cy-=(my-two[2])/S.z; zoom(mx,my,d/two[0]); } two=[d,mx,my]; }
  else if(tool==='move'){ S.cx-=dx/S.z; S.cy-=dy/S.z; fit(); } else if(tool==='paint'){ const m=Math.ceil(Math.hypot(dx,dy)/20); for(let q=m-1;q>=0;q--) dab({offsetX:e.offsetX-dx*q/m,offsetY:e.offsetY-dy*q/m}); } else stir={x:(e.offsetX-W/2)/S.z+S.cx,y:(e.offsetY-H/2)/S.z+S.cy,r:70/S.z,dx:(stir?.dx||0)+dx/S.z,dy:(stir?.dy||0)+dy/S.z}; });
for(const x of ['pointerup','pointercancel']) cv.addEventListener(x,e=>{ pts.delete(e.pointerId); two=null; });
cv.addEventListener('wheel',e=>{ e.preventDefault(); zoom(e.offsetX,e.offsetY,Math.exp(-clamp(e.deltaY*(e.deltaMode?16:1),-120,120)*(e.ctrlKey?.01:.0022))); },{passive:false});
cv.addEventListener('keydown',e=>{ const m={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]}[e.key]; if(m){ S.cx+=m[0]*60/S.z; S.cy+=m[1]*60/S.z; fit(); } else if(e.key==='+'||e.key==='=') zoom(W/2,H/2,1.2); else if(e.key==='-') zoom(W/2,H/2,1/1.2); else return; e.preventDefault(); });

let last=0, acc=0; function loop(t){ acc=Math.min(acc+t-last,34); last=t; if(acc>=15.5){ acc-=16; tick(); } paint(); requestAnimationFrame(loop); }
function start(d){ if(d&&d.kind) S={...S,...d}; dials(); ui(); resize(); build(); const ro=new ResizeObserver(resize); ro.observe(cv); requestAnimationFrame(loop); }
const hot=window.claude?.hot; hot?.snapshot?.(()=>S); hot?.ready?hot.ready(start):start(hot?.data);
window.lab={S,get f(){return frame},view:v=>{Object.assign(S,v);fit()}};
}

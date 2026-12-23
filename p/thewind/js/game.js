/* ---------- The game ---------- */
let G,mode='title',cargo=ROUTE.cargo[0],look=0,lookT=0;
/* What the player does with the camera: zoom is how far away it stands (1 is the usual distance), tilt lifts it. The steps you take are in want; the camera follows softly. */
const view={zoom:1,tilt:0,want:{zoom:1,tilt:0},back:false,near:.5,far:2.8};
function viewReset(){view.want.zoom=1;view.want.tilt=0;view.back=true}
function zoomBy(k){view.want.zoom=clamp(view.want.zoom*k,view.near,view.far)}
function viewStep(dt){const e=calm?1:Math.min(1,dt*5);view.zoom+=(view.want.zoom-view.zoom)*e;view.tilt+=(view.want.tilt-view.tilt)*e;G.look=G.look||0;if(view.back){G.look-=G.look*e;if(Math.abs(G.look)<.01)view.back=false}
  $('zr').hidden=Math.abs(view.want.zoom-1)<.02&&Math.abs(view.want.tilt)<.02&&Math.abs(G.look)<.03}
const inp={helm:0,brace:.35};
let openCard=-1; // which route card is open in the menu, -1 for none
function reset(){view.zoom=view.want.zoom=1;view.tilt=view.want.tilt=0;view.back=false;G={t:0,c:0,T:ROUTE.minutes*60,s:0,x:0,z:0,psi:0,v:3,trim:0,side:1,heel:0,pitch:0,roll:0,y:0,dry:1,made:0,out:null,cap:0,bigs:[],surf:0,surfT:0,capT:0,kick:0,flash:0,nextFlash:0,fin:null,port:null,stadZ:null,shore:0,shake:0,yaw:2.6,wet:0};
  G.wt=0;wk.pts=[];sp.s.fill(0);rivals.forEach(r=>r.visible=true);boat.load(cargo.look);if(town)town.visible=false;lofoten.visible=true}
const say=(t,d=6)=>{const c=$('cap');c.textContent=t;c.classList.add('on');G.capT=d};
const sweet=a=>clamp((180-a)*.62,0,62);
const driveOf=a=>key([[0,0],[45,.05],[60,.32],[75,.66],[90,.88],[120,1],[150,.95],[180,.82]],a);
function gust(t,s){return Math.sin(t*.7)*.5+Math.sin(t*.31+2)*.5+(s>.5&&s<.76?Math.sin(t*1.9)*.4:0)}
/* How far off the voyage ends: near enough to know the place, too far to count the windows. */
const BERTH=270;
/* Average speed that counts as a slow and as a swift passage, in m/s. */
const SLOW=9,FAST=12;
/* The dev panel writes here. null means: follow the voyage. */
const DEV={hour:null,weather:null,sea:null,swell:null,wind:null,wdir:null,hold:false};
function windAt(s,t){let w=DEV.wind??key(ROUTE.wind,s,2),a=DEV.wdir??key(ROUTE.wind,s,1);if(DEV.wind!=null||DEV.wdir!=null)return{a:a+Math.sin(t*.11)*3,w:w*(1+.10*gust(t,s))};const st=smooth(.46,.54,s)*(1-smooth(.74,.8,s));if(G.out===false)w*=1-.24*st;return{a:a+Math.sin(t*.11)*7,w:w*(1+.13*gust(t,s))}}

function step(dt){
  const play=mode=='play',t=G.t+=dt;if(mode!='title'&&!DEV.hold)G.c+=dt;const s=G.s=clamp(G.c/G.T),hour=DEV.hour??key(ROUTE.hour,s)%24,wx=DEV.weather??key(ROUTE.weather,s);G.env={hour,weather:wx};U.uT.value+=dt;
  const w=windAt(s,t);G.w=w;const st=smooth(.46,.54,s)*(1-smooth(.74,.8,s));
  U.uSea.value=DEV.sea??key(ROUTE.sea,s)*(1-(G.out===false?.32:0)*st);
  // The harbour is laid out ahead while the storm still hides it, as far off as she will need, and comes out of the mist as the weather clears.
  // It stays put: only a little of her haste or delay is hidden in it, so that she is off the quay in time.
  if(town){const left=Math.max(0,(.90-s)*G.T),D1=G.T*.1*8+BERTH;
    if(play&&s>.70&&!G.port)G.port={x:G.x+8,z:G.z-clamp(G.made/G.c||11,8,14)*left-D1,v:0};
    if(G.port&&!G.fin){const p=G.port;p.v+=(clamp((G.z-p.z-D1)/Math.max(left,2)-G.v*Math.cos(G.psi*D2R),-6,6)-p.v)*Math.min(1,dt*.5);if(left>0)p.z+=p.v*dt;p.x=clamp(p.x,G.x-90,G.x+106);town.position.set(p.x,0,p.z);if(s>.90)G.fin={z:p.z,x:p.x-8}}
    const o=smooth(.70,.81,s);town.visible=!!G.port&&o>.01;if(town.visible)for(const m of[townMat,townLamp,endMat])mist(m,o)}
  const rel=wrap(w.a-G.psi),a=Math.abs(rel);G.rel=rel;
  if(Math.abs(rel)>8&&Math.abs(rel)<172)G.side+=(Math.sign(rel)-G.side)*Math.min(1,dt*2.5);
  const best=sweet(a),want=(play&&!G.fin)?inp.brace*65:best;G.trim+=(want-G.trim)*Math.min(1,dt*4);
  const off=Math.abs(G.trim-best),eff=mode=='title'?1:Math.max(.12,Math.exp(-Math.pow(off/21,2)));G.eff=eff;G.best=best;
  const V=(1.6+Math.min(w.w,17)*.84*driveOf(a)*eff)*cargo.drag;
  if(G.fin){const left=Math.max(.1,G.T-G.c),dist=G.z-G.fin.z-BERTH;G.v+=(clamp(dist/left*1.7,0,16)-G.v)*Math.min(1,dt*1.2);G.psi+=(clamp((G.fin.x-G.x)*2,-20,20)-G.psi)*Math.min(1,dt*.8)}
  else{const g=-9.8*.74*clamp(G.sF||0,-.34,.34);G.v=Math.max(.8,G.v+g*dt+(V-G.v)*Math.min(1,dt*(V>G.v?.38:.27)));const turn=play?inp.helm*(15+Math.min(G.v,9)*1.7):0;G.turn=(G.turn||0)+(turn-(G.turn||0))*Math.min(1,dt*4);G.psi=clamp(G.psi+G.turn*dt+(play&&!inp.helm?(G.surf?wrap(G.ride-G.psi)*.22:-G.psi*.08)*dt:0),-100,115);if(mode=='title')G.psi=Math.sin(t*.2)*3}
  const h=G.psi*D2R,fx=Math.sin(h),fz=-Math.cos(h);G.x+=fx*G.v*dt;G.z+=fz*G.v*dt;const good=G.v*Math.cos(h);G.made+=good*dt;
  // big waves: they run with the wind, come up from behind, and carry you if you point down the face
  {const sw=G.fin||!play?0:DEV.swell??ROUTE.swell*(G.out===false?.62:1)*smooth(.50,.545,s)*(1-smooth(.715,.74,s)),bg=G.bigs;let nearest=1e9,lead=null;
   for(const b of bg){const q=(G.x-b.x)*b.dx+(G.z-b.z)*b.dz,along=G.v*(fx*b.dx+fz*b.dz);b.q=q;b.c+=((q>32?Math.max(15.5,along+7):15.5)-b.c)*Math.min(1,dt*1.5);b.x+=b.dx*b.c*dt;b.z+=b.dz*b.c*dt;b.age+=dt;
     // keep the crest abreast of the ship so its shoulders never slide past
     const o=(G.x-b.x)*-b.dz+(G.z-b.z)*b.dx;b.x+=-b.dz*o*dt*.4;b.z+=b.dx*o*dt*.4;
     if(q<-75||q>210||b.age>19||(sw<.02&&!b.once&&q<-20))b.dying=true;b.g=clamp(b.g+(b.dying?-dt/4:dt/2.6));if(q>-14&&q<nearest&&!b.dying){nearest=q;lead=b}}
   G.bigs=bg.filter(b=>!(b.dying&&b.g<=0));
   if(G.bigs.length<3&&(G.sendBig||(sw>.05&&!G.bigs.some(b=>b.q>-42&&!b.dying)))){const d=wrap(w.a+180)*.72+(G.sendBig?0:(Math.random()-.5)*18),dx=Math.sin(d*D2R),dz=-Math.cos(d*D2R);G.bigs.push({x:G.x-dx*78,z:G.z-dz*78,dx,dz,d,c:15.5,A:G.sendBig?9:3.5+5.3*sw,g:0,age:0,q:78,once:G.sendBig});G.sendBig=false;
     G.nBig=(G.nBig||0)+1;if(G.nBig==1)say('Big sea coming up astern! Follow the wave mark on the dial and let it carry you.',8)}
   for(let i=0;i<3;i++){const b=G.bigs[i],B=U.uBig.value[i];if(b){B.set(b.x,b.z,b.A*b.g*b.g*(3-2*b.g),1);U.uBigD.value[i].set(b.dx,b.dz)}else B.z=0}
   G.lead=lead;const on=lead&&lead.q<42&&G.sF<-.07&&G.v>13.5;G.surfT=on?G.surfT+dt:Math.max(0,G.surfT-dt*2);G.surf=G.surfT>.5;if(lead)G.ride=lead.d;if(G.surf){G.rode=(G.rode||0)+dt;if(!G.saidSurf&&G.surfT>1.6){G.saidSurf=true;say('The Wind is surfing! Small touches on the helm keep her there.',5)}}
   // lying across a steep face lets water over the rail, a little at a time
   const lap=lead?smooth(.25,.36,Math.abs(G.sR||0)):0;if(lap>0&&play){G.dry=Math.max(.1,G.dry-lap*.09*cargo.wet*dt);if(Math.random()<dt*14*lap)splash(4,G.x+Math.cos(h)*3,G.y+3,G.z+Math.sin(h)*3,-4,5,0,6,.7);if(!G.saidLap&&lap>.4){G.saidLap=true;say('She lies across the wave and ships water. Point her down the slope.',5)}}}
  // carrying too much sail across a hard wind
  const press=w.w*w.w*Math.sin(clamp(a,0,180)*D2R)*eff,over_=smooth(255,390,press);if(play&&over_>.05&&!G.fin){G.dry=Math.max(.1,G.dry-over_*.012*cargo.wet*dt);G.over=(G.over||0)+dt;if(G.over>2.5&&!G.warned&&!G.lead){G.warned=true;say('She is pressed too hard. Ease the sail in the gusts, or bear away.',5)}}else G.over=0;
  // ride the sea
  const p=waveAt(G.x,G.z),e=(l,r)=>{const o=waveAt(G.x+fx*l-fz*r,G.z+fz*l+fx*r);return o.y},b1=e(8.5,0),b2=e(-8.5,0),r1=e(0,3.5),r2=e(0,-3.5),y=(p.y*2+b1+b2)/4,q=Math.min(1,dt*3.4);G.sF=(b1-b2)/17;G.sR=(r1-r2)/7;
  const vy=(b1-(G.b1??b1))/Math.max(dt,.001);G.b1=b1;G.vy=vy;
  G.y+=(y-G.y)*Math.min(1,dt*8);G.pitch+=(Math.atan2(b1-b2,17)*.95-G.pitch)*q;G.roll+=(Math.atan2(r1-r2,7)*.55-G.roll)*q;
  G.heel+=(clamp(press*.066,0,24)*G.side+clamp((G.turn||0)*G.v*.024,-9,9)-G.heel)*Math.min(1,dt*2.2);
  boat.position.set(G.x+p.x,G.y+.15,G.z+p.z);boat.rotation.set(G.pitch,-h,G.roll+G.heel*D2R);boat.updateMatrixWorld();
  const flap=mode=='title'?0:clamp((off-18)/30)+(a<50?.8:0);G.flap=flap;boat.setSail(G.side*G.trim*D2R,clamp(.25+eff*.85-flap*.4,.1,1.1),flap,t,G.side,180-rel);
  U.uBoat.value.set(G.x,G.z,Math.sin(h),Math.cos(h));U.uSpd.value=G.v;
  // the bow wave grows with speed and with how deep she has her nose in it. Fine drops leave its crest, more of them when she lands in a trough
  {const q=smooth(3,17,G.v),X=(l,o)=>[boat.position.x+fx*l-fz*o,boat.position.z+fz*l+fx*o],go=mode!='title'&&!calm,B=bowU.uBow.value,
     dip=clamp((b1-(G.y+Math.sin(G.pitch)*8.5))*.45,-.5,.9),want=(.10+1.25*q)*(1+dip);
   B.x+=(want-B.x)*Math.min(1,dt*3.5);B.z=(B.z+G.v*.8*dt)%4000;G.hit=Math.max(0,(G.hit||0)-dt*1.1);B.y+=((G.hit>0?Math.sin(Math.min(1,G.hit)*Math.PI)*G.hitA:0)-B.y)*Math.min(1,dt*9);
   if(go&&vy<-2.4&&G.v>6&&G.hit<=0){G.hit=1;G.hitA=clamp((-vy-2)/4,.35,1.1)}
   if(go)for(const e of[1,-1]){const n=dt*(60*q+260*B.y);for(let i=Math.floor(n+Math.random());i>0;i--){const s=1+Math.random()*(3+3*q),l=11.9-s,o=hullSide(l)+.35+s*.12+Math.random()*.4,[x,z]=X(l,e*o),k=(2.2+3.4*q+3*B.y)*(.6+Math.random()*.6)*e;
     splash(1,x,waveAt(x,z).y+(B.x+B.y)*.75,z,fx*G.v*.72-fz*k,1.4+2.6*q+4.2*B.y,fz*G.v*.72+fx*k,.35,.085+.075*Math.random()+.05*B.y,0,.75)}}
   // spindrift: the wind tears the tops off the waves
   if(go&&U.uSea.value>.45&&w.w>11)for(let i=0;i<3;i++)if(Math.random()<dt*22){const a=Math.random()*6.28,d=14+Math.random()*75,x=G.x+Math.cos(a)*d,z=G.z+Math.sin(a)*d,y=waveAt(x,z).y;if(y>G.y*.3+.9&&Math.hypot(x-eye.x,z-eye.z)>26){const wa=(w.a+180)*D2R;splash(2,x,y+.3,z,Math.sin(wa)*w.w*.8,1.6,-Math.cos(wa)*w.w*.8,2.5,1.1,1,.9);splash(3,x,y+.4,z,Math.sin(wa)*w.w,2.4,-Math.cos(wa)*w.w,3,.15)}}
   // flecks that rush past the eye
   if(go&&q>.45&&Math.random()<dt*11*q){const u=.35+Math.random()*.5,x=mix(G.x,eye.x,u)+(Math.random()-.5)*16+fx*8,z=mix(G.z,eye.z,u)+(Math.random()-.5)*16+fz*8;splash(1,x,mix(G.y,eye.y,u)+Math.random()*3-2,z,-fx*3,.6,-fz*3,.5,.10,0,.6)}}
  // the other boats: company on the horizon, never close
  rivals.forEach((r,i)=>{const[ax,az]=r.at,x=G.x+ax+70*Math.sin(t*.021+i*2),z=Math.max(G.z+az+60*Math.sin(t*.017+i),town&&G.port?G.port.z+170+i*40:-1e9),o=waveAt(x,z),f1=waveAt(x,z-6).y,f2=waveAt(x,z+6).y,g1=waveAt(x+3.5,z).y,g2=waveAt(x-3.5,z).y;
    r.position.set(x+o.x,o.y+.1,z+o.z);r.rotation.set(Math.atan2(f1-f2,12)*.8,i?.55:-.35,Math.atan2(g1-g2,7)*.4+clamp(w.w*w.w*.045,0,17)*D2R);r.setSail(sweet(Math.abs(w.a))*D2R*Math.sign(w.a),1,0,t+i,Math.sign(w.a),180-w.a);U.uRiv.value[i].set(r.position.x,r.position.z,r.visible?1:0)});
  // wake
  G.wt+=dt;if(G.wt>.28){G.wt=0;wk.pts.unshift([G.x-fx*9,G.z-fz*9,-fz,fx]);if(wk.pts.length>NW)wk.pts.pop()}
  {const P=wk.g.attributes.position,Q=wk.g.attributes.uv,A=[[G.x-fx*8,G.z-fz*8,-fz,fx],...wk.pts];for(let i=0;i<NW;i++){const o=A[Math.min(i,A.length-1)],k=i/NW,wd=(2.0+k*8)*clamp(G.v/8,.2,1.75);P.setXYZ(i*2,o[0]-o[2]*wd,0,o[1]-o[3]*wd);P.setXYZ(i*2+1,o[0]+o[2]*wd,0,o[1]+o[3]*wd);Q.setXY(i*2,-1,k);Q.setXY(i*2+1,1,k)}P.needsUpdate=Q.needsUpdate=true}
  // spray
  {const wa=(w.a+180)*D2R,wx=Math.sin(wa)*w.w*.8,wz=-Math.cos(wa)*w.w*.8;spM.uniforms.uCam.value.set(fx*G.v,0,fz*G.v);
   for(let i=0;i<NP;i++)if(sp.s[i]>0){const j=i*3,pf=sp.k[j+2];sp.k[j]-=dt/sp.l[i];if(sp.k[j]<0){sp.s[i]=0;continue}const dr=pf?dt*1.7:dt*.35;sp.v[j]+=(wx-sp.v[j])*dr;sp.v[j+2]+=(wz-sp.v[j+2])*dr;sp.v[j+1]-=(pf?7:12)*dt;for(let a=0;a<3;a++)sp.p[j+a]+=sp.v[j+a]*dt;if(pf)sp.s[i]*=1+dt*.45;
     // it lands on the water, and slides off the sides of the boat
     const X=sp.p[j]-boat.position.x,Z=sp.p[j+2]-boat.position.z,sea=waveAt(sp.p[j],sp.p[j+2]).y;
     if(sp.p[j+1]<sea+(pf?sp.s[i]*.2:0)){if(!pf){sp.s[i]=0;continue}sp.p[j+1]=sea+sp.s[i]*.2;sp.v[j+1]=Math.max(0,sp.v[j+1])}
     const l=X*fx+Z*fz,up=sp.p[j+1]-boat.position.y,b=hullSide(l);if(b&&up<9){const o=-X*fz+Z*fx+Math.sin(boat.rotation.z)*clamp(up,0,5),e=o<0?-1:1,gap=b+(pf?sp.s[i]*.42:.15)-Math.abs(o);if(gap>0){sp.p[j]-=fz*e*gap;sp.p[j+2]+=fx*e*gap;if(pf){sp.v[j+1]=Math.min(sp.v[j+1],1);if(l<6)sp.k[j]-=dt*(up>1?4:2)}const out=(-sp.v[j]*fz+sp.v[j+2]*fx)*e;if(out<1.5){sp.v[j]-=fz*e*(1.5-out);sp.v[j+2]+=fx*e*(1.5-out)}}}}
   for(const n of['position','sz','k','vel'])spG.attributes[n].needsUpdate=true}
  // wind strokes
  {const ww=(w.a+180)*D2R,ax=Math.sin(ww),az=-Math.cos(ww),P=stG.attributes.position,AL=stG.attributes.al;streaks.forEach((k,g)=>{if(k.t<0||k.t>1){k.t=k.w?0:-Math.random();k.w=1;const r=14+Math.random()*60,an=Math.random()*6.28;k.x=G.x+Math.cos(an)*r;k.z=G.z+Math.sin(an)*r-12;k.low=g%2;k.y=k.low?.5+Math.random()*.9:3+Math.random()*13;k.l=(k.low?5:8)+w.w*(k.low?.7:1.0)+G.v*.35;k.f=1.1+Math.random()*1.4;k.on=Math.random()<clamp((w.w-3)/15+G.v/45,.08,1)}
     k.t+=dt*(.45+w.w*.045);k.x+=ax*w.w*2.1*dt;k.z+=az*w.w*2.1*dt;const near=Math.hypot(k.x-eye.x,k.z-eye.z),wd=clamp(near*.0012,.008,.08)*smooth(9,22,near)*Math.sin(Math.PI*clamp(k.t))*(k.on&&mode!='title'?1:0);const Yw=k.low&&wd>0?[-.5,0,.5].map(u=>waveAt(k.x+ax*u*k.l,k.z+az*u*k.l).y):[0,0,0];for(let i=0;i<=SEG;i++){const u=i/SEG-.5,c=k.low?0:Math.sin(u*k.f*2.2+k.t*3)*.34*k.f,x=k.x+ax*u*k.l,z=k.z+az*u*k.l,h0=wd*(1-4*u*u)*(1.25+u),hh=wd>0?Math.max(h0,near*.00075):0,Y=Yw[1]+(Yw[2]-Yw[0])*u+(Yw[0]+Yw[2]-2*Yw[1])*2*u*u+k.y+c;AL.array.fill(hh?h0/hh:0,(g*(SEG+1)+i)*2,(g*(SEG+1)+i)*2+2);P.setXYZ((g*(SEG+1)+i)*2,x,Y+hh,z);P.setXYZ((g*(SEG+1)+i)*2+1,x,Y-hh,z)}});P.needsUpdate=AL.needsUpdate=true}
  // land
  // Land lies still and she sails past it. Only if she steers straight for the shore does it keep its distance.
  lofoten.position.set(0,0,20);{const o=1-smooth(-1700,-2300,G.z);lofoten.visible=o>.01;mist(startMat,o);cabins.material=toon;cabins.visible=o==1&&ROUTE.id!='arab';fort.visible=o==1&&ROUTE.id=='arab'}
  G.shore=Math.min(G.shore??0,G.x);
  coast.forEach(m=>{const z=-m.slot*330-700,near=G.port&&z<G.port.z+520;m.up=near?Math.max(0,(m.up??1)-dt/5):1;const o=m.up*(1-smooth(600,900,z-G.z));m.position.set(G.shore-560-(m.slot%3)*140,0,z);m.visible=o>.01&&(!ROUTE.land.open||m.slot<3);mist(m.material,o)});
  // the headland lies ahead from the start, where she will be about two thirds of the way
  if(ROUTE.land.head&&G.stadZ==null&&play)G.stadZ=G.z-(.64-s)*G.T*11;{const o=G.stadZ==null?0:smooth(0,6,t)*(1-smooth(600,900,G.stadZ-G.z));stad.visible=o>.01;if(stad.visible){stad.position.set(G.shore-520,0,G.stadZ);mist(stad.material,o)}}
  clouds.position.set(G.x,0,G.z);flocks.forEach(m=>{m.visible=wx<.6;m.position.set(m.home[0]+Math.sin(t*.05+m.ph)*120,m.home[1]+Math.sin(t*.21+m.ph)*9,m.home[2]+Math.cos(t*.04+m.ph)*60)});
  gulls.forEach((g,i)=>{const on=wx<.35;g.visible=on;const an=t*.33+g.ph*1.3,r=13+i*3.5;g.position.set(G.x+Math.cos(an)*r,15+i*1.4+Math.sin(t*.8+g.ph)*1.2,G.z+Math.sin(an)*r-4);g.rotation.y=-an+Math.PI;const fl=Math.sin(t*6+g.ph)*.45*(Math.sin(t*.7+g.ph)>-.2?1:.15)+.15;g.w[0].rotation.z=fl;g.w[1].rotation.z=-fl});
  dolphins.forEach(m=>{const on=(s>.79&&s<.93)||(s>.2&&s<.34&&eff>.8);const ph=(t*.55+m.i*.37)%1.6,u=ph;m.visible=on&&u<1;if(!m.visible)return;const lx=9+m.i*3.2,l=12-m.i*5+u*6-3,x=G.x+fx*l+Math.cos(h)*lx,z=G.z+fz*l+Math.sin(h)*lx;m.position.set(x,waveAt(x,z).y-1.6+Math.sin(u*Math.PI)*3.6,z);m.rotation.set((.5-u)*1.9,-h,0);if((u<.05||u>.95)&&Math.random()<.4)splash(3,x,.5,z,0,4,0,1.5,.4)});
  // weather look
  U.uCum.value=.55; // how much round cloud there is. Constant, so clouds never swell or shrink
  {const C=['uTop','uHor','uSL','uSM','uSD','uCl','uCs','uSunC','uAmb'],pal=(K,h)=>{let k=1;while(k<K.length-1&&K[k][0]<h)k++;return[K[k-1],K[k],smooth(K[k-1][0],K[k][0],h)]},[A,Z,u]=pal(CLEAR,hour),[A2,Z2,u2]=pal(STORM,hour),wv=smooth(0,1,wx);
   C.forEach((n,i)=>U[n].value.set(A[i+1]).lerp(tmpC.set(Z[i+1]),u).lerp(tmpD.set(A2[i+1]).lerp(tmpC.set(Z2[i+1]),u2),wv));if(ROUTE.tint){const k=(1-wv)*(smooth(5,8,hour)-smooth(20,22,hour));U.uSL.value.lerp(tmpC.set('#7fe0c8'),.5*k);U.uSM.value.lerp(tmpC.set(ROUTE.tint),.6*k)}U.uHaze.value=mix(mix(A[10],Z[10],u),mix(A2[10],Z2[10],u2),wv);
   // dawn and dusk lay their own colours over all this
   {const dawn=hour<12,g=(dawn?smooth(4.5,5.3,hour)*(1-smooth(7.2,9.2,hour)):smooth(17.8,19.5,hour)*(1-smooth(22.6,23.4,hour)))*(1-wv),e=dawn?2-2*smooth(5,7.6,hour):2*smooth(19.2,22.5,hour),P=SKIES[DEV.sky||(dawn?ROUTE.dawn:ROUTE.dusk)],i=Math.min(1,Math.floor(e)),
     C=(n,j,w)=>U[n].value.lerp(tmpC.set(P[i][j]).lerp(tmpD.set(P[i+1][j]),e-i),w);U.uGl.value=g;
    C('uG1',1,1);C('uG2',2,1);C('uG3',3,1);C('uCm',6,1);if(g>0){C('uTop',0,g);C('uHor',4,g);C('uCl',5,g);C('uCs',7,g);C('uSunC',8,g);C('uAmb',7,g*.40);C('uSL',9,g*.42);C('uSM',9,g*.20);C('uSM',0,g*.16);C('uSD',7,g*.22)}}
   // sun by day, moon by night
   const S=U.uSunD.value,moon=hour>22.6||hour<4.8;if(moon)S.set(.55,.40,-.74);else S.set(key(SUN,hour,1),key(SUN,hour,2),key(SUN,hour,3));
   const vis=moon?.6*Math.max(smooth(22.8,23.6,hour),1-smooth(3.8,4.6,hour)):smooth(5,6,hour)*(1-smooth(21.9,22.4,hour));
   U.uL.value.set(S.x,Math.max(S.y*1.5,.42),S.z).normalize();U.uSunV.value=vis*(1-smooth(.12,.45,wx));U.uNight.value=Math.max(smooth(21.8,23.2,hour),1-smooth(4.6,6,hour));
   U.uStorm.value=smooth(.25,.85,wx);U.uLamp.value=Math.max(smooth(20.3,21.6,hour),1-smooth(5,6.4,hour),.75*smooth(.6,1,wx));post.material.uniforms.rain.value=smooth(.62,.95,wx);
   if(G.zap||(wx>.85&&t>G.nextFlash)){G.zap=false;G.flash=1;strike(G.camH-G.yaw+(Math.random()-.5)*.5);G.nextFlash=t+7+Math.random()*9}G.flash*=Math.exp(-dt*7);post.material.uniforms.flash.value=calm?0:G.flash*.55;if(bolt)bolt.visible=G.flash>.10}
  camera(dt,h,st);
  if(play){ROUTE.captions.forEach((c,i)=>{if(G.cap==i&&s>=c[0]){G.cap++;if(!G.lead||s>.75)say(c[1],7)}});if((G.capT-=dt)<0)$('cap').classList.remove('on');hud(s,rel);
    const ch=$('choice'),[d0,d1]=ROUTE.decide;if(G.out===null&&s>=d0){ch.hidden=false;$('timer').style.transform=`scaleX(${clamp((d1-s)/(d1-d0))})`;if(s>=d1)decide(false)}
    if(G.c>=G.T)finish()}
  soundStep(dt)
}
const tmpC=new THREE.Color(),tmpD=new THREE.Color(),calm=matchMedia('(prefers-reduced-motion:reduce)').matches,V3=THREE.Vector3,eye=new V3(),aim=new V3();
function camera(dt,h,st){const tall=W<H,t=G.t;let yaw,dist,up,ty,lx=0;
  if(mode=='title'){yaw=2.42+Math.sin(t*.12)*.22;dist=tall?82:70;up=7;ty=10;lx=tall?0:0}
  else{const i=smooth(0,13,t);yaw=mix(2.35,-.40,i);dist=mix(tall?56:41,tall?52:43,i);up=mix(5,13.5,i);ty=mix(9.5,tall?9.5:11.4,i);
    yaw=mix(yaw,-.5,st);up=mix(up,10,st);yaw=mix(yaw,.42,smooth(.76,.81,G.s)*(1-smooth(.90,.93,G.s)));const f=G.fast=(G.fast||0)+(smooth(7,19,G.v)-(G.fast||0))*Math.min(1,dt*1.3);dist*=1-.08*f;up*=1-.28*f;ty*=1-.05*f;yaw*=1-.25*f;
    // with a wave astern, slide round to the seaward quarter: the face, the boat and the water ahead all stay in the picture
    {const near=G.lead?smooth(62,30,G.lead.q):0;G.side2=(G.side2||0)+(near-(G.side2||0))*Math.min(1,dt*(near>(G.side2||0)?.8:.45));const e=G.side2;yaw=mix(yaw,-.84+Math.sin(t*.16)*.07,e);dist*=1+.10*e;up=mix(up,11.5,e);ty=mix(ty,8.6,e)}
    if(G.fin){const e=smooth(G.T-17,G.T-1,G.c);yaw=mix(yaw,.16,e);dist=mix(dist,tall?70:58,e);up=mix(up,9,e);ty=mix(ty,tall?10:13,e)}}
  G.look=G.look||0;if(mode=='play'){viewStep(dt);if(!G.fin){dist*=view.zoom;up*=Math.pow(view.zoom,.9);up+=dist*Math.sin(view.tilt);dist*=Math.cos(Math.max(0,view.tilt))}}else{if(!look&&lookT>0)lookT-=dt;if(lookT<=0)G.look*=Math.exp(-dt*1.5)}G.yaw+=(yaw+G.look-G.yaw)*Math.min(1,dt*(mode=='title'?9:look||lookT>0||Math.abs(G.look)>.01?6:.95));if(mode=='title')G.yaw=yaw+G.look;
  G.camH=(G.camH??h);G.camH+=(h-G.camH)*Math.min(1,dt*1.4);const a=G.camH+G.yaw; // behind the boat, on the seaward side so the coast is in view
  const F=mode=='title'||calm?0:(G.fast||0)*(G.fin?.0:1),sh=F*F*(Math.sin(t*23)*.07+Math.sin(t*37)*.05),fv=BASE()+5*(G.wide=(G.wide||0)+(F-(G.wide||0))*Math.min(1,dt*.35));if(Math.abs(fv-cam.fov)>.05){cam.fov=fv;cam.updateProjectionMatrix();spM.uniforms.uH.value=rt.height/(2*Math.tan(fv*D2R/2))}post.material.uniforms.spd.value=calm?0:smooth(.45,1,F);
  eye.set(G.x-Math.sin(a)*dist,0,G.z+Math.cos(a)*dist);const w=waveAt(eye.x,eye.z).y;G.cy=(G.cy??0);let need=Math.max(w+2.6,G.y*.55+up);
  // never let a crest come between the eye and the deck: rise just enough to see over it
  if(mode!='title'){const by=G.y+2.6;let clear=-99;for(let i=1;i<=9;i++){const u=.14+i*.09,y=waveAt(mix(G.x,eye.x,u),mix(G.z,eye.z,u)).y+.9;clear=Math.max(clear,by+(y-by)/u)}need=Math.max(need,Math.min(clear,G.y*.55+30+(view.zoom>1?dist*.2:0)))}
  G.cy+=(need-G.cy)*Math.min(1,dt*(need>G.cy?2.4:.8));eye.y=Math.max(G.cy,w+1.6)+sh;
  G.lx=(G.lx||0)+((mode=='title'?0:3+7*(G.side2||0))-(G.lx||0))*Math.min(1,dt);G.ay=(G.ay??0)+(G.y*.6-(G.ay??0))*Math.min(1,dt*2);aim.set(G.x+Math.sin(G.camH)*G.lx,G.ay+ty,G.z-Math.cos(G.camH)*G.lx);if(G.fin){const e=smooth(G.T-15,G.T-3,G.c);aim.z=mix(aim.z,G.z-24,e)}
  cam.position.copy(eye);cam.up.set(calm?0:Math.sin(G.roll*.13),1,0);cam.lookAt(aim);
  // on the title and in the finale, slide the picture up clear of the panel
  const sl=mode=='title'?(openCard<0?(tall?.16:.09):tall?.36:.28):mode=='end'?(tall?.2:0):tall?.03:H<520?.075:0;G.sl=(G.sl??sl);G.sl+=(sl-G.sl)*Math.min(1,dt*1.5);const sx=!tall&&mode=='title'?(openCard<0?-.06:-.17):mode!='play'?-.2:0;G.sx=(G.sx??sx);G.sx+=(sx-G.sx)*Math.min(1,dt*1.5);cam.setViewOffset(W,H,W*G.sx,H*G.sl,W,H);cam.updateMatrixWorld()}
function hud(s,rel){const tr=$('track'),el=tr.querySelectorAll('b'),pos=clamp(s);el[el.length-1].style.left=pos*100+'%';
  // the instrument: she points up. On the rim the way to port (coral dot), the wind with its strength (blue) and the wave to ride
  const rot=(id,a)=>$(id).setAttribute('transform',`rotate(${a.toFixed(1)})`),boom=v=>G.side*(80-v*1.03),good=G.eff>.8,green=good?'#8fe6a4':'#fff';
  rot('dw',rel);rot('dy',boom(G.trim));rot('dm',-G.psi);$('dn').textContent=Math.round(G.w.w);$('dn').setAttribute('transform',`rotate(${(-rel).toFixed(1)} 0 -71)`);
  $('dv').style.display=G.lead?'':'none';if(G.lead)rot('dv',wrap(G.lead.d-G.psi));
  // where the sail draws best is green, on the instrument and on the control alike
  {const m=boom(G.best),p=a=>{a*=D2R;return(-Math.sin(a)*41).toFixed(1)+' '+(Math.cos(a)*41).toFixed(1)};$('dg').setAttribute('d',`M${p(m-12)}A41 41 0 0 1 ${p(m+12)}`)}
  $('ds').setAttribute('stroke',green);
  const at=(el,v)=>el.style.left=`calc(30px + (100% - 60px)*${clamp(v).toFixed(3)})`,B=$('brace').children;at($('helm').children[1],inp.helm*.5+.5);at(B[1],G.best/65);at(B[2],inp.brace);B[2].style.background=green;
  rot('jg',clamp(G.best/65)*120-60);rot('jk',inp.brace*120-60);
  $('helm').setAttribute('aria-valuenow',Math.round(inp.helm*100));$('brace').setAttribute('aria-valuenow',Math.round(inp.brace*100));
  if((G.hudT=(G.hudT||0)+1)%12==1){const L=$('log');L.children[0].textContent=G.v.toFixed(0);L.children[1].textContent=G.surf?'knots, surfing!':'knots';L.className=G.surf?'surf':'';
    const C=$('stat'),d=Math.round(G.dry*100);C.children[1].textContent=d+'%';C.querySelector('u').style.cssText=`width:${d}%;background:${d>75?'#fff':d>50?'#ffd98a':'#ff8a6c'}`}}
function sendBig(){G.sendBig=true}
function decide(o){if(G.out!==null)return;G.out=o;$('choice').hidden=true;say(o?'Open water, then. Hold on to your hat.':'The quieter way. Slower, but drier.',5)}
$('inside').onclick=()=>decide(false);$('outside').onclick=()=>decide(true);
/* What the cargo fetches: the asking price, times how dry it is, times how swift the passage was. */
const swift=v=>1+Math.round(40*clamp((v-SLOW)/(FAST-SLOW)))/100;
function finish(){mode='end';$('hud').hidden=true;const m=swift(G.made/G.T),v=Math.round(cargo.price*G.dry*m);
  $('endhead').textContent=(m>=1.3?'A swift passage to ':m>=1.12?'A good passage to ':'Safe in ')+ROUTE.to;
  $('ledger').innerHTML=[[cargo.name,cargo.price],['Arrived dry',Math.round(G.dry*100)+'%'],[(m>=1.3?'Swift':m>=1.12?'Good':'Slow')+' passage','× '+m.toFixed(2)],['Course taken',(G.out?ROUTE.far:ROUTE.near)[0]],...(G.rode>1?[['Time spent surfing',Math.round(G.rode)+' seconds']]:[]),['Sold for',v+' dalers']].map(r=>`<tr><td>${r[0]}</td><td>${r[1]}</td></tr>`).join('');
  let b=0;try{b=+localStorage.getItem('thewind-best-'+ROUTE.id)||0;if(v>b)localStorage.setItem('thewind-best-'+ROUTE.id,v)}catch(e){}$('best').textContent=b?(v>b?'Your best voyage so far. The old mark was '+b+'.':'Your best voyage made '+b+' dalers.'):'';
  setTimeout(()=>{if(mode=='end')$('end').hidden=false},2200)}

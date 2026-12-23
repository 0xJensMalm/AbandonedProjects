// Gossip 3. Five published kinds of particle law share one torus world. In all of them a
// particle also carries a culture (an angle, drawn as colour) that it picks up on contact.
//   cells : Schmickl et al. 2016, "How a life-like system emerges from a simple particle motion law"
//   lenia : Mordvintsev et al. 2022, Particle Lenia, here with two species, rhythm and spin
//   table : species attract and repel by a fixed, one-sided table (Particle Life)
//   swarm : O'Keeffe et al. 2017, "Oscillators that sync and swarm", with a short range
//   slime : Jones 2010, trail-following agents that model the slime mold Physarum
// Colour has a job: with kinship (kin) up, only like colours count as company and strangers push apart.
const TAU=Math.PI*2;
const norm=(m,s)=>{ let q=0; for (let r=0;r<m+4*s;r+=.02) q+=.02*r*Math.exp(-(((r-m)/s)**2)); return 1/(TAU*q); };
// range entries: [key, name, low word, high word, min, max]
const COLOUR=[['kin','Loyalty','mix freely','own colour only',0,1],['go','Gossip','keep colour','share colour',0,.3]];
const TRAIL=(lo,hi)=>[['tr','Trails','avoid','follow',lo,hi]];
const BODY=[['ap','Appetite','lean','greedy',.7,1.25],['sz','Body scale','small','large',.75,1.2],['soft','Softness','firm','soft',.75,1.5]];
const MOVE=[['beat','Pulse','still','strong',0,.35],['om','Rhythm','slow','quick',.05,1],['cu','Spin','none','fast',0,1.5],['v','Energy','sleepy','restless',.4,1.6],['hot','Wander','calm','wild',0,1]];
const LIVE={ap:1,sz:1,soft:1,beat:.18,cu:.2,om:.35,gk:.6,v:1,hot:0,kin:.7,go:.05,tr:0};
const WORLDS={
 veins:{law:'slime',name:'Veins',seeds:9,n:26000,d:5,p:{sa:60,so:11,ra:20,v:1,keep:.92,sat:12,hot:.1,kin:.97,go:.01},
  dials:{Colour:[['kin','Loyalty','mix freely','own colour only',0,1],['go','Gossip','keep colour','share colour',0,.2]],Slime:[['so','Reach','fine web','wide web',7,20],['sa','Feelers','narrow','wide',50,100],['ra','Turning','gentle','sharp',12,30],['keep','Memory','forgetful','lasting',.8,.97]],Motion:[['v','Energy','sleepy','restless',.4,1.6],['hot','Wander','calm','wild',0,.4]]}},
 cells:{law:'cells',name:'Cells',n:9000,d:9.0,p:{al:60,be:9,v:.67,kin:.3,go:.05,tr:0},
  dials:{Colour:[['kin','Loyalty','mix freely','own colour only',0,.9],COLOUR[1]],Body:[['be','Cell size','large','small',7,12],['al','Turning','gentle','sharp',42,75]],Motion:[['v','Energy','sleepy','restless',.4,.9]],Trails:TRAIL(-.1,.5)}},
 embryos:{law:'lenia',name:'Embryos',clump:[75,170],n:3400,d:4.7,p:{...LIVE,mk:[2.2,3.26],sk:[.89,1.07],mg:[.46,.42],sg:[.16,.16],a:.9,b:-.4},
  dials:{Colour:COLOUR,Body:[['b','Partnership','avoid','embrace',-.8,.8],...BODY],Motion:MOVE,Trails:TRAIL(-.2,.2)}},
 crowns:{law:'lenia',name:'Crowns',clump:[90,210],n:3400,d:4.7,p:{...LIVE,mk:[4],sk:[1],mg:[.6],sg:[.15],cu:.6},
  dials:{Colour:COLOUR,Body:BODY,Motion:MOVE,Trails:TRAIL(-.2,.2)}},
 weavers:{law:'lenia',name:'Weavers',clump:[60,160],n:3600,d:4.7,p:{...LIVE,mk:[5],sk:[1.5],mg:[.3],sg:[.06],ap:.8,cu:0,kin:.3},
  dials:{Colour:COLOUR,Body:BODY,Motion:MOVE,Trails:TRAIL(-.4,.1)}},
 caterpillars:{law:'table',name:'Caterpillars',n:3600,d:4.17,p:{M:[[.6,.3,-.2],[.4,-.2,.5],[-.3,.5,-.1]],R:5,f:.03,own:0,hot:0,kin:.3,go:.03,tr:0},
  dials:{Colour:COLOUR,Body:[['own','Own kind','avoid','cling',-.3,.12],['R','Reach','near','far',4,6]],Motion:[['f','Energy','sleepy','restless',.015,.06],['hot','Wander','calm','wild',0,1]],Trails:TRAIL(-.6,.8)}},
 wheels:{law:'swarm',name:'Ribbons',n:3600,d:.25,p:{J:1,K:-.08,c:.6,w:.4,R:2.2,v:1,hot:0,tr:0},
  dials:{Colour:[['J','Like seeks like','little','strongly',.5,1],['K','Harmony','clash','agree',-.3,0],['w','Colour change','slow','quick',0,1.2]],Motion:[['c','Drive','drift','race',0,1.2],['v','Energy','sleepy','restless',.4,1.6],['hot','Wander','calm','wild',0,1]],Body:[['R','Reach','near','far',1.8,3]]}}
};
class Sim {
  constructor(kind,scale,seed,p) {
    const W=this.W=WORLDS[kind]; this.kind=kind; this.p={...W.p,...p}; const n=this.n=Math.round(W.n*scale);
    this.h=Math.sqrt(n*W.d/1.5); this.w=this.h*1.5; this.s=seed|0; this.t=0;
    for (const k of ['mx','my','ox','oy','gn','qx','qy','x','y','vx','vy','th','cu','a','px','py','lum','sx','sy','c1','s1','c2','s2','nv','nw','nx','ny']) this[k]=new Float32Array(n);
    this.sp=new Uint8Array(n); this.ss=new Uint8Array(n); this.cell=new Int32Array(n); this.ord=new Int32Array(n);
    const S=W.law==='table'?3:(W.p.mk?.length||1), {w,h}=this;
    if (W.law==='lenia') { // start as separate clumps, each its own culture
      let i=0; const at=[]; while (i<n) { let x=0,y=0,best=-1; for (let k=0;k<24;k++) { const X=this.r()*w,Y=this.r()*h; let m=1e9; for (const [u,v] of at) { let dx=Math.abs(u-X),dy=Math.abs(v-Y); dx=Math.min(dx,w-dx); dy=Math.min(dy,h-dy); m=Math.min(m,dx*dx+dy*dy); } if (m>best) { best=m; x=X; y=Y; } }
        at.push([x,y]); const m=W.clump[0]+this.r()*(W.clump[1]-W.clump[0]), c=this.r()*TAU, f=this.r()*TAU, z=2.2+m/90; for (let k=0;k<m&&i<n;k++,i++) { this.x[i]=x+this.g()*z; this.y[i]=y+this.g()*z; this.cu[i]=c; this.th[i]=f+this.g()*.4; this.sp[i]=this.r()*S; } }
    } else for (let i=0;i<n;i++) { this.x[i]=this.r()*w; this.y[i]=this.r()*h; this.cu[i]=this.r()*TAU; this.th[i]=this.r()*TAU; this.sp[i]=i%S; }
    if (W.law==='slime') { const m=W.seeds, at=[...Array(m)].map((_,q)=>[this.r()*w,this.r()*h,q%(W.hues||3)*TAU/(W.hues||3)+(q%2-.5)*.4]); for (let i=0;i<n;i++) { let b=1e9; for (const [X,Y,c] of at) { let dx=Math.abs(X-this.x[i]),dy=Math.abs(Y-this.y[i]); dx=Math.min(dx,w-dx); dy=Math.min(dy,h-dy); const d=dx*dx+dy*dy; if (d<b) { b=d; this.cu[i]=c; } } } }
    for (let i=0;i<n;i++) { this.a[i]=this.r()*TAU; this.x[i]=(this.x[i]+w)%w; this.y[i]=(this.y[i]+h)%h; }
    this.settle(); if (W.law==='lenia') this.tables();
  }
  settle() { this.px.set(this.x); this.py.set(this.y); this.qx.set(this.x); this.qy.set(this.y); this.gn.fill(1); this.ox.fill(0); this.oy.fill(0); }
  r() { let t=this.s=(this.s+0x6D2B79F5)|0; t=Math.imul(t^t>>>15,t|1); t^=t+Math.imul(t^t>>>7,t|61); return ((t^t>>>14)>>>0)/4294967296; }
  g() { return Math.sqrt(-2*Math.log(this.r()+1e-9))*Math.cos(TAU*this.r()); }
  tables() { const p=this.p,z=p.sz||1; this.rm=z*Math.max(...p.mk.map((m,i)=>m+2.6*p.sk[i])); this.T=p.mk.map((M,s)=>{ const m=M*z,b=p.sk[s]*z,k=new Float32Array(1025),d=new Float32Array(1025),w=norm(m,b); for (let i=0;i<1025;i++) { const r=i/1024*this.rm,q=(r-m)/b; k[i]=w*Math.exp(-q*q); d[i]=-2*q/b*k[i]; } return [k,d]; }); }
  grid(R,A,B) { // particles in cell order, with cos and sin of up to two angles, so neighbours sit together in memory
    const {n,w,h,x,y,cell,ord,sx,sy,ss,sp,c1,s1,c2,s2}=this, gx=Math.max(3,w/R|0), gy=Math.max(3,h/R|0), nc=gx*gy;
    if (!this.st||this.st.length!==nc+1) this.st=new Int32Array(nc+1); const st=this.st; st.fill(0);
    for (let i=0;i<n;i++) { const c=Math.min(gx-1,x[i]*gx/w|0)+gx*Math.min(gy-1,y[i]*gy/h|0); cell[i]=c; st[c]++; }
    for (let c=1;c<=nc;c++) st[c]+=st[c-1];
    for (let i=n-1;i>=0;i--) { const k=--st[cell[i]]; ord[k]=i; sx[k]=x[i]; sy[k]=y[i]; ss[k]=sp[i]; c1[k]=Math.cos(A[i]); s1[k]=Math.sin(A[i]); if (B) { c2[k]=Math.cos(B[i]); s2[k]=Math.sin(B[i]); } }
    this.gx=gx; this.gy=gy;
  }
  step() {
    this.follow=!!this.p.tr;
    this[this.W.law](); if (this.follow&&this.W.law!=='slime') this.trails(.93);
    const {n,x,y,mx,my,ox,oy,gn,px,py,qx,qy,w,h,p}=this, walk=this.W.law==='cells', free=walk||this.W.law==='slime', e=walk?.12:free?.3:1, hot=(p.hot||0)*.05;
    for (let i=0;i<n;i++) {
      let dx=mx[i], dy=my[i];
      // a particle that turns back on itself is overshooting: shorten its steps until it settles
      if (!free) { const q=dx*ox[i]+dy*oy[i]; gn[i]=q<0?Math.max(.03,gn[i]*.6):Math.min(1,gn[i]*1.04+.001); ox[i]=dx; oy[i]=dy; dx*=gn[i]; dy*=gn[i]; if (hot) { this.vx[i]=this.vx[i]*.96+this.g()*hot*.12; this.vy[i]=this.vy[i]*.96+this.g()*hot*.12; if (this.W.law!=='table') { dx+=this.vx[i]; dy+=this.vy[i]; } } }
      let X=x[i]+dx, Y=y[i]+dy; if (X<0) X+=w; else if (X>=w) X-=w; if (Y<0) Y+=h; else if (Y>=h) Y-=h; x[i]=X; y[i]=Y;
      if (e===1) { px[i]=X; py[i]=Y; continue; }
      dx=X-qx[i]; dy=Y-qy[i]; dx-=Math.round(dx/w)*w; dy-=Math.round(dy/h)*h; X=qx[i]=(qx[i]+e*dx+w)%w; Y=qy[i]=(qy[i]+e*dy+h)%h;
      dx=X-px[i]; dy=Y-py[i]; dx-=Math.round(dx/w)*w; dy-=Math.round(dy/h)*h; px[i]=(px[i]+e*dx+w)%w; py[i]=(py[i]+e*dy+h)%h;
    }
    this.t++;
  }
  // a trail has an amount and a colour; it spreads a little and fades
  field() { if (this.tT) return; const gw=this.gw=Math.floor(this.w), gh=this.gh=Math.floor(this.h); for (const k of ['tT','tC','tS','tB']) this[k]=new Float32Array(gw*gh); }
  trails(keep) {
    this.field(); const {n,x,y,cu,w,h,gw,gh,tT,tC,tS,tB}=this, fx=gw/w, fy=gh/h;
    for (let i=0;i<n;i++) { const k=Math.min(gw-1,x[i]*fx|0)+gw*Math.min(gh-1,y[i]*fy|0); tT[k]+=1; tC[k]+=Math.cos(cu[i]); tS[k]+=Math.sin(cu[i]); }
    for (const F of [tT,tC,tS]) {
      for (let r=0;r<gh;r++) { const o=r*gw; let a=F[o+gw-1], b=F[o]; const z=b; for (let c=0;c<gw;c++) { const d=c<gw-1?F[o+c+1]:z; tB[o+c]=a*.25+b*.5+d*.25; a=b; b=d; } }
      for (let r=0;r<gh;r++) { const o=r*gw, u=(r?r-1:gh-1)*gw, d=(r<gh-1?r+1:0)*gw; for (let c=0;c<gw;c++) F[o+c]=keep*(tB[u+c]*.25+tB[o+c]*.5+tB[d+c]*.25); }
    }
  }
  pull(i,g) { // climb the trail, most of all one of my own colour
    this.field(); const {gw,gh,tT,tC,tS,p}=this, k=p.kin||0, a=this.x[i]*gw/this.w|0, b=this.y[i]*gh/this.h|0, C=k*Math.cos(this.cu[i]), S=k*Math.sin(this.cu[i]);
    const at=(u,v)=>{ const q=(a+u+gw)%gw+gw*((b+v+gh)%gh); return Math.tanh(((1-k)*tT[q]+C*tC[q]+S*tS[q])*.06); };
    this.mx[i]+=g*(at(3,0)-at(-3,0)); this.my[i]+=g*(at(0,3)-at(0,-3));
  }
  slime() {
    this.field(); const {n,p,x,y,a,cu,lum,mx,my,w,h,gw,gh,tT,tC,tS}=this, fx=gw/w, fy=gh/h, SA=p.sa/360*TAU, RA=p.ra/360*TAU, k=p.kin, go=p.go;
    for (let i=0;i<n;i++) {
      const C=Math.cos(cu[i])*k, S=Math.sin(cu[i])*k; let L=0,M=0,R=0;
      for (let q=-1;q<2;q++) { const t=a[i]+q*SA; let X=(x[i]+Math.cos(t)*p.so)*fx|0, Y=(y[i]+Math.sin(t)*p.so)*fy|0; X=(X+gw)%gw; Y=(Y+gh)%gh; const o=X+gw*Y, T=tT[o], v=((1-k)*T+C*tC[o]+S*tS[o])*(T>p.sat?p.sat/T:1); if (q<0) L=v; else if (q) R=v; else M=v; }
      if (M<L||M<R) a[i]+=M<L&&M<R?(this.r()<.5?-RA:RA):L>R?-RA:RA; a[i]+=(this.r()-.5)*p.hot;
      mx[i]=Math.cos(a[i])*p.v; my[i]=Math.sin(a[i])*p.v;
      const o=Math.min(gw-1,x[i]*fx|0)+gw*Math.min(gh-1,y[i]*fy|0), T=tT[o]; if (T>.5) { const c=Math.cos(cu[i]), z=Math.sin(cu[i]), like=(tC[o]*c+tS[o]*z)/T; cu[i]+=go*(like>.6?1:(1-k)*(1-k))*(tS[o]*c-tC[o]*z)/T; }
      lum[i]+=(Math.min(1,T/9)-lum[i])*.1;
    }
    this.trails(p.keep);
  }
  cells() {
    const {n,p,w,h,x,y,a,cu,lum,sx,sy,c1,s1,ord,nv,nw}=this, al=p.al/360*TAU, be=p.be/360*TAU, R2=25; this.grid(5,cu); const {st,gx,gy}=this;
    for (let k=0;k<n;k++) { const i=ord[k],X=sx[k],Y=sy[k],cc=this.cell[i],ci=cc%gx,cj=cc/gx|0,hc=Math.cos(a[i]),hs=Math.sin(a[i]); let L=0,R=0,C=0,S=0,m=0; const kin=p.kin;
      for (let b=-1;b<2;b++) { let r=cj+b,oy=-Y; if (r<0) {r+=gy;oy-=h;} else if (r>=gy) {r-=gy;oy+=h;} for (let u=-1;u<2;u++) { let c=ci+u,ox=-X; if (c<0) {c+=gx;ox-=w;} else if (c>=gx) {c-=gx;ox+=w;}
        for (let q=st[c+gx*r],e=st[c+gx*r+1];q<e;q++) { if (q===k) continue; const dx=sx[q]+ox,dy=sy[q]+oy; if (dx*dx+dy*dy>=R2) continue; const u=kin?1-kin+kin*Math.max(0,c1[q]*c1[k]+s1[q]*s1[k]):1; if (hc*dy-hs*dx>0) L+=u; else R+=u; m++; C+=c1[q]; S+=s1[q]; } } }
      const N=L+R; nv[i]=a[i]+al+(R>L?-be*N:R<L?be*N:0); nw[i]=m?p.go*(S*c1[k]-C*s1[k])/m:0; lum[i]+=(Math.min(1,N/22)-lum[i])*.1; }
    for (let i=0;i<n;i++) { a[i]=nv[i]%TAU; cu[i]+=nw[i]; this.mx[i]=Math.cos(a[i])*p.v; this.my[i]=Math.sin(a[i])*p.v; if (this.follow) this.pull(i,p.tr*.5); }
  }
  lenia() {
    const {n,p,w,h,x,y,vx,vy,th,cu,lum,sx,sy,ss,c1,s1,c2,s2,ord,nv,nw}=this,dt=.1*(p.v||1),kin=p.kin||0; if (this.sz!==p.sz||this.so!==p.soft) { this.sz=p.sz; this.so=p.soft; this.tables(); } this.grid(this.rm,cu,th); const {st,gx,gy}=this, X2=[[1,p.a],[p.b,1]], two=p.mk.length>1, {T,rm}=this, R2=rm*rm, Q=1024/rm;
    for (let k=0;k<n;k++) { const i=ord[k],s=ss[k],X=sx[k],Y=sy[k],cc=this.cell[i],ci=cc%gx,cj=cc/gx|0; let U=0,Gx=0,Gy=0,rx=0,ry=0,C=0,S=0,D=0,E=0,m=0;
      for (let b=-1;b<2;b++) { let r=cj+b,oy=-Y; if (r<0) {r+=gy;oy-=h;} else if (r>=gy) {r-=gy;oy+=h;} for (let u=-1;u<2;u++) { let c=ci+u,ox=-X; if (c<0) {c+=gx;ox-=w;} else if (c>=gx) {c-=gx;ox+=w;}
        for (let q=st[c+gx*r],e=st[c+gx*r+1];q<e;q++) { const dx=sx[q]+ox,dy=sy[q]+oy,d2=dx*dx+dy*dy; if (d2>=R2||q===k) continue; const d=Math.sqrt(d2)+1e-6,t=ss[q],z=d*Q|0,al=c1[q]*c1[k]+s1[q]*s1[k],W=(two?X2[s][t]:1)*(1-kin+kin*Math.max(0,al)),g=W*T[t][1][z]/d; U+=W*T[t][0][z]; Gx-=g*dx; Gy-=g*dy;
          if (al<0&&d<2.6) { const f=kin*al*(d/2.6-1)/d; rx-=f*dx; ry-=f*dy; } if (d<2) { m++; C+=c1[q]; S+=s1[q]; D+=c2[q]; E+=s2[q]; if (d<1) { const f=(1-d)/d; rx-=f*dx; ry-=f*dy; } } } } }
      const z=(U-p.mg[s]*p.ap*(1+p.beat*s2[k]))/(p.sg[s]*(p.soft||1)), G=Math.exp(-z*z)*-2*z/(p.sg[s]*(p.soft||1)); let X1=G*(Gx-p.cu*Gy)+rx, Y1=G*(Gy+p.cu*Gx)+ry; const f=Math.min(1,3/(Math.hypot(X1,Y1)+1e-6)); this.nx[i]=X1*f; this.ny[i]=Y1*f;
      nv[i]=m?p.go*(S*c1[k]-C*s1[k])/m:0; nw[i]=p.om+(m?p.gk*(E*c2[k]-D*s2[k])/m:0); lum[i]=.5+.5*s2[k]; }
    for (let i=0;i<n;i++) { this.mx[i]=dt*this.nx[i]; this.my[i]=dt*this.ny[i]; if (this.follow) this.pull(i,p.tr*.12); cu[i]+=nv[i]; th[i]=(th[i]+dt*nw[i])%TAU; }
  }
  table() {
    const {n,p,w,h,x,y,vx,vy,cu,lum,sx,sy,ss,c1,s1,ord,nv}=this,R=p.R,R2=R*R,r0=1.3,kin=p.kin||0; this.grid(R,cu); const {st,gx,gy}=this;
    for (let k=0;k<n;k++) { const i=ord[k],s=ss[k],M=p.M[s],X=sx[k],Y=sy[k],cc=this.cell[i],ci=cc%gx,cj=cc/gx|0; let ax=0,ay=0,C=0,S=0,m=0;
      for (let b=-1;b<2;b++) { let r=cj+b,oy=-Y; if (r<0) {r+=gy;oy-=h;} else if (r>=gy) {r-=gy;oy+=h;} for (let u=-1;u<2;u++) { let c=ci+u,ox=-X; if (c<0) {c+=gx;ox-=w;} else if (c>=gx) {c-=gx;ox+=w;}
        for (let q=st[c+gx*r],e=st[c+gx*r+1];q<e;q++) { const dx=sx[q]+ox,dy=sy[q]+oy,d2=dx*dx+dy*dy; if (d2>=R2||q===k) continue; const d=Math.sqrt(d2)+1e-6,t=ss[q],al=c1[q]*c1[k]+s1[q]*s1[k],f=(d<r0?3*(d/r0-1):(1-kin+kin*al)*(M[t]+(s===t?p.own:0))*(1-Math.abs(2*d-R-r0)/(R-r0)))/d; ax+=f*dx; ay+=f*dy; if (d<2.5) { m++; C+=c1[q]; S+=s1[q]; } } } }
      vx[i]=vx[i]*.8+ax*p.f; vy[i]=vy[i]*.8+ay*p.f; nv[i]=m?p.go*(S*c1[k]-C*s1[k])/m:0; lum[i]+=(Math.min(1,m/10)-lum[i])*.1; }
    for (let i=0;i<n;i++) { this.mx[i]=vx[i]; this.my[i]=vy[i]; if (this.follow) this.pull(i,p.tr*.12); cu[i]+=nv[i]; }
  }
  swarm() {
    const {n,p,w,h,x,y,vx,vy,cu,lum,sx,sy,c1,s1,ord,nv}=this,R=p.R,R2=R*R,dt=.1*(p.v||1); this.grid(R,cu); const {st,gx,gy}=this;
    for (let k=0;k<n;k++) { const i=ord[k],X=sx[k],Y=sy[k],cc=this.cell[i],ci=cc%gx,cj=cc/gx|0,co=c1[k],si=s1[k]; let ax=0,ay=0,S=0;
      for (let b=-1;b<2;b++) { let r=cj+b,oy=-Y; if (r<0) {r+=gy;oy-=h;} else if (r>=gy) {r-=gy;oy+=h;} for (let u=-1;u<2;u++) { let c=ci+u,ox=-X; if (c<0) {c+=gx;ox-=w;} else if (c>=gx) {c-=gx;ox+=w;}
        for (let q=st[c+gx*r],e=st[c+gx*r+1];q<e;q++) { const dx=sx[q]+ox,dy=sy[q]+oy,d2=dx*dx+dy*dy; if (d2>=R2||q===k) continue; const d=Math.sqrt(d2)+.05,z=1-d/R,f=((1+p.J*(co*c1[q]+si*s1[q]))/d-1/(d*d))*.25*z; ax+=f*dx; ay+=f*dy; S+=(s1[q]*co-c1[q]*si)/(d+.3)*z; } } }
      ax+=p.c*co; ay+=p.c*si; const f=Math.min(1,4/(Math.hypot(ax,ay)+1e-6)); this.nx[i]=ax*f; this.ny[i]=ay*f; nv[i]=p.w+p.K*S; lum[i]=.6; }
    for (let i=0;i<n;i++) { this.mx[i]=dt*this.nx[i]; this.my[i]=dt*this.ny[i]; if (this.follow) this.pull(i,p.tr*.12); cu[i]=(cu[i]+dt*nv[i])%TAU; }
  }
  stir(m) { const {n,x,y,w,h}=this; if (m.dabs) { for (const [X,Y] of m.dabs) for (let i=0;i<n;i++) { let dx=x[i]-X,dy=y[i]-Y; dx-=Math.round(dx/w)*w; dy-=Math.round(dy/h)*h; if (dx*dx+dy*dy<m.r*m.r) this.cu[i]=m.hue; } return; } for (let i=0;i<n;i++) { let dx=x[i]-m.x,dy=y[i]-m.y; dx-=Math.round(dx/w)*w; dy-=Math.round(dy/h)*h; const d=Math.hypot(dx,dy); if (d<m.r) { const f=.6*(1-d/m.r); this.qx[i]=this.px[i]=x[i]=(x[i]+m.dx*f+w)%w; this.qy[i]=this.py[i]=y[i]=(y[i]+m.dy*f+h)%h; } } }
  // a grown world, small enough to ship
  save() { const {n,w,h}=this, b=new Uint16Array(n*6), A=v=>((v%TAU+TAU)%TAU)/TAU*65535; for (let i=0;i<n;i++) { b[i]=this.x[i]/w*65535; b[n+i]=this.y[i]/h*65535; b[2*n+i]=A(this.th[i]); b[3*n+i]=A(this.cu[i]); b[4*n+i]=A(this.a[i]); b[5*n+i]=this.sp[i]; } return b; }
  load(b) { const {n,w,h}=this; if (b.length!==n*6) return; for (let i=0;i<n;i++) { this.x[i]=b[i]/65536*w; this.y[i]=b[n+i]/65536*h; this.th[i]=b[2*n+i]/65535*TAU; this.cu[i]=b[3*n+i]/65535*TAU; this.a[i]=b[4*n+i]/65535*TAU; this.sp[i]=b[5*n+i]; } this.vx.fill(0); this.vy.fill(0); this.settle(); }
  pack(c) { const {n,px,py,cu,sp,lum}=this; if (!c||c.length!==n*5) c=new Float32Array(n*5); for (let i=0,o=0;i<n;i++,o+=5) { c[o]=px[i]; c[o+1]=py[i]; c[o+2]=cu[i]; c[o+3]=sp[i]; c[o+4]=lum[i]; } return c; }
}
class Host { // answers the page, in a worker or on the page itself
  ask(m) { if (m.make) { const k=m.make; this.s=new Sim(k.kind,k.scale,k.seed,k.p); if (k.grown) this.s.load(k.grown); } const s=this.s; if (m.p) Object.assign(s.p,m.p); if (m.stir) s.stir(m.stir);
    const t=performance.now(); let k=0; while (k<m.steps) { s.step(); k++; if (performance.now()-t>24) break; } return {id:m.id,c:s.pack(m.buf),n:s.n,w:s.w,h:s.h,t:s.t,kind:s.kind}; }
}
if (typeof module!=='undefined') module.exports={Sim,WORLDS};
else if (typeof importScripts==='function') { const host=new Host; onmessage=e=>{ const r=host.ask(e.data); postMessage(r,[r.c.buffer]); }; }

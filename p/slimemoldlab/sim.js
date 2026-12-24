if (typeof require==='function'&&typeof module!=='undefined') global.STAGES=require('./stages.js').STAGES;
// Slime mold engine. A plasmodium lives on a foam: a mesh of small irregular cells whose walls are possible veins.
// Thin threads creep out along the walls, branch, and join up into closed cells behind the front. Cytoplasm is pumped
// through them: walls that carry flow thicken into trunks (the rule of Tero et al. 2010), idle ones wither, and the
// small cells merge into larger ones. One unit is 1 mm, one step about 25 s.
const SPECIES=[
 {key:'poly',name:'Physarum polycephalum',speed:1,   branch:.5, fan:.55,sheet:.988,mesh:.40,tau:900, body:6200,lobes:.8, sense:1,  oat:1,  cap:.55,leaf:.8, gamma:1.3,learn:.03, vein:1,   film:1,  pulse:.085,upkeep:1},
 {key:'badh',name:'Badhamia utricularis', speed:.8,  branch:.36,fan:.75,sheet:.991,mesh:.26,tau:750, body:5000,lobes:.6, sense:1.2,oat:.25,cap:1.6,leaf:.7, gamma:1.3,learn:.025,vein:.95, film:1.1,pulse:.06, upkeep:.9},
 {key:'fuli',name:'Fuligo septica',       speed:.5,  branch:.95,fan:1.2,sheet:.9993,mesh:.62,tau:1500,body:5000,lobes:.35,sense:.7, oat:.8, cap:.8, leaf:1,  gamma:1.2,learn:.018,vein:1.25,film:1.9,pulse:.04, upkeep:.7},
 {key:'didy',name:'Didymium iridis',      speed:1.25,branch:.75,fan:.16,sheet:.97, mesh:.62,tau:1500,body:7500,lobes:1,  sense:.8, oat:.9, cap:.3, leaf:1.1,gamma:1.15,learn:.035,vein:.62, film:.55,pulse:.12, upkeep:.8},
 {key:'rose',name:'Physarum roseum',      speed:.8,  branch:.17,fan:.3, sheet:.98, mesh:.15,tau:420, body:3700,lobes:1.1,sense:1.1,oat:1,  cap:.4, leaf:.7, gamma:1.4, learn:.03, vein:.95, film:.85,pulse:.1,  upkeep:.85}];
const TAU=Math.PI*2, NS=SPECIES.length, GX=220, GY=152, WX=220, WY=152*Math.sqrt(3)/2, BIN=4, BX=Math.ceil(WX/BIN), BY=Math.ceil(WY/BIN), CELL=5, CX=Math.ceil(WX/CELL)+2, CY=Math.ceil(WY/CELL)+2;
const TOP=15, wide=d=>.30*Math.pow(d,.62); // strongest tube, and the radius of a tube in mm
const smellOf=(sp,o,m)=>sp.oat*o+sp.cap*m;

// the foam: walls and corners of the Voronoi cells of scattered points
function foam(size,r) { const HX=Math.sqrt(3)/2, nx=Math.ceil(WX/size)+6, ny=Math.ceil(WY/size/HX)+6, px=[], py=[]; for (let j=0;j<ny;j++) for (let i=0;i<nx;i++) { px.push((i-2.5+(j&1)*.5+(r()-.5)*.86)*size); py.push((j-2.5+(r()-.5)*.8)*size*HX); }
  const id=new Map, X=[], Y=[], A=[], B=[], had=new Set; for (let j=3;j<ny-3;j++) for (let i=3;i<nx-3;i++) { const c=i+j*nx, near=[]; for (let b=-3;b<4;b++) for (let a=-3;a<4;a++) if (a||b) { const k=i+a+(j+b)*nx; near.push([Math.hypot(px[k]-px[c],py[k]-py[c]),k]); } near.sort((a,b)=>a[0]-b[0]);
    // polygon as [x,y,neighbour across the side that starts here]
    let P=[[px[c]-9,py[c]-9,-1],[px[c]+9,py[c]-9,-2],[px[c]+9,py[c]+9,-3],[px[c]-9,py[c]+9,-4]]; for (const [d,k] of near) { const ux=(px[k]-px[c])/d, uy=(py[k]-py[c])/d, s=v=>(v[0]-px[c])*ux+(v[1]-py[c])*uy-d/2, O=[]; for (let q=0;q<P.length;q++) { const a=P[q], b=P[(q+1)%P.length], sa=s(a), sb=s(b); if (sa<=0) O.push(a); if ((sa<=0)!==(sb<=0)) { const t=sa/(sa-sb); O.push([a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t,sa<=0?k:a[2]]); } } P=O; }
    const V=P.map((v,q)=>{ const key=[c,v[2],P[(q+P.length-1)%P.length][2]].sort((a,b)=>a-b).join(); let n=id.get(key); if (n===undefined) { n=X.length; id.set(key,n); X.push(v[0]); Y.push(v[1]); } return n; }); V.forEach((a,q)=>{ const b=V[(q+1)%V.length], k=a<b?a+','+b:b+','+a; if (a!==b&&!had.has(k)) { had.add(k); A.push(a); B.push(b); } }); }
  const map=new Int32Array(X.length).fill(-1), x=[], y=[], ea=[], eb=[]; X.forEach((v,k)=>{ if (v>.4&&Y[k]>.4&&v<WX-.4&&Y[k]<WY-.4) { map[k]=x.length; x.push(v); y.push(Y[k]); } }); A.forEach((a,q)=>{ const b=B[q]; if (map[a]>=0&&map[b]>=0) { ea.push(map[a]); eb.push(map[b]); } }); return {x,y,ea,eb}; }

class Lab {
  constructor(o={}) { this.rs=(o.seed||1)*7919%2147483647||1; this.p={speed:1,sense:1,thrift:1,roam:1,...o.p}; const G=foam(this.p.cell||1.7,()=>this.r()), n=this.n=G.x.length, m=this.m=G.ea.length; this.w=WX; this.h=WY;
    const F=k=>new Float32Array(k), I=(k,v)=>new Int32Array(k).fill(v); this.x0=Float32Array.from(G.x); this.y0=Float32Array.from(G.y); this.x=this.x0.slice(); this.y=this.y0.slice(); this.ea=Int32Array.from(G.ea); this.eb=Int32Array.from(G.eb); this.nb=I(n*3,-1); this.ne=I(n*3,-1); this.len=F(m);
    for (let e=0;e<m;e++) { const a=this.ea[e], b=this.eb[e]; this.len[e]=Math.max(.25,Math.hypot(this.x0[a]-this.x0[b],this.y0[a]-this.y0[b])); for (const [i,j] of [[a,b],[b,a]]) for (let q=0;q<3;q++) if (this.nb[i*3+q]<0) { this.nb[i*3+q]=j; this.ne[i*3+q]=e; break; } }
    for (const k of ['act','film','pr','rhs','slime','th','diag','R','P','Z','A','nX','nY','cO','cM','cS','tmp','src','hx','hy','vol','age']) this[k]=F(n); this.D=F(m); this.Q=F(m); this.g=F(m); this.from=I(m,-1); this.gate=F(m); this.qual=F(m); for (let e=0;e<m;e++) { this.gate[e]=.55+.9*this.r(); this.qual[e]=Math.exp((this.r()+this.r()-1)*.6); }
    this.own=new Int8Array(n).fill(-1); this.open=new Uint8Array(n).fill(1); this.fd=new Int16Array(n).fill(-1); this.deg=new Uint8Array(n); this.salts=[]; this.stones=[]; this.foods=[]; this.rate=SPECIES.map(()=>({in:0,keep:0,grow:0,pump:0})); this.E=new Float64Array(NS); this.size=new Int32Array(NS); this.rim=new Int32Array(NS); this.held=SPECIES.map(()=>[]); this.pair=SPECIES.map(()=>null); this.live=[]; this.t=0;
    this.bin=Array.from({length:BX*BY},()=>[]); for (let k=0;k<n;k++) { this.bin[(this.x0[k]/BIN|0)+(this.y0[k]/BIN|0)*BX].push(k); this.th[k]=this.r()*.4; }
    this.all=new Float32Array(CX*CY); this.dens=new Float32Array(CX*CY); this.at=I(n,0); for (let k=0;k<n;k++) this.at[k]=1+(this.x0[k]/CELL|0)+(1+(this.y0[k]/CELL|0))*CX; for (let e=0;e<m;e++) this.all[this.at[this.ea[e]]]+=this.len[e];
    this.grid=I(GX*GY,0); for (let j=0;j<GY;j++) for (let i=0;i<GX;i++) { let b=0,bd=1e9; this.near(i+.5,(j+.5)*WY/GY,3.5,(k,d)=>{ if (d<bd) { bd=d; b=k; } }); this.grid[i+j*GX]=b; }
    if (o.mask) for (let k=0;k<n;k++) if (!o.mask(this.x0[k],this.y0[k])) this.open[k]=0;
    for (const s of o.stones||[]) this.stone(...s); for (const f of o.foods||[]) this.feed(...f); for (const s of o.salt||[]) this.salt(...s); for (const s of o.start||[]) this.seed(...s); if (o.fill) this.fill(o.fill[0]); for (let q=0;q<220;q++) this.chem(1); }
  r() { this.rs=this.rs*16807%2147483647; return this.rs/2147483647; }
  near(x,y,r,f) { const j1=Math.min(BY-1,(y+r)/BIN|0), i1=Math.min(BX-1,(x+r)/BIN|0); for (let j=Math.max(0,(y-r)/BIN|0);j<=j1;j++) for (let i=Math.max(0,(x-r)/BIN|0);i<=i1;i++) for (const k of this.bin[i+j*BX]) { const d=Math.hypot(this.x0[k]-x,this.y0[k]-y); if (d<r) f(k,d); } }
  // ---- hands: meals (0 oat, 1 mushroom, 5 leaf), salt, stones, slime, knife, eraser
  feed(x,y,kind=0,r=2.6,a=this.r()*TAU) { if (kind===0) r*=1.25; const id=this.foods.length, f={x,y,kind,r,left:1,full:1,a,by:-1,nodes:[]}; this.foods.push(f); const c=Math.cos(a), s=Math.sin(a); this.near(x,y,Math.max(r,1.3),k=>{ const dx=this.x0[k]-x, dy=this.y0[k]-y; if (kind===5&&Math.abs(-s*dx+c*dy)>r*.42) return; if (this.open[k]&&this.fd[k]<0) { this.fd[k]=id; f.nodes.push(k); } }); return id; }
  salt(x,y,r=3) { this.salts.push({x,y,r,a:this.r()*TAU}); this.near(x,y,r+.8,k=>{ this.cS[k]=1; this.kill(k); }); }
  stone(x,y,r=4) { const s={x,y,r,a:this.r()*TAU,nodes:[]}; this.stones.push(s); this.near(x,y,r*.96,k=>{ if (!this.open[k]) return; this.kill(k); this.open[k]=0; this.slime[k]=0; this.cO[k]=this.cM[k]=0; s.nodes.push(k); }); }
  seed(s,x,y,r=5) { const id=this.foods.length, f={x,y,kind:2,r:r*.7,left:.5,full:.5,a:0,by:s,nodes:[]}, got=[]; this.near(x,y,r,(k,d)=>{ if (!this.open[k]||this.own[k]>=0||this.cS[k]>.3) return; this.take(k,s,.55+.45*this.r(),1.5*(1-d/r*.4)); const l=Math.hypot(this.x0[k]-x,this.y0[k]-y)||1; this.hx[k]=(this.x0[k]-x)/l; this.hy[k]=(this.y0[k]-y)/l; got.push(k); if (d<r*.7&&this.fd[k]<0) { this.fd[k]=id; f.nodes.push(k); } }); for (const k of got) for (let q=0;q<3;q++) { const j=this.nb[k*3+q]; if (j>=0&&this.own[j]===s) this.D[this.ne[k*3+q]]=.4; } if (!got.length) return; this.foods.push(f); this.E[s]=Math.min(1.6,this.E[s]+r*r*.04); }
  fill(s) { for (let k=0;k<this.n;k++) if (this.open[k]) { this.take(k,s,0,1.2); this.age[k]=300*this.r(); } for (let e=0;e<this.m;e++) if (this.open[this.ea[e]]&&this.open[this.eb[e]]) this.D[e]=.2+.15*this.r(); this.E[s]=1.6; }
  cut(x0,y0,x1,y1,r=1.5) { const L=Math.hypot(x1-x0,y1-y0), m=Math.ceil(L)+1, walk=(R,f)=>{ for (let q=0;q<=m;q++) this.near(x0+(x1-x0)*q/m,y0+(y1-y0)*q/m,R,f); }; walk(r,k=>{ this.kill(k); this.slime[k]=0; }); walk(r+1.8,k=>{ if (this.own[k]>=0) { this.act[k]=Math.max(this.act[k],.8); this.age[k]=0; } }); }
  erase(x,y,r=3) { const hit=o=>Math.hypot(o.x-x,o.y-y)<r+o.r*.7; for (const f of this.foods) if (f.left>0&&f.kind!==2&&hit(f)) this.drop(f); this.salts=this.salts.filter(o=>!hit(o)); this.stones=this.stones.filter(o=>{ if (!hit(o)) return true; for (const k of o.nodes) this.open[k]=1; return false; }); this.near(x,y,r,k=>{ this.kill(k); this.slime[k]=0; }); }
  drop(f) { f.left=0; f.by=-1; for (const k of f.nodes) this.fd[k]=-1; f.nodes=[]; }
  nofood() { for (const f of this.foods) if (f.kind!==2&&f.left>0) this.drop(f); this.cO.fill(0); this.cM.fill(0); }
  empty() { for (const f of this.foods) this.drop(f); this.foods=[]; this.fd.fill(-1); this.salts=[]; for (const s of this.stones) for (const k of s.nodes) this.open[k]=1; this.stones=[]; for (let k=0;k<this.n;k++) this.kill(k); this.slime.fill(0); this.cO.fill(0); this.cM.fill(0); this.cS.fill(0); this.E.fill(0); this.size.fill(0); this.live=[]; this.held=SPECIES.map(()=>[]); for (const q of this.rate) for (const k in q) q[k]=0; }
  take(k,s,act,film) { this.own[k]=s; this.act[k]=act; this.film[k]=film; this.age[k]=0; this.x[k]=this.x0[k]; this.y[k]=this.y0[k]; this.pr[k]=0; for (let q=0;q<3;q++) { const e=this.ne[k*3+q]; if (e>=0) this.g[e]=0; } }
  kill(k) { if (this.own[k]<0) return; this.own[k]=-1; this.slime[k]=1; this.film[k]=this.act[k]=0; for (let q=0;q<3;q++) { const e=this.ne[k*3+q]; if (e>=0) this.D[e]=this.Q[e]=this.g[e]=0; } }
  spend(s,k,v) { this.E[s]=Math.max(0,this.E[s]-v); this.rate[s][k]+=v*.01; }
  chem(all) { const {n,nb,src,tmp,open}=this, run=(c,mk,D,dec)=>{ src.fill(0); mk(); for (let k=0;k<n;k++) { if (!open[k]) { tmp[k]=0; continue; } let s=0,m=0; for (let q=k*3;q<k*3+3;q++) { const j=nb[q]; if (j>=0&&open[j]) { s+=c[j]; m++; } } tmp[k]=Math.max(src[k],(c[k]+D*(m?s/m-c[k]:0))*dec); } c.set(tmp); };
    // food already being eaten stops calling, so fronts look for the next meal
    const f=cap=>()=>{ for (const o of this.foods) if (o.kind!==2&&(o.kind===1)===cap&&o.left>0&&o.by<0) for (const k of o.nodes) src[k]=o.kind===5?.6:1; };
    if (all||this.t%2===0) run(this.cO,f(false),.95,.9985); if (all||this.t%2) run(this.cM,f(true),.95,.9985);
    if (all||this.t%4===0) run(this.cS,()=>{ for (const o of this.salts) this.near(o.x,o.y,o.r,k=>{ src[k]=1; }); },.9,.93); }
  // pressure in the tubes: conjugate gradient, warm-started from the last step
  flow() { const {nb,ne,D,pr,rhs,diag,R,P,Z,A,live}=this, m=live.length, mul=(v,o)=>{ for (let a=0;a<m;a++) { const k=live[a], b=k*3; let s=diag[k]*v[k]; for (let q=b;q<b+3;q++) { const e=ne[q]; if (e>=0&&D[e]>0) s-=D[e]*v[nb[q]]; } o[k]=s; } };
    for (let a=0;a<m;a++) { const k=live[a]; let s=2e-5; for (let q=k*3;q<k*3+3;q++) if (ne[q]>=0) s+=D[ne[q]]; diag[k]=s; }
    mul(pr,A); let rz=0; for (let a=0;a<m;a++) { const k=live[a]; R[k]=rhs[k]-A[k]; Z[k]=R[k]/diag[k]; P[k]=Z[k]; rz+=R[k]*Z[k]; }
    for (let it=0;it<(this.p.its||22)&&rz>1e-9;it++) { mul(P,A); let pa=0; for (let a=0;a<m;a++) pa+=P[live[a]]*A[live[a]]; if (!(pa>0)) break; const al=rz/pa; let r2=0; for (let a=0;a<m;a++) { const k=live[a]; pr[k]+=al*P[k]; R[k]-=al*A[k]; Z[k]=R[k]/diag[k]; r2+=R[k]*Z[k]; } const be=r2/rz; rz=r2; for (let a=0;a<m;a++) { const k=live[a]; P[k]=Z[k]+be*P[k]; } } }
  step() { const {n,m,nb,ne,ea,eb,own,D,Q,g,gate,from,qual,pr,rhs,film,act,age,slime,th,open,fd,x,y,x0,y0,hx,hy,p,cO,cM,cS,nX,nY,deg,len,E}=this; this.t++; this.chem(); for (const q of this.rate) for (const k in q) q[k]*=.99;
    const live=this.live=[]; for (let k=0;k<n;k++) { if (own[k]>=0) live.push(k); else if (slime[k]>0) slime[k]*=.9998; }
    const cnt=this.size; cnt.fill(0); for (const i of live) cnt[own[i]]++; const dem=new Float64Array(NS), rim=new Int32Array(NS), room=new Float64Array(NS), was=this.held;
    for (let s=0;s<NS;s++) { const B=SPECIES[s].body*p.roam*(.45+.55*Math.min(1,E[s]))*Math.min(1.9,.62+.13*was[s].length); this.full=this.full||[]; this.full[s]=cnt[s]/B; room[s]=Math.max(0,Math.min(1,(1-cnt[s]/B)*3.5)); }
    // ---- threads creep along the walls of the foam
    const born=[]; for (const i of live) { const s=own[i], sp=SPECIES[s]; rhs[i]=0; age[i]++; let edge=0, best=0; const ci=smellOf(sp,cO[i],cM[i]);
      for (let q=i*3;q<i*3+3;q++) { const j=nb[q], e=ne[q]; if (j<0||!open[j]||D[e]>0) continue;
        if (own[j]===s) { if (age[i]<140&&age[j]<140||g[e]>0) { if (g[e]<=0) from[e]=i; if (from[e]===i) { g[e]+=.03*sp.speed*p.speed*(.3+sp.branch)*(1.2-.5*gate[e])/len[e]; if (g[e]>=1) { D[e]=.12; g[e]=0; } } } continue; }
        if (own[j]>=0) continue; const cj=smellOf(sp,cO[j],cM[j]), up=(cj-ci)/(ci+.0012)*7*sp.sense*p.sense*(ci/(ci+.004)); edge=1; if (up>best) best=up; const meal=fd[j]>=0&&this.foods[fd[j]].left>0; if (act[i]<.02) { if (meal||(cj>4e-4&&up>.12&&this.r()<.0012*sp.speed)) act[i]=.75; continue; }
        const dx=x0[j]-x0[i], dy=y0[j]-y0[i], c=(dx*hx[i]+dy*hy[i])/len[e], lured=Math.min(1,Math.max(0,up)), e1=Math.max(lured>.12||meal?.3:0,Math.min(1,E[s]));
        let v=.062*sp.speed*p.speed*e1*Math.max(meal?.6:lured*.5,room[s])*act[i]*Math.exp(Math.max(-1.6,Math.min(1.1,up)))*(1-(lured>.25?.25:.8)*slime[j])*Math.max(0,1-3.2*cS[j])*(gate[e]>.55+.9*(1-sp.branch)?1:.10+.35*sp.branch)*Math.max(.12,.55+.6*c); for (let z=j*3;z<j*3+3;z++) if (nb[z]>=0&&own[nb[z]]>=0&&own[nb[z]]!==s) v*=.03;
        if (from[e]!==i) { from[e]=i; g[e]=0; } g[e]+=v/len[e]; if (g[e]>=1) born.push(i,j,e,meal?1:0,lured); }
      if (edge&&act[i]>.05) { rim[s]++; dem[s]+=act[i]; rhs[i]=-act[i]; }
      act[i]*=!edge?.93:act[i]>.16?1-.0028*sp.speed*(best>.15?.3:1):.9995; if (edge&&room[s]<.05&&best<.15) act[i]*=.995; }
    for (let q=0;q<born.length;q+=5) { const i=born[q], j=born[q+1], e=born[q+2]; if (own[j]>=0||own[i]<0) continue; const s=own[i], sp=SPECIES[s], a=act[i]+(this.r()-.5)*sp.lobes*.42+.10*born[q+4]+.02; this.take(j,s,born[q+3]?1:Math.max(.1,Math.min(1,a)),born[q+3]?sp.fan*1.5:Math.min(sp.fan*(.35+.65*act[i]),film[i]+.022)); D[e]=.15; Q[e]=.05; const dx=(x0[j]-x0[i])/len[e]+hx[i]*1.3, dy=(y0[j]-y0[i])/len[e]+hy[i]*1.3, l=Math.hypot(dx,dy)||1; hx[j]=dx/l; hy[j]=dy/l; th[j]=th[i]; pr[j]=pr[i]; this.spend(s,'grow',.00004); }
    // now and then an idle stretch of vein sends out fresh threads into clean ground
    for (let s=0;s<NS;s++) if (cnt[s]>5&&room[s]>.1&&E[s]>.1&&this.r()<.05*p.roam) for (let q=0;q<10;q++) { const i=live[this.r()*live.length|0]; if (own[i]!==s||act[i]>.2) continue; let X=0,Y=0,c=0; for (let z=i*3;z<i*3+3;z++) { const j=nb[z]; if (j>=0&&own[j]<0&&open[j]&&slime[j]<.45) { X+=x0[j]-x0[i]; Y+=y0[j]-y0[i]; c++; } } if (c) { const l=Math.hypot(X,Y)||1; hx[i]=X/l; hy[i]=Y/l; act[i]=.8; break; } }
    this.rim=rim;
    // ---- who feeds whom: meals pump out, the rim draws in, and meals trade with each other
    const held=SPECIES.map(()=>[]); for (const f of this.foods) { if (f.left<=0||!f.nodes.length) continue; const c=new Int32Array(NS); for (const k of f.nodes) if (own[k]>=0) c[own[k]]++; let b=0; for (let s=1;s<NS;s++) if (c[s]>c[b]) b=s; const had=f.by; f.by=c[b]>=Math.max(1,f.nodes.length*.3)?b:-1; if (f.by<0) continue; held[b].push(f); const sp=SPECIES[b], like=[sp.oat,sp.cap,.5,0,0,sp.leaf*.8][f.kind];
      // a fresh meal wakes everything around it: a new fan spreads from there
      if (had!==b&&f.kind!==2) this.near(f.x,f.y,f.r+3,k=>{ if (own[k]===b) { act[k]=Math.max(act[k],.95); const l=Math.hypot(x0[k]-f.x,y0[k]-f.y)||1; hx[k]=(x0[k]-f.x)/l; hy[k]=(y0[k]-f.y)/l; } });
      if (f.kind===2&&f.left<.03&&was[b].length<2) { f.left=.02; continue; } f.left-=.00006*Math.min(1,like)*(f.kind===2?3:1); const v=Math.min(1.6-E[b],.00026*like); E[b]+=v; this.rate[b].in+=v*.01; if (f.left<=0) this.drop(f); }
    this.held=held;
    for (let s=0;s<NS;s++) { if (!cnt[s]) continue; const sp=SPECIES[s], h=held[s]; this.spend(s,'keep',(3e-5+cnt[s]*5.5e-8)*sp.upkeep*(p.keep||1)); this.spend(s,'pump',(this.loss?.[s]||0)*4e-8); const add=(f,v)=>{ let c=0; for (const k of f.nodes) if (own[k]===s) c++; for (const k of f.nodes) if (own[k]===s) rhs[k]+=v/c; }, most=26+7*h.length; this.pull=this.pull||[]; const pull=this.pull[s]=Math.min(.45,most/Math.max(1,dem[s])); dem[s]*=pull;
      if (h.length) { for (const f of h) add(f,dem[s]/h.length); if (h.length>1) { let P=this.pair[s]; if (!P||this.t%24===0||P.some(f=>f.left<=0)) { P=this.pair[s]=[]; for (let z=0;z<1+h.length*.6;z++) { const a=this.r()*h.length|0, b=(a+1+(this.r()*(h.length-1)|0))%h.length; P.push(h[Math.min(a,b)],h[Math.max(a,b)]); } } const I=9*(p.trade||.42); for (let z=0;z<P.length;z+=2) if (P[z].by===s&&P[z+1].by===s) { add(P[z],I); add(P[z+1],-I); } } } }
    for (const i of live) { const s=own[i]; if (rhs[i]<0&&act[i]>.05) rhs[i]+=act[i]*(1-this.pull[s]); if (!held[s].length) rhs[i]+=dem[s]/cnt[s]; }
    this.flow();
    // ---- how crowded is each patch, as a share of the full foam
    const {all,at,dens}=this; if (this.t%6===1) { const w=this.tmpD||=new Float32Array(CX*CY); w.fill(0); for (let e=0;e<m;e++) if (D[e]>0) w[at[ea[e]]]+=len[e]; for (let j=1;j<CY-1;j++) for (let i=1;i<CX-1;i++) { let a=0,b=0; for (let v=-1;v<2;v++) for (let u=-1;u<2;u++) { const c=i+u+(j+v)*CX, k=(u?1:2)*(v?1:2); a+=w[c]*k; b+=all[c]*k; } dens[i+j*CX]=b?a/b:0; } }
    // ---- tubes: flow thickens, idleness withers, small cells merge into larger ones
    const loss=this.loss=new Float64Array(NS); deg.fill(0); for (let e=0;e<m;e++) if (D[e]>0) { deg[ea[e]]++; deg[eb[e]]++; }
    const base=SPECIES.map((sp,s)=>sp.mesh*(p.mesh??1)/p.thrift*Math.max(cnt[s]<320?.5:0,Math.min(1,E[s]*2+.05))*Math.min(1,1.05/this.full[s])); for (let e=0;e<m;e++) { if (D[e]<=0) continue; const a=ea[e], b=eb[e], s=own[a], sp=SPECIES[s], f=Math.abs(D[e]*(pr[a]-pr[b])); Q[e]+=(f-Q[e])*.03; loss[s]+=f*f/D[e]; const u=Math.pow(Q[e]*qual[e]/3.4,sp.gamma+(p.gamma||0)), want=.10+TOP*u/(6+u); D[e]+=sp.learn*(want>D[e]?.32:.10)*(want-D[e]);
      const A=Math.min(age[a],age[b]); if (A<90||(cnt[s]<130&&!held[s].length)||(film[a]>.35&&film[b]>.35&&fd[a]>=0)) continue; const goal=base[s]+(1-base[s])*Math.exp(-(A-90)/sp.tau*1.6), over=dens[at[a]]/Math.max(.02,goal)-1; if (over>0&&this.r()<.012*Math.min(3,over)*Math.exp(-Q[e]*9)) { D[e]=Q[e]=0; deg[a]--; deg[b]--; } }
    // scraps cut off from the body dry up
    if (this.t%10===3) { const seen=this.seen||=new Uint8Array(n); seen.fill(0); const cut=[], top=new Int32Array(NS); for (const k0 of live) { if (seen[k0]||own[k0]<0) continue; const q=[k0]; seen[k0]=1; let fed=false; for (let a=0;a<q.length;a++) { const k=q[a]; if (fd[k]>=0||film[k]>.45) fed=true; for (let z=k*3;z<k*3+3;z++) if (ne[z]>=0&&D[ne[z]]>0&&!seen[nb[z]]) { seen[nb[z]]=1; q.push(nb[z]); } } top[own[k0]]=Math.max(top[own[k0]],q.length); if (!fed&&q.length<40) cut.push(q); } for (const q of cut) { const s=own[q[0]]; if (q.length===top[s]) { top[s]=1e9; continue; } for (const k of q) if (age[k]>40||q.length<3) this.kill(k); } }
    // ---- sheet thins into veins, veins pull straight, everything beats
    for (const i of live) { if (own[i]<0) continue; const s=own[i], sp=SPECIES[s], meal=fd[i]>=0&&this.foods[fd[i]].left>0; let W=0,X=0,Y=0,C=0,c=0; for (let q=i*3;q<i*3+3;q++) { const e=ne[q]; if (e<0||D[e]<=0) continue; const j=nb[q], d=D[e]; W+=d; X+=d*x[j]; Y+=d*y[j]; C+=Math.sin(th[j]-th[i]); c++; }
      if (cS[i]>.42) { film[i]*=.93; if (film[i]<.05) { this.kill(i); continue; } }
      const rest=!held[s].length&&cnt[s]<130; film[i]=rest?film[i]+(.6-film[i])*.01:meal?film[i]+((this.foods[fd[i]].kind===5?.06:.8)-film[i])*.02:film[i]*(act[i]>.3?.9985:sp.sheet); th[i]+=sp.pulse+.16*C+(this.r()-.5)*.012;
      if (!rest&&!meal&&(c===0||(c===1&&act[i]<.3))&&this.r()<(c===0?.2:act[i]>.05?.0015:.05)) { this.kill(i); E[s]=Math.min(1.6,E[s]+.00002); continue; }
      const k=.015+.10*Math.min(1,W*.4); nX[i]=x[i]; nY[i]=y[i]; if (W>0&&c>1&&!meal) { nX[i]+=k*(X/W-x[i])+.012*(x0[i]-x[i]); nY[i]+=k*(Y/W-y[i])+.012*(y0[i]-y[i]); } }
    for (const i of live) if (own[i]>=0) { x[i]=nX[i]; y[i]=nY[i]; }
  }
  // how good is the network: meals joined up, vein length, and the shortest possible tree between those meals
  stats() { const {live,nb,ne,ea,eb,own,D,x,y,film,act,deg}=this, seen=new Int32Array(this.n), out=[], T=SPECIES.map(()=>({len:0,fat:0,vol:0,edges:0,nodes:0,area:0,tips:0})); let id=0; const cnt=new Int32Array(NS); for (const i of live) if (own[i]>=0) { const s=own[i], t=T[s]; cnt[s]++; t.nodes++; if (film[i]>.25) { t.area+=1.5; t.vol+=1.5*.08*SPECIES[s].film*Math.min(1.5,film[i]); } if (act[i]>.16&&deg[i]<2) t.tips++; }
    for (let e=0;e<this.m;e++) if (D[e]>0) { const a=ea[e], b=eb[e], s=own[a], t=T[s], l=Math.hypot(x[a]-x[b],y[a]-y[b]), r=wide(D[e])*SPECIES[s].vein; t.edges++; t.len+=l; if (r>.4) t.fat+=l; t.vol+=1.57*r*r*l; t.area+=2*r*l; }
    for (let s=0;s<NS;s++) { if (!cnt[s]) continue; const F=(this.held[s]||[]).filter(f=>f.kind!==2), comp=new Map; let best=[]; for (const f of F) { const k0=f.nodes.find(k=>own[k]===s); if (k0===undefined) continue; if (!seen[k0]) { id++; const q=[k0]; seen[k0]=id; while (q.length) { const k=q.pop(); for (let z=k*3;z<k*3+3;z++) { const j=nb[z]; if (j<0||seen[j]||D[ne[z]]<=0) continue; seen[j]=id; q.push(j); } } } const c=seen[k0]; if (!comp.has(c)) comp.set(c,[]); comp.get(c).push(f); } for (const v of comp.values()) if (v.length>best.length) best=v;
      let tree=0; if (best.length>1) { const d=best.map(()=>1e9), on=best.map(()=>false); d[0]=0; for (let a=0;a<best.length;a++) { let m=-1; for (let b=0;b<best.length;b++) if (!on[b]&&(m<0||d[b]<d[m])) m=b; on[m]=true; tree+=d[m]; for (let b=0;b<best.length;b++) d[b]=Math.min(d[b],Math.hypot(best[b].x-best[m].x,best[b].y-best[m].y)); } }
      // nuclei sit about 6.6 micrometres apart (Gerber et al. 2022), which is roughly 584,000 in a cubic millimetre
      const t=T[s], q=this.rate[s]; out.push({s,joined:best.length,len:t.len,tree,E:this.E[s],size:cnt[s],fat:t.fat,area:t.area,nuclei:t.vol*584000,tips:t.tips,loops:Math.max(0,t.edges-t.nodes+1),in:q.in,keep:q.keep,grow:q.grow,pump:q.pump}); } return out; }
  // capsules to draw: x0 y0 r0 x1 y1 r1 species height
  draw(out) { const {live,nb,ne,ea,eb,own,D,x,y,film,th,R,g,from}=this; let c=0; const push=(X,Y,r,U,V,w,s,h)=>{ out[c++]=X; out[c++]=Y; out[c++]=r; out[c++]=U; out[c++]=V; out[c++]=w; out[c++]=s; out[c++]=h; };
    for (const i of live) { if (own[i]<0) continue; let a=0,b=0; for (let q=i*3;q<i*3+3;q++) { const e=ne[q]; if (e>=0&&D[e]>0) { a+=D[e]*D[e]; b+=D[e]; } } R[i]=b?a/b:0; const f=Math.min(1.5,film[i]); if (f>.1) { const s=own[i], sp=SPECIES[s], bi=1+.10*Math.sin(th[i]); push(x[i],y[i],(.45+1.15*Math.min(1,f*1.25))*sp.film**.4*bi,x[i],y[i],0,s,.17*f**.7*sp.film*bi); } }
    for (let e=0;e<this.m;e++) { const a=ea[e], b=eb[e]; if (D[e]>0) { const s=own[a], v=SPECIES[s].vein, r=wide(D[e])*v, ra=Math.min(r*1.4,wide(R[a])*v)*(1+.12*Math.sin(th[a])), rb=Math.min(r*1.4,wide(R[b])*v)*(1+.12*Math.sin(th[b])); push(x[a],y[a],ra,x[b],y[b],rb,s,r*.95+.075); }
      else if (g[e]>0) { const i=from[e], j=i===a?b:a; if (own[i]<0) continue; const s=own[i], v=SPECIES[s].vein, f=Math.min(1,g[e]), tx=own[j]>=0?x[j]:this.x0[j], ty=own[j]>=0?y[j]:this.y0[j]; push(x[i],y[i],.12*v,x[i]+(tx-x[i])*f,y[i]+(ty-y[i])*f,.17*v,s,.17*v); } } return c/8; }
}
class Host {
  ask(m) { if (m.make) { const g=STAGES[m.make.stage](m.make.who); this.lab=new Lab({...g,seed:m.make.seed,p:{...g.p,...m.p}}); for (let q=0;q<(g.warm||1);q++) this.lab.step(); } const L=this.lab; if (m.p) Object.assign(L.p,m.p);
    for (const a of m.acts||[]) L[a[0]](...a.slice(1)); for (let q=0;q<m.steps;q++) L.step(); if (!m.steps) { L.live=[]; for (let k=0;k<L.n;k++) if (L.own[k]>=0) L.live.push(k); }
    let c=m.buf&&m.buf.length?m.buf:new Float32Array(8*30000); const need=(L.live.length+L.m)*8; if (c.length<need) c=new Float32Array(need); const n=L.draw(c); if (!this.st||L.t-this.at>=12||m.make||m.acts?.length) { this.st=L.stats(); this.at=L.t; }
    const trail=(L.t%20<m.steps||m.make||m.acts?.length)?Uint8Array.from(L.grid,k=>L.slime[k]*255):null;
    return {id:m.id,c,n,t:L.t,stats:this.st,trail,foods:L.foods.map(f=>[f.x,f.y,f.kind,f.r,Math.max(0,f.left/f.full),f.a,f.by]),salts:[...L.salts.map(f=>[f.x,f.y,3,f.r,1,f.a,-1]),...L.stones.map(f=>[f.x,f.y,4,f.r,1,f.a,-1])]}; }
}
if (typeof module!=='undefined') module.exports={Lab,SPECIES,Host};
else if (typeof importScripts==='function') { importScripts('stages.js'); const host=new Host; onmessage=e=>{ const r=host.ask(e.data); postMessage(r,[r.c.buffer]); }; }

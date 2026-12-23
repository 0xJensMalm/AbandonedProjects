/* ---------- Building things from simple solids ---------- */
class Kit{constructor(wood){this.p=[];this.n=[];this.c=[];this.i=[];this.wood=wood;this.w=[]} // wood: what the next pieces are made of, see shipMat
  add(g,col,id,m){g=g.index?g.toNonIndexed():g;if(m)g.applyMatrix4(m);const c=new THREE.Color(col),P=g.attributes.position,N=g.attributes.normal;
    for(let k=0;k<P.count;k++){this.p.push(P.getX(k),P.getY(k),P.getZ(k));this.n.push(N.getX(k),N.getY(k),N.getZ(k));this.c.push(c.r,c.g,c.b);this.i.push(id);if(this.wood!=null){const W=g.attributes.wood||(this.uv?g.attributes.uv:0);W?this.w.push(W.getX(k),W.getY(k),this.uv?this.wood:W.getZ(k)):this.w.push(0,0,this.wood)}}return this}
  of(wood){this.wood=wood;return this}
  box(x,y,z,w,h,d,col,id,ry=0,rz=0){return this.add(new THREE.BoxGeometry(w,h,d),col,id,new THREE.Matrix4().compose(new THREE.Vector3(x,y,z),new THREE.Quaternion().setFromEuler(new THREE.Euler(0,ry,rz)),new THREE.Vector3(1,1,1)))}
  rod(a,b,r1,r2,col,id,seg=8){const A=new THREE.Vector3(...a),B=new THREE.Vector3(...b),d=B.clone().sub(A),L=d.length();
    return this.add(new THREE.CylinderGeometry(r2,r1,L,seg),col,id,new THREE.Matrix4().compose(A.add(B).multiplyScalar(.5),new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0,1,0),d.normalize()),new THREE.Vector3(1,1,1)))}
  ball(x,y,z,sx,sy,sz,col,id,seg=10){return this.add(new THREE.SphereGeometry(1,seg,Math.ceil(seg*.7)),col,id,new THREE.Matrix4().compose(new THREE.Vector3(x,y,z),new THREE.Quaternion(),new THREE.Vector3(sx,sy,sz)))}
  tri(v,col,id){const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(v,3));g.computeVertexNormals();return this.add(g,col,id)}
  geo(){const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(this.p,3));g.setAttribute('normal',new THREE.Float32BufferAttribute(this.n,3));g.setAttribute('color',new THREE.Float32BufferAttribute(this.c,3));g.setAttribute('aId',new THREE.Float32BufferAttribute(this.i,1));if(this.w.length)g.setAttribute('wood',new THREE.Float32BufferAttribute(this.w,3));return g}
  mesh(m=toon){const o=new THREE.Mesh(this.geo(),m);return o}}

/* ---------- Ships. Each one is a spec: hull size and masts. A new ship to buy is a new spec. ----------
   Bow points to -z. A mast is: place, height, boom height and length, throat height, gaff length and rise. */
const SHIPS={
  ketch:{len:10.2,beam:2.85,top:2.15,keel:-1.65,bow:1.55,stern:.75,
    masts:[{z:-2.6,h:21,boom:3.7,bl:6.6,throat:11.6,gl:5.4,rise:4.0},{z:4.3,h:15.6,boom:5.0,bl:5.9,throat:9.4,gl:4.1,rise:2.8}]}};
function ropes(list,px,col){const p=[],o=[],s=[],ix=[];list.forEach(([a,b])=>{const n=p.length/3;for(const[u,v,e]of[[a,b,1],[a,b,-1],[b,a,-1],[b,a,1]]){p.push(...u);o.push(...v);s.push(e)}ix.push(n,n+1,n+2,n+1,n+3,n+2)});
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(p,3));g.setAttribute('o',new THREE.Float32BufferAttribute(o,3));g.setAttribute('s',new THREE.Float32BufferAttribute(s,1));g.setIndex(ix);
  const m=new THREE.Mesh(g,ropeMat(px,col));m.frustumCulled=false;m.renderOrder=5;return m}
/* Pen lines for rigging: drawn as ink straight onto the picture, leaving the object numbers alone so they get no second outline. */
const LINE={uRes:{value:new THREE.Vector2(1,1)},uPx:{value:1}};
function ropeMat(px,col){return new THREE.ShaderMaterial({uniforms:{...U,...LINE,w:{value:px},c:{value:new THREE.Color(col)}},side:THREE.DoubleSide,transparent:true,depthWrite:false,
  blending:THREE.CustomBlending,blendSrc:THREE.OneFactor,blendDst:THREE.ZeroFactor,blendSrcAlpha:THREE.ZeroFactor,blendDstAlpha:THREE.OneFactor,
  vertexShader:`attribute vec3 o;attribute float s;uniform vec2 uRes;uniform float uPx,w;varying float d;void main(){mat4 M=projectionMatrix*viewMatrix*modelMatrix;vec4 a=M*vec4(position,1.),b=M*vec4(o,1.);vec2 t=normalize((b.xy/b.w-a.xy/a.w)*uRes+1e-5);d=a.w;
   a.xy+=vec2(-t.y,t.x)*s*w*uPx*clamp(34./a.w,.20,1.3)/uRes*a.w;gl_Position=a;}`,
  fragmentShader:`uniform vec3 c,uHor;uniform float uHaze;varying float d;void main(){gl_FragColor=vec4(mix(c,uHor,(1.-exp(-d/uHaze))*.9),1.);}`})}
const f3=(a,b,u)=>[mix(a[0],b[0],u),mix(a[1],b[1],u),mix(a[2],b[2],u)];
function makeShip(o){
  const S=o.spec,g=new THREE.Group(),k=new Kit(0),lamp=new Kit(),glass=new Kit(0),L=S.len,NS=36,NT=14,P=o.paint;
  const sheer=s=>S.top+S.bow*Math.pow(Math.max(0,s+.1)/1.1,2.1)+S.stern*Math.pow(Math.max(0,-s-.1)/.9,2);
  // hull section at s (-1 stern, 1 bow), t (0 keel, 1 rail): fine at the waterline, full at the deck
  const hp=(s,t,inn=0)=>{const deck=Math.pow(Math.max(0,1-Math.pow(Math.max(0,s),2.5)),.62)*(s<0?1-.42*Math.pow(-s,2.4):1),wl=Math.pow(Math.max(0,1-Math.pow(Math.max(0,s),1.7)),.9)*(s<0?Math.max(.05,1-.92*Math.pow(-s,2.6)):1),
      u=Math.pow(t,1.1),b=S.beam*mix(wl,deck,smooth(.25,1,t)),h=sheer(s),q=S.keel+(s>.5?Math.pow((s-.5)/.5,2.2)*2.2:0)+(s<-.45?Math.pow((-s-.45)/.55,1.7)*2.0:0),
      r=Math.pow(Math.sin(Math.min(1,t/.80)*Math.PI/2),.75);
    return[Math.max(0,b*r+.09-inn),q+(h-q)*u,-s*L-(s>.7?(s-.7)*5.2*t*t:0)+(s<-.75?(-s-.75)*4.5*t:0)]};
  const strip=(t0,t1,inn,col,id,lip=0)=>{for(const e of[1,-1]){const p=[],ix=[],wd=[];for(let i=0;i<=NS;i++){const s=-1+2*i/NS;for(const[q,l]of[[t0,lip],[t1,0]]){const v=hp(s,q,inn);p.push((v[0]+l)*e,v[1],v[2]);wd.push(v[2],q*NT,inn?4:1)}}
      for(let i=0;i<NS;i++){const a=i*2;(e>0)!=(inn>0)?ix.push(a,a+2,a+1,a+1,a+2,a+3):ix.push(a,a+1,a+2,a+1,a+3,a+2)}
      const G2=new THREE.BufferGeometry();G2.setAttribute('position',new THREE.Float32BufferAttribute(p,3));G2.setAttribute('wood',new THREE.Float32BufferAttribute(wd,3));G2.setIndex(ix);G2.computeVertexNormals();k.add(G2,col,id)}};
  // red-brown bottom, smooth painted body, then varnished planks up to the rail
  const cols=[...Array(6).fill(P.bottom),P.body,P.body,P.body,P.body,P.plank[1],P.plank[0],P.plank[1],P.plank[2]];
  cols.forEach((c,i)=>strip(i/NT,(i+1)/NT,0,c,.50,i>9?.035:i==6?.05:0));
  strip(.80,1,.14,P.plank[1],.54);
  {const v=[];for(let i=0;i<NS;i++){const a=hp(-1+2*i/NS,.80,.08),b=hp(-1+2*(i+1)/NS,.80,.08);v.push(a[0],a[1],a[2],-b[0],b[1],b[2],b[0],b[1],b[2],a[0],a[1],a[2],-a[0],a[1],a[2],-b[0],b[1],b[2])}k.of(2).tri(v,'#d9b782',.56).of(0)}
  // rail cap, and a rubbing strake where varnish meets paint
  for(const e of[1,-1])for(let i=0;i<NS;i++){const s=-1+2*i/NS,s2=-1+2*(i+1)/NS,a=hp(s,1),b=hp(s2,1),c=hp(s,10/14),d=hp(s2,10/14);k.rod([(a[0]-.04)*e,a[1]+.03,a[2]],[(b[0]-.04)*e,b[1]+.03,b[2]],.11,.11,P.rail,.512,6);k.rod([(c[0]+.02)*e,c[1],c[2]],[(d[0]+.02)*e,d[1],d[2]],.075,.075,P.trim,.505,6)}
  // stern: a heart-shaped transom with a gilded line and the rudder
  {const v=[],n=NT;for(let i=0;i<n;i++){const a=hp(-1,i/n),b=hp(-1,(i+1)/n);v.push(a[0],a[1],a[2],b[0],b[1],b[2],-b[0],b[1],b[2],a[0],a[1],a[2],-b[0],b[1],b[2],-a[0],a[1],a[2])}
   const cut=6*18,up=10*18;k.tri(v.slice(0,cut),P.bottom,.50).tri(v.slice(cut,up),P.body,.50).of(4).tri(v.slice(up),P.plank[1],.50).of(0);
   const T=hp(-1,1),M=hp(-1,10/14);k.rod([-T[0]-.1,T[1]+.05,T[2]],[T[0]+.1,T[1]+.05,T[2]],.14,.14,P.rail,.512,7).rod([-M[0],M[1],M[2]+.03],[M[0],M[1],M[2]+.03],.08,.08,P.trim,.505,6);
   k.box(0,-.35,hp(-1,.45)[2]-.35,.16,2.5,.95,P.bottom,.50);
   for(const e of[1,-1]){const X=e*T[0]*.92;k.rod([X,T[1],T[2]-.2],[X,T[1]+.55,T[2]-.2],.05,.05,P.trim,.72,5);lamp.add(new THREE.CylinderGeometry(.19,.15,.4,8),'#ffd36b',.80,new THREE.Matrix4().setPosition(X,T[1]+.75,T[2]-.2));k.add(new THREE.ConeGeometry(.24,.24,8),P.rail,.74,new THREE.Matrix4().setPosition(X,T[1]+1.06,T[2]-.2))}}
  // wheelhouse aft: varnished wood, cream panels, a white roof
  const dk=s=>hp(s,.80)[1],wz=7.35,wy=dk(-wz/L)-.05;
  k.of(3).box(0,wy+.55,wz,2.7,1.1,2.9,P.house,.60).of(4).box(0,wy+1.45,wz,2.6,.8,2.8,P.plank[1],.61).of(0).box(0,wy+1.95,wz,3.1,.18,3.4,'#f4eedd',.72).box(0,wy+1.1,wz,2.85,.10,3.05,P.rail,.615);
  // windows: a pale frame, the glass, and a thin bar across it
  glass.uv=true;{const win=(x,z,side)=>{const y=wy+1.48,[w,d]=side?[.10,.76]:[.66,.10],[gw,gd]=side?[.06,.60]:[.50,.06],s=.045*(side?Math.sign(x):Math.sign(z-wz)),X=side?x+s:x,Z=side?z:z+s;k.box(x,y,z,w,.66,d,'#f1e6cc',.63);glass.of(x*3+z).box(X,y,Z,gw,.50,gd,'#efe2c4',.64);k.box(X+(side?s*.55:0),y,Z+(side?0:s*.55),side?.05:.035,.50,side?.035:.05,'#f1e6cc',.64)};
   for(const e of[1,-1])for(const z of[-.9,0,.9])win(e*1.30,wz+z,true);for(const x of[-.82,0,.82]){win(x,wz-1.40,false);win(x,wz+1.40,false)}}
  k.add(new THREE.TorusGeometry(.34,.11,7,18),'#f7f3e8',.80,new THREE.Matrix4().makeRotationY(Math.PI/2).setPosition(1.42,wy+.55,wz+.2)).add(new THREE.TorusGeometry(.34,.11,7,18),'#f7f3e8',.80,new THREE.Matrix4().makeRotationY(Math.PI/2).setPosition(-1.42,wy+.55,wz+.2));
  k.rod([.8,wy+2,wz+.6],[.8,wy+2.75,wz+.6],.13,.13,'#2c2a2c',.62,8);
  // low cabin forward, with portholes
  const fz=-6.0,fy=dk(-fz/L)-.05;k.of(4).box(0,fy+.42,fz,2.0,.95,2.3,P.plank[0],.60).of(0).box(0,fy+.95,fz,2.3,.14,2.6,P.rail,.63);for(const e of[1,-1])for(const z of[-.6,.35]){k.add(new THREE.CylinderGeometry(.23,.23,.1,12),P.trim,.76,new THREE.Matrix4().makeRotationZ(Math.PI/2).setPosition(e*1.02,fy+.48,fz+z));glass.of(z*5+e).add(new THREE.CylinderGeometry(.15,.15,.14,12),'#efe2c4',.74,new THREE.Matrix4().makeRotationZ(Math.PI/2).setPosition(e*1.03,fy+.48,fz+z))}
  // hatch, winch, coiled rope
  const hy=dk(-.05);k.of(4).box(0,hy+.22,1.0,1.9,.5,2.6,'#a87640',.60).of(2).box(0,hy+.52,1.0,1.6,.10,2.3,'#8a603a',.62).of(0);
  k.rod([-.7,hy+.55,-4.0],[.7,hy+.55,-4.0],.22,.22,'#33333a',.70,9).box(0,hy+.25,-4.0,.5,.6,.5,'#33333a',.66);
  for(const[x,z]of[[1.25,-3.4],[-1.4,3.2],[1.35,4.9]])for(let i=0;i<3;i++)k.add(new THREE.TorusGeometry(.36-.04*i,.07,5,14),'#c7a067',.72+.03*i,new THREE.Matrix4().makeRotationX(Math.PI/2).setPosition(x,dk(-z/L)+.08+i*.12,z));
  // bow: stem, a gilded scroll, the long bowsprit
  const B=hp(1,1),bz=B[2],by=B[1];{const c=[0,.25,.5,.75,1].map(t=>{const v=hp(1,t);return[0,v[1],v[2]-.06]});for(let i=0;i<4;i++)k.rod(c[i],c[i+1],.15,.15,i<2?P.bottom:P.rail,.50,6);
   for(const e of[1,-1]){const q=[hp(.93,.86),hp(.965,.93),hp(1,.98)].map(v=>[(v[0]+.05)*e,v[1],v[2]-.05]);q.push([.10*e,by+.05,bz-.75],[.10*e,by+.42,bz-1.05],[.10*e,by+.52,bz-.72],[.10*e,by+.30,bz-.62]);for(let i=0;i<q.length-1;i++)k.rod(q[i],q[i+1],.13,.11,P.trim,.512,6)}}
  const sp0=[0,by-.15,bz+2.2],sp1=[0,by+2.0,bz-6.4],at=u=>f3(sp0,sp1,u);k.rod(sp0,sp1,.21,.10,'#a8683a',.67,8);
  const rig=[],line=(...p)=>{for(let i=0;i<p.length-1;i++)rig.push([p[i],p[i+1]])};
  line(sp1,[0,.5,-L-.3]);line(at(.72),[0,.9,-L-.5]);for(const e of[1,-1]){const a=hp(.80,.97);line(at(.92),[a[0]*e,a[1],a[2]])}
  // masts with crosstrees and ratlines
  S.masts.forEach((m,mi)=>{const z=m.z,H=m.h,x=m.throat+1.7;k.of(5).rod([0,1,z],[0,x+.5,z],.23,.17,'#a8683a',.62,9).rod([0,x-.4,z-.12],[0,H,z-.12],.13,.06,'#8d5230',.632,7).of(0).rod([-1.0,x,z],[1.0,x,z],.07,.07,'#5e3a22',.71,6).box(0,x-.1,z,.5,.16,.6,'#5e3a22',.71).ball(0,H+.08,z-.12,.14,.14,.14,P.trim,.76,8);
    if(!mi)k.add(new THREE.CylinderGeometry(.42,.32,.5,10),'#8d5230',.74,new THREE.Matrix4().setPosition(0,x+.45,z-.45));
    for(const e of[1,-1]){const ft=[0,1,2,3].map(i=>{const zz=z+.35+i*.55,v=hp(-zz/L,1);return[(v[0]-.02)*e,v[1],zz]}),hd=[.12*e,x-.1,z+.05];ft.forEach(q=>rig.push([q,hd]));for(let r=1;r<13;r++)rig.push([f3(ft[0],hd,r/13.5),f3(ft[2],hd,r/13.5)]);
      line(ft[1],[1.0*e,x,z],[0,H-.8,z-.1]);const bk=hp(-Math.min(L*.95,z+5)/L,1);line([bk[0]*e,bk[1],Math.min(L*.95,z+5)],[0,H-.5,z-.1])}});
  const M0=S.masts[0],M1=S.masts[1],mh=[0,M0.h-.4,M0.z-.12],x0=M0.throat+1.6;line(sp1,mh);line(at(.74),[0,x0+1.2,M0.z-.1]);line([0,by,bz+.4],[0,x0,M0.z]);line(mh,[0,M1.h-.4,M1.z-.1]);line([0,x0,M0.z],[0,M1.throat+1.5,M1.z]);
  g.add(k.mesh(shipMat),lamp.mesh(lampMat),glass.mesh(glassMat),ropes(rig,.60,'#1b1613'));
  // headsails: tack, head, clew
  const jibs=[[at(.97),f3(sp1,mh,.90),[1.5,by+.9,bz+2.6],.9],[at(.72),f3(at(.74),[0,x0+1.2,M0.z-.1],.86),[1.25,by+.45,bz+3.3],.7],[[0,by+.35,bz+.5],f3([0,by,bz+.4],[0,x0,M0.z],.86),[1.0,by+.35,M0.z-.9],.5]].map(c=>{const m=canvas(o,0);m.set=(sd,open,fill,flap,t,live)=>{const A=m.geometry.attributes.position,V=m.geometry.attributes.uv,cl=[-sd*(.5+c[2][0]*open),c[2][1],c[2][2]];
      for(let n=0;n<A.count;n++){const u=V.getX(n),v=V.getY(n),a=u*(1-v),q=[0,1,2].map(i=>c[0][i]*(1-a-v)+c[1][i]*v+cl[i]*a),b=(a*(1-a-v)*4+a*v*3.0)*c[3];A.setXYZ(n,q[0]-sd*(b*1.7*fill+(Math.sin(a*7-t*5.1*(.6+.5*live)+v*4)*.09+Math.sin(a*12-t*8.3+v*9)*.04)*live*a*(1-v)*2.2)+flap*Math.sin(t*15+v*8+u*4)*.35*a,q[1]-.5*Math.sin(Math.PI*u)*(1-v)*(1-v),q[2])}A.needsUpdate=true;m.geometry.computeVertexNormals()};g.add(m);return m});
  // gaff sails: each swings on its mast with boom below and gaff above
  const gaffs=S.masts.map((m,mi)=>{const Y=new THREE.Group();Y.position.z=m.z+.2;const y=new Kit();y.rod([0,m.boom,0],[0,m.boom+.35,m.bl+.4],.13,.09,'#a8683a',.67,7);
    const G2=new THREE.Group(),yg=new Kit();yg.rod([0,0,-.15],[0,m.rise,m.gl],.12,.07,'#a8683a',.67,7);G2.position.y=m.throat;G2.add(yg.mesh());const s=canvas(o,mi?1:2);
    s.set=(sd,fill,flap,t,tw,live)=>{const A=s.geometry.attributes.position,V=s.geometry.attributes.uv;for(let n=0;n<A.count;n++){const u=V.getX(n),v=V.getY(n),c=Math.cos(tw),q=Math.sin(tw),bz2=u*m.bl,gz=u*m.gl,z=mix(bz2,gz*c,v),yy=mix(m.boom+.12+u*.35-Math.sin(u*Math.PI)*.28,m.throat+u*m.rise-.05,v),b=Math.pow(Math.sin(Math.PI*Math.min(1,u*.86+.02)),.8)*Math.sin(Math.PI*(.12+v*.80))*(m.bl*.20)*fill,fl=flap*(Math.sin(t*14+u*7+v*5)*.32)*u,
        // the wind runs through the cloth from mast to leech in low waves, and the free edge trembles
        rip=live*Math.sqrt(Math.sin(Math.PI*clamp(v,.001,.999)))*(u*(Math.sin(u*7.5-t*4.8*(.6+.5*live)+v*3)*.10+Math.sin(u*12-t*7.7+v*6)*.045)+smooth(.84,1,u)*Math.sin(t*15+v*13)*.045);
        A.setXYZ(n,-sd*(b+rip+gz*q*v)+fl,yy,z)}A.needsUpdate=true;s.geometry.computeVertexNormals()};
    Y.add(y.mesh(),s,G2);g.add(Y);Y.rot=(sd,ang,tw)=>{Y.rotation.y=-sd*ang;G2.rotation.y=-sd*tw};Y.s=s;return Y});
  // pennant at the main masthead
  const N=22,pg=new THREE.BufferGeometry(),pv=new Float32Array((N+1)*9),pi=[];for(let i=0;i<N;i++){const a=i*3;pi.push(a,a+3,a+1,a+1,a+3,a+4,a+1,a+4,a+2,a+2,a+4,a+5)}
  pg.setAttribute('position',new THREE.BufferAttribute(pv,3));pg.setAttribute('normal',new THREE.BufferAttribute(new Float32Array((N+1)*9),3));const fc=new THREE.Color(o.flag);pg.setAttribute('color',new THREE.BufferAttribute(new Float32Array((N+1)*9).map((_,i)=>[fc.r,fc.g,fc.b][i%3]),3));pg.setAttribute('aId',new THREE.BufferAttribute(new Float32Array((N+1)*3).fill(.75),1));pg.setIndex(pi);
  const pen=new THREE.Mesh(pg,toon);pen.frustumCulled=false;pen.position.set(0,M0.h-.25,M0.z-.12);g.add(pen);
  // cargo on deck, by the look of it
  g.cargo={};for(const id of['bale','barrel','sack','plank','crate']){const c=new Kit();[[-1.35,-1.2],[1.35,-1.0],[-1.45,.4],[1.5,.6],[-1.45,1.9],[1.5,2.2]].forEach(([x,z],i)=>{const y0=dk(-z/L);if(id=='bale')c.box(x,y0+.32,z,.95,.65,1.1,i%2?'#e6cf9a':'#d0ae70',.72+(i%2)*.05);if(id=='crate')c.box(x,y0+.36,z,.85,.75,.95,i%2?'#b5814a':'#9a6a3a',.72+(i%2)*.05).box(x,y0+.36,z,.92,.12,1.02,'#5e3a22',.66);
      if(id=='barrel')c.rod([x,y0,z],[x,y0+.95,z],.40,.40,'#a8672f',.72,10).rod([x,y0+.25,z],[x,y0+.36,z],.44,.44,'#3a3a3e',.78,10);if(id=='sack')c.ball(x,y0+.36,z,.60,.48,.62,i%2?'#e9dcc0':'#cdb487',i%2?.72:.78,10);if(id=='plank'&&i<2)for(let j=0;j<6;j++)c.box(x+(j%2)*.36-.18,y0+.12+Math.floor(j/2)*.22,z+1.6,.34,.2,5.2,j%3?'#dfb06a':'#c89350',.70+(j%3)*.045)});
    const m=c.mesh();m.visible=false;g.cargo[id]=m;g.add(m)}
  g.load=id=>{for(const c in g.cargo)g.cargo[c].visible=c==id};g.load(o.cargo||'bale');
  g.setSail=(a,fill,flap,t,sd,wind)=>{const ang=(80-Math.abs(a)/D2R*1.03)*D2R,live=clamp((G.w?G.w.w:7)/15,.35,1.25),breath=x=>fill*(1+(.07*Math.sin(t*1.15+x)+.05*Math.sin(t*2.6+x*2)+.03*Math.sin(t*.47))*live),tw=.16+.10*fill;
    // she breathes: the sails fill and ease with the gusts, and the booms give a little
    gaffs.forEach((Y,i)=>{const q=ang*(i?.86:1)+(Math.sin(t*.95+i*1.3)*.016+Math.sin(t*2.2+i)*.008)*live;Y.rot(sd,q,tw+Math.sin(t*1.3+i)*.02*live);Y.s.set(sd,breath(i),flap,t+i,tw,live)});jibs.forEach((j,i)=>j.set(sd,.6+ang*.9+Math.sin(t*1.1+i)*.03*live,clamp(breath(2+i)*1.05-.05,0,1.2),flap*.7,t+i*.4,live));
    const w=wind*D2R,dx=Math.sin(w),dz=Math.cos(w),Lp=4.6;for(let i=0;i<=N;i++){const u=i/N,am=.12+u*.55,q=u*7-t*5.2,sx=Math.sin(q)*am*.75,sy=Math.sin(q*.8+1)*am*.5-u*u*.5,hh=.36*(1-u*.75),tw2=Math.cos(q)*.5*Math.min(1,u*3),X=u*Lp;
      for(let j=0;j<3;j++){const e=j-1,k3=(i*3+j)*3;pv[k3]=dx*X+dz*(sx+e*hh*tw2);pv[k3+1]=sy+e*hh*(1-Math.abs(tw2)*.4);pv[k3+2]=dz*X-dx*(sx+e*hh*tw2)}}pg.attributes.position.needsUpdate=true;pg.computeVertexNormals()};
  g.rotation.order='YXZ';scene.add(g);return g}
/* Canvas: warm cream that greys toward the lee, rows of reef points, light glowing through from behind. */
function canvas(o,reefs){const m=new THREE.Mesh(new THREE.PlaneGeometry(1,1,24,16),mat(`varying vec2 vU;varying vec3 vN,vW;void main(){vU=uv;vec4 w=modelMatrix*vec4(position,1.);vW=w.xyz;vN=mat3(modelMatrix)*normal;gl_Position=projectionMatrix*viewMatrix*w;}`,
`varying vec2 vU;varying vec3 vN,vW;uniform vec3 uL,uSunC,uAmb,uHor,uA,uB;uniform float uHaze,uReef,uT;${SHADOW}${WGLSL.slice(WGLSL.indexOf('float h1'))}
void main(){vec3 n=normalize(vN),v=normalize(cameraPosition-vW);if(dot(n,v)<0.)n=-n;float l=dot(n,uL),w=fwidth(l)+.05;
 float sh=shade(vW+n*.45+uL*.2);float front=smoothstep(.10-w,.10+w,l)*sh,back=smoothstep(.05-w,.05+w,-l)*mix(.35,1.,shade(vW-n*.45+uL*.2));
 vec3 c=mix(uA,uB,clamp((1.-vU.y)*.55+(1.-front)*.25+abs(vU.x-.5)*.35,0.,1.));
 vec3 lit=uSunC,amb=uAmb*1.08,glow=mix(uAmb,uSunC*vec3(1.06,.93,.74),.72);c*=mix(mix(amb,glow,back),lit,front);
 // light rolling over the waves in the cloth, and soft folds pulled out from the corners it hangs in
 c*=.96+.14*smoothstep(-.35,.95,l);{vec2 p1=vec2(1.-vU.x,vU.y),p2=vU,p3=vec2(1.-vU.x,1.-vU.y);float fo=0.;for(int i=0;i<3;i++){vec2 p=i==0?p1:i==1?p2:p3;float r=length(p);fo=max(fo,smoothstep(.52,.78,ns(vec2(atan(p.y,p.x+1e-4)*10.+float(i)*7.,r*1.4-uT*.22)))*exp(-r*2.6));}c*=1.-.20*fo;}
 float seam=abs(fract(vU.x*6.)-.5),fw=fwidth(vU.x*6.);c*=mix(.90,1.,smoothstep(0.,fw*1.2,.5-seam));
 if(uReef>.5){float q=vU.y,r=uReef>1.5&&q>.20?.27:.13,dy=abs(q-r),dx=abs(fract(vU.x*17.)-.5)/17.;float a=1.-smoothstep(.0028,.0028+fwidth(vU.x)*1.2,dx),b=1.-smoothstep(.026,.026+fwidth(q)*1.2,dy+dx*.6);c=mix(c,vec3(.10,.10,.13),a*b*.9*(1.-smoothstep(90.,200.,distance(vW,cameraPosition))));}
 float f=1.-exp(-distance(vW,cameraPosition)/uHaze);gl_FragColor=vec4(mix(c,uHor,f*.92),mix(.82,.87,f));}`,{uniforms:{uA:{value:new THREE.Color(o.sail[0])},uB:{value:new THREE.Color(o.sail[1])},uReef:{value:reefs}}}));m.frustumCulled=false;return m}
const boat=makeShip({spec:SHIPS.ketch,paint:{bottom:'#8c4630',body:'#f3eee2',plank:['#b56a34','#cd8547','#97552b'],rail:'#5e3a22',trim:'#dfa63a',house:'#edd3a0'},sail:['#fffaea','#ecd6ab'],flag:'#d8412f'});
const rivals=[Object.assign(makeShip({spec:SHIPS.ketch,paint:{bottom:'#6f3a2b',body:'#2f5f58',plank:['#7a4a2a','#8d5a34','#66391f'],rail:'#3f281a',trim:'#d9b56a',house:'#d8c79c'},sail:['#d9874f','#a4552f'],flag:'#f0c04a',cargo:'barrel'}),{at:[-150,-430]}),
 Object.assign(makeShip({spec:SHIPS.ketch,paint:{bottom:'#3b3a44',body:'#e9dfc6',plank:['#5b4030','#6b4a36','#4c3427'],rail:'#33241a',trim:'#c7a253',house:'#c9b48a'},sail:['#efe0bd','#cdb98f'],flag:'#3f7fb0',cargo:'crate'}),{at:[250,-640]})]; // at: where they keep station, to the side and ahead

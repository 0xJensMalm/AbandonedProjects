/* ---------- Land ---------- */
/* Mountains the way a clear-line comic draws them: a few big planes, lit or in shade, with pen lines down the gullies.
   kind 0: peaks, 1: rounded hills, 2: a flat-topped headland with cliffs. The colour slot carries r: where snow starts, g: how deep in a gully, b: rock or grass. */
const vn=(x,z)=>{const i=Math.floor(x),j=Math.floor(z),h=(a,b)=>{const s=Math.sin(a*127.1+b*311.7)*43758.5453;return s-Math.floor(s)};let u=x-i,v=z-j;u=u*u*(3-2*u);v=v*v*(3-2*v);return mix(mix(h(i,j),h(i+1,j),u),mix(h(i,j+1),h(i+1,j+1),u),v)};
function mountain(sd,w,h,snow,kind=0){const N=kind==1?96:150,M=N+1,g=new THREE.PlaneGeometry(2,2,N,N);g.rotateX(-Math.PI/2);const P=g.attributes.position,Y=new Float32Array(P.count);let top=0;
  const fold=(x,z)=>1-Math.abs(2*vn(x,z)-1),ridge=(x,z,f,o)=>{let y=0,a=.6,wt=1;for(let k=0;k<o;k++){const n=fold(x*f+sd*3.7+k*9,z*f+sd*1.9-k*5);y+=a*n*wt;wt=clamp(n*1.4);f*=2.1;a*=.42}return y};
  // peaks: a handful of pyramids, each with a few sharp spurs, standing shoulder to shoulder
  seed=sd*131+7;const cones=[...Array(6)].map((_,i)=>{const a=rnd()*6.28,r=i?.18+rnd()*.38:0;return{x:Math.cos(a)*r,z:Math.sin(a)*r,h:i?.42+rnd()*.42:1,r:i?.34+rnd()*.20:.66,n:3+Math.floor(rnd()*3),p:rnd()*6.28,s:.16+rnd()*.12}});
  for(let i=0;i<P.count;i++){const x=P.getX(i),z=P.getZ(i),q=Math.hypot(x,z)*(1+.35*(vn(x*2.2+sd,z*2.2)-.5)),rim=1-smooth(.66,.97,Math.max(Math.abs(x),Math.abs(z)));let y;
    if(kind==2){const e=q+.12*(ridge(x,z,3,2)-.5);const up=mix(.26,1,smooth(-.62,.30,x+.25*z));y=((1-smooth(.40,.68,e))*(.62+.42*ridge(x,z,2.1,3))+.16*(1-smooth(.58,1,e)))*up}
    else if(kind==1)y=Math.pow(1-smooth(.1,1,q),1.1)*(.20+.36*vn(x*2.1+sd,z*2.1)+.62*ridge(x,z,1.6,3));
    else{y=0;for(const c of cones){const dx=x-c.x+.05*(vn(x*5+sd,z*5)-.5),dz=z-c.z+.05*(vn(x*5,z*5+sd)-.5),d=Math.hypot(dx,dz),t=Math.atan2(dz,dx),sp=1-c.s*2*(Math.abs(Math.sin((t+c.p+d*.9)*c.n/2))),u=clamp(1-d/(c.r*(1.12*sp+.22)));y=Math.max(y,c.h*(.62*u+.38*u*u))}
      y=y*(.86+.24*ridge(x,z,3.1,2))+.05*(1-smooth(.3,1,q))}
    Y[i]=y*rim;top=Math.max(top,Y[i])}
  // a blurred copy gives the big planes; the difference finds the gullies
  const blur=(A,r)=>{const B=new Float32Array(A.length),C=new Float32Array(A.length);for(const[S,D,a,b]of[[A,B,1,M],[B,C,M,1]])for(let j=0;j<M;j++)for(let i=0;i<M;i++){let t=0,n=0;for(let k=-r;k<=r;k++)if(i+k>=0&&i+k<M){t+=S[(i+k)*a+j*b];n++}D[i*a+j*b]=t/n}return C};
  const B1=blur(Y,kind==1?4:1),B4=blur(Y,4),c=[];for(let i=0;i<P.count;i++)P.setXYZ(i,P.getX(i)*w,(B1[i]/top-.03)*h,P.getZ(i)*w);g.computeVertexNormals();
  // break the smooth slope into blocks, so the outline against the sky is craggy too
  const crag=(x,z)=>{const i=Math.floor(x),j=Math.floor(z);let a=9,v=0;for(let p=-1;p<2;p++)for(let q=-1;q<2;q++){const H=(s)=>{const t=Math.sin((i+p)*127.1+(j+q)*311.7+s+sd)*43758.5453;return t-Math.floor(t)},D=(i+p+H(1)-x)**2+(j+q+H(9)-z)**2;if(D<a){a=D;v=H(5)}}return v-.5};
  const rough=kind==1?.05:kind==2?.10:.065;for(let i=0;i<P.count;i++){const X=P.getX(i),Z=P.getZ(i),t=Y[i]/top;Y[i]+=top*rough*smooth(.02,.25,t)*(crag(X/24,Z/24)+.6*crag(X/11+5,Z/11))}
  for(let i=0;i<P.count;i++){P.setY(i,(Y[i]/top-.03)*h);c.push(snow,clamp((B4[i]-Y[i])/top*14),vn(P.getX(i)/w*3.3+sd,P.getZ(i)/w*3.3))}
  g.setAttribute('color',new THREE.Float32BufferAttribute(c,3));g.setAttribute('aId',new THREE.Float32BufferAttribute(new Float32Array(P.count),1));return g}
const MT=[mountain(11,260,300,.42),mountain(23,300,260,.44),mountain(37,250,330,.4),mountain(51,330,220,.46)],LOW=[mountain(61,290,130,2,1),mountain(77,330,95,2,1),mountain(83,250,150,2,1)],STAD=mountain(97,430,250,3,2),REEF=mountain(29,34,21,3);
const land=(g,x,z,r=0,s=1,p=scene,mt=coastMat)=>{const m=new THREE.Mesh(g,mt);m.position.set(x,0,z);m.rotation.y=r;m.scale.setScalar(s);p.add(m);return m};
const lofoten=new THREE.Group();scene.add(lofoten);[[0,-330,250,1],[1,-60,560,1.15],[2,330,430,1],[3,640,330,1],[2,-640,480,1.2],[0,700,720,1.4],[1,-420,-60,.7]].forEach(([i,x,z,s],k)=>land(MT[i],x,z,k*1.3,s,lofoten,startMat));
const coast=[...Array(9)].map((_,i)=>{const m=land(LOW[i%3],0,0,i*2.1,1+((i*7)%5)*.12);m.slot=i;return m}),stad=land(STAD,0,0,.4,1);
/* Skerries: low black rocks strung out off the coast and off the headland. */
[...coast,stad].forEach((m,i)=>{for(let j=0;j<3;j++){const k=new THREE.Mesh(REEF,coastMat),a=.2+j*.38+(i%3)*.2,r=m==stad?300+j*62:215+j*48;k.position.set(Math.cos(a)*r,0,Math.sin(a)*r*(j%2?1:.7));k.rotation.y=i+j*2;k.scale.setScalar(m==stad?1.9-j*.45:1.35-j*.3);m.add(k)}});
function house(k,x,z,w,h,d,col,roof,id,gable=true,pitch=.62){k.box(x,h/2,z,w,h,d,col,id);const r=w*pitch,H=h+r;
  if(gable)k.tri([x-w/2,h,z+d/2,x+w/2,h,z+d/2,x,H,z+d/2, x-w/2,h,z-d/2,x,H,z-d/2,x+w/2,h,z-d/2],col,id);
  const e=.35,y=h-e*r/(w/2);k.tri([x-w/2-e,y,z+d/2+e,x,H+.15,z+d/2+e,x,H+.15,z-d/2-e,x-w/2-e,y,z+d/2+e,x,H+.15,z-d/2-e,x-w/2-e,y,z-d/2-e],roof,.76).tri([x+w/2+e,y,z+d/2+e,x,H+.15,z-d/2-e,x,H+.15,z+d/2+e,x+w/2+e,y,z+d/2+e,x+w/2+e,y,z-d/2-e,x,H+.15,z-d/2-e],roof,.70);return H}
{const k=new Kit();[[-150,70,0],[-138,78,1],[-164,82,1],[-126,66,0]].forEach(([x,z,c],i)=>{k.box(x,1,z,11,3,11,'#6b4a30',.44);const q=new Kit();house(q,x,z,8,5,9,c?'#c94a35':'#e2b23a','#5b5f66',.5+c*.06);for(let j=1;j<q.p.length;j+=3)q.p[j]+=2.5;for(const a of'pnci')k[a].push(...q[a]);k.box(x-1.8,5,z+4.55,1.3,1.5,.2,'#fdf8ea',.8).box(x+1.8,5,z+4.55,1.3,1.5,.2,'#fdf8ea',.8)});var cabins=k.mesh();lofoten.add(cabins)}
{const k=new Kit(),c='#e2bd82';for(const[x,z,s]of[[-150,40,1],[-215,95,1.5]]){k.box(x,3*s,z,30*s,18*s,20*s,'#b98d5c',.42);for(const u of[-13,13])k.add(new THREE.CylinderGeometry(5*s,5.8*s,20*s,14),c,.50,new THREE.Matrix4().setPosition(x+u*s,18*s,z)).add(new THREE.CylinderGeometry(5.5*s,5.5*s,1.6*s,14),'#cfa468',.58,new THREE.Matrix4().setPosition(x+u*s,28*s,z));k.box(x,17*s,z,22*s,14*s,4*s,c,.54);for(let i=-3;i<=3;i++)k.box(x+i*3*s,25*s,z+1.5*s,1.6*s,2.4*s,1.2*s,c,.62)}
 for(let i=0;i<9;i++)k.box(-108+i*9.5,3.5+i%3,86+(i%2)*10,8,7+i%3*2,8,i%2?'#fbf4e2':'#f0dcb2',.48+(i%3)*.05).box(-108+i*9.5,3.4,81.8+(i%2)*10,1.6,3,.3,'#5b412c',.66);var fort=k.mesh();lofoten.add(fort)}
/* The hillside a town climbs: rises from behind the quay, so the upper houses stand on something. */
function hillside(rise,wide){const g=new THREE.PlaneGeometry(2,1,60,40);g.rotateX(-Math.PI/2);const P=g.attributes.position,c=[];
  for(let i=0;i<P.count;i++){const u=P.getX(i),v=.5-P.getZ(i),z=-46-v*210,r=(-60-z)/95,edge=1-smooth(.55,1,Math.abs(u));P.setXYZ(i,u*wide,(6+rise*(r<1?r:1+.25*Math.sin((r-1)*2.2))+6*(vn(u*5+3,v*4)-.5)*smooth(.1,.5,v))*edge*(1-smooth(.85,1,v))-1,z);c.push(9,0,.75)}
  g.computeVertexNormals();g.setAttribute('color',new THREE.Float32BufferAttribute(c,3));g.setAttribute('aId',new THREE.Float32BufferAttribute(new Float32Array(P.count),1));return g}
/* ---------- Harbours. Each builder returns one group, facing +z, with its quay near z = 11. ---------- */
const put=(k,q,y=0)=>{for(let j=1;j<q.p.length;j+=3)q.p[j]+=y;for(const a of'pnci')for(const v of q[a])k[a].push(v)};
const quay=(k,col,post,w=330)=>{k.box(0,.6,-6,w,4,34,col,.42);for(let i=-26;i<=26;i++)k.rod([i*w/55,-3,11.4],[i*w/55,3.6,11.4],.5,.5,post,.50,6)};
const moored=(k,hulls,gap=26)=>{for(let i=0;i<9;i++){const x=-140+i*36+(i%2)*9;if(Math.abs(x)<gap)continue;k.rod([x,2,17],[x,17+i%3*3,17],.3,.15,'#c88f4e',.60,6).rod([x-5,13,17],[x+5,14,17],.16,.16,'#c88f4e',.62,5).box(x,1.4,17,4,2.6,9,hulls[i%hulls.length],.48)}};
const TOWNS={
 bergen(g){const k=new Kit(),lit=new Kit(),C=['#c94a35','#e8b445','#f5efdf','#b5502f','#e39a4a','#c94a35','#f5efdf','#e8b445','#a8412c','#e39a4a','#f0d9a0','#c94a35','#f5efdf','#b5502f'];
  quay(k,'#8b6b4a','#5b412c');
  C.forEach((c,i)=>{const w=9.6,x=(i-6.5)*10.4,h=11+((i*5)%4)*.9,q=new Kit();house(q,x,-9,w,h,24,c,'#a5573a',.46+(i%3)*.05);
   for(let r=0;r<3;r++)for(const u of[-2.9,0,2.9])if(!(r==0&&u==0))q.box(x+u,3+r*3.5,3.08,1.5,2,.25,'#eef3f0',.82),((i*7+r*3+u*5|0)%4?lit:k).box(x+u,5.6+r*3.5,3.2,1.0,1.5,.2,'#33505e',.66);q.box(x,2,3.1,1.9,4,.25,'#3b2c22',.60).box(x,h+2.4,3.1,1.3,1.6,.25,'#3b2c22',.66);put(k,q,2.6)});
  for(const x of[-96,-108]){k.box(x,16,-52,8,34,8,'#d9d2c0',.52);k.add(new THREE.ConeGeometry(6.5,17,4),'#4d6b62',.72,new THREE.Matrix4().makeRotationY(Math.PI/4).setPosition(x,41,-52))}
  seed=5;for(let i=0;i<46;i++){const x=(rnd()-.5)*290,r=rnd(),q=new Kit();house(q,x,-60-r*95,9,7,10,['#f5efdf','#e8b445','#c94a35','#f0d9a0'][i%4],'#a5573a',.46+(i%3)*.05);const y=6+r*48;lit.box(x-2,3.6+y,-54.9-r*95,1.3,1.7,.2,'#33505e',.66).box(x+2,3.6+y,-54.9-r*95,1.3,1.7,.2,'#33505e',.66);q.box(x,-8,-60-r*95,9,16,9.5,'#8f8a80',.40);put(k,q,y)}
  moored(k,['#23566b','#7a4522']);g.add(k.mesh(townMat),lit.mesh(townLamp));land(hillside(48,250),0,0,0,1,g,endMat);land(MT[3],-60,-370,.6,1.15,g,endMat).scale.y=.85;land(MT[1],220,-560,1,1.2,g,endMat);land(LOW[0],-420,-240,2,1.6,g,endMat);land(LOW[1],400,-190,1,1.4,g,endMat)},
 amsterdam(g){const k=new Kit(),lit=new Kit(),C=['#9c4a34','#5f3b32','#c98a4c','#8a3f2e','#e6d6ae','#74473a','#b35a3a','#4f4440','#d6a45c','#9c4a34','#e6d6ae','#6b3f33','#b35a3a','#8a3f2e'];
  quay(k,'#a08d78','#5b412c');
  // tall narrow houses with stepped or bell gables, white trim and hoist beams
  C.concat(C.slice(2,10)).forEach((c,i)=>{const w=7.6,x=(i-10.5)*8.2,h=14+((i*5)%4)*1.5,q=new Kit(),id=.46+(i%3)*.05;q.box(x,h/2,-9,w,h,24,c,id);const n=i%3?4:5;for(let j=0;j<n;j++){const ww=w*(1-(j+.6)/(n+.5));q.box(x,h+.75+j*1.5,2.4,ww,1.5,1.3,c,id).box(x,h+1.55+j*1.5,2.5,ww+.35,.25,1.5,'#f7f0de',.80)}
   q.tri([x-w/2,h,-21,x-w/2,h,2,x,h+n*1.3,2, x-w/2,h,-21,x,h+n*1.3,2,x,h+n*1.3,-21, x+w/2,h,2,x+w/2,h,-21,x,h+n*1.3,-21, x+w/2,h,2,x,h+n*1.3,-21,x,h+n*1.3,2],i%2?'#b0563a':'#5b5f66',.72);
   for(let r=0;r<4;r++)for(const u of[-2.3,0,2.3])if(r||u){const y=3+r*3.3;if(y>h-1)continue;q.box(x+u,y,3.08,1.6,2.3,.25,'#f7f0de',.82);((i*7+r*3+u*5|0)%4?lit:k).box(x+u,y+2.6,3.2,1.15,1.85,.2,'#33505e',.66)}q.box(x,1.9,3.1,1.7,3.8,.25,'#2f4a3d',.60).box(x,h+1.2,3.2,1.2,1.7,.25,'#3b2c22',.66).rod([x,h+n*1.5-.6,2],[x,h+n*1.5-.6,5],.14,.14,'#3b2c22',.68,5);put(k,q,2.6)});
  // church spire
  for(const[x,z,s]of[[-52,-50,1],[64,-74,.8]]){k.box(x,20*s,z,9*s,40*s,9*s,'#b9825c',.52).box(x,41*s,z,10.5*s,2,10.5*s,'#f7f0de',.80);k.add(new THREE.CylinderGeometry(3.4*s,3.8*s,8*s,8),'#e6d6ae',.58,new THREE.Matrix4().setPosition(x,46*s,z)).add(new THREE.ConeGeometry(4.2*s,20*s,8),'#4d6b62',.72,new THREE.Matrix4().setPosition(x,60*s,z))}
  // windmills on the dyke
  [[-128,-14,.3],[122,-20,1.0],[176,-60,.6],[-182,-50,.8]].forEach(([x,z,a])=>{k.add(new THREE.CylinderGeometry(4.2,7.4,20,8),'#8a5a3a',.52,new THREE.Matrix4().setPosition(x,12,z)).add(new THREE.CylinderGeometry(8.4,8.4,.8,8),'#f7f0de',.80,new THREE.Matrix4().setPosition(x,9,z)).add(new THREE.SphereGeometry(4.6,10,6),'#4a3a30',.72,new THREE.Matrix4().makeScale(1,.95,1).setPosition(x,22,z));const c=[x,23,z+6];k.rod([x,23,z],c,.5,.5,'#3b2c22',.62,6);
   for(let i=0;i<4;i++){const t=a+i*Math.PI/2,u=[Math.cos(t),Math.sin(t)],v=[-u[1],u[0]],P=(l,w)=>[c[0]+u[0]*l+v[0]*w,c[1]+u[1]*l+v[1]*w,c[2]];k.rod(c,P(16,0),.28,.18,'#3b2c22',.64,5);k.tri([...P(3,.2),...P(15.5,.2),...P(15.5,3),...P(3,.2),...P(15.5,3),...P(3,3)],'#fbf0d2',.80)}});
  seed=8;for(let i=0;i<34;i++){const x=(rnd()-.5)*330,z=-46-rnd()*70,q=new Kit();if(Math.abs(x)<92)house(q,x,z,9,9+rnd()*5,11,C[i%14],i%2?'#b0563a':'#5b5f66',.46+(i%3)*.05);else{q.ball(x,8,z+20,6,5.5,5,'#6d9a48',.55+(i%3)*.05,9).rod([x,0,z+20],[x,5,z+20],.5,.5,'#5b412c',.5,5)}put(k,q,2.6)}
  moored(k,['#5b3a26','#8a5a2c','#23463f']);g.add(k.mesh(townMat),lit.mesh(townLamp));for(const[x,i]of[[-420,0],[420,1],[0,2]])land(LOW[i],x,-560,i,1.6,g,endMat).scale.y=.12},
 bilbao(g){const k=new Kit(),lit=new Kit(),C=['#fbf4e2','#f0cf8a','#fbf4e2','#e2a072','#f6e3b8','#fbf4e2','#d98a66'];quay(k,'#c4b494','#6b5b48');
  for(let i=0;i<13;i++){const w=11,x=(i-6)*11.8,h=13+((i*5)%4)*1.6,q=new Kit();house(q,x,-9,w,h,24,C[i%7],'#d9683a',.46+(i%3)*.05,true,.24);for(let r=0;r<3;r++)for(const u of[-3.3,0,3.3])if(r||u){const y=2.6+r*3.8;q.box(x+u,y,3.08,1.9,2.6,.25,i%2?'#3f7a5a':'#8a3f2e',.82);((i*7+r*3+u*5|0)%4?lit:k).box(x+u,y+2.6,3.2,1.0,2.2,.2,'#33505e',.66);if(r)q.box(x+u,y-1.4,3.7,2.5,.25,1.3,'#4a3a30',.70)}
   for(const u of[-3.3,0,3.3])q.add(new THREE.CylinderGeometry(1.35,1.35,.3,12),'#6b5b48',.62,new THREE.Matrix4().makeRotationX(Math.PI/2).setPosition(x+u,2.6,3.05)).box(x+u,1.3,3.05,2.7,2.6,.3,'#6b5b48',.62);put(k,q,2.6)}
  // church with a baroque belfry
  k.box(48,18,-50,11,40,11,'#e7d3a4',.52).box(48,38,-50,13,1.6,13,'#fbf4e2',.80).box(48,43,-50,8,9,8,'#e7d3a4',.58);k.add(new THREE.SphereGeometry(5,12,8),'#d9683a',.72,new THREE.Matrix4().makeScale(1,1.1,1).setPosition(48,48,-50)).add(new THREE.ConeGeometry(1.4,7,8),'#4a3a30',.78,new THREE.Matrix4().setPosition(48,56,-50)).box(30,14,-52,26,24,14,'#f0dfb4',.48).box(30,27,-52,28,1.4,16,'#d9683a',.72);
  seed=6;for(let i=0;i<60;i++){const x=(rnd()-.5)*300,r=rnd(),z=-60-r*105,q=new Kit(),y=6+r*52;house(q,x,z,10,7,10,C[i%7],i%3?'#d9683a':'#c4552e',.46+(i%3)*.05,true,.28);q.box(x,-8,z,10,16,9.5,'#9aa06a',.40);put(k,q,y);lit.box(x-2.2,3.6+y,z+5.1,1.2,1.9,.2,'#33505e',.66).box(x+2.2,3.6+y,z+5.1,1.2,1.9,.2,'#33505e',.66);if(i%2){const c=new Kit();c.ball(x+8,7,z+4,2.2,7,2.2,'#4e7f42',.60,8);put(k,c,y-3)}}
  moored(k,['#23566b','#b5402f','#7a4522']);g.add(k.mesh(townMat),lit.mesh(townLamp));land(hillside(48,250),0,0,0,1,g,endMat);land(MT[3],-60,-370,.6,1.15,g,endMat).scale.y=.85;land(MT[1],220,-600,1,1.2,g,endMat).scale.y=.8;land(LOW[0],-420,-240,2,1.6,g,endMat);land(LOW[1],400,-190,1,1.4,g,endMat)},
 calicut(g){const k=new Kit(),lit=new Kit(),W=['#fbf4e2','#f3dcae','#fbf4e2','#e9c58f'];
  k.box(0,-1.6,-24,520,5,76,'#f2dca6',.42);k.box(0,1.3,8,46,1.2,26,'#9a7146',.52);for(let i=-3;i<=3;i++)for(const z of[8,20])k.rod([i*7,-4,z],[i*7,3.2,z],.45,.45,'#5b412c',.56,6);
  const palm=(x,z,h,l,s=1)=>{const y=1;let a=[x,y,z];for(let i=1;i<=5;i++){const b=[x+l*Math.pow(i/5,2),y+h*i/5,z];k.rod(a,b,.55-.06*i,.50-.06*i,'#a27a4c',.62,6);a=b}for(let i=0;i<9;i++){const t=i*.7+x,R=(6.2+(i%3))*s,dx=Math.cos(t),dz=Math.sin(t),m=[a[0]+dx*R*.55,a[1]+1.7,a[2]+dz*R*.55],e=[a[0]+dx*R,a[1]-1.6,a[2]+dz*R],w=[-dz*1.15,0,dx*1.15];k.tri([...a,m[0]+w[0],m[1]-.5,m[2]+w[2],...m,...a,...m,m[0]-w[0],m[1]-.5,m[2]-w[2],m[0]+w[0],m[1]-.5,m[2]+w[2],...e,...m,...m,...e,m[0]-w[0],m[1]-.5,m[2]-w[2]],i%2?'#4f9a3f':'#6cb04a',.72)}k.ball(a[0],a[1]-.5,a[2],.9,.7,.9,'#7a4a22',.66,6)};
  // whitewashed houses under deep thatch and tile
  for(let i=0;i<17;i++){const x=(i-8)*15+(i%3)*2,z=-16-(i%3)*9,w=11,q=new Kit(),h=5.5+(i%2)*2.6;house(q,x,z,w,h,12,W[i%4],i%3?'#b5562f':'#a98550',.46+(i%3)*.05,true,.62);for(const u of[-3.2,3.2])lit.box(x+u,3+1,z+6.1,1.3,1.9,.2,'#33505e',.66);q.box(x,2,z+6.1,1.9,4,.2,'#6b4428',.62);for(const u of[-5,-1.8,1.8,5])q.rod([x+u,0,z+8.6],[x+u,4.4,z+8.6],.25,.25,'#8a5a34',.66,5);q.box(x,4.6,z+7.6,w+2,.4,4,i%3?'#b5562f':'#a98550',.74);put(k,q,1)}
  // a great hall with stacked roofs
  for(let j=0;j<4;j++){const w=30-j*6.5,y=8+j*6;k.box(-46,y-3,-52,w-5,6,w*.7-4,'#fbf4e2',.50+j*.03);k.add(new THREE.CylinderGeometry(w*.40,w*.66,3.4,4),'#b5562f',.72,new THREE.Matrix4().makeRotationY(Math.PI/4).setPosition(-46,y+1.6,-52))}
  seed=12;for(let i=0;i<58;i++){const x=(rnd()-.5)*430,z=-4-rnd()*56;if(Math.abs(x)<20&&z>-14)continue;palm(x,z,14+rnd()*11,(rnd()-.5)*9)}
  for(let i=0;i<40;i++){const x=(rnd()-.5)*460;k.ball(x,5+rnd()*5,-62-rnd()*20,11,8+rnd()*5,8,['#4f8f42','#639f4a','#3f7d3c'][i%3],.52+(i%3)*.05,8)}
  // boats drawn up, long raked hulls with one slanting yard
  for(const x of[-118,-84,-52,48,82,120]){k.tri([x-9,3.6,17,x+9,2.2,17,x-6,0,17,x+9,2.2,17,x+5,-.6,17,x-6,0,17],'#7a4522',.48).box(x,1.2,17,12,2,3.4,'#8a5230',.52).rod([x,1,17],[x-1.5,15,17],.28,.18,'#c88f4e',.62,6).rod([x-9,8,17.3],[x+7,19,17.3],.2,.12,'#c88f4e',.64,5).rod([x-8,9,17.3],[x+6,18.6,17.3],.55,.4,'#fbf0d2',.80,6)}
  g.add(k.mesh(townMat),lit.mesh(townLamp));land(LOW[2],-60,-420,0,1.5,g,endMat).scale.y=.7;land(MT[1],260,-900,1,1.7,g,endMat);land(MT[3],-320,-980,1,1.7,g,endMat);land(LOW[0],-520,-300,2,1.6,g,endMat).scale.y=.5;land(LOW[1],500,-260,1,1.4,g,endMat).scale.y=.6}};
/* Put up the coast, the harbours and the colours for the chosen route. */
let town=null;const built={};
function scenery(){const L=ROUTE.land;[[startMat,L.start],[coastMat,L.coast],[endMat,L.end]].forEach(([m,c])=>{m.uniforms.uLo.value.set(...c.lo);m.uniforms.uHi.value.set(...c.hi);m.uniforms.uSn.value=c.sn});
  lofoten.children.forEach(m=>{if(m.material==startMat)m.scale.y=m.scale.x*L.h[0]});coast.forEach(m=>m.scale.y=m.scale.x*L.h[1]);cabins.visible=ROUTE.id!='arab';fort.visible=ROUTE.id=='arab';
  for(const n in built)built[n].visible=false;const n=ROUTE.town;if(!built[n]){built[n]=new THREE.Group();built[n].scale.setScalar(1.3);scene.add(built[n]);TOWNS[n](built[n])}town=built[n];town.visible=false}

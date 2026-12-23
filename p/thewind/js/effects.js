/* ---------- Clouds, gulls, dolphins, spray, wake, wind ---------- */
/* Far flocks: each bird is two bent pen strokes. */
const clouds=new THREE.Group();scene.add(clouds);seed=19;const flocks=[[-300,-620,120],[-560,-420,170],[420,-760,150]].map(([x,z,y],q)=>{const L=[];for(let i=0;i<15;i++){const a=(rnd()-.5)*230,b=(rnd()-.5)*70,c=(rnd()-.5)*90,w=3.2+rnd()*4,l=rnd()*2-1;L.push([[a,b,c],[a-w*.55,b+w*.32+l*.4,c]],[[a-w*.55,b+w*.32+l*.4,c],[a-w*1.2,b+w*.05,c]],[[a,b,c],[a+w*.55,b+w*.32-l*.4,c]],[[a+w*.55,b+w*.32-l*.4,c],[a+w*1.2,b+w*.05,c]])}
  const m=ropes(L,3.2,'#1b1d26');m.home=[x,y,z];m.ph=q*2;clouds.add(m);return m});
const gulls=[...Array(5)].map((_,i)=>{const g=new THREE.Group(),b=new Kit();b.ball(0,0,0,.16,.15,.5,'#fff',.75,8).ball(0,.06,-.5,.12,.12,.16,'#fff',.75,8).rod([0,.05,-.62],[0,.02,-.82],.05,.01,'#f0a32c',.7,5);g.add(b.mesh());g.w=[1,-1].map(s=>{const w=new Kit();w.tri([0,0,-.25,s*1.5,.1,.05,0,0,.25],'#e8edf0',.75);const m=w.mesh();g.add(m);return m});g.ph=i*1.7;g.scale.setScalar(1.25);scene.add(g);return g});
const dolphins=[0,1,2].map(i=>{const k=new Kit();k.ball(0,0,0,.48,.5,1.6,'#4f7488',.74,12).ball(0,-.16,-.1,.4,.38,1.4,'#e6eeea',.80,12).rod([0,0,-1.4],[0,-.05,-2.1],.18,.1,'#4f7488',.74,7).rod([0,0,1.3],[0,.05,2.2],.24,.09,'#4f7488',.74,7).tri([0,.4,-.2,0,1.05,.5,0,.4,.6],'#3d5e70',.7).tri([0,.05,2.0,.7,.05,2.6,-.7,.05,2.6],'#3d5e70',.7);const m=k.mesh();m.i=i;m.rotation.order='YXZ';scene.add(m);return m});
/* Two kinds of spray: drops, drawn out along their flight, and puffs with a torn edge that eat themselves away. */
const NP=900,sp={p:new Float32Array(NP*3),s:new Float32Array(NP),k:new Float32Array(NP*3),v:new Float32Array(NP*3),l:new Float32Array(NP),i:0};
const spG=new THREE.BufferGeometry();spG.setAttribute('position',new THREE.BufferAttribute(sp.p,3));spG.setAttribute('sz',new THREE.BufferAttribute(sp.s,1));spG.setAttribute('k',new THREE.BufferAttribute(sp.k,3));spG.setAttribute('vel',new THREE.BufferAttribute(sp.v,3));
const spM=mat(`attribute float sz;attribute vec3 k,vel;uniform float uH,uAsp;uniform vec3 uCam;varying vec3 vK;varying vec3 vD;void main(){vK=k;vec4 v=viewMatrix*vec4(position,1.);gl_Position=projectionMatrix*v;
  vec4 b=projectionMatrix*viewMatrix*vec4(position+(vel-uCam)*.04,1.);vec2 d=(b.xy/b.w-gl_Position.xy/gl_Position.w)*vec2(uAsp,-1.);float L=length(d)*uH*.62/max(sz*uH/-v.z,1.);vD=vec3(d/(length(d)+1e-6),clamp(1.+L*2.2,1.,4.5));
  gl_PointSize=sz>0.&&v.z<-3.?sz*uH/-v.z*(k.z<.5?vD.z:1.):0.;}`,
 WGLSL.slice(WGLSL.indexOf('float h1'))+`varying vec3 vK;varying vec3 vD;uniform vec3 uSunC,uAmb,uSM;void main(){if(vK.x<=0.)discard;vec2 q=gl_PointCoord-.5;vec3 lit=mix(mix(uAmb,uSunC,.80)*1.06,vec3(1.),.35),c;
  if(vK.z<.5){vec2 e=vec2(dot(q,vD.xy),dot(q,vec2(-vD.y,vD.x))*vD.z);if(dot(e,e)*4.>min(1.,vK.x*4.))discard;c=mix(vec3(1.),uSM,step(.16,e.y)*.35);}
  else{float r=length(q)*2.,a=1.-vK.x;vec2 z=q*3.2+vK.y*37.;float n=ns(z)*.55+ns(z*2.3+4.)*.30+ns(z*5.1)*.15,m=(1.-r)*1.15+(n-.5)*1.25,ct=mix(.08,1.0,a*a);if(m<ct||r>1.)discard;
   c=mix(vec3(1.),mix(uSM,vec3(1.),.55),step(.10,q.y+(n-.5)*.6)*.55);c=mix(c,uSM*.62,1.-step(.035*(1.-.8*a),m-ct));}
  gl_FragColor=vec4(min(c*lit,1.),1.);}`,{uniforms:{uH:{value:800},uAsp:{value:1},uCam:{value:new THREE.Vector3()}},transparent:true,depthWrite:false,blending:THREE.CustomBlending,blendSrc:THREE.OneFactor,blendDst:THREE.ZeroFactor,blendSrcAlpha:THREE.ZeroFactor,blendDstAlpha:THREE.OneFactor});
const spray=new THREE.Points(spG,spM);spray.frustumCulled=false;spray.renderOrder=6;scene.add(spray);
function splash(n,x,y,z,vx,vy,vz,spread,size,puff=0,life=1){for(let j=0;j<n;j++){const i=sp.i=(sp.i+1)%NP,R=()=>Math.random()-.5;sp.p.set([x+R()*spread,y+R()*spread*.3,z+R()*spread],i*3);sp.v.set([vx+R()*spread*1.3,vy*(.5+Math.random()),vz+R()*spread*1.3],i*3);sp.l[i]=(.7+Math.random()*.7)*life;sp.k.set([1,Math.random(),puff],i*3);sp.s[i]=size*(.45+Math.random())}}
/* How far the boat reaches to each side, l metres ahead of her middle. Spray is kept outside this, so it never ends up on deck or cut off by the planks. */
const hullSide=l=>l>12||l<-11.5?0:l>0?3.1*Math.pow(1-Math.pow(l/12,2.5),.62):3.1*(1-.38*Math.pow(-l/11.5,2.4));
const NW=64,wk={pts:[],g:new THREE.BufferGeometry()};wk.g.setAttribute('position',new THREE.BufferAttribute(new Float32Array(NW*6),3));wk.g.setAttribute('uv',new THREE.BufferAttribute(new Float32Array(NW*4),2));{const ix=[];for(let i=0;i<NW-1;i++)ix.push(i*2,i*2+1,i*2+2,i*2+1,i*2+3,i*2+2);wk.g.setIndex(ix)}
const wake=new THREE.Mesh(wk.g,mat(WGLSL+`varying vec2 u,vP;varying float vD;void main(){u=uv;vP=position.xz;vec2 s;float c;float far=distance(vP,cameraPosition.xz);vec3 w=vec3(vP.x,.10+far*.0015,vP.y)+wave(vP,far*.5,s,c);vD=distance(w,cameraPosition);gl_Position=projectionMatrix*viewMatrix*vec4(w,1.);}`,
WGLSL+`varying vec2 u,vP;varying float vD;uniform vec3 uSL;void main(){float a=u.y,e=abs(u.x);float edge=smoothstep(.45,.95,e)*(1.-smoothstep(.95,1.,e));float n=ns(vP*vec2(.9,.7))*.65+ns(vP*2.1)*.35;
 float core=(1.-smoothstep(.1,.5,e))*(1.-a*1.3);float m=max(edge*(1.-a*.75),core)+n*.55;if(m<.86+a*.12)discard;gl_FragColor=vec4(mix(vec3(1.,1.,.97),uSL,step(m,.93+a*.1)*.7),.065+.26*log(1.+vD)/9.);}`,{polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-4}));wake.frustumCulled=false;scene.add(wake);
/* The bow wave: two sheets of white water that rise at the stem, curl away from the hull and lie down along her sides.
   s is metres behind the stem, v goes from the planks (0) to the outer edge (1). uBow: height, how hard she just hit, water run past. */
const BN=44,BM=8,bowU={uBow:{value:new THREE.Vector3()}},bowG=new THREE.BufferGeometry();{const P=[],Q=[],ix=[];for(const e of[1,-1]){const b=P.length/3;for(let i=0;i<=BN;i++)for(let j=0;j<=BM;j++){const a=i/BN,s=22*Math.pow(a,1.5),l=11.9-s;P.push(l,e*(l>11.5?.05:hullSide(l)*mix(.62,.93,smooth(0,9,s))),e);Q.push(s,j/BM);if(i<BN&&j<BM){const o=b+i*(BM+1)+j;ix.push(o,o+1,o+BM+1,o+1,o+BM+2,o+BM+1)}}}
  bowG.setAttribute('position',new THREE.Float32BufferAttribute(P,3));bowG.setAttribute('uv',new THREE.Float32BufferAttribute(Q,2));bowG.setIndex(ix)}
const bow=new THREE.Mesh(bowG,mat(WGLSL+`uniform vec4 uBoat;uniform vec3 uBow;varying vec2 u;varying float vD,vE,vH;void main(){u=uv;float s=uv.x,v=uv.y,H=uBow.x+uBow.y*1.1;
  float rise=smoothstep(-.6,2.2,s)*exp(-max(s-2.2,0.)*.27),wd=(.35+s*.17)*(.55+.75*min(H,1.6)),out_=wd*v;
  float n=ns(vec2((s-uBow.z)*.55,position.z*7.));float prof=mix(.62,1.,smoothstep(0.,.34,v))*(1.-smoothstep(.34,1.,v));prof=max(prof,0.);
  vH=H*rise*prof*(.72+.56*n);vec2 F=vec2(uBoat.z,-uBoat.w),S=vec2(uBoat.w,uBoat.z);vec2 p=uBoat.xy+F*position.x+S*(position.y+position.z*out_);
  vec2 sl;float c;vec3 w=vec3(p.x,.06+vH,p.y)+wave(p,0.,sl,c);vD=distance(w,cameraPosition);w.y+=vD*.0015;vE=position.z;gl_Position=projectionMatrix*viewMatrix*vec4(w,1.);}`,
 WGLSL+`uniform vec3 uBow,uSL,uSM,uSunC,uAmb;varying vec2 u;varying float vD,vE,vH;void main(){float s=u.x,v=u.y,D=s-uBow.z,H=clamp((uBow.x+uBow.y)*1.1,0.,1.);
  // the water is drawn out into fingers along its way: backwards and outwards
  vec2 z=vec2(D*.62-v*1.1,v*2.1+vE*9.);float n=ns(z)*.55+ns(z*2.6+3.)*.30+ns(z*6.1)*.15;
  float body=1.-smoothstep(.30,1.05,v+(1.-H)*.35);body*=1.-smoothstep(5.,21.,s)*.62;float crest=smoothstep(.20,.42,v)*(1.-smoothstep(.55,.98,v))*(1.-smoothstep(9.,21.,s));
  float m=max(body*mix(.9,.62,smoothstep(1.,9.,s)),crest*.86)*smoothstep(0.,.30,H)+(n-.5)*1.05,cut=.47+.10*smoothstep(3.,20.,s);if(m<cut)discard;
  vec3 lit=mix(mix(uAmb,uSunC,.80)*1.06,vec3(1.),.35),c=vec3(1.);
  // the hollow under the curl and the runs of water, in the sea's own light tone
  float sh=ns(vec2(D*1.1-v*2.2,v*3.4+vE*5.));c=mix(c,mix(uSL,vec3(1.),.35),step(.60,sh+smoothstep(.42,.85,v)*.22*smoothstep(.15,.7,vH)));
  c=mix(c,uSM*.55,1.-step(.030+vD*.0004,m-cut));gl_FragColor=vec4(min(c*lit,1.),.065+.26*log(1.+vD)/9.);}`,{uniforms:bowU,polygonOffset:true,polygonOffsetFactor:-3,polygonOffsetUnits:-6}));bow.frustumCulled=false;scene.add(bow);
const NG=64,streaks=[...Array(NG)].map(()=>({x:0,y:0,z:0,l:0,t:-1,w:0}));const stG=new THREE.BufferGeometry(),SEG=22;stG.setAttribute('position',new THREE.BufferAttribute(new Float32Array(NG*(SEG+1)*6),3));stG.setAttribute('al',new THREE.BufferAttribute(new Float32Array(NG*(SEG+1)*2),1));{const ix=[];for(let g=0;g<NG;g++)for(let i=0;i<SEG;i++){const a=(g*(SEG+1)+i)*2;ix.push(a,a+1,a+2,a+1,a+3,a+2)}stG.setIndex(ix)}
const stM=new THREE.Mesh(stG,new THREE.ShaderMaterial({vertexShader:'attribute float al;varying float A;void main(){A=al;gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);}',fragmentShader:'varying float A;void main(){gl_FragColor=vec4(1.,1.,1.,.72*A);}',transparent:true,depthTest:false,side:THREE.DoubleSide}));stM.renderOrder=7;stM.frustumCulled=false;over.add(stM);

const post=new THREE.Mesh(new THREE.PlaneGeometry(2,2),new THREE.ShaderMaterial({depthTest:false,depthWrite:false,blending:THREE.NoBlending,uniforms:{t:{value:rt.texture},dz:{value:rt.depthTexture},px:{value:new THREE.Vector2()},asp:{value:1},uT:U.uT,uSD:U.uSD,uCs:U.uCs,rain:{value:0},spd:{value:0},flash:{value:0},slant:{value:.42}},
vertexShader:'varying vec2 q;void main(){q=uv;gl_Position=vec4(position.xy,0.,1.);}',
fragmentShader:`varying vec2 q;uniform sampler2D t,dz;uniform vec2 px;uniform float uT,rain,flash,slant,asp,spd;uniform vec3 uSD,uCs;
float far_(vec2 p){return 1./(2.0001-2.*texture2D(dz,p).x);} // metres from the eye
float h(float n){return fract(sin(n)*43758.5453);}
void main(){vec4 c=texture2D(t,q);float l=texture2D(t,q-vec2(px.x,0.)).a,r=texture2D(t,q+vec2(px.x,0.)).a,u=texture2D(t,q+vec2(0.,px.y)).a,d=texture2D(t,q-vec2(0.,px.y)).a;
 // where sea meets sky: one thin, even line in the sea's own dark colour, instead of the black outline
 float u2=texture2D(t,q+vec2(0.,px.y*2.)).a,d2=texture2D(t,q-vec2(0.,px.y*2.)).a;bool hz=u2>.895&&d2<.37;
 // how much of the five steps is sky tells how far this pixel is from the edge, so the line stays whole when the picture tilts
 float edge=0.;if(hz){vec4 w=clamp((vec4(u2,u,d,d2)-.3)/.62,0.,1.);edge=1.-smoothstep(.45,1.35,abs(w.x+w.y+w.z+w.w+clamp((c.a-.3)/.62,0.,1.)-2.5));}
 // the pen gets finer with distance: beyond some forty metres boats, birds and rigging are drawn with a thinner, lighter line
 float thin=0.;vec2 px1=px;if(max(max(max(l,r),max(u,d)),c.a)>=.37){float D=min(far_(q),min(min(far_(q-vec2(px.x,0.)),far_(q+vec2(px.x,0.))),min(far_(q-vec2(0.,px.y)),far_(q+vec2(0.,px.y)))));thin=smoothstep(32.,115.,D);
  if(thin>0.){px1=px*mix(1.,.42,thin);l=texture2D(t,q-vec2(px1.x,0.)).a;r=texture2D(t,q+vec2(px1.x,0.)).a;u=texture2D(t,q+vec2(0.,px1.y)).a;d=texture2D(t,q-vec2(0.,px1.y)).a;}}
 float a=texture2D(t,q+px1*.7).a,b=texture2D(t,q-px1*.7).a,e=texture2D(t,q+px1*vec2(.7,-.7)).a,g=texture2D(t,q+px1*vec2(-.7,.7)).a;
 float k=max(max(abs(l+r-2.*c.a),abs(u+d-2.*c.a)),max(abs(a+b-2.*c.a),abs(e+g-2.*c.a)));
 k=max(k,max(abs(l-r),abs(u-d))*.7); // fills the gap in the middle of a soft edge, or a line on a sharp screen comes out double
 float mx=max(max(max(l,r),max(u,d)),c.a);bool sea=mx<.37;float mn=min(min(min(l,r),min(u,d)),c.a);bool air=mn>.895;bool far=mn>.828||(mx>.828&&mx<.90&&mn<.37);
 float i=sea?smoothstep(.012,.034,k)*.75:smoothstep(.018,.045,k)*(air?.8:1.);
 i*=1.-.45*thin;
 if(hz)i=0.;
 vec3 col=mix(c.rgb,sea?uSD*.5:air?mix(uCs*.55,vec3(.10,.12,.18),.35):far?mix(c.rgb*.42,vec3(.07,.08,.10),.25):vec3(.07,.08,.10),i*(far&&!air?.85:1.));if(hz)col=mix(c.rgb,uSD*.5,.8*edge);
 if(rain>0.){for(int n=0;n<2;n++){float f=float(n),s=26.+f*22.;vec2 p=vec2(q.x*asp+q.y*slant,q.y);float id=floor(p.x*s);float y=fract(p.y*(.9+f*.5)+uT*(2.3+h(id+f*9.)*1.2)+h(id*1.7+f));
   float x=abs(fract(p.x*s)-.5)/s;float w=px.x*asp*.55;col=mix(col,vec3(.06,.09,.09),(1.-smoothstep(w*.45,w,x))*step(.86,y)*step(h(id*3.1+f),rain*.8)*.72);}}
 if(spd>.01){vec2 z=(q-vec2(.5,.55))*vec2(asp,1.);float r=length(z)/length(vec2(asp,1.)*.5),an=atan(z.y,z.x)*34.,id=floor(an),t0=floor(uT*7.+h(id)*9.),hh=h(id*1.7+t0*3.1);
   float in0=mix(.92,.62,spd)+.22*h(id*2.3+t0);float wdt=.17*smoothstep(in0,1.15,r);col=mix(col,vec3(1.),(1.-smoothstep(wdt*.6,wdt+.02,abs(fract(an)-.5)))*step(1.-.42*spd,hh)*smoothstep(in0,in0+.12,r)*.5);}
 col=mix(col,vec3(1.,1.,.90),flash*(1.-i)*.65);
 // a breath of paper grain
 col*=1.+(h(dot(floor(gl_FragCoord.xy*.5),vec2(12.9898,78.233)))-.5)*.045;gl_FragColor=vec4(col,1.);}`}));
const flat=new THREE.Scene(),fcam=new THREE.Camera();post.frustumCulled=false;flat.add(post);

/* A bolt of lightning: a forked pen line far out over the sea. */
let bolt=null;function strike(a){if(bolt){scene.remove(bolt);bolt.geometry.dispose()}const L=[],go=(x,y,n,w)=>{for(let i=0;i<n&&y>0;i++){const nx=x+(Math.random()-.5)*95,ny=y-35-Math.random()*45;L.push([[x,y,0],[nx,Math.max(ny,-5),0]]);if(w&&Math.random()<.35)go(nx,ny,4,0);x=nx;y=ny}};go(0,760,30,1);bolt=ropes(L,3.4,'#fffbe0');bolt.material.uniforms.uHaze={value:1e6};bolt.position.set(G.x+Math.sin(a)*1500,0,G.z-Math.cos(a)*1500);bolt.rotation.y=-a;scene.add(bolt)}
const shRT=new THREE.WebGLRenderTarget(1024,1024,{minFilter:THREE.NearestFilter,magFilter:THREE.NearestFilter}),shCam=new THREE.OrthographicCamera(-27,27,27,-27,1,160),
  shMat=new THREE.ShaderMaterial({side:THREE.DoubleSide,blending:THREE.NoBlending,vertexShader:'void main(){gl_Position=projectionMatrix*viewMatrix*modelMatrix*vec4(position,1.);}',fragmentShader:'void main(){float z=gl_FragCoord.z;vec3 e=fract(z*vec3(1.,255.,65025.));e.xy-=e.yz/255.;gl_FragColor=vec4(e,1.);}'});
shCam.layers.set(1);boat.traverse(o=>{if(o.isMesh&&!(o.material.uniforms&&o.material.uniforms.uRes))o.layers.enable(1)});U.uSh.value=shRT.texture;
function shadows(){const c=boat.position,l=U.uL.value;shCam.position.set(c.x+l.x*80,c.y+9+l.y*80,c.z+l.z*80);shCam.up.set(0,1,0);shCam.lookAt(c.x,c.y+9,c.z);shCam.updateMatrixWorld();U.uShM.value.multiplyMatrices(shCam.projectionMatrix,shCam.matrixWorldInverse);
  U.uSh.value=null;scene.overrideMaterial=shMat;R.setRenderTarget(shRT);R.setClearColor(0xffffff,1);R.clear();R.render(scene,shCam);scene.overrideMaterial=null;U.uSh.value=shRT.texture;R.setClearColor(0,1)}

/* ---------- Size, with quality that steps down on slow phones ---------- */
let W=1,H=1,qual=1;
let rot=false,touch=matchMedia('(pointer:coarse)').matches;const at2=e=>rot?[e.clientY,innerWidth-e.clientX]:[e.clientX,e.clientY],BASE=()=>W<H?58:44;
function size(){const iw=innerWidth,ih=innerHeight,S=$('stage');rot=touch&&ih>iw&&iw<600;W=rot?ih:iw;H=rot?iw:ih;S.style.width=W+'px';S.style.height=H+'px';S.style.transform=rot?`translateX(${iw}px) rotate(90deg)`:'';S.classList.toggle('touch',touch);const pr=Math.min(devicePixelRatio||1,2)*qual;R.setPixelRatio(pr);R.setSize(W,H,false);const w=Math.floor(W*pr),h=Math.floor(H*pr);rt.setSize(w,h);const th=clamp(Math.min(W,H)/520,.85,1.35)*pr*.95;post.material.uniforms.px.value.set(th/w,th/h);post.material.uniforms.asp.value=W/H;LINE.uRes.value.set(w,h);LINE.uPx.value=th*1.25;cam.aspect=W/H;cam.fov=BASE();cam.updateProjectionMatrix();spM.uniforms.uAsp.value=W/H;spM.uniforms.uH.value=h/(2*Math.tan(cam.fov*D2R/2))}
addEventListener('resize',size);

/* ---------- Waves: one list drives both the drawn sea and the boat. ---------- */
const WAVES=[ // length m, height calm, height storm, direction it runs (deg, same frame as the wind)
  [92,.25,2.2,-52],[61,.18,1.25,-26],[43,.12,1.0,-71],[29,.08,.62,-38],[19,.10,.40,-8],[12.5,.07,.22,-96],[7.5,.045,.10,-60]
].map(([L,a,b,d])=>{const k=2*Math.PI/L;return{k,a,b,w:Math.sqrt(9.8*k),x:Math.sin(d*D2R),z:-Math.cos(d*D2R),q:.85}});
/* Real shadows: the ship is drawn from the sun into a depth picture that ship, sails and sea all look up. */
const SHADOW=`uniform sampler2D uSh;uniform mat4 uShM;
float sh1(vec2 u,float z){return step(z,dot(texture2D(uSh,u),vec4(1.,1./255.,1./65025.,0.)));}
float shade(vec3 w){vec3 q=(uShM*vec4(w,1.)).xyz*.5+.5;if(q.x<.01||q.x>.99||q.y<.01||q.y>.99||q.z>1.)return 1.;float z=q.z-.004;vec2 e=vec2(1.1/1024.,0.);
 return smoothstep(.2,.8,(sh1(q.xy,z)*2.+sh1(q.xy+e,z)+sh1(q.xy-e,z)+sh1(q.xy+e.yx,z)+sh1(q.xy-e.yx,z))/6.);}`;
const f=n=>{const s=String(+n.toFixed(6));return/[.e]/.test(s)?s:s+'.0'};
const U={uT:{value:0},uSea:{value:0},uBig:{value:[0,1,2].map(()=>new THREE.Vector4())},uBigD:{value:[0,1,2].map(()=>new THREE.Vector2(1,0))},
  uL:{value:new THREE.Vector3(.5,.6,.4).normalize()},uTop:{value:new THREE.Color()},uHor:{value:new THREE.Color()},
  uSL:{value:new THREE.Color()},uSM:{value:new THREE.Color()},uSD:{value:new THREE.Color()},uCl:{value:new THREE.Color()},uCs:{value:new THREE.Color()},
  uSunC:{value:new THREE.Color()},uG1:{value:new THREE.Color()},uG2:{value:new THREE.Color()},uG3:{value:new THREE.Color()},uCm:{value:new THREE.Color()},uGl:{value:0},uAmb:{value:new THREE.Color()},uSunD:{value:new THREE.Vector3(0,.2,-1)},uSunV:{value:1},uStorm:{value:0},uLamp:{value:0},uShM:{value:new THREE.Matrix4()},uSh:{value:null},uNight:{value:0},uHaze:{value:2000},uBoat:{value:new THREE.Vector4()},uRiv:{value:[0,1].map(()=>new THREE.Vector3())},uCum:{value:0},uSpd:{value:0}};
const WGLSL=`
uniform float uT,uSea;uniform vec4 uBig[3];uniform vec2 uBigD[3];
// returns displacement; sl = slope, cr = how sharp the crest is
vec3 wave(vec2 p,float far,out vec2 sl,out float cr){
  vec3 o=vec3(0.);sl=vec2(0.);cr=0.;float a,t,s,c;vec2 d;
  ${WAVES.map((w,i)=>`d=vec2(${f(w.x)},${f(w.z)});a=mix(${f(w.a)},${f(w.b)},uSea)*exp(-far*${f(w.k*.012)});t=${f(w.k)}*dot(d,p)-${f(w.w)}*uT+${f(i*1.7)};s=sin(t);c=cos(t);
  o.xz-=d*(a*${f(w.q)}*s);o.y+=a*c;sl-=d*(a*${f(w.k)}*s);cr+=a*${f(w.k)}*c;`).join('\n  ')}
  for(int i=0;i<3;i++){vec4 B=uBig[i];if(B.z>.01){vec2 D=uBigD[i],r=p-B.xy;float x=dot(r,D),w=x>0.?22.:38.,u=x/w,v=dot(r,vec2(-D.y,D.x))/150.;
    a=B.z*exp(-u*u-v*v);o.y+=a;sl+=D*(-2.*u/w*a);o.xz+=D*(a*.35*exp(-u*u));cr+=min(a,7.)*.055*smoothstep(-.55,.05,u)*exp(-u*u*1.6)*(.75+.25*sin(dot(r,vec2(-D.y,D.x))*.11));}}
  return o;}
float h1(vec2 p){p=fract(p*vec2(.1031,.1137));p+=dot(p,p.yx+33.33);return fract((p.x+p.y)*p.x);}
float ns(vec2 p){vec2 i=floor(p),q=fract(p);q=q*q*(3.-2.*q);return mix(mix(h1(i),h1(i+vec2(1,0)),q.x),mix(h1(i+vec2(0,1)),h1(i+vec2(1,1)),q.x),q.y);}`;
function waveAt(x,z){let o={x:0,y:0,z:0},S=U.uSea.value,T=U.uT.value;
  WAVES.forEach((w,i)=>{const a=mix(w.a,w.b,S),t=w.k*(w.x*x+w.z*z)-w.w*T+i*1.7,s=Math.sin(t);o.x-=w.x*a*w.q*s;o.z-=w.z*a*w.q*s;o.y+=a*Math.cos(t)});
  for(let i=0;i<3;i++){const B=U.uBig.value[i],d=U.uBigD.value[i];if(B.z>.01){const rx=x-B.x,rz=z-B.y,l=rx*d.x+rz*d.y,u=l/(l>0?22:38),v=(-rx*d.y+rz*d.x)/150,a=B.z*Math.exp(-u*u-v*v),h=a*.35*Math.exp(-u*u);o.y+=a;o.x+=d.x*h;o.z+=d.y*h}}
  return o}

/* ---------- Renderer. Colour goes in RGB, an object number in alpha; a second pass inks where the number changes. ---------- */
let R;try{R=new THREE.WebGLRenderer({canvas:$('c'),antialias:false,powerPreference:'high-performance'})}catch(e){$('title').hidden=true;$('fail').hidden=false;throw e}
R.outputColorSpace=THREE.LinearSRGBColorSpace;R.autoClear=false;THREE.ColorManagement.enabled=false;
const scene=new THREE.Scene(),over=new THREE.Scene(),cam=new THREE.PerspectiveCamera(50,1,.5,9000);
const rt=new THREE.WebGLRenderTarget(4,4,{samples:4,minFilter:THREE.LinearFilter,magFilter:THREE.LinearFilter,generateMipmaps:false,depthTexture:new THREE.DepthTexture(4,4,THREE.UnsignedIntType)});
const mat=(vs,fs,o={})=>{const u=Object.assign({},U,o.uniforms);delete o.uniforms;return new THREE.ShaderMaterial(Object.assign({uniforms:u,vertexShader:vs,fragmentShader:fs,blending:THREE.NoBlending,side:THREE.DoubleSide},o))};

const seaMat=mat(WGLSL+`
varying vec2 vP;varying vec3 vW;
void main(){vec4 w=modelMatrix*vec4(position,1.);vP=w.xz;float far=distance(w.xz,cameraPosition.xz);vec2 s;float c;
  vec3 o=wave(vP,far*.5,s,c);vW=vec3(w.x,0.,w.z)+o*smoothstep(2600.,900.,far);gl_Position=projectionMatrix*viewMatrix*vec4(vW,1.);}`,
WGLSL+`
varying vec2 vP;varying vec3 vW;uniform vec3 uL,uSL,uSM,uSD,uHor,uTop,uSunC,uSunD;uniform float uHaze,uSpd,uSunV,uStorm,uNight;uniform vec4 uBoat;uniform vec3 uRiv[2];`+SHADOW+`
float st(float e,float x){float w=fwidth(x)*.75+1e-4;return smoothstep(e-w,e+w,x);}
void main(){float d=distance(vW,cameraPosition);vec2 sl;float cr;wave(vP,d*1.5,sl,cr);
  float n1=ns(vP*.35+uT*.12),n2=ns(vP*vec2(.09,.16)-uT*.05),n3=ns(vP*1.1-uT*.3);
  float near=exp(-d/260.),mid=exp(-d/700.);
  sl+=(vec2(n1,n3)-.5)*.16*near;
  float lit=-dot(sl,normalize(uL.xz))/(.10+.20*uSea);
  float hgt=vW.y/(1.+4.*uSea);
  float x=lit+hgt*.35+(n2-.5)*.5;
  vec3 col=uSM;
  col=mix(col,uSD,st(.42,-x)*mix(.0,1.,mid));
  col=mix(col,uSL,st(.62,x)*mix(.15,1.,mid));
  vec3 v=normalize(cameraPosition-vW);
  // sky mirrored at low angles, in the sky's own colours
  vec3 nn=normalize(vec3(-sl.x,1.,-sl.y));float fr=pow(1.-max(dot(nn,v),0.),4.);col=mix(col,mix(uHor,uTop,.45),fr*.34*(1.-uStorm*.5));
  // sun shining through the tops of waves that stand between it and you
  float thru=max(dot(-v.xz,uSunD.xz),0.)*uSunV;col=mix(col,mix(uSL,uSunC,.35),st(.55,hgt*.9+cr*.8+(n2-.5)*.4)*thru*.75*mid);
  // the ship's shadow
  col=mix(col,uSD*.86,(1.-shade(vW))*.72);
  // the distant boats: a shadow away from the sun, and their dark reflection in broken bars, as long on the page as the ship is tall
  for(int i=0;i<2;i++)if(uRiv[i].z>.5){vec2 r=vP-uRiv[i].xy,a=-normalize(uL.xz),D=uRiv[i].xy-cameraPosition.xz,g=vP-cameraPosition.xz;float t=dot(r,a),q=abs(dot(r,vec2(-a.y,a.x)));
   col=mix(col,uSD*.62,step(q+n2*2.,6.5-t*.17)*step(-4.,t)*(1.-uStorm*.6)*(1.-uNight));
   float L=length(D);vec2 b=D/L;float s=dot(g,b);if(s>20.){float dn=cameraPosition.y*(L/s-1.),x=dot(g,vec2(-b.y,b.x))*L/s,wd=mix(9.5,3.,smoothstep(0.,17.,dn));
    float bar=ns(vec2(dn*1.25-uT*.22,x*.07+float(i)*9.));col=mix(col,mix(uSD*.30,vec3(.05,.07,.10),.5),step(abs(x)+(bar-.5)*9.,wd)*step(-.4,dn)*step(dn,17.)*step(.30+dn*.022,bar)*(1.-.5*uStorm));}}
  // pen lines: short scalloped strokes with little peaks, thinning to nothing at each end
  float pen=0.;for(int i=0;i<3;i++){float k=i==0?.30:i==1?.115:.042,q=float(i)*.21;vec2 a=vec2(sin(.42+q),-cos(.42+q)),b=vec2(-a.y,a.x);float u=dot(vP+sl*2.5,a)*k,v=dot(vP+sl*2.5,b)*k;
   u+=(ns(vec2(v*.45,u*.35)+q*9.)-.5)*1.7+uT*.05;float row=floor(u);float hh=h1(vec2(row,float(i)+3.));
   float ph=v*1.15+hh*17.+ns(vec2(v*.8,row))*1.6;float jag=abs(fract(ph*.55+.25*ns(vec2(v*3.,row)))*2.-1.);float y=fract(u)-.36-mix(.26*abs(sin(ph)),.42*jag,smoothstep(.35,.9,uSea))*(.5+hh);
   float seg=ns(vec2(v*.30+hh*50.,row*7.3+uT*.03));float wd=smoothstep(.48,.80,seg+uSea*.17);float fy=length(vec2(dFdx(dot(vP,a)),dFdy(dot(vP,a))))*k+1e-5;
   float ln=1.-smoothstep(fy*(.25+1.0*wd),fy*(1.0+1.1*wd),abs(y));pen=max(pen,ln*smoothstep(.02,.10,wd)*(1.-smoothstep(.10,.22,fy)));}
  col=mix(col,vec3(.04,.08,.12),pen*.90);
  // short strokes of light
  float stroke=ns(vec2(vP.x*.10+vP.y*.03,vP.y*.75)+uT*vec2(.05,.22));col=mix(col,uSL,st(.83,stroke)*near*(1.-uSea*.6));
  // the sun's road: a warm sheen broken into shards
  vec3 rr=reflect(-v,normalize(vec3(-sl.x*1.5+(n3-.5)*.10,1.,-sl.y*1.5+(n1-.5)*.10)));float g=dot(rr,normalize(uSunD));
  float az=dot(normalize(-v.xz),normalize(uSunD.xz));
  col=mix(col,uSunC,smoothstep(.72,.99,az)*uSunV*.34*smoothstep(0.,160.,d));
  col=mix(col,min(uSunC*1.12,vec3(1.)),st(.962,g+(n3-.5)*.02)*uSunV*.95);
  float fo=0.;
  // breaking crests
  float n4=ns(vP*2.3+sl*2.);float brk=cr*(.8+.30*uSea)+(n1-.5)*.20+(n3-.5)*.15+(n4-.5)*.12*near;
  fo=max(fo,st(.40,brk)*step(.12,uSea)*(1.-st(.50,ns(vP*vec2(.20,.13)+sl*2.)*.7+n3*.3)*step(.3,uSea)*.999));
  float fl=st(.80-.04*uSea-.065*smoothstep(8.,17.,uSpd),ns(vec2(vP.x*1.15,vP.y*.20))*.75+ns(vec2(vP.x*2.7,vP.y*.5)+5.)*.30);fo=max(fo,fl*near*smoothstep(5.,13.,uSpd)*.9);
  // lace: branching white veins that run down from each crest and thin out in the trough
  vec2 fp=vP+vec2(n3,n1)*2.2+sl*3.;float v1=1.-abs(2.*ns(fp*vec2(.30,.42))-1.),v2=1.-abs(2.*ns(fp*vec2(.85,.62)+11.)-1.),zn=smoothstep(.02,.40,brk)*smoothstep(.35,.8,uSea);
  fo=max(fo,max(st(1.-.17*zn,v1),st(1.-.15*zn,v2)*near)*step(.02,zn)*mix(near,1.,.6));
  // foam round the hull
  vec2 b=vP-uBoat.xy;b=vec2(b.x*uBoat.w+b.y*uBoat.z,-b.x*uBoat.z+b.y*uBoat.w);
  float e=length(b/vec2(3.4,12.2));fo=max(fo,1.-st(1.0+(n3*.55+n1*.35)*clamp(uSpd/11.,.1,1.6)*(b.y<0.?.55:.9),e));
  col=mix(col,mix(vec3(1.),uSunC,.45)*mix(.80,1.,shade(vW+vec3(0.,.1,0.)))*mix(1.,.96,uStorm),fo);
  float hz=1.-exp(-d/uHaze);col=mix(col,mix(mix(uSM,uHor,.55),uSunC,smoothstep(.9,1.,az)*uSunV*.6),clamp(hz*1.05,0.,.85));
  gl_FragColor=vec4(col,.02+.26*log(1.+d)/9.+fo*.065*mix(near,mid,.35));}`);
{const N=170,M=220,p=[],ix=[];for(let i=0;i<=N;i++){const r=i?1.1*(Math.pow(1.0482,i)-1)/.0482*.9:0;for(let j=0;j<=M;j++){const a=j/M*2*Math.PI;p.push(Math.cos(a)*r,0,Math.sin(a)*r)}}
 for(let i=0;i<N;i++)for(let j=0;j<M;j++){const a=i*(M+1)+j,b=a+M+1;ix.push(a,b,a+1,b,b+1,a+1)}
 const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(p,3));g.setIndex(ix);var sea=new THREE.Mesh(g,seaMat);sea.frustumCulled=false;scene.add(sea)}

/* One triangle that covers the whole screen. Two triangles would meet along the diagonal, and some graphics cards draw a dotted line there. */
const FULL=new THREE.BufferGeometry();FULL.setAttribute('position',new THREE.Float32BufferAttribute([-1,-1,0,3,-1,0,-1,3,0],3));FULL.setAttribute('uv',new THREE.Float32BufferAttribute([0,0,2,0,0,2],2));
const sky=new THREE.Mesh(FULL,mat(`varying vec2 q;void main(){q=position.xy;gl_Position=vec4(position.xy,.99999,1.);}`,
`varying vec2 q;uniform mat4 uInv;uniform vec3 uTop,uHor,uCl,uCs,uSunC,uSunD;uniform vec3 uG1,uG2,uG3,uCm;uniform float uSunV,uStorm,uT,uNight,uCum,uGl;`+WGLSL.slice(WGLSL.indexOf('float h1'))+`
// Fair-weather clouds, each one its own: a row of billows on a flat base, with smaller ones heaped on top. They drift, the billows swell and roll, and every cloud slowly gathers and thins.
// a: bearing, already moved by the drift. n: places round the sky. size: how big. base: how high it floats. amt: how much cloud there is. sun: which side is lit.
// returns x: inside, y: ink, z: the shaded side
vec4 heap(float a,float y,float n,float size,float base,float sd,float amt,float sun,float w){float s=6.2831853/n,u=a/s;vec4 o=vec4(0.);if(y<base*.8-w||y>base+size*1.35)return o;
 for(int j=-1;j<=1;j++){float c=floor(u)+float(j),m=mod(c,n);vec3 h=vec3(h1(vec2(m+1.,sd)),h1(vec2(m+37.,sd+4.)),h1(vec2(m+71.,sd+9.)));
  float grow=smoothstep(.0,.30,amt*1.25-h.x*.95);if(grow<.2)continue;
  float S=size*mix(.55,1.,h.z)*sqrt(grow),X=(a-(c+.5+(h.y-.5)*.75)*s)/S,Y=(y-base*(.88+.24*h.y))/S,L=1.25+.75*h.y;if(abs(X)>L+.7||Y>1.35||Y<-.12)continue;
  float dm=9.,lit=9.,cu=0.,e1=w/S;
  for(int i=0;i<9;i++){float f=float(i);vec3 g=vec3(h1(vec2(f+3.,m+sd)),h1(vec2(f+19.,m+sd*2.)),h1(vec2(f+43.,m+sd*3.)));float life=uT*(.03+.03*g.x)+g.y*6.28,R;vec2 p;
   if(i<5){float k=f/2.-1.;R=L*(.33-.15*k*k)*(.88+.30*g.x);p=vec2(k*L*.80+(g.y-.5)*.12,R*.34);}
   else if(i<8){float k=f-6.;R=.24+.13*g.x;p=vec2(k*L*.30+(g.y-.5)*.24+(h.x-.5)*.45,.38+.14*g.z);}
   else{R=.20+.10*g.x;p=vec2((g.y-.5)*.34+(h.x-.5)*.45,.64+.14*g.z);}
   R*=1.+.05*sin(life);p+=vec2(.05*sin(life*.7+2.),.045*sin(life+1.));
   vec2 q=vec2(X,Y)-p;float r=length(q);if(r>R+.22)continue;float an=atan(q.y,q.x),rag=.89+.11*abs(sin(an*(3.+floor(g.z*2.))+g.y*6.+uT*.03*(g.x-.5)+.5*sin(an*3.+g.x*9.)));
   dm=min(dm,r-R*rag);lit=min(lit,length(q-vec2(.13*sun,.12))-R*rag*1.02);
   float t=an-(.35+1.5*g.y);cu=max(cu,(1.-smoothstep(e1*.4,e1*1.2,abs(r-R*(rag-.10))))*step(0.,t)*step(t,.55+.8*g.z));}
  float flo=.045*sin(X*3.1+h.x*9.)+.02*sin(X*9.+h.y*20.)+.16*smoothstep(.62,1.15,abs(X)/L);dm=max(dm,flo-Y);
  float in_=1.-smoothstep(-e1*.5,e1*.5,dm),ink=max((1.-smoothstep(e1*.45,e1*1.3,abs(dm+e1*.5)))*step(dm,e1*1.5),cu*step(dm,-e1*2.5)),sh=in_*step(0.,lit);
  o=mix(o,vec4(1.,ink,sh,clamp(Y+.06*sin(X*2.3+h.y*9.),0.,1.)),max(in_,ink));}
 return o;}
float fb(vec2 p){return ns(p)*.5+ns(p*2.03+7.)*.27+ns(p*4.1+3.)*.15+ns(p*8.3)*.08;}
void main(){vec4 a=uInv*vec4(q,1.,1.);vec3 d=normalize(a.xyz/a.w-cameraPosition);float y=max(d.y,0.),px=max(fwidth(d.y),1e-5);vec3 s=normalize(uSunD); // px: one pixel, measured here because inside an if some graphics cards get it wrong and draw stray lines

 float k=acos(clamp(dot(d,s),-1.,1.)),w=fwidth(k)+1e-4;vec2 sp=vec2(atan(d.z,d.x),y);
 vec3 c=mix(uHor,uTop,smoothstep(0.,.50,pow(y,.8)));
vec2 p=d.xz/(d.y+.13);p=mat2(.82,-.57,.57,.82)*p;p+=vec2(uT*.022,uT*.007);
 // dawn and dusk: five colours laid over each other like washes, lowest and warmest under the sun, pink and blue on the far side
 if(uGl>.01){float side=dot(normalize(d.xz),normalize(s.xz))*.5+.5,a1=ns(p*.75+vec2(uT*.004,3.)),a2=ns(p*1.9+11.);float h=(y+(ns(d.xz*2.6+y*5.)-.5)*.10+(a2-.5)*.035)*mix(1.7,.92,side);
  vec3 g=mix(uHor,uG3,smoothstep(.015,.095,h));g=mix(g,uG2,smoothstep(.07,.19,h));g=mix(g,uG1,smoothstep(.16,.30,h));g=mix(g,uTop,smoothstep(.27,.52,h));
  g=mix(g,uG2,smoothstep(.56,.80,a1)*.42*smoothstep(.08,.2,y));g=mix(g,uG3,smoothstep(.60,.82,a2)*.30*side*smoothstep(.05,.14,y)*(1.-smoothstep(.3,.6,y)));
  c=mix(c,g,uGl);}
 // warmth gathers round the sun and along the horizon beneath it
 float az=max(dot(normalize(d.xz),normalize(s.xz)),0.);c=mix(c,mix(uHor,uSunC,.55),pow(az,5.)*exp(-y*4.5)*.75*uSunV);c=mix(c,uSunC,exp(-k*3.6)*.55*uSunV);
 // rays
 vec2 e=vec2(dot(d,normalize(cross(s,vec3(0.,1.,0.)))),d.y-s.y);float an=atan(e.y,e.x);float ray=smoothstep(.38,.72,ns(vec2(an*5.+uT*.02,3.))*.6+ns(vec2(an*13.-uT*.03,8.))*.4);c=mix(c,uSunC,ray*exp(-k*2.4)*.50*uGl*step(0.,e.y)*uSunV*smoothstep(.05,.16,k));
 // the sun, painted before every cloud so they pass in front of it, with a glow that fades out evenly
 c=mix(c,mix(uSunC,vec3(1.),.35),(exp(-pow(k/.13,1.3))*.62)*uSunV);{float r=.050;c=mix(c,mix(vec3(1.,.985,.90),uSunC*vec3(1.08,1.06,1.02),uGl*.80),(1.-smoothstep(r-w*1.5,r+w*1.5,k))*uSunV);}
 float gate=smoothstep(.0,.05,y);vec3 bk;
 {vec3 cool=mix(uTop,mix(uTop,uCs,.75),exp(-y*4.)+.15*sin(sp.x));cool=mix(cool,c,max(uGl,smoothstep(.30,.0,k)*uSunV));bk=mix(c,cool,mix(.55,1.,gate));
  if(uNight>.01){vec2 g=vec2(atan(d.z,d.x)*38.,d.y*46.),gi=floor(g);float hs=h1(gi+3.);vec2 of=fract(g)-.5-(vec2(h1(gi+9.),h1(gi+21.))-.5)*.7;cool=mix(cool,vec3(1.,.97,.86),step(.80,hs)*(1.-smoothstep(.03,.075,length(of)*(1.4-hs*.6)))*uNight*smoothstep(.05,.2,y)*step(.058,k));}
  c=mix(c,cool,mix(.55,1.,gate));}
 // the high clouds: the same round clouds further back, flatter and paler the higher they float, and lit from below when the sun is low
 if(uStorm<.99&&d.y>.12){float cv=1.-smoothstep(.15,.85,uStorm),sn=dot(d.xz,vec2(-s.z,s.x))>0.?-1.:1.;vec3 lo=mix(mix(uCl,uHor,.25),mix(uCl,uSunC,.35),uGl),hi=mix(mix(uCl,uCs,.16),mix(uCl,mix(uCm,uCs,.45),.80),uGl),ln=mix(mix(vec3(.10,.10,.14),uTop,.35),uCs*.45,uGl*.7);lo=mix(lo,uSunC,exp(-k*3.)*.5*uSunV);
  for(int i=0;i<4;i++){float f=float(i);vec4 A=i<1?heap(sp.x+uT*.0010+.4,y*1.7,17.,.105,.41,13.1,.62,sn,px*1.7):i<2?heap(sp.x+uT*.0016+2.3,y*1.9,11.,.170,.64,17.7,.66,sn,px*1.9):i<3?heap(sp.x+uT*.0024+4.1,y*2.1,8.,.250,.99,22.4,.66,sn,px*2.1):heap(sp.x+uT*.0032+1.2,y*2.2,6.,.330,1.52,27.9,.70,sn,px*2.2);
   vec3 g=mix(lo,hi,smoothstep(.02,.75,A.w));g=mix(g,hi,A.z*.6);c=mix(c,mix(g,bk,.34-.05*f),A.x*cv);c=mix(c,mix(ln,bk,.45-.08*f),A.y*cv);}}
 // the round clouds in three rows: the far ones small and slow over the horizon, the near ones big, higher up and quicker
 if(y<.62&&uStorm<.99&&d.y>-.01){float amt=.52+.48*uCum,cv=1.-smoothstep(.15,.85,uStorm),big=mix(.62,1.,uCum),sn=dot(d.xz,vec2(-s.z,s.x))>0.?-1.:1.;
  vec3 cu=mix(mix(uCl,vec3(.99,.83,.69)*uCl,.72),uHor,.10),ln=mix(vec3(.10,.10,.14),uHor,.10),sd=mix(cu*vec3(.90,.84,.90),uCs,.22);cu=mix(cu,mix(uCl,uSunC,.30),uGl);sd=mix(sd,mix(uCm,uCs,.42),uGl);ln=mix(ln,uCs*.40,uGl*.7);
  vec4 A=heap(sp.x+uT*.0012,y,30.,.085*big,.016,2.,amt+.15,sn,px),B=heap(sp.x+uT*.0030+1.,y,17.,.125*big,.042,5.6,amt*.82,sn,px),C=heap(sp.x+uT*.0062+2.,y,9.,.185*big,.135,8.3,amt*uCum*.70,sn,px);
  c=mix(c,mix(mix(cu,sd,A.z),uHor,.38),A.x*cv);c=mix(c,mix(ln,uHor,.42),A.y*cv);
  c=mix(c,mix(mix(cu,sd,B.z),uHor,.14),B.x*cv);c=mix(c,mix(ln,uHor,.15),B.y*cv);c=mix(c,mix(cu,sd,C.z),C.x*cv);c=mix(c,ln,C.y*cv);}
 // the storm keeps the same torn edges, in four greys that roll over
 if(uStorm>.01){vec2 z=d.xz/(d.y+.16)*.75+vec2(uT*.034,uT*.014);float m=fb(z*vec2(.8,1.5)+fb(z*1.3+uT*.004)*1.1)+(ns(z*vec2(9.,17.))-.5)*.06;float f2=fwidth(m)+.022;
  vec3 g=mix(uTop*.78,uTop*1.12,smoothstep(.42-f2,.42+f2,m));g=mix(g,uCs*1.05,smoothstep(.52-f2,.52+f2,m));g=mix(g,uCl*.95,smoothstep(.62-f2,.62+f2,m));g=mix(g,mix(uHor,vec3(1.,.90,.62),.6),smoothstep(.45,.98,az)*exp(-pow((y-.17)/.15,2.))*smoothstep(.40,.66,m)*(1.-uNight)*.85);c=mix(c,g,uStorm*mix(.35,1.,smoothstep(.0,.14,y)));}
 gl_FragColor=vec4(c,.92);}`,{depthWrite:false,uniforms:{uInv:{value:new THREE.Matrix4()}}}));
sky.frustumCulled=false;sky.renderOrder=5; // last of the solid things, so only the sky you can see is painted
scene.add(sky);

/* Everything far off sinks behind the horizon with distance, as on the real, round sea. So land, towns and ships rise into view and never pop up. */
const TV=`attribute vec3 color;attribute float aId;varying vec3 vC,vN,vW,vO;varying float vI;
void main(){vC=color;vI=aId;vO=position*vec3(length(modelMatrix[0].xyz),length(modelMatrix[1].xyz),length(modelMatrix[2].xyz));vec4 w=modelMatrix*vec4(position,1.);vW=w.xyz;vN=mat3(modelMatrix)*normal;gl_Position=projectionMatrix*viewMatrix*w;}`;
const toon=mat(TV,`varying vec3 vC,vN,vW;varying float vI;uniform vec3 uL,uSunC,uAmb,uHor;uniform float uHaze;${SHADOW}
void main(){vec3 n=normalize(vN);if(!gl_FrontFacing)n=-n;float l=dot(n,uL),w=fwidth(l)+.01;l=smoothstep(.12-w,.12+w,l)*shade(vW+n*.12);
 vec3 c=vC*mix(uAmb,uSunC,l);float f=1.-exp(-distance(vW,cameraPosition)/uHaze);
 gl_FragColor=vec4(mix(c,uHor,f*.92),mix(mix(vI,.56,.85*smoothstep(260.,900.,distance(vW,cameraPosition))),.87,f*.85));}`);
/* Hills and mountains, drawn as an inked page: the rock is split into tall leaning blocks, each lit or shaded as one flat plane,
   with broken pen lines in the cracks, solid black in the deepest shade and surf at the foot. Distance takes the lines away first, then the colour.
   When the light goes they go with it, to near black at night. Their id sits next to the sky's, so they get a softer line than ships. */
const ROCK=`
vec3 h3(vec3 p){p=fract(p*vec3(.1031,.1030,.0973));p+=dot(p,p.yxz+33.33);return fract((p.xxy+p.yxx)*p.zyx);}
// nearest block: gives its number and how far it is to the crack
float block(vec3 p,out vec3 id){vec3 b=floor(p),q=fract(p);float a=9.,e=9.;id=b;for(int x=-1;x<=1;x++)for(int y=-1;y<=1;y++)for(int z=-1;z<=1;z++){vec3 g=vec3(float(x),float(y),float(z)),o=g+.12+.76*h3(b+g)-q;float d=dot(o,o);if(d<a){e=a;a=d;id=b+g;}else if(d<e)e=d;}return sqrt(e)-sqrt(a);}`;
const landOf=()=>mat(TV.replace('vN=mat3(modelMatrix)*normal','vec3 s2=vec3(dot(modelMatrix[0],modelMatrix[0]),dot(modelMatrix[1],modelMatrix[1]),dot(modelMatrix[2],modelMatrix[2]));vN=mat3(modelMatrix)*(normal/s2)'),`varying vec3 vC,vN,vW,vO;varying float vI;uniform vec3 uL,uSunC,uAmb,uHor,uTop,uSunD,uCs;uniform float uHaze,uSn,uFace,uSunV,uStorm,uNight,uSea;uniform vec3 uLo,uHi;${WGLSL.slice(WGLSL.indexOf('float h1'))}${ROCK}
void main(){if(vW.y<-3.)discard;vec3 n=normalize(vN);float d=distance(vW,cameraPosition),px=length(fwidth(vO))*.7,far=1.-exp(-d/uHaze);
 float rag=ns(vO.xz*.09+vO.y*.07)-.5,wob=ns(vO.xy*.05+vO.z*.04)-.5;
 vec3 L=normalize(vec3(.80,.36,.40*uFace)),p=vO+vec3(wob,rag,-wob)*9.;p.x+=p.y*.30;p.z-=p.y*.22;
 vec3 id,id2;float e=block(p*vec3(1.,.36,1.)/38.,id)*38.,e2=9.;vec3 k=h3(id+7.);
 float l=dot(normalize(n+(k-.5)*vec3(1.05,.55,1.05)*(1.+.5*step(2.5,vC.r))),L),keep=k.z;
 if(d<1000.){e2=block(p*vec3(1.,.30,1.)/13.+3.7,id2)*13.;vec3 k2=h3(id2+3.);l+=(k2.x-.5)*.22*smoothstep(1000.,500.,d);keep=k2.y;}
 float w=fwidth(dot(n,L))*.6+.006,lit=step(.40,l),mid=step(.08,l),deep=1.-step(-.20,l);
 float dark=step(2.5,vC.r)*step(vC.r,4.);vec3 stone=uHi*mix(1.,.62,dark);
 vec3 cool=mix(uAmb,uTop,.25);vec3 c=stone*mix(cool*.50,mix(cool*.78,uSunC,.30)*.80,mid);c=mix(c,stone*uSunC*(1.-.30*uStorm),lit);
 // hatching: where shade meets solid black, the black breaks up into strokes
 float ha=ns(vec2(dot(p.xz,vec2(.7,.7))*.55,p.y*.10));float blk=step(l+(ha-.5)*.34,-.14)*(1.-smoothstep(700.,1900.,d)*.7);c=mix(c,stone*.17,blk*.92);
 // cracks: strong ones between blocks, thinner broken ones inside them
 float br=ns(vO.xy*.11+vO.z*.13),bold=1.-smoothstep(px*.55+.25*k.x,px*1.35+.25*k.x+.05,e*.5);bold*=smoothstep(.34,.42,br*.8+k.y*.34)*(1.-smoothstep(600.,1700.,d));
 float fine=(1.-smoothstep(px*.30,px*1.05,e2*.5))*step(.58,br*.5+keep*.5)*(1.-smoothstep(450.,1000.,d));
 // grass where it can hold on: gentle ground low down, with rock breaking through
 float edge=16.+vC.b*52.+rag*16.-vC.g*12.,flatish=smoothstep(.40,.44,n.y+rag*.16+(k.y-.5)*.16);float gr=(1.-step(edge,vW.y))*flatish*step(.16,k.y)*(1.-dark);
 float gl=step(.36,dot(n,L)+rag*.10);vec3 grass=uLo*mix(cool*.62,uSunC,gl);c=mix(c,grass,gr);bold*=1.-gr*.75;fine*=1.-gr;
 // snow lies in the gullies and on the ledges, with thin lines down the fall of the slope
 float se=vC.r*330.+rag*40.-vC.g*70.-(n.y-.45)*70.+(k.x-.5)*60.,sn=step(se,vW.y)*step(vC.r,1.5)*uSn*step(.10,n.y+(k.y-.5)*.25);
 float sl=ns(vec2(dot(vO.xz,vec2(.8,-.6))*.16,vO.y*.022+3.)),fall=(1.-smoothstep(.012,.030,abs(sl-.5)))*step(.5,ns(vO.xy*vec2(.05,.12)))*(1.-smoothstep(500.,1100.,d));
 c=mix(c,mix(mix(uAmb,uTop,.45)*.92,mix(vec3(1.),uSunC,.6)*.97,step(.30,dot(n,L)+rag*.12)),sn);bold*=1.-sn*.8;fine=mix(fine,fall*.8,sn);
 vec3 ink=vec3(.075,.075,.085);c=mix(c,ink,clamp(max(bold,fine*.85),0.,1.)*.92);
 // wet dark rock at the waterline, then surf
 c=mix(c,stone*.24,step(vW.y,5.+rag*5.)*.85);c=mix(c,mix(vec3(1.),uSunC,.45)*.96,step(vW.y,1.6+3.2*uSea+rag*(3.+4.*uSea)+wob*3.)*(1.-smoothstep(900.,1500.,d)));
 vec3 v=normalize(vW-cameraPosition);float az=pow(max(dot(normalize(v.xz),normalize(uSunD.xz)),0.),4.)*uSunV;
 vec3 air=mix(uTop*.80,uHor*uTop,.35);air=mix(air,uHor*uSunC*.72,az*.35);air=mix(air,uCs*.72,uStorm*.7);
 float f=min(far*.92,.80);f=mix(f,1.,smoothstep(1700.,2700.,d)*.6);c=mix(c,air,f);
 // dusk, then night: a dark cut-out against the sky, the far ones a shade lighter
 float dk=max(uNight,.50*(1.-smoothstep(.10,.27,uSunD.y)));c=mix(c,mix(vec3(.022,.032,.070),uTop*.42,far*.8)+vec3(.020,.028,.045)*lit*(1.-far),dk*.96);
 // the outline fades with distance, so land rises over the horizon as a pale shape and not as a black dash
 gl_FragColor=vec4(c,mix(mix(.835+.006*sn*(1.-dk),.872,f),.92,smoothstep(1300.,2100.,d)));}`,{uniforms:{uLo:{value:new THREE.Color()},uHi:{value:new THREE.Color()},uSn:{value:1},uFace:{value:1}}});
const startMat=landOf(),coastMat=landOf(),endMat=landOf();startMat.uniforms.uFace.value=-1; // the first peaks are seen from the other side

/* Let a piece of land come out of the mist or sink back into it: o from 0 (gone) to 1 (solid). It stays where it is; only the air in front of it changes. */
function mist(m,o){const t=o<1;if(m.transparent!=t){m.transparent=t;m.blending=t?THREE.CustomBlending:THREE.NoBlending;m.blendSrc=THREE.ConstantAlphaFactor;m.blendDst=THREE.OneMinusConstantAlphaFactor}
  if(m.twin)m.twin.visible=t;m.blendAlpha=o;m.blendSrcAlpha=o>.7?THREE.OneFactor:THREE.ZeroFactor;m.blendDstAlpha=o>.7?THREE.ZeroFactor:THREE.OneFactor}
/* Gives every piece of land in o a twin that only marks how near it is, drawn first while the piece is in the mist. Without it the far slopes shine through the near ones. */
function twins(o){const L=[];o.traverse(m=>{if(m.isMesh&&!m.hasTwin&&[startMat,coastMat,endMat,townMat,townLamp,...LANDS].includes(m.material))L.push(m)});
  for(const m of L){m.hasTwin=true;const k=m.material.twin??=Object.assign(mat(TV,'varying vec3 vW;void main(){if(vW.y<-3.)discard;gl_FragColor=vec4(0.);}'),{colorWrite:false,transparent:true,visible:false}),t=new THREE.Mesh(m.geometry,k);t.hasTwin=true;t.renderOrder=4.4;m.renderOrder=4.5;m.add(t)}}
const LANDS=[];
const lampMat=mat(TV,`varying vec3 vC,vN,vW;varying float vI;uniform vec3 uHor,uAmb;uniform float uLamp,uHaze;
void main(){float f=1.-exp(-distance(vW,cameraPosition)/uHaze);gl_FragColor=vec4(mix(mix(vC*uAmb*1.2,vec3(1.,.83,.42),uLamp),uHor,f*.8*(1.-uLamp*.7)),mix(mix(vI,.56,.85*smoothstep(260.,900.,distance(vW,cameraPosition))),.87,f*.85));}`);
/* A town belongs to the land it stands on: the same light, the same shade, the same haze and the same dusk as the rock and grass, with muted paint and a pen line round roofs and gables.
   lamp: the windows. Their id slot holds a number for each window, so only some of them light up in the evening. */
const townOf=lamp=>mat(TV,`varying vec3 vC,vN,vW,vO;varying float vI;uniform vec3 uL,uSunC,uAmb,uHor,uTop,uCs,uSunD;uniform float uHaze,uLamp,uSunV,uNight,uStorm;
void main(){vec3 n=normalize(vN);if(!gl_FrontFacing)n=-n;float d=distance(vW,cameraPosition),far=1.-exp(-d/uHaze),l=dot(n,normalize(vec3(.80,.36,.40))),lit=step(.36,l),mid=step(.02,l);
 vec3 paint=mix(vC,vec3(dot(vC,vec3(.3,.55,.15)))*vec3(1.,.95,.86),.26)*.74,cool=mix(uAmb,uTop,.25);
 // with the sun low behind the town, the fronts are in their own shade
 float back=smoothstep(.1,.7,-uSunD.z)*(1.-smoothstep(.25,.6,uSunD.y))*step(.3,n.z)*.55;
 vec3 c=paint*mix(cool*.50,mix(cool*.78,uSunC,.30)*.80,mid);c=mix(c,paint*uSunC*(1.-.30*uStorm),lit*(1.-back));
 vec3 v=normalize(vW-cameraPosition);float az=pow(max(dot(normalize(v.xz),normalize(uSunD.xz)),0.),4.)*uSunV;
 vec3 air=mix(uTop*.80,uHor*uTop,.35);air=mix(air,uHor*uSunC*.72,az*.35);air=mix(air,uCs*.72,uStorm*.7);
 float f=min(far*.92,.80);f=mix(f,1.,smoothstep(1700.,2700.,d)*.6);c=mix(c,air,f);
 float dk=max(uNight,.50*(1.-smoothstep(.10,.27,uSunD.y)));c=mix(c,mix(vec3(.030,.040,.080),uTop*.42,far*.8)+paint*vec3(.070,.080,.115)*(.5+lit),dk*.93);
 ${lamp?'float on=step(vI,.62*smoothstep(.15,.9,uLamp));c=mix(c,mix(vec3(.80,.46,.20),vec3(.98,.74,.38),vI*1.6)*(1.-f*.45),on);':''}
 gl_FragColor=vec4(c,mix(mix(${lamp?'.862':'.830+clamp(vI-.4,0.,.42)*.125'},.872,f),.92,smoothstep(1300.,2100.,d)));}`);
/* The boat's own wood and paint. vK: along the plank, across the planks, and what it is:
   0 plain, 1 the hull, 2 deck, 3 upright boards, 4 boards laid lengthwise, 5 a spar. The seams are drawn here, soft-edged, and fade out before they get too fine to draw. */
const shipMat=mat(TV.replace('attribute vec3 color;','attribute vec3 color,wood;varying vec3 vK;').replace('vC=color;','vC=color;vK=wood;'),`varying vec3 vC,vN,vW,vO,vK;varying float vI;uniform vec3 uL,uSunC,uAmb,uHor;uniform float uHaze;${SHADOW}${WGLSL.slice(WGLSL.indexOf('float h1'))}
float line(float x){float w=fwidth(x);return(1.-smoothstep(w*.45,w*1.5,.5-abs(fract(x)-.5)))*(1.-smoothstep(.22,.5,w));}
void main(){vec3 n=normalize(vN);if(!gl_FrontFacing)n=-n;float l=dot(n,uL),w=fwidth(l)+.01;l=smoothstep(.12-w,.12+w,l)*shade(vW+n*.12);
 vec3 c=vC;float k=vK.z,a,b,oil=1.;
 if(k>.5){if(k<1.5){a=vK.x;b=vK.y;oil=step(10.,b);b=oil>.5?(b-10.)*1.5:b;}else if(k<2.5){a=vO.z;b=vO.x/.26;}else if(k<3.5){a=vO.y;b=(vO.x+vO.z)/.34;}else if(k<4.5){a=vO.x+vO.z;b=vO.y/.25;}else{a=vO.y;b=vO.x*3.;}
  float i=floor(b),L=k<2.5?3.3:9.,x=a/L+h1(vec2(i+3.,7.)),j=h1(vec2(i+20.,floor(x)+31.)),wb=fwidth(b),near=1.-smoothstep(.10,.40,wb);
  float grain=ns(vec2(a*1.1+i*7.,b*8.))*.6+ns(vec2(a*3.+i*3.,b*21.))*.4,seam=k>4.5?0.:line(b),butt=k<2.5?line(x)*near:0.;
  if(oil>.5){c*=(.87+.24*j)*mix(1.,.86+.28*grain,near);c*=1.+.12*smoothstep(.55,.9,fract(b))*near;c*=1.-.58*max(seam,butt*.8);
   float q=(fract(x)-.5)*L;if(k<2.5)c*=1.-.26*(1.-smoothstep(.022,.045+fwidth(a),length(vec2(abs(abs(q)-L*.5+.16),(abs(fract(b)-.5)-.22)*.3))))*near;}
  else{c*=.975+.04*j;c*=1.-(b>6.?.20:.30)*max(seam,butt*.7);if(b>6.){float run=ns(vec2(a*2.6,b*.5+4.))*smoothstep(8.8,6.,b);c=mix(c,c*vec3(.70,.74,.62),.55*smoothstep(.34,.70,run));}else c*=.86+.26*ns(vec2(a*1.3,b*1.7));}}
 c*=mix(uAmb,uSunC,l);float d=distance(vW,cameraPosition),f=1.-exp(-d/uHaze);
 gl_FragColor=vec4(mix(c,uHor,f*.92),mix(mix(vI,.56,.85*smoothstep(260.,900.,d)),.87,f*.85));}`);
/* Window glass: the sky or the sea mirrored in it, a dark cabin with a curtain behind, a lamp lit in the evening. vK: place in the pane, and a number for each pane. */
const glassMat=mat(TV.replace('attribute vec3 color;','attribute vec3 color,wood;varying vec3 vK;').replace('vC=color;','vC=color;vK=wood;'),`varying vec3 vC,vN,vW,vK;varying float vI;uniform vec3 uL,uSunC,uAmb,uHor,uTop,uSM,uSunD;uniform float uHaze,uLamp,uSunV,uT;
void main(){vec3 n=normalize(vN),v=normalize(vW-cameraPosition);if(dot(n,v)>0.)n=-n;vec3 r=reflect(v,n);vec2 q=vK.xy;
 vec3 sky=mix(uHor,uTop,smoothstep(0.,.55,r.y));sky=mix(uSM,sky,smoothstep(-.06,.02,r.y));sky*=.92;
 float cur=max(smoothstep(.70,.72,q.y+.03*sin(q.x*26.)),step(.80,abs(q.x-.5)*2.+.06*sin(q.y*9.+vK.z)))*.8;
 vec3 room=mix(vec3(.07,.075,.10),vC*vec3(1.05,.92,.74)*.62*mix(uAmb,uSunC,.4),cur);
 float warm=1.-smoothstep(.0,.85,length(q-vec2(.5,.38)));vec3 lamp=mix(vec3(.72,.34,.12),vec3(1.,.80,.42),warm)*(.94+.06*sin(uT*5.+vK.z*9.)*sin(uT*3.1))*mix(1.,.72,cur);room=mix(room,lamp,uLamp);
 float fr=.30+.62*pow(1.-abs(dot(n,v)),2.5);vec3 c=mix(room,sky,fr*(1.-.72*uLamp));
 // two slanting glints that slide over the pane as the boat moves
 float g=fract(q.x*.8+q.y*.55+(r.x+r.z)*.9+r.y*1.6),w=fwidth(q.x)*1.2+.01,gl=(smoothstep(.30-w,.30+w,g)-smoothstep(.44-w,.44+w,g))+(smoothstep(.50-w,.50+w,g)-smoothstep(.55-w,.55+w,g));
 c=mix(c,mix(sky,vec3(1.),.55),gl*.55*(1.-uLamp*.8));c+=uSunC*pow(max(dot(r,normalize(uSunD)),0.),90.)*uSunV*1.2;
 float d=distance(vW,cameraPosition),f=1.-exp(-d/uHaze);gl_FragColor=vec4(mix(min(c,1.),uHor,f*.8*(1.-uLamp*.7)),mix(mix(vI,.56,.85*smoothstep(260.,900.,d)),.87,f*.85));}`);
const townMat=townOf(false),townLamp=townOf(true);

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
  uSunC:{value:new THREE.Color()},uAmb:{value:new THREE.Color()},uSunD:{value:new THREE.Vector3(0,.2,-1)},uSunV:{value:1},uStorm:{value:0},uLamp:{value:0},uShM:{value:new THREE.Matrix4()},uSh:{value:null},uNight:{value:0},uHaze:{value:2000},uBoat:{value:new THREE.Vector4()},uSpd:{value:0}};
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
const rt=new THREE.WebGLRenderTarget(4,4,{samples:4,minFilter:THREE.LinearFilter,magFilter:THREE.LinearFilter,generateMipmaps:false});
const mat=(vs,fs,o={})=>{const u=Object.assign({},U,o.uniforms);delete o.uniforms;return new THREE.ShaderMaterial(Object.assign({uniforms:u,vertexShader:vs,fragmentShader:fs,blending:THREE.NoBlending,side:THREE.DoubleSide},o))};

const seaMat=mat(WGLSL+`
varying vec2 vP;varying vec3 vW;
void main(){vec4 w=modelMatrix*vec4(position,1.);vP=w.xz;float far=distance(w.xz,cameraPosition.xz);vec2 s;float c;
  vec3 o=wave(vP,far*.5,s,c);vW=vec3(w.x,0.,w.z)+o*smoothstep(2600.,900.,far);gl_Position=projectionMatrix*viewMatrix*vec4(vW,1.);}`,
WGLSL+`
varying vec2 vP;varying vec3 vW;uniform vec3 uL,uSL,uSM,uSD,uHor,uTop,uSunC,uSunD;uniform float uHaze,uSpd,uSunV,uStorm;uniform vec4 uBoat;`+SHADOW+`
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

const sky=new THREE.Mesh(new THREE.PlaneGeometry(2,2),mat(`varying vec2 q;void main(){q=position.xy;gl_Position=vec4(position.xy,.99999,1.);}`,
`varying vec2 q;uniform mat4 uInv;uniform vec3 uTop,uHor,uCl,uCs,uSunC,uSunD;uniform float uSunV,uStorm,uT,uNight;`+WGLSL.slice(WGLSL.indexOf('float h1'))+`
float fb(vec2 p){return ns(p)*.5+ns(p*2.03+7.)*.27+ns(p*4.1+3.)*.15+ns(p*8.3)*.08;}
void main(){vec4 a=uInv*vec4(q,1.,1.);vec3 d=normalize(a.xyz/a.w-cameraPosition);float y=max(d.y,0.);vec3 s=normalize(uSunD);
 float k=acos(clamp(dot(d,s),-1.,1.)),w=fwidth(k)+1e-4;vec2 sp=vec2(atan(d.z,d.x),y);
 vec3 c=mix(uHor,uTop,smoothstep(0.,.50,pow(y,.8)));
 // warmth gathers round the sun and along the horizon beneath it
 float az=max(dot(normalize(d.xz),normalize(s.xz)),0.);c=mix(c,mix(uHor,uSunC,.55),pow(az,5.)*exp(-y*4.5)*.75*uSunV);c=mix(c,uSunC,exp(-k*3.6)*.55*uSunV);
 // rays
 vec2 e=vec2(dot(d,normalize(cross(s,vec3(0.,1.,0.)))),d.y-s.y);float an=atan(e.y,e.x);float ray=smoothstep(.50,.62,ns(vec2(an*5.+uT*.02,3.))*.6+ns(vec2(an*13.-uT*.03,8.))*.4);c=mix(c,uSunC,ray*exp(-k*2.4)*.0*uSunV*smoothstep(.05,.16,k));
 // torn cloud: two flat colours with a ragged edge, combed across the sky toward one far point
 vec2 p=d.xz/(d.y+.13);p=mat2(.82,-.57,.57,.82)*p;p+=vec2(uT*.010,uT*.003);
 float n=fb(p*vec2(.62,2.1)+ns(p*vec2(.8,1.2))*.9)+(ns(p*vec2(5.,13.))-.5)*.085+(ns(p*vec2(13.,29.))-.5)*.040;float fw=fwidth(n)*.8+.0015;
 float gate=smoothstep(.0,.05,y);float cl=smoothstep(.485-fw,.485+fw,n+(1.-gate)*.0);
 vec3 warm=mix(uCl,uHor,exp(-y*5.)*.6);warm=mix(warm,uSunC,exp(-k*2.6)*.6*uSunV);vec3 cool=mix(uTop,mix(uTop,uCs,.75),exp(-y*4.)+.15*sin(sp.x));
 if(uNight>.01){vec2 g=vec2(atan(d.z,d.x)*38.,d.y*46.),gi=floor(g);float hs=h1(gi+3.);vec2 of=fract(g)-.5-(vec2(h1(gi+9.),h1(gi+21.))-.5)*.7;cool=mix(cool,vec3(1.,.97,.86),step(.80,hs)*(1.-smoothstep(.03,.075,length(of)*(1.4-hs*.6)))*uNight*smoothstep(.05,.2,y));}
 vec3 day=mix(cool,warm,cl);c=mix(c,day,mix(.55,1.,gate));
 // the storm keeps the same torn edges, in four greys that roll over
 if(uStorm>.01){vec2 z=d.xz/(d.y+.16)*.75+vec2(uT*.034,uT*.014);float m=fb(z*vec2(.8,1.5)+fb(z*1.3+uT*.01)*1.1)+(ns(z*vec2(9.,17.))-.5)*.06;float f2=fwidth(m)+.022;
  vec3 g=mix(uTop*.78,uTop*1.12,smoothstep(.42-f2,.42+f2,m));g=mix(g,uCs*1.05,smoothstep(.52-f2,.52+f2,m));g=mix(g,uCl*.95,smoothstep(.62-f2,.62+f2,m));g=mix(g,mix(uHor,vec3(1.,.90,.62),.6),smoothstep(.45,.98,az)*exp(-pow((y-.17)/.15,2.))*smoothstep(.40,.66,m)*(1.-uNight)*.85);c=mix(c,g,uStorm*mix(.35,1.,smoothstep(.0,.14,y)));}
 float r=.050;c=mix(c,mix(uSunC,vec3(1.),.35),(1.-smoothstep(.085-w,.085+w,k))*.40*uSunV);c=mix(c,vec3(1.,.985,.90),(1.-smoothstep(r-w,r+w,k))*uSunV);
 gl_FragColor=vec4(c,.92);}`,{depthWrite:false,uniforms:{uInv:{value:new THREE.Matrix4()}}}));
sky.frustumCulled=false;sky.renderOrder=-10;scene.add(sky);

const TV=`attribute vec3 color;attribute float aId;varying vec3 vC,vN,vW;varying float vI;
void main(){vC=color;vI=aId;vec4 w=modelMatrix*vec4(position,1.);vW=w.xyz;vN=mat3(modelMatrix)*normal;gl_Position=projectionMatrix*viewMatrix*w;}`;
const toon=mat(TV,`varying vec3 vC,vN,vW;varying float vI;uniform vec3 uL,uSunC,uAmb,uHor;uniform float uHaze;${SHADOW}
void main(){vec3 n=normalize(vN);if(!gl_FrontFacing)n=-n;float l=dot(n,uL),w=fwidth(l)+.01;l=smoothstep(.12-w,.12+w,l)*shade(vW+n*.12);
 vec3 c=vC*mix(uAmb,uSunC,l);float f=1.-exp(-distance(vW,cameraPosition)/uHaze);
 gl_FragColor=vec4(mix(c,uHor,f*.92),mix(mix(vI,.56,.85*smoothstep(260.,900.,distance(vW,cameraPosition))),.87,f*.85));}`);
/* Hills and mountains: one flat tone in the light, one in the shade, pen lines in the gullies, and cooler, simpler colour with distance.
   When the light goes they go with it, to near black at night. Their id sits next to the sky's, so they get a softer line than ships. */
const landOf=()=>mat(TV.replace('vN=mat3(modelMatrix)*normal','vec3 s2=vec3(dot(modelMatrix[0],modelMatrix[0]),dot(modelMatrix[1],modelMatrix[1]),dot(modelMatrix[2],modelMatrix[2]));vN=mat3(modelMatrix)*(normal/s2)'),`varying vec3 vC,vN,vW;varying float vI;uniform vec3 uL,uSunC,uAmb,uHor,uTop,uSunD,uCs;uniform float uHaze,uSn,uFace,uSunV,uStorm,uNight;uniform vec3 uLo,uHi;${WGLSL.slice(WGLSL.indexOf('float h1'))}
void main(){if(vW.y<-3.)discard;vec3 n=normalize(vN);float d=distance(vW,cameraPosition),rag=ns(vW.xz*.09+vW.y*.07)-.5;
 // the light comes a little from the side, so there is always a lit plane and a shaded one
 vec3 L=normalize(vec3(.80,.36,.40*uFace));float l=dot(n,L)+rag*.05,w=fwidth(l)*.7+.008,lit=smoothstep(.37-w,.37+w,l);
 float far=1.-exp(-d/uHaze);
 // grass at the foot, bare rock above, snow in the high places
 float edge=26.+vC.b*60.+rag*10.-vC.g*14.,fw=fwidth(vW.y-edge)*.8+.3,rock=smoothstep(-fw,fw,vW.y-edge);
 vec3 stone=uHi*vec3(.78,.78,.86),grass=uLo*vec3(.80,.90,.74),c=mix(grass,stone,rock);
 float se=vC.r*430.+rag*18.-vC.g*18.,sw=fwidth(vW.y-se)*.8+.3,sn=smoothstep(-sw,sw,vW.y-se)*rock*uSn;c=mix(c,vec3(.93,.95,.98),sn);
 c=mix(c,stone*.62,1.-smoothstep(3.,4.,vW.y+rag*3.));
 vec3 shade=c*mix(mix(uAmb,uTop,.35)*.78,mix(uAmb,vec3(.78,.80,.94),.5)*.92,sn),sun=c*uSunC*.94;c=mix(shade,sun,lit*(1.-.55*uStorm));
 // pen lines, fading out with distance
 float gw=fwidth(vC.g)*1.1+.01,pen=smoothstep(.52-gw,.52+gw,vC.g)*(1.-smoothstep(500.,1500.,d));c=mix(c,shade*.52,pen*.8);
 vec3 v=normalize(vW-cameraPosition);float az=pow(max(dot(normalize(v.xz),normalize(uSunD.xz)),0.),4.)*uSunV;
 vec3 air=mix(uTop*.80,uHor*uTop,.35);air=mix(air,uHor*uSunC*.72,az*.35);air=mix(air,uCs*.72,uStorm*.7);
 float f=min(far*.95+.10*exp(-max(vW.y,0.)/30.)*smoothstep(200.,900.,d),.78);c=mix(c,air,f);
 // dusk, then night: a dark cut-out against the sky, the far ones a shade lighter
 float dark=max(uNight,.55*(1.-smoothstep(.10,.27,uSunD.y)));c=mix(c,mix(vec3(.022,.032,.070),uTop*.42,far*.8)+vec3(.020,.028,.045)*lit*(1.-far),dark*.96);
 gl_FragColor=vec4(c,mix(.835+.006*sn*(1.-dark),.872,f));}`,{uniforms:{uLo:{value:new THREE.Color()},uHi:{value:new THREE.Color()},uSn:{value:1},uFace:{value:1}}});
const startMat=landOf(),coastMat=landOf(),endMat=landOf();startMat.uniforms.uFace.value=-1; // the first peaks are seen from the other side

const lampMat=mat(TV,`varying vec3 vC,vN,vW;varying float vI;uniform vec3 uHor,uAmb;uniform float uLamp,uHaze;
void main(){float f=1.-exp(-distance(vW,cameraPosition)/uHaze);gl_FragColor=vec4(mix(mix(vC*uAmb*1.2,vec3(1.,.83,.42),uLamp),uHor,f*.8*(1.-uLamp*.7)),mix(mix(vI,.56,.85*smoothstep(260.,900.,distance(vW,cameraPosition))),.87,f*.85));}`);
/* A harbour seen from outside: roofs and walls melt into one skyline, two flat tones deep, with lamps coming on. */
const townOf=lamp=>mat(TV,`varying vec3 vC,vN,vW;varying float vI;uniform vec3 uL,uSunC,uAmb,uHor,uTop,uCs,uSunD;uniform float uHaze,uLamp,uSunV,uNight;
void main(){vec3 n=normalize(vN);if(!gl_FrontFacing)n=-n;float d=distance(vW,cameraPosition),l=smoothstep(.10,.14,dot(n,uL));
 vec3 air=mix(uHor,uTop,.34),deep=mix(uTop,uAmb,.5)*.62,c=mix(deep,vC*mix(uAmb,uSunC,l),.34);c=mix(c,mix(deep,vC,.3)*uSunC*1.15,l*.30);
 float f=1.-exp(-d/(uHaze*.8));f=clamp(f+.42*exp(-max(vW.y,0.)/9.),0.,.93);c=mix(c,air,f)*(1.-.62*uNight);
 ${lamp?'c=mix(c*.93,vec3(1.,.84,.46),uLamp*(1.-f*.5));':''}gl_FragColor=vec4(c,.852);}`);
const townMat=townOf(false),townLamp=townOf(true);

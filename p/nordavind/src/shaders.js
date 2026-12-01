// Wave math is mirrored by wh() in renderer.js; change both together.
export const VS = `#version 300 es
in vec2 p; void main(){ gl_Position = vec4(p, 0., 1.); }`;

export const FS = `#version 300 es
precision highp float;
uniform vec2 uRes, uLOn;
uniform float uTime, uStorm, uFlash, uFoam, uFrame, uExpo;
uniform int uMode;
uniform float uGrainSize,uDitherStrength,uHaze;
uniform vec3 uCamPos, uCamF, uCamR, uCamU, uFg, uBg;
uniform vec3 uL1a, uL1b, uGlow;   // boat light (from, to), deck glow (x, strength, z)
uniform vec3 uPal[20];        // 4 material ramps x 5 levels: water, sky, sand, vegetation
uniform vec4 uIsl[2];         // islands: centre x, centre z, radius, height
uniform vec3 uSun;
uniform float uDay, uDusk, uClear;
uniform vec3 uMoon;
uniform vec2 uSet;
uniform vec4 uBeacon,uHull;
uniform vec2 uBeaconDir;
uniform float uRain;          // cloud and rain strength 0..1, independent of daylight
out vec4 outColor;

float hash21(vec2 p){ p = fract(p*vec2(123.34, 456.21)); p += dot(p, p+45.32); return fract(p.x*p.y); }
float vnoise(vec2 p){
  vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f);
  float a = hash21(i), b = hash21(i+vec2(1,0)), c = hash21(i+vec2(0,1)), d = hash21(i+vec2(1,1));
  return mix(mix(a,b,f.x), mix(c,d,f.x), f.y);
}
float fbm(vec2 p){ float v = 0., a = .5; for(int i=0;i<4;i++){ v += a*vnoise(p); p = p*2.03+vec2(1.7,9.2); a *= .5; } return v; }
float ign(vec2 p){ return fract(52.9829189*fract(dot(p, vec2(0.06711056, 0.00583715)))); }
float bayer2(vec2 a){ a = floor(a); return fract(a.x/2. + a.y*a.y*.75); }
float bayer4(vec2 a){ return bayer2(.5*a)*.25 + bayer2(a); }
float bayer8(vec2 a){ return bayer4(.5*a)*.25 + bayer2(a); }

// Sum of peaked sines travelling toward +z (toward the camera).
// fp = pixel footprint in world units, used to fade octaves that would alias.
float waves(vec2 p, float fp, out vec2 g){
  float h = 0.; g = vec2(0.);
  float amp = .85*uStorm, k = .28;
  for(int i=0;i<7;i++){
    float fi = float(i);
    float ang = 1.5708 + sin(fi*2.39)*.9;
    vec2 d = vec2(cos(ang), sin(ang));
    float w = sqrt(9.8*k);
    float ph = dot(d, p)*k - uTime*w*.6 + fi*1.3;
    float lod = 1. - smoothstep(1., 2.5, fp*k);
    float e = exp(sin(ph) - 1.);
    h += amp*lod*e;
    g += amp*lod*e*cos(ph)*k*d;
    amp *= .6; k *= 1.42;
  }
  float crest=exp(-pow((p.x-uSet.x)/3.,2.))*uSet.y;
  h+=crest;g.x+=crest*(-2.*(p.x-uSet.x)/9.);
  return h;
}

float sky(vec3 rd){
  float y=max(rd.y,.002);
  vec2 q=rd.xz/(y+.04)*.08+vec2(uTime*.012,uTime*.004);
  float c=fbm(q);
  float band=smoothstep(.38,.72,c);
  float v=.0015+.009*band+.004*fbm(q*2.3+5.)*band;
  v+=.002*exp(-y*25.);
  v+=uFlash*(.10+.75*band);
  return v;
}

// A small brightness ramp gives sky and sea comparable pixel contrast.
// Dense shadow levels retain dim cloud detail without white night-sky speckles.
vec3 ditherColor(vec3 color,float threshold){
  color=clamp(color,0.,1.);
  float value=max(color.r,max(color.g,color.b));
  float lo=0.,hi=.055;
  if(value>.055){lo=.055;hi=.18;}
  if(value>.18){lo=.18;hi=.4;}
  if(value>.4){lo=.4;hi=.7;}
  if(value>.7){lo=.7;hi=1.;}
  float level=mix(lo,hi,step(threshold,(value-lo)/(hi-lo)));
  return color*(level/max(value,.0001));
}
float cumulus(vec3 rd){
  // Soft flat base with lumpy tops, on a distant cloud layer.
  vec2 q=vec2(rd.x/max(-rd.z,.15),rd.y)*vec2(7.,18.);
  q.x+=uTime*.007;
  float lumps=fbm(q*1.35+vec2(8.,2.));
  float base=smoothstep(.022,.039,rd.y);
  float top=1.-smoothstep(.055,.13,rd.y-.032*vnoise(vec2(q.x*1.7,3.)));
  return smoothstep(.48,.62,lumps)*base*top;
}
vec3 clearSky(vec3 rd){
  float y=max(rd.y,0.), sd=dot(rd,uSun), md=dot(rd,uMoon);
  float horizon=exp(-y*12.);
  vec3 daytime=mix(vec3(.20,.47,.75),vec3(.68,.84,.89),horizon);
  float clouds=cumulus(rd);
  vec3 cloudColor=mix(vec3(.72,.81,.85),vec3(.98,.97,.88),smoothstep(.2,.75,vnoise(rd.xz*28.+y*50.)));
  daytime=mix(daytime,cloudColor,clouds);
  vec3 night=mix(vec3(.012,.019,.043),vec3(.032,.049,.078),horizon);
  vec3 color=mix(night,daytime,uDay);
  // Amber below, rose above: strongest around the rising or setting sun.
  float sunSide=exp(-pow((rd.x-uSun.x)/.6,2.));
  float band=exp(-y*8.);
  vec3 sunset=mix(vec3(.42,.29,.25),vec3(.77,.51,.28),exp(-y*24.));
  color=mix(color,sunset,uDusk*band*(.5+.45*sunSide));
  color=mix(color,vec3(1.,.74,.41),clouds*uDusk*.55);
  float sunDisk=1.-smoothstep(.00027,.00038,1.-sd);
  float sunGlow=pow(max(sd,0.),110.);
  float sunVisible=smoothstep(-.04,.005,uSun.y)*(1.-clouds*.9);
  color+=vec3(1.,.54,.22)*sunGlow*.23*sunVisible;
  color=mix(color,mix(vec3(1.,.92,.65),vec3(1.,.67,.31),uDusk),sunDisk*sunVisible);
  // Sparse, stable angular star field, softened away close to the horizon.
  vec2 coord=vec2(atan(rd.x,-rd.z),asin(clamp(rd.y,-1.,1.)))*210.;
  vec2 cell=floor(coord), within=fract(coord)-.5;
  float seed=hash21(cell+vec2(17.,43.));
  float star=step(.97,seed)*(1.-smoothstep(.07,.23,length(within)))*smoothstep(.014,.06,y);
  color+=vec3(.65,.73,.85)*star*pow(1.-uDay,3.);
  // A small gibbous moon with subdued crater shading.
  float moonRadius=.016, moonDist=sqrt(max(0.,2.*(1.-md)));
  float moon=1.-smoothstep(moonRadius-.001,moonRadius+.001,moonDist);
  float crater=.82+.15*vnoise(rd.xy*530.)+.03*vnoise(rd.xy*1100.);
  float moonLight=1.-smoothstep(-.007,.006,rd.x-uMoon.x-.006);
  vec3 moonColor=vec3(.91,.92,.83)*crater*mix(.20,1.,moonLight);
  color+=vec3(.11,.14,.2)*pow(max(md,0.),1800.)*(1.-uDay);
  color=mix(color,moonColor,moon*pow(1.-uDay,2.));
  color+=uFlash*.15;
  return color;
}

// lit circle on the water where a light points
float spotL(vec3 p, vec3 n, vec3 rf, vec3 a, vec3 b, float rad){
  float sp = 1. - smoothstep(rad*.35, rad, length(p.xz - b.xz));
  vec3 toL = normalize(a - p);
  return sp*(.1 + .45*max(dot(n, toL), 0.)) + sp*.25*pow(max(dot(rf, toL), 0.), 8.);
}
// light cone through the rain: closest approach between the view ray and the segment a->b
float beamL(vec3 ro, vec3 rd, vec3 a, vec3 b, float tHit, float r0, float r1, float i0, float i1){
  vec3 sv = b - a, w = ro - a;
  float bb = dot(rd, sv), cc = dot(sv, sv), dd = dot(rd, w), ee = dot(sv, w);
  float D = cc - bb*bb;
  float tc = D > 1e-5 ? clamp((ee - bb*dd)/D, 0., 1.) : 0.;
  vec3 q = a + sv*tc;
  float sc = max(dot(q - ro, rd), 0.);
  float dist = length(ro + rd*sc - q);
  float r = mix(r0, r1, tc);
  return sc < tHit ? (1. - smoothstep(r*.15, r, dist))*mix(i0, i1, tc) : 0.;
}

float beaconSweep(vec3 p){
  vec2 delta=p.xz-uBeacon.xz;
  float range=max(length(delta),.001);
  return smoothstep(.975,.998,abs(dot(delta/range,uBeaconDir)));
}
float beaconFalloff(vec3 p){return uBeacon.w/(1.+pow(length(p.xz-uBeacon.xz)/170.,2.));}

// daytime sky: gradient, sun, and flat-bottomed cumulus lit from the sun side
float skyT(vec3 rd){
  float y = rd.y;
  float v = mix(mix(.66, .12, smoothstep(0., .22, y)), .5, uRain*.65);
  float sd = max(dot(rd, uSun), 0.);
  v += (.35*pow(sd, 16.) + .15*pow(sd, 4.))*(1. - uRain);
  if(sd > .9994 && uRain < .5) v = 1.2;
  vec2 q = rd.xz/(max(y, 0.) + .06)*.035 + vec2(uTime*.004, uTime*.002);
  float c = fbm(q*1.3)*.7 + fbm(q*3.1 + 7.)*.3;
  vec2 qs = q + uSun.xz*.03;
  float cs = fbm(qs*1.3)*.7 + fbm(qs*3.1 + 7.)*.3;
  float cov = smoothstep(.5 - .3*uRain, .66 - .25*uRain, c)*smoothstep(0., .03, y)*(1. - smoothstep(.3 + .4*uRain, .6 + .4*uRain, y));
  float cv = mix(.62 - .3*uRain, 1.05 - .38*uRain, clamp(.5 + (c - cs)*5., 0., 1.));
  return mix(v, cv, cov);
}
// island = paraboloid cap y = H(1 - d^2/R^2); returns the entry distance or -1
float islT(vec3 ro, vec3 rd, vec4 is){
  vec2 O = ro.xz - is.xy, D = rd.xz;
  float k = is.w/(is.z*is.z);
  float a = k*dot(D, D), b = 2.*k*dot(O, D) + rd.y, c = ro.y - is.w + k*dot(O, O);
  float disc = b*b - 4.*a*c;
  if(disc < 0. || a < 1e-9) return -1.;
  float t = (-b - sqrt(disc))/(2.*a);
  if(t < 0. || ro.y + rd.y*t < -.2) return -1.;
  return t;
}

void main(){
  vec2 fc = gl_FragCoord.xy, uv = (fc - .5*uRes)/uRes.y;
  vec3 ro = uCamPos, rd = normalize(uv.x*uCamR + uv.y*uCamU + 1.5*uCamF);
  float pxAng = 1./(1.5*uRes.y), maxH = .85*uStorm*(1.-pow(.6,7.))/.4;
  float vd = 0., vn = 0., hn = 0., tHit = 1e5, water = 0.;
  int mat = 0;
  vec3 p = ro, n = vec3(0,1,0), rf = rd;
  if(rd.y < -.0015){
    water = 1.;
    vec2 g; float h, t = (ro.y - .45*maxH)/(-rd.y);
    for(int i=0;i<5;i++){
      vec3 q = ro + rd*t;
      h = waves(q.xz,t*pxAng/max(-rd.y,.02),g);
      t = (ro.y-h)/(-rd.y);
    }
    t = min(t,3000.); p = ro+rd*t;
    h = waves(p.xz,t*pxAng/max(-rd.y,.02),g);
    tHit=t; hn=h/maxH;
    n=normalize(vec3(-g.x,1.,-g.y)); rf=reflect(rd,n);
    float fres=.04+.96*pow(1.-max(dot(n,-rd),0.),5.);
    vec3 L=normalize(vec3(.25,.3,-1.));
    vn=.02+.07*max(dot(n,L),0.)+.08*fres+.30*pow(max(dot(rf,L),0.),30.);
    float moonSpec=pow(max(dot(rf,uMoon),0.),95.);
    vn+=uClear*.13*moonSpec;
    vn+=.22*smoothstep(.2,.9,uStorm)*smoothstep(.6,1.,hn)+uFlash*(.25+.5*fres+.15*n.y);
    if(uLOn.y>.5) vn+=spotL(p,n,rf,uL1a,uL1b,3.4);
    vn+=uGlow.y*.14*(1.-smoothstep(0.,5.,length(p.xz-uGlow.xz)));
    vn=mix(vn,.09+uFlash*.3,smoothstep(15.,300.,t));
    // The rotating lantern illuminates wave faces, producing a broken moving reflection.
    float sweep=beaconSweep(p);
    vec3 beaconLight=normalize(uBeacon.xyz-p);
    float reflected=pow(max(dot(rf,beaconLight),0.),32.);
    float litWater=beaconFalloff(p)*sweep;
    vn+=litWater*(.12+.42*max(dot(n,beaconLight),0.)+.85*reflected);
    float hullContact=exp(-pow((p.x-uHull.x)/max(.1,uHull.z),6.)-pow((p.z-uHull.y)/uHull.w,2.));
    vn*=1.-.32*hullContact;
    float sg=max(dot(rf,uSun),0.);
    vd=.12+.12*max(dot(n,uSun),0.)+.12*fres+.52*mix(.18,1.,smoothstep(.12,1.,uStorm))*smoothstep(.28,.82,hn);
    vd+=(.85*pow(sg,350.)+.12*pow(sg,25.))*(1.-uRain);
    vd=mix(vd,.44,smoothstep(30.,650.-400.*uRain,t)*.75);
    vd*=1.-.14*uRain;
    vd*=1.-.27*hullContact;
  } else {
    mat=1; vd=skyT(rd); vn=sky(rd);

  }
  // The same islands are intersected in all lighting and weather conditions.
  float ti=1e9; int ii=-1;
  for(int k=0;k<2;k++){float tk=islT(ro,rd,uIsl[k]);if(tk>0.&&tk<ti){ti=tk;ii=k;}}
  if(ii>=0&&ti<tHit){
    vec4 is=uIsl[ii]; vec3 pi=ro+rd*ti;
    float kk=2.*is.w/(is.z*is.z);
    vec3 ni=normalize(vec3(kk*(pi.x-is.x),1.,kk*(pi.z-is.y)));
    float edge=length(pi.xz-is.xy)/is.z;
    mat=edge>.86?2:3;
    vd=.2+.38*max(dot(ni,uSun),0.)+.17*vnoise(pi.xz*.6);
    vn=.012+.045*max(dot(ni,normalize(vec3(.25,.3,-1.))),0.)+uFlash*.25;
    // Lantern spill anchors the tower to its headland; the rotating light sweeps the rock faces.
    vec3 toLantern=normalize(uBeacon.xyz-pi);
    float rockLight=beaconFalloff(pi)*beaconSweep(pi);
    float lanternSpill=uBeacon.w*.18*exp(-length(pi-uBeacon.xyz)/22.);
    vn+=(rockLight*.55+lanternSpill)*(.22+.78*max(dot(ni,toLantern),0.));
    water=0.;tHit=ti;
  }
  float fw=min(fwidth(hn),.05),line=0.;
  if(uFoam>.5&&water>.5){
    float l1=1.-smoothstep(0.,fw*1.2+1e-4,abs(hn-.78));
    float l2=1.-smoothstep(0.,fw*1.2+1e-4,abs(hn-.90));
    line=max(l1,l2)*smoothstep(.2,.8,uStorm)*smoothstep(.45,.6,vnoise(p.xz*vec2(.03,.08)+vec2(0,uTime*.05)))*smoothstep(14.,32.,tHit)*(1.-smoothstep(60.,200.,tHit));
  }
  if(uLOn.y>.5) vn+=beamL(ro,rd,uL1a,uL1b,tHit,.06,1.5,.34,.10);
  float beaconFog=0.;
  if(uBeacon.w>.001){
    vec3 beamEnd=uBeacon.xyz+vec3(uBeaconDir.x*190.,.3-uBeacon.y,uBeaconDir.y*190.);
    vec3 oppositeEnd=uBeacon.xyz+vec3(-uBeaconDir.x*190.,.3-uBeacon.y,-uBeaconDir.y*190.);
    // The cone starts at the width of the lantern, so it survives pixel sampling at its source.
    beaconFog=uBeacon.w*(.60+.40*uRain)*(beamL(ro,rd,uBeacon.xyz,beamEnd,tHit,.56,9.,.80,.065)+beamL(ro,rd,uBeacon.xyz,oppositeEnd,tHit,.56,9.,.80,.065));
    float lampT=max(0.,dot(uBeacon.xyz-ro,rd));
    float lampDistance=length(ro+rd*lampT-uBeacon.xyz);
    if(lampT<tHit)beaconFog+=uBeacon.w*.28*exp(-lampDistance*lampDistance/1.1);
    vn+=beaconFog;
  }
  vec2 grain=floor(fc/uGrainSize);
  float thr;
  if(uMode==0) thr=ign(grain);
  else if(uMode==1) thr=hash21(grain);
  else if(uMode==2) thr=bayer8(grain);
  else thr=hash21(grain+vec2(fract(uFrame*.1234)*917.,fract(uFrame*.377)*533.));
  thr=mix(.5,thr,uDitherStrength);
  float lv=clamp(vd*uExpo,0.,1.)*4.;
  int idx=min(int(floor(lv))+(fract(lv)>thr?1:0),4);
  if(line>.5){idx=4;mat=0;vn=1.;}
  vec3 dayColor=uPal[mat*5+idx];
  vec3 nightColor=mix(uBg,uFg,step(thr,clamp(vn*uExpo,0.,1.)));
  vec3 col=mix(nightColor,dayColor,uDay);
  float horizon=exp(-abs(rd.y)*9.);
  if(mat==1){
    // Subtle cloud silhouettes preserve a clean, dark overcast horizon.
    vec3 nightCloud=mix(uBg,vec3(.047,.052,.060),smoothstep(.0,.012,vn));
    vec3 overcastNight=ditherColor(nightCloud,thr);
    overcastNight=mix(overcastNight,uFg,step(thr,clamp(uFlash*(.18+vn),0.,1.)));
    col=mix(overcastNight,dayColor,uDay);
    vec3 warmCloud=mix(vec3(.46,.31,.36),vec3(.91,.58,.34),horizon);
    col=mix(col,warmCloud,uDusk*(.20+.42*horizon));
    if(uClear>.5)col=clearSky(rd);
    col=mix(col,uFg,step(thr,clamp(beaconFog*uExpo,0.,1.)));
    col=ditherColor(col,thr);
  }else{
    // Low sunlight warms the water, with a broken reflection along the sun bearing.
    float reflection=water*pow(max(dot(rf,uSun),0.),45.)*smoothstep(-.035,.025,uSun.y);
    col=mix(col,col*vec3(1.35,.82,.63)+vec3(.06,.018,.008),uDusk*(.35+.2*horizon));
    col=mix(col,vec3(1.,.60,.29),uDusk*reflection*(.30+.35*uClear));
  }
  // Both sides of the horizon converge on the same dithered air colour.
  // Coverage selects whole pixels, preserving the original pixel-art texture.
  if(mat==1||water>.5){
    float haze=exp(-abs(rd.y+.0015)*95./uHaze);
    vec3 hazeDay=mix(vec3(.39,.46,.41),vec3(.61,.76,.79),uClear);
    vec3 hazeNight=mix(vec3(.035,.039,.046),vec3(.025,.033,.043),uClear);
    vec3 hazeColor=mix(hazeNight,hazeDay,uDay);
    hazeColor=mix(hazeColor,vec3(.81,.48,.30),uDusk*.80);
    hazeColor+=vec3(uFlash*.35);
    col=mix(col,ditherColor(hazeColor,thr),step(fract(thr+.37),haze));
  }
  // A shared set of inks across materials and lighting; rough night remains the reference.
  float luminance=dot(col,vec3(.299,.587,.114));
  float levels=clamp(luminance*(1.+.20*uClear*uDay)+.07*uClear*uDay,0.,1.)*4.;
  float inkLevel=min(4.,floor(levels)+step(thr,fract(levels)));
  vec3 ink=inkLevel<.5?vec3(.035,.052,.046):inkLevel<1.5?vec3(.16,.21,.19):inkLevel<2.5?vec3(.35,.42,.38):inkLevel<3.5?vec3(.61,.66,.58):uFg;
  vec3 sunlitInk=inkLevel<.5?vec3(.025,.075,.10):inkLevel<1.5?vec3(.07,.26,.36):inkLevel<2.5?vec3(.20,.46,.59):inkLevel<3.5?vec3(.53,.74,.79):uFg;
  ink=mix(ink,sunlitInk,uClear*(1.-uDusk*.65));
  ink=mix(ink,ink*vec3(1.18,.96,.77),uDusk*.65);
  col=mix(col,ink,max(uDay,uDusk*.55));
  outColor=vec4(col,1.);
}`;

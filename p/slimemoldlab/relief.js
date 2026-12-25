// Height of the ground, about -1 (deep crack, damp) to 1 (ridge, dry). The engine reads it for growth and the drawing for light, so both see the same cracks.
if (typeof require==='function'&&typeof module!=='undefined') { global.KANTO=require('./kanto.js'); global.NORWAY=require('./norway.js'); }
const RELIEF=(()=>{
  let tone=0; // a number for the plate or stone last asked about, for its colour
  const hash=(i,j)=>{ let h=Math.imul(i,374761393)+Math.imul(j,668265263)|0; h=Math.imul(h^h>>>13,1274126177); return ((h^h>>>16)>>>0)/4294967296; };
  const noise=(x,y)=>{ const i=Math.floor(x), j=Math.floor(y), u=x-i, v=y-j, a=u*u*(3-2*u), b=v*v*(3-2*v), p=hash(i,j), q=hash(i,j+1); return p+(hash(i+1,j)-p)*a+((q+(hash(i+1,j+1)-q)*a)-(p+(hash(i+1,j)-p)*a))*b; };
  const fbm=(x,y,n=4)=>{ let s=0, a=.5; for (let q=0;q<n;q++) { s+=a*noise(x,y); const t=1.6*x-1.2*y+7; y=1.2*x+1.6*y+3; x=t; a*=.5; } return s; };
  const ramp=(a,b,v)=>{ const t=Math.max(0,Math.min(1,(v-a)/(b-a))); return t*t*(3-2*t); };
  // plates with seams between them: scattered centres (u,v), and how far the nearest seam is in millimetres. sx, sy are the usual size
  const PX=new Float64Array(25), PY=new Float64Array(25), PD=new Float64Array(25); let mx=0, my=0;
  function seam(u,v,sx,sy,loose,joined,wide) {
    const i=Math.floor(u), j=Math.floor(v), lo=(1-loose)/2; let d1=9, n=0, low=1; for (let b=-2;b<3;b++) for (let a=-2;a<3;a++) { const px=i+a+lo+loose*hash(i+a,j+b), py=j+b+lo+loose*hash(i+a+91,j+b+37), d=Math.sqrt((px-u)*(px-u)+(py-v)*(py-v)); PX[n]=px; PY[n]=py; PD[n++]=d; if (d<d1) { d1=d; mx=px; my=py; } }
    let near=99; for (let q=0;q<25;q++) { const d=PD[q]; if (d>d1+1.1) continue; const px=PX[q], py=PY[q], dx=px-mx, dy=py-my, l=Math.sqrt(dx*dx+dy*dy); if (l<1e-6||l>2.4) continue; const mm=(d*d-d1*d1)/(2*l)*(Math.abs(dx/l)*sx+Math.abs(dy/l)*sy); if (mm<near) near=mm; if (mm<1.55*wide) low=Math.min(low,Math.max(ramp(.25*wide,1.55*wide,mm),joined?ramp(.70,.82,noise((mx+px)*3.1,(my+py)*3.7))*joined:0)); }
    tone=hash(Math.floor(mx*97),Math.floor(my*89)); return [low,near]; }
  // bark: long plates with deep furrows between them, some grown together, each with a flaky top
  function bark(x,y) {
    const u=x/23+.55*fbm(x*.045,y*.05)+.10*noise(x*.35,y*.35), v=y/9.5+1.5*fbm(x*.028+9,y*.045+4)+.16*noise(x*.3+50,y*.45), [furrow]=seam(u,v,23,9.5,.76,.62,1.0+1.7*noise(x*.05+20,y*.07+8));
    const split=ramp(.05,.0,Math.abs(fbm(x*.045+70,y*.30+30)-.47))*ramp(.45,.6,noise(x*.06+3,y*.06));
    const top=.50+.34*Math.floor(fbm(x*.07+5,y*.24+11)*5+.35*noise(x*.6,y*.9))/5+.12*noise(x*.5,y*1.6);
    return Math.max(-1,-1+(1+top)*furrow-.55*split*furrow); }
  // dried mud: broad plates with curled rims, and finer cracks that do not go all the way down
  function mud(x,y) {
    const a=.5*(noise(x*.42,y*.42)-.5), b=.5*(noise(x*.42+40,y*.42+7)-.5), u=(x+7*fbm(x*.03,y*.03)+2.2*a)/21, v=(y+7*fbm(x*.03+50,y*.03)+2.2*b)/19;
    const [big,mm]=seam(u,v,21,19,.8,0,1.05+1.1*noise(x*.04+3,y*.04+60)), t=tone, [small]=seam(u*2.3+11,v*2.3+4,9.1,8.3,.8,.9,.62); tone=t;
    return -1+big*(1.12+.30*ramp(5.5,1.2,mm)+.20*fbm(x*.2,y*.2)-.62*(1-small)*ramp(.40,.6,noise(x*.05+80,y*.05))); }
  // a dry stone wall: rounded stones in rough courses, soil and moss in the joints
  function stones(x,y) {
    const u=(x+5*fbm(x*.04+6,y*.04))/29, v=(y+4*fbm(x*.035+30,y*.05+8))/17, [f,mm]=seam(u,v,29,17,.78,0,1.5+.9*noise(x*.06+9,y*.06));
    return -1+f*(.95+.62*ramp(0,6.5,mm)+.22*(fbm(x*.13+tone*50,y*.13)-.47)); }
    // a sawn trunk: rings, cracks that open towards the rim, a moist gap and a coat of bark
  const SAWN=[104,66.5,61.5], CRACK=[[.42,0,1.5],[2.05,18,1.0],[2.95,30,.8],[3.9,12,1.1],[4.65,34,.7],[5.6,24,.95],[1.25,38,.7]];
  function rings(x,y) {
    const dx=x-SAWN[0], dy=(y-SAWN[1])*1.03, a=Math.atan2(dy,dx), wob=1+.030*Math.sin(a*2+.8)+.020*Math.sin(a*3+2)+.018*(noise(Math.cos(a)*3+9,Math.sin(a)*3+9)-.5), d=Math.hypot(dx,dy)/wob; tone=d/SAWN[2];
    if (d>61.5) return -.2; if (d>56.6) return ramp(57.6,58.6,d)*(1.0+.5*fbm(a*22,d*.5))-.85;
    let cut=0; for (const [b,from,w] of CRACK) { if (d<from) continue; let e=Math.abs(((a-b+.05*(noise(d*.16,b*9)-.5)+.03*Math.sin(d*.3+b)+9.42478)%6.28319)-Math.PI)*Math.max(d,.5); cut=Math.max(cut,ramp(w*(.45+.030*d)+.45,w*(.25+.016*d),e)*ramp(from,from+9,d)); }
    // years of growth: some wide, some narrow
    const q=d*.29+.9*Math.sin(d*.11+1)+.35*Math.sin(d*.37), f=q-Math.floor(q), late=ramp(.45,.88,f)*ramp(1,.95,f);
    return Math.max(-1.3,.02+.42*late-.14-1.15*cut); }
  // weathered trunk: long splits along the grain, and fine checks beside them
  function wood(x,y) { const v=y+13*(fbm(x*.010+3,y*.016+3)-.5)+2.2*(fbm(x*.045+20,y*.09+20)-.5), some=ramp(.36,.56,fbm(x*.022+8,y*.035+8)), a=ramp(.034,.003,Math.abs(fbm(x*.009+11,v*.15+11)-.47))*some, b=ramp(.034,.005,Math.abs(fbm(x*.022+31,v*.62+31)-.47))*ramp(.38,.55,fbm(x*.035+50,y*.035+50));
    return Math.max(-1.3,.08+.5*(fbm(x*.02,v*.42)-.47)-1.6*Math.max(a,b*.6)); }
  const dry=(x,y)=>wood(y*.12+x+613,y+240);
  // maps: high ground is dry, and a valley is damper than the ridges around it
  function country(M,cut,base,tall,fine) {
    const {W,H,g,own}=M; let near=null; const at=(a,i,j)=>a[Math.max(0,Math.min(W-1,i))+Math.max(0,Math.min(H-1,j))*W], bi=(a,x,y)=>{ const u=x*2-.5, v=y*H/131.6358-.5, i=Math.floor(u), j=Math.floor(v), f=u-i, k=v-j; return (at(a,i,j)*(1-f)+at(a,i+1,j)*f)*(1-k)+(at(a,i,j+1)*(1-f)+at(a,i+1,j+1)*f)*k; };
    const level=()=>{ const R=cut, t=new Float32Array(W*H); near=new Float32Array(W*H); for (let j=0;j<H;j++) for (let i=0;i<W;i++) { let s=0; for (let q=-R;q<=R;q++) s+=at(g,i+q,j); t[i+j*W]=s/(2*R+1); } for (let j=0;j<H;j++) for (let i=0;i<W;i++) { let s=0; for (let q=-R;q<=R;q++) s+=at(t,i,j+q); near[i+j*W]=s/(2*R+1); } };
    return {damp:(x,y)=>{ if (!near) level(); const h=bi(g,x,y); return Math.max(-1,Math.min(1,base+tall*h/255+(h-bi(near,x,y))/fine)); },land:own?(x,y)=>bi(own,x,y)>.5:(x,y)=>bi(g,x,y)>.5,look:(x,y)=>{ const h=bi(g,x,y); return Math.min(1,h/2)*.03+h/255*.97; }}; }
  const J=country(KANTO,7,-.55,2.1,38), N=country(NORWAY,7,-.75,1.5,38);
  // what the eye sees, where that differs: maps are drawn from their true height, and all land is at least .03
  const look={map:J.look,norway:N.look}, MAPS={map:KANTO,norway:NORWAY};
  return {bark,mud,stones,rings,wood,dry,map:J.damp,land:J.land,norway:N.damp,norge:N.land,look,MAPS,SAWN,get tone() { return tone; }};
})();
if (typeof module!=='undefined') module.exports=RELIEF;

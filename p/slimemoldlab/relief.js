// Height of the ground, about -1 (deep crack, damp) to 1 (ridge, dry). The engine reads it for growth and the drawing for light, so both see the same cracks.
if (typeof require==='function'&&typeof module!=='undefined') global.KANTO=require('./kanto.js');
const RELIEF=(()=>{
  const hash=(i,j)=>{ let h=Math.imul(i,374761393)+Math.imul(j,668265263)|0; h=Math.imul(h^h>>>13,1274126177); return ((h^h>>>16)>>>0)/4294967296; };
  const noise=(x,y)=>{ const i=Math.floor(x), j=Math.floor(y), u=x-i, v=y-j, a=u*u*(3-2*u), b=v*v*(3-2*v), p=hash(i,j), q=hash(i,j+1); return p+(hash(i+1,j)-p)*a+((q+(hash(i+1,j+1)-q)*a)-(p+(hash(i+1,j)-p)*a))*b; };
  const fbm=(x,y,n=4)=>{ let s=0, a=.5; for (let q=0;q<n;q++) { s+=a*noise(x,y); const t=1.6*x-1.2*y+7; y=1.2*x+1.6*y+3; x=t; a*=.5; } return s; };
  const ramp=(a,b,v)=>{ const t=Math.max(0,Math.min(1,(v-a)/(b-a))); return t*t*(3-2*t); };
  // bark: long plates with deep furrows between them, some grown together, each with a flaky top
  const PX=new Float64Array(25), PY=new Float64Array(25), PD=new Float64Array(25);
  function bark(x,y) {
    const u=x/23+.55*fbm(x*.045,y*.05)+.10*noise(x*.35,y*.35), v=y/9.5+1.5*fbm(x*.028+9,y*.045+4)+.16*noise(x*.3+50,y*.45), i=Math.floor(u), j=Math.floor(v); let d1=9, cx=0, cy=0;
    let n=0; for (let b=-2;b<3;b++) for (let a=-2;a<3;a++) { const px=i+a+.12+.76*hash(i+a,j+b), py=j+b+.12+.76*hash(i+a+91,j+b+37), d=Math.sqrt((px-u)*(px-u)+(py-v)*(py-v)); PX[n]=px; PY[n]=py; PD[n++]=d; if (d<d1) { d1=d; cx=px; cy=py; } }
    // the lowest of the seams around this plate, measured in millimetres; some seams have grown together
    const wide=1.0+1.7*noise(x*.05+20,y*.07+8); let furrow=1; for (let q=0;q<25;q++) { const d=PD[q]; if (d>d1+1.1) continue; const px=PX[q], py=PY[q], dx=px-cx, dy=py-cy, l=Math.sqrt(dx*dx+dy*dy); if (l<1e-6||l>2.4) continue; const mm=(d*d-d1*d1)/(2*l)*(Math.abs(dx/l)*23+Math.abs(dy/l)*9.5); if (mm<1.55*wide) furrow=Math.min(furrow,Math.max(ramp(.25*wide,1.55*wide,mm),ramp(.70,.82,noise((cx+px)*3.1,(cy+py)*3.7))*.62)); }
    const split=ramp(.05,.0,Math.abs(fbm(x*.045+70,y*.30+30)-.47))*ramp(.45,.6,noise(x*.06+3,y*.06));
    const top=.50+.34*Math.floor(fbm(x*.07+5,y*.24+11)*5+.35*noise(x*.6,y*.9))/5+.12*noise(x*.5,y*1.6);
    return Math.max(-1,-1+(1+top)*furrow-.55*split*furrow); }
  // weathered trunk: long splits along the grain, and fine checks beside them
  function wood(x,y) { const v=y+13*(fbm(x*.010+3,y*.016+3)-.5)+2.2*(fbm(x*.045+20,y*.09+20)-.5), some=ramp(.36,.56,fbm(x*.022+8,y*.035+8)), a=ramp(.034,.003,Math.abs(fbm(x*.009+11,v*.15+11)-.47))*some, b=ramp(.034,.005,Math.abs(fbm(x*.022+31,v*.62+31)-.47))*ramp(.38,.55,fbm(x*.035+50,y*.035+50));
    return Math.max(-1.3,.08+.5*(fbm(x*.02,v*.42)-.47)-1.6*Math.max(a,b*.6)); }
  const dry=(x,y)=>wood(y*.12+x+613,y+240);
  // Kanto: high ground is dry, and a valley is damper than the ridges around it
  let near=null; const {W,H,g}=KANTO, at=(a,i,j)=>a[Math.max(0,Math.min(W-1,i))+Math.max(0,Math.min(H-1,j))*W], bi=(a,x,y)=>{ const u=x*2-.5, v=y*H/131.6358-.5, i=Math.floor(u), j=Math.floor(v), f=u-i, k=v-j; return (at(a,i,j)*(1-f)+at(a,i+1,j)*f)*(1-k)+(at(a,i,j+1)*(1-f)+at(a,i+1,j+1)*f)*k; };
  function level() { const R=7, t=new Float32Array(W*H); near=new Float32Array(W*H); for (let j=0;j<H;j++) for (let i=0;i<W;i++) { let s=0; for (let q=-R;q<=R;q++) s+=at(g,i+q,j); t[i+j*W]=s/(2*R+1); } for (let j=0;j<H;j++) for (let i=0;i<W;i++) { let s=0; for (let q=-R;q<=R;q++) s+=at(t,i,j+q); near[i+j*W]=s/(2*R+1); } }
  const map=(x,y)=>{ if (!near) level(); const h=bi(g,x,y); return Math.max(-1,Math.min(1,-.55+2.1*h/255+(h-bi(near,x,y))/38)); };
  const land=(x,y)=>bi(g,x,y)>.5;
  // what the eye sees, where that differs: the map is drawn from its true height
  const look={map:(x,y)=>Math.max(0,bi(g,x,y))/255};
  return {bark,wood,dry,map,land,look};
})();
if (typeof module!=='undefined') module.exports=RELIEF;

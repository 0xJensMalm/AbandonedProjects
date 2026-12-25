// Height of the ground, about -1 (deep crack, damp) to 1 (ridge, dry). The engine reads it for growth. The photo of the same scan is what you see, so both have the same cracks.
if (typeof require==='function'&&typeof module!=='undefined') { global.KANTO=require('./kanto.js'); global.NORWAY=require('./norway.js'); global.SCANS=require('./scans.js'); }
const RELIEF=(()=>{
  const W=440, H=264, held={};
  // photo scans: heights measured from the real surface, one byte per half millimetre
  const at=(k,x,y)=>{ const g=held[k]||=(b=>{ const a=new Uint8Array(W*H); for (let i=0;i<a.length;i++) a[i]=b.charCodeAt(i); return a; })(atob(SCANS[k])), u=Math.max(0,Math.min(W-1.001,x*2-.5)), v=Math.max(0,Math.min(H-1.001,y*H/131.6358-.5)), i=u|0, j=v|0, f=u-i, q=v-j, o=i+j*W; return (g[o]*(1-f)+g[o+1]*f)*(1-q)+(g[o+W]*(1-f)+g[o+W+1]*f)*q; };
  const scan=k=>(x,y)=>(at(k,x,y)-1)/252*2.8-1.4;
  const trunk=scan('trunk'), log=scan('log'), bark=scan('bark'), mud=scan('mud'), stones=scan('stones'), slate=scan('slate'), rings=(x,y)=>Math.max(-1.3,scan('rings')(x,y));
  // the slice of trunk is not round: slime may walk where the scan has ground
  const sawn=(x,y)=>at('rings',x,y)>12;
  // maps: high ground is dry, and a valley is damper than the ridges around it
  function country(M,cut,base,tall,fine) {
    const {W,H,g,own}=M; let near=null; const at=(a,i,j)=>a[Math.max(0,Math.min(W-1,i))+Math.max(0,Math.min(H-1,j))*W], bi=(a,x,y)=>{ const u=x*2-.5, v=y*H/131.6358-.5, i=Math.floor(u), j=Math.floor(v), f=u-i, k=v-j; return (at(a,i,j)*(1-f)+at(a,i+1,j)*f)*(1-k)+(at(a,i,j+1)*(1-f)+at(a,i+1,j+1)*f)*k; };
    const level=()=>{ const R=cut, t=new Float32Array(W*H); near=new Float32Array(W*H); for (let j=0;j<H;j++) for (let i=0;i<W;i++) { let s=0; for (let q=-R;q<=R;q++) s+=at(g,i+q,j); t[i+j*W]=s/(2*R+1); } for (let j=0;j<H;j++) for (let i=0;i<W;i++) { let s=0; for (let q=-R;q<=R;q++) s+=at(t,i,j+q); near[i+j*W]=s/(2*R+1); } };
    return {damp:(x,y)=>{ if (!near) level(); const h=bi(g,x,y); return Math.max(-1,Math.min(1,base+tall*h/255+(h-bi(near,x,y))/fine)); },land:own?(x,y)=>bi(own,x,y)>.5:(x,y)=>bi(g,x,y)>.5,look:(x,y)=>{ const h=bi(g,x,y); return Math.min(1,h/2)*.03+h/255*.97; }}; }
  const J=country(KANTO,7,-.55,2.1,38), N=country(NORWAY,7,-.75,1.5,38);
  // what the eye sees, where that differs: maps are drawn from their true height, and all land is at least .03
  const look={map:J.look,norway:N.look}, MAPS={map:KANTO,norway:NORWAY};
  return {trunk,log,bark,mud,stones,slate,rings,sawn,map:J.damp,land:J.land,norway:N.damp,norge:N.land,look,MAPS};
})();
if (typeof module!=='undefined') module.exports=RELIEF;

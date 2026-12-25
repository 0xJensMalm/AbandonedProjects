// The memory of a run, for the time-lapse. Keeps up to `most` moments, evenly spaced: when full, every other one goes and the gap doubles.
// A capsule takes 12 bytes: four coordinates, two radii, species and height. Moments share the eaten crumbs and dried trail where those did not change.
class Film {
  constructor(cap=90e6,most=300) { this.cap=cap; this.most=most; this.clear(); }
  clear() { this.all=[]; this.every=2; this.bytes=0; this.bite=this.trail=this.half=null; this.seen=null; }
  // half the width and height is enough for crumbs seen in motion
  static shrink(b) { const o=new Uint8Array(330*197); for (let j=0;j<197;j++) for (let i=0;i<330;i++) { const q=(i+j*660)*2; o[i+j*330]=Math.max(b[q],b[q+1],b[q+660],b[q+661]); } return o; }
  // call with every picture from the lab; `now` keeps it whatever the spacing
  add(f,now=false) { if (f.flow) return; if (f.trail) this.trail=f.trail; if (f.bite) { this.bite=f.bite; this.half=null; }
    const A=this.all; while (A.length&&A.at(-1).t>f.t) this.bytes-=A.pop().c.byteLength; const last=A.at(-1); if (last&&(f.t===last.t||(!now&&f.t<last.t+this.every))) return;
    const c=new Uint16Array(f.n*6), s=f.c, u=65535/230, r=v=>Math.min(255,v*100+.5)|0; for (let a=0,b=0,e=f.n*8;a<e;a+=8,b+=6) { c[b]=(s[a]+5)*u; c[b+1]=(s[a+1]+5)*u; c[b+2]=(s[a+3]+5)*u; c[b+3]=(s[a+4]+5)*u; c[b+4]=r(s[a+2])|r(s[a+5])<<8; c[b+5]=s[a+6]|(Math.min(255,s[a+7]*140+.5)|0)<<8; }
    if (!this.half&&this.bite) this.half=Film.shrink(this.bite); A.push({t:f.t,n:f.n,c,foods:f.foods,salts:f.salts,stats:f.stats.map(q=>({s:q.s,E:q.E})),trail:this.trail,bite:this.half}); this.bytes+=c.byteLength;
    if (A.length>this.most||this.bytes>this.cap) { this.all=A.filter((_,i)=>i%2===0); this.every*=2; this.bytes=this.all.reduce((a,q)=>a+q.c.byteLength,0); } }
  // a moment, unpacked for drawing
  at(i) { const m=this.all[i]; if (!m) return null; if (this.seen?.m===m) return this.seen.f; const o=new Float32Array(m.n*8), c=m.c, k=230/65535; for (let a=0,b=0,e=m.n*8;a<e;a+=8,b+=6) { o[a]=c[b]*k-5; o[a+1]=c[b+1]*k-5; o[a+3]=c[b+2]*k-5; o[a+4]=c[b+3]*k-5; o[a+2]=(c[b+4]&255)/100; o[a+5]=(c[b+4]>>8)/100; o[a+6]=c[b+5]&255; o[a+7]=(c[b+5]>>8)/140; } const f={...m,c:o}; this.seen={m,f}; return f; }
  // the kinds of film this browser can write, best first
  static kind() { return typeof MediaRecorder==='undefined'?null:['video/mp4;codecs=avc1.640033','video/mp4;codecs=avc1.42E01E','video/mp4','video/webm;codecs=vp9','video/webm'].find(k=>MediaRecorder.isTypeSupported(k))||null; }
}
if (typeof module!=='undefined') module.exports={Film};

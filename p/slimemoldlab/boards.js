// Built experiments: what one looks like, how it is kept on this device, and how it fits in a link.
// A board is {v:1, n:name, g:surface, s:seed, p:{slider:value}, i:[placed things as engine calls]}.
const Boards=(()=>{
  const KEY='slime-boards', HOME='https://0xjensmalm.github.io/AbandonedProjects/p/slimemoldlab/', LIMIT=600;
  const num=(v,a,b)=>typeof v==='number'&&isFinite(v)?Math.max(a,Math.min(b,Math.round(v*100)/100)):null, X=v=>num(v,0,220), Y=v=>num(v,0,132);
  // every placed thing is checked, because links can come from anyone
  const SHAPE={feed:[X,Y,v=>[0,1,5,9].includes(v)?v:null,v=>num(v,.8,14),v=>num(v,-7,7)],salt:[X,Y,v=>num(v,1,8)],stone:[X,Y,v=>num(v,1,9)],wall:[X,Y,X,Y,v=>v?1:0,v=>v===0?0:1],seed:[v=>[0,1,2,3,4].includes(v)?v:null,X,Y,v=>num(v,2,12)],fill:[v=>[0,1,2,3,4].includes(v)?v:null]};
  const DIALS={roam:[.35,2],sense:[.2,2],mesh:[.2,2.2],speed:[.4,1.8],grip:[0,2]};
  function clean(b) { if (!b||typeof b!=='object'||!Array.isArray(b.i)||!Object.hasOwn(GROUNDS,b.g)) return null; const i=[]; for (const q of b.i.slice(0,LIMIT)) { if (!Array.isArray(q)||!Object.hasOwn(SHAPE,q[0])) continue; const a=SHAPE[q[0]].map((f,k)=>f(q[k+1])); if (!a.includes(null)) i.push([q[0],...a]); }
    const p={}; for (const k in DIALS) { const v=num(b.p?.[k],...DIALS[k]); if (v!==null) p[k]=v; } return {v:1,n:String(b.n||'').slice(0,40),g:b.g,s:num(b.s,1,99999)|0||3,p,i}; }
  const b64=u=>{ let s=''; for (let i=0;i<u.length;i+=9000) s+=String.fromCharCode(...u.subarray(i,i+9000)); return btoa(s).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,''); }, un=s=>Uint8Array.from(atob(s.replace(/-/g,'+').replace(/_/g,'/')),c=>c.charCodeAt(0));
  const pipe=async(u,t)=>new Uint8Array(await new Response(new Blob([u]).stream().pipeThrough(t)).arrayBuffer());
  const pack=async b=>b64(await pipe(new TextEncoder().encode(JSON.stringify(clean(b))),new CompressionStream('deflate-raw')));
  async function unpack(t) { if (t.length>40000) return null; try { const r=new Blob([un(t)]).stream().pipeThrough(new DecompressionStream('deflate-raw')).getReader(); const parts=[]; let n=0; for (;;) { const {done,value}=await r.read(); if (done) break; n+=value.length; if (n>200000) { r.cancel(); return null; } parts.push(value); } return clean(JSON.parse(await new Blob(parts).text())); } catch { return null; } }
  const here=/(^|\.)github\.io$|^localhost$/.test(location.hostname)?location.origin+location.pathname:HOME;
  let list=[]; try { list=JSON.parse(localStorage.getItem(KEY)||'[]').map(e=>{ const b=clean(e.b); return b&&{id:String(e.id),b,pic:/^data:image\/jpeg;base64,[\w+/=]+$/.test(e.pic)?e.pic:''}; }).filter(Boolean); } catch {}
  const keep=()=>{ try { localStorage.setItem(KEY,JSON.stringify(list)); return true; } catch { return false; } };
  // a preset as a board, so that it can be changed
  function from(stage,who) { const g=STAGES[stage](who), i=[]; for (const s of g.start||[]) i.push(['seed',...s]); if (g.fill) i.push(['fill',g.fill[0]]); for (const [x,y,kind=0,r=2.6,a] of g.foods||[]) i.push(['feed',x,y,kind,r,a===undefined?(x*7+y*3)%6.28:a%6.28]); for (const s of g.salt||[]) i.push(['salt',...s]); return clean({n:'',g:GROUND_OF[stage],s:3,p:{},i}); }
  return {clean,pack,unpack,from,link:async b=>here+'#b='+await pack(b),list:()=>list,put(id,b,pic) { const e={id:id||'b'+Date.now().toString(36),b:clean(b),pic}, k=list.findIndex(q=>q.id===e.id); if (k<0) list.unshift(e); else list[k]=e; return {id:e.id,ok:keep()}; },cut(id) { list=list.filter(q=>q.id!==id); keep(); }};
})();

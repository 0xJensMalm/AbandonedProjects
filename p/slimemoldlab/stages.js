// Preset stages. The bench is 220 by 131.6 mm. Each stage returns where slime may grow, the meals, the salt and who starts where.
const MAZE=['#############','#...........#','#.####.####.#','#.#.....#...#','#.#.###.#.###','#...#...#...#','###.#.#####.#','#...#...#...#','#.#####.#.#.#','#...........#','#############'];
if (typeof require==='function'&&typeof module!=='undefined') global.RELIEF=require('./relief.js');
const DISH=[110,65.8,62];
// evenly scattered spots: every new one lands as far as it can from the others
const even=(n,x0,y0,x1,y1,seed,away=[])=>{ let q=seed; const r=()=>(q=q*16807%2147483647)/2147483647, P=[]; while (P.length<n) { let b=null,bd=-1; for (let i=0;i<40;i++) { const c=[x0+r()*(x1-x0),y0+r()*(y1-y0)], d=Math.min(1e3,...P.map(p=>Math.hypot(p[0]-c[0],p[1]-c[1])),...away.map(p=>Math.hypot(p[0]-c[0],p[1]-c[1])-p[2])); if (d>bd) { bd=d; b=c; } } P.push([...b,r()]); } return P; };
const cluster=(x,y,k)=>[[-3.2,-2.6],[3,-3],[-2.6,3.2],[3.4,2.8]].map(([a,b],i)=>[x+a+Math.sin(k*3+i*2)*.7,y+b+Math.cos(k*5+i)*.7,0,1.9]);
const dish=(x,y)=>Math.hypot(x-DISH[0],y-DISH[1])<DISH[2]-2.5;
const sawn=RELIEF.sawn;
// two round chambers with a short straight lane and a long bent one between them
const WAYS={a:[46,82],b:[174,82],r:15.5,short:[[46,82],[174,82]],long:Array.from({length:25},(_,i)=>[110-64*Math.cos(i/24*Math.PI),82-66*Math.sin(i/24*Math.PI)]),w:4.6};
const way=(P,x,y)=>{ let d=1e9; for (let i=1;i<P.length;i++) { const [a,b]=P[i-1], [c,e]=P[i], u=c-a, v=e-b, t=Math.max(0,Math.min(1,((x-a)*u+(y-b)*v)/(u*u+v*v))); d=Math.min(d,Math.hypot(x-a-u*t,y-b-v*t)); } return d; };
const lanes=(x,y)=>Math.hypot(x-WAYS.a[0],y-WAYS.a[1])<WAYS.r||Math.hypot(x-WAYS.b[0],y-WAYS.b[1])<WAYS.r||way(WAYS.short,x,y)<WAYS.w||way(WAYS.long,x,y)<WAYS.w;
const MAZY={trade:2,its:140,rim:.05,snap:1,roam:.4,rival:.4,keep:.45,mesh:0,gamma:.6,eat:.15};
// leaves (kind 5) and mushrooms (kind 1) strewn together
const litter=(n,caps,x0,y0,x1,y1,seed,away)=>even(n,x0,y0,x1,y1,seed,away).map(([x,y,k],i)=>i%caps===1?[x,y,1,2.7+k*2]:[x,y,5,6+k*3.5,k*40]);
const STAGES={
  // a rotting trunk with two species that eat different things: one leaf and oat eater, one fungus eater
  trunk:w=>({warm:60,start:w===undefined?[[0,60,78,6],[1,166,50,6]]:[[w,96,70,6]],foods:litter(30,3,10,9,210,123,77,[[60,78,9],[166,50,9],[96,70,9]])}),
  rings:(w=0)=>({warm:60,mask:sawn,start:[[w,97,72,5]],foods:[[66,29,1,2.8],[121,25,1,3],[143,60,1,2.5],[141,87,1,3],[103,113,5,7,.4],[58,103,1,3.2],[47,62,5,6.4,2.1],[92,24,5,6.6,3.2],[118,58,1,2.2],[80,50,5,6,.9],[122,106,5,6.4,2.5],[76,80,1,2]]}),
  culture:(w=0)=>({warm:60,mask:dish,start:[[w,110,66,10]],foods:[.15,1.3,2.5,3.75,5.1].flatMap((a,k)=>cluster(110+43*Math.cos(a),66+43*Math.sin(a),k))}),
  crumbs:(w=0)=>({warm:60,p:{eat:.8},start:[[w,110,66,6]],foods:even(46,7,7,213,125,901,[[110,66,6]]).map(([x,y,k])=>[x,y,9,1.4+2.2*k*k,k*40])}),
  board:(w=0)=>({warm:60,start:[[w,44,72,6]],foods:[[78,40],[86,98],[118,66],[128,24],[150,104],[164,58],[190,30],[196,92],[26,30],[34,112]]}),
  dish:(w=0)=>({warm:60,mask:dish,start:[[w,110,66,5]],foods:[...Array(9)].map((_,i)=>[110+44*Math.cos(i/9*6.2832+.2),66+44*Math.sin(i/9*6.2832+.2)])}),
  maze:(w=0)=>({warm:60,p:MAZY,mask:(x,y)=>{ const [c,f]=[(x-28)/12.6,(y-3)/11.4], i=Math.floor(c), j=Math.floor(f); return MAZE[j]?.[i]==='.'; },fill:[w],foods:[[28+12.6*1.5,3+11.4*9.5,0,3.4],[28+12.6*11.5,3+11.4*1.5,0,3.4]]}),
  bridges:(w=0)=>({warm:60,p:MAZY,mask:lanes,fill:[w],foods:[[...WAYS.a,0,4],[...WAYS.b,0,4]]}),
  // the towns of Kanto, drawn on the shore of the real one. Tokyo is the starting blob
  tokyo:(w=0)=>({warm:60,p:{eat:.35,trade:1,rim:.5},mask:RELIEF.land,start:[[w,113,73.3,4.5]],foods:KANTO.TOWNS.slice(1).map(([,x,y])=>[x,y,0,1.7])}),
  norway:(w=0)=>({warm:60,p:{eat:.35,trade:1,rim:.5},mask:RELIEF.norge,start:[[w,NORWAY.TOWNS[0][1],NORWAY.TOWNS[0][2],3.6]],foods:NORWAY.TOWNS.slice(1).map(([,x,y])=>[x,y,0,1.35])}),
  bark:(w=0)=>({warm:60,start:[[w,110,68,6]],foods:even(26,10,9,210,123,77,[[110,68,12]]).map(([x,y,k])=>[x,y,1,2.3+k*1.7])}),
  mud:(w=0)=>({warm:60,start:[[w,112,64,6]],foods:litter(26,4,10,9,210,123,431,[[112,64,11]]).map(f=>f[2]===1?[f[0],f[1],0,2.6]:f)}),
  stones:(w=1)=>({warm:60,p:{ground:1.35},start:[[w,106,70,6]],foods:litter(28,2,10,9,210,123,88,[[106,70,11]])}),
  rivals:()=>({warm:60,start:[[0,30,28,5.5],[4,190,28,5.5],[3,30,106,5.5],[1,190,106,5.5],[2,110,112,5.5]],foods:[[110,62],[80,46],[140,46],[88,96],[134,98],[110,24],[56,66],[164,66],[14,66],[206,66],[62,20],[158,20],[70,118],[150,118]]}),
  blank:()=>({start:[],foods:[]})
};
// surfaces to build on. `ground` is how fast slime creeps there: it likes it moist. mat picks the look in gfx.js
const GROUNDS={
  oak:{name:'Plain board',mat:0,photo:'oak',note:'Dry. It creeps a little slower.',p:{ground:.85}},
  wet:{name:'Wet log',mat:5,photo:'trunk',relief:'trunk',note:'Moist old bark with moss. Threads like the long splits.',p:{}},
  log:{name:'Dry log',mat:5,photo:'log',relief:'log',note:'Dry and weathered. The splits hold a little damp.',p:{ground:.8}},
  slate:{name:'Slate',mat:5,photo:'slate',relief:'slate',note:'Bare stone with shallow cracks. Slowest.',p:{ground:.7}},
  rings:{name:'Tree rings',mat:5,photo:'rings',relief:'rings',mask:sawn,note:'A sawn trunk. The drying cracks are damp.',p:{ground:.95}},
  mud:{name:'Cracked mud',mat:5,photo:'mud',relief:'mud',note:'The crust is dry. The cracks still hold water.',p:{}},
  stones:{name:'Stone wall',mat:5,photo:'stones',relief:'stones',note:'Dry stones with moss and damp soil between them.',p:{ground:.95}},
  pale:{name:'Petri dish',mat:1,photo:'oak',mask:dish,note:'Moist agar. It moves fastest here.',p:{ground:1.15}},
  dark:{name:'Agar dish',mat:6,photo:'oak',mask:dish,note:'Moist agar. It moves fastest here.',p:{ground:1.15}},
  maze:{name:'Maze',mat:2,mask:STAGES.maze().mask,note:'Agar lanes between plastic walls.',p:{ground:1.15}},
  bridges:{name:'Two bridges',mat:2,mask:lanes,note:'Agar lanes: one short, one long.',p:{ground:1.15}},
  bark:{name:'Tree bark',mat:5,photo:'bark',relief:'bark',note:'Deep damp furrows between dry plates.',p:{}},
  map:{name:'Kanto map',mat:3,relief:'map',mask:RELIEF.land,note:'The land around Tokyo. Mountains are dry, valleys damp.',p:{ground:1.1}},
  norway:{name:'Norway map',mat:3,relief:'norway',mask:RELIEF.norge,note:'Kristiansand to Bodø, lying down. Mountains are dry, valleys damp.',p:{ground:1.1}}
};
const GROUND_OF={trunk:'wet',rings:'rings',bark:'bark',mud:'mud',stones:'stones',crumbs:'oak',board:'oak',dish:'pale',culture:'dark',bridges:'bridges',tokyo:'map',norway:'norway',maze:'maze',rivals:'slate',blank:'slate'};
for (const k in STAGES) { const f=STAGES[k]; STAGES[k]=w=>({relief:GROUNDS[GROUND_OF[k]].relief,...f(w)}); }
if (typeof module!=='undefined') module.exports={GROUNDS,GROUND_OF,STAGES,DISH,MAZE,KANTO,NORWAY,RELIEF};

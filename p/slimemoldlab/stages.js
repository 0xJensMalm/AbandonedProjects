// Preset stages. The bench is 220 by 131.6 mm. Each stage returns where slime may grow, the meals, the salt and who starts where.
const MAZE=['#############','#...........#','#.####.####.#','#.#.....#...#','#.#.###.#.###','#...#...#...#','###.#.#####.#','#...#...#...#','#.#####.#.#.#','#...........#','#############'];
if (typeof require==='function'&&typeof module!=='undefined') { global.RELIEF=require('./relief.js'); }
const DISH=[110,65.8,62];
// evenly scattered spots: every new one lands as far as it can from the others
const even=(n,x0,y0,x1,y1,seed,away=[])=>{ let q=seed; const r=()=>(q=q*16807%2147483647)/2147483647, P=[]; while (P.length<n) { let b=null,bd=-1; for (let i=0;i<40;i++) { const c=[x0+r()*(x1-x0),y0+r()*(y1-y0)], d=Math.min(1e3,...P.map(p=>Math.hypot(p[0]-c[0],p[1]-c[1])),...away.map(p=>Math.hypot(p[0]-c[0],p[1]-c[1])-p[2])); if (d>bd) { bd=d; b=c; } } P.push([...b,r()]); } return P; };
const cluster=(x,y,k)=>[[-3.2,-2.6],[3,-3],[-2.6,3.2],[3.4,2.8]].map(([a,b],i)=>[x+a+Math.sin(k*3+i*2)*.7,y+b+Math.cos(k*5+i)*.7,0,1.9]);
const dish=(x,y)=>Math.hypot(x-DISH[0],y-DISH[1])<DISH[2]-2.5;
const STAGES={
  litter:(w=0)=>({warm:60,start:[[w,96,70,6]],foods:even(26,10,9,210,123,77,[[96,70,9]]).map(([x,y,k])=>[x,y,5,6.5+k*3.5,k*40])}),
  culture:(w=0)=>({warm:60,mask:dish,start:[[w,110,66,10]],foods:[.15,1.3,2.5,3.75,5.1].flatMap((a,k)=>cluster(110+43*Math.cos(a),66+43*Math.sin(a),k))}),
  crumbs:(w=0)=>({warm:60,start:[[w,110,66,6]],foods:even(48,7,7,213,125,901,[[110,66,4]]).map(([x,y])=>[x,y,0,1.25])}),
  fan:(w=0)=>({warm:60,start:[[w,110,119,7]],foods:[...Array(13)].map((_,i)=>{ const a=Math.PI*(1.04+.92*i/12), R=i%2?88:98; return [110+R*Math.cos(a),119+R*Math.sin(a),1,2.6]; }).filter(f=>f[1]>5)}),
  board:(w=0)=>({warm:60,start:[[w,44,72,6]],foods:[[78,40],[86,98],[118,66],[128,24],[150,104],[164,58],[190,30],[196,92],[26,30],[34,112]]}),
  dish:(w=0)=>({warm:60,mask:dish,start:[[w,110,66,5]],foods:[...Array(9)].map((_,i)=>[110+44*Math.cos(i/9*6.2832+.2),66+44*Math.sin(i/9*6.2832+.2)])}),
  maze:(w=0)=>({warm:60,p:{trade:2,its:140,rim:.05,snap:1,roam:.4,rival:.4,keep:.45,mesh:0,gamma:.6,eat:.15},mask:(x,y)=>{ const [c,f]=[(x-28)/12.6,(y-3)/11.4], i=Math.floor(c), j=Math.floor(f); return MAZE[j]?.[i]==='.'; },fill:[w],foods:[[28+12.6*1.5,3+11.4*9.5,0,3.4],[28+12.6*11.5,3+11.4*1.5,0,3.4]]}),
  // the towns of Kanto, drawn on the shore of the real one. Tokyo is the starting blob
  tokyo:(w=0)=>({warm:60,p:{eat:.35,trade:1,rim:.5},mask:RELIEF.land,start:[[w,113,73.3,4.5]],foods:KANTO.TOWNS.slice(1).map(([,x,y])=>[x,y,0,1.7])}),
  bark:(w=0)=>({warm:60,start:[[w,110,68,6]],foods:even(26,10,9,210,123,77,[[110,68,12]]).map(([x,y,k])=>[x,y,1,2.3+k*1.7])}),
  log:(w=1)=>({warm:60,start:[[w,40,88,6],...(w===2?[[1,176,40,6]]:[[2,176,40,6]])],foods:[[74,58,1,4.4],[96,98,1,3.6],[116,36,1,4.8],[138,82,1,4],[166,100,1,4.6],[196,74,1,3.4],[30,36,1,3.8],[70,20,1,3]]}),
  rivals:()=>({warm:60,start:[[0,30,28,5.5],[4,190,28,5.5],[3,30,106,5.5],[1,190,106,5.5],[2,110,112,5.5]],foods:[[110,62],[80,46],[140,46],[88,96],[134,98],[110,24],[56,66],[164,66],[14,66],[206,66],[62,20],[158,20],[70,118],[150,118]]}),
  gate:(w=0)=>({warm:60,start:[[w,34,66,6]],foods:[[70,34],[70,104],[99,92],[158,30],[186,66],[136,92],[164,108]],salt:[...Array(13)].map((_,i)=>i).filter(i=>i!==9&&i!==8).map(i=>[112+(i%2)*1.6,4+i*10.3,3.4])}),
  blank:()=>({start:[],foods:[]})
};
// surfaces to build on. `ground` is how fast slime creeps there: it likes it moist. mat picks the look in gfx.js
const GROUNDS={
  oak:{name:'Oak',mat:0,note:'Dry. It creeps a little slower.',p:{ground:.85}},
  wet:{name:'Wet log',mat:7,relief:'wood',note:'Moist, rough wood. Threads like the long splits.',p:{}},
  log:{name:'Dry log',mat:4,relief:'dry',note:'Dry and weathered. The splits hold a little damp.',p:{ground:.8}},
  slate:{name:'Slate',mat:5,note:'Bare, smooth stone. Slowest.',p:{ground:.7}},
  pale:{name:'Petri dish',mat:1,mask:dish,note:'Moist agar. It moves fastest here.',p:{ground:1.15}},
  dark:{name:'Dark dish',mat:6,mask:dish,note:'Moist agar. It moves fastest here.',p:{ground:1.15}},
  maze:{name:'Maze',mat:2,mask:STAGES.maze().mask,note:'Agar lanes between plastic walls.',p:{ground:1.15}},
  bark:{name:'Tree bark',mat:8,relief:'bark',note:'Deep damp furrows between dry plates.',p:{}},
  map:{name:'Kanto map',mat:3,relief:'map',mask:RELIEF.land,note:'The land around Tokyo. Mountains are dry, valleys damp.',p:{ground:1.1}}
};
const GROUND_OF={litter:'wet',culture:'dark',fan:'wet',crumbs:'oak',board:'oak',dish:'pale',maze:'maze',tokyo:'map',log:'log',rivals:'slate',gate:'oak',blank:'slate',bark:'bark'};
for (const k in STAGES) { const f=STAGES[k]; STAGES[k]=w=>({relief:GROUNDS[GROUND_OF[k]].relief,...f(w)}); }
if (typeof module!=='undefined') module.exports={GROUNDS,GROUND_OF,STAGES,DISH,MAZE,KANTO,RELIEF};

// Preset stages. The bench is 220 by 131.6 mm. Each stage returns where slime may grow, the meals, the salt and who starts where.
const inside=(P,x,y)=>{ let c=false; for (let i=0,j=P.length-1;i<P.length;j=i++) if ((P[i][1]>y)!==(P[j][1]>y)&&x<(P[j][0]-P[i][0])*(y-P[i][1])/(P[j][1]-P[i][1])+P[i][0]) c=!c; return c; };
// Kanto, from longitude and latitude to the bench
const geo=(lon,lat)=>[110+(lon-139.72)*54,64-(lat-35.82)*66];
const COAST=[[138.3,37],[141.3,37],[140.98,37],[140.72,36.65],[140.6,36.35],[140.62,36.05],[140.88,35.72],[140.6,35.68],[140.42,35.5],[140.4,35.18],[140.12,35.05],[139.88,34.88],[139.78,34.98],[139.84,35.2],[139.86,35.4],[140.08,35.56],[139.98,35.67],[139.8,35.62],[139.7,35.45],[139.74,35.26],[139.63,35.17],[139.55,35.3],[139.3,35.3],[139.14,35.2],[139.13,34.98],[139.05,34.72],[138.8,34.62],[138.76,34.9],[138.84,35.08],[138.62,35.1],[138.45,34.95],[138.3,34.95]].map(a=>geo(...a));
const TOWNS=[[139.64,35.45],[140.12,35.61],[139.65,35.9],[139.32,35.66],[139.17,35.28],[139.67,35.3],[139.95,35.36],[140.29,35.43],[140.32,35.78],[140.78,35.74],[140.62,35.97],[140.2,36.08],[140.45,36.37],[140.6,36.58],[139.88,36.56],[139.8,36.31],[139.45,36.34],[139.03,36.38],[139.39,36.15],[139.47,35.93],[139.09,36],[138.94,35.61],[138.6,35.66],[138.72,35.2],[139.07,35.12],[139.88,35.02],[139.62,36.74],[139.97,35.86],[140.1,35.14],[140.05,36.7]].map(a=>geo(...a));
const MAZE=['#############','#...........#','#.####.####.#','#.#.....#...#','#.#.###.#.###','#...#...#...#','###.#.#####.#','#...#...#...#','#.#####.#.#.#','#...........#','#############'];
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
  tokyo:(w=0)=>({warm:60,p:{eat:.35},mask:(x,y)=>x>31&&x<189&&y>2.5&&y<129.5&&inside(COAST,x+.8*Math.sin(y*.23+1)+.6*Math.sin(y*.61+x*.4),y+.8*Math.sin(x*.21)+.6*Math.sin(x*.67+y*.5)),start:[[w,...geo(139.74,35.7),4.5]],foods:TOWNS.map(([x,y])=>[x,y,0,1.9])}),
  log:(w=1)=>({warm:60,start:[[w,40,88,6],...(w===2?[[1,176,40,6]]:[[2,176,40,6]])],foods:[[74,58,1,4.4],[96,98,1,3.6],[116,36,1,4.8],[138,82,1,4],[166,100,1,4.6],[196,74,1,3.4],[30,36,1,3.8],[70,20,1,3]]}),
  rivals:()=>({warm:60,start:[[0,30,28,5.5],[4,190,28,5.5],[3,30,106,5.5],[1,190,106,5.5],[2,110,112,5.5]],foods:[[110,62],[80,46],[140,46],[88,96],[134,98],[110,24],[56,66],[164,66],[14,66],[206,66],[62,20],[158,20],[70,118],[150,118]]}),
  gate:(w=0)=>({warm:60,start:[[w,34,66,6]],foods:[[70,34],[70,104],[99,92],[158,30],[186,66],[136,92],[164,108]],salt:[...Array(13)].map((_,i)=>i).filter(i=>i!==9&&i!==8).map(i=>[112+(i%2)*1.6,4+i*10.3,3.4])}),
  blank:()=>({start:[],foods:[]})
};
// surfaces to build on. `ground` is how fast slime creeps there: it likes it moist. mat picks the look in gfx.js
const GROUNDS={
  oak:{name:'Oak',mat:0,note:'Dry. It creeps a little slower.',p:{ground:.85}},
  wet:{name:'Wet log',mat:7,note:'Moist, rough wood.',p:{}},
  log:{name:'Dry log',mat:4,note:'Dry and weathered. Slower going.',p:{ground:.8}},
  slate:{name:'Slate',mat:5,note:'Bare, smooth stone. Slowest.',p:{ground:.7}},
  pale:{name:'Petri dish',mat:1,mask:dish,note:'Moist agar. It moves fastest here.',p:{ground:1.15}},
  dark:{name:'Dark dish',mat:6,mask:dish,note:'Moist agar. It moves fastest here.',p:{ground:1.15}},
  maze:{name:'Maze',mat:2,mask:STAGES.maze().mask,note:'Agar lanes between plastic walls.',p:{ground:1.15}},
  map:{name:'Tokyo',mat:3,mask:STAGES.tokyo().mask,note:'Agar cut to the coast of Kanto.',p:{ground:1.15}}
};
const GROUND_OF={litter:'wet',culture:'dark',fan:'wet',crumbs:'oak',board:'oak',dish:'pale',maze:'maze',tokyo:'map',log:'log',rivals:'slate',gate:'oak',blank:'slate'};
if (typeof module!=='undefined') module.exports={GROUNDS,GROUND_OF,STAGES,DISH,MAZE,COAST};

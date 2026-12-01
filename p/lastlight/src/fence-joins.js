// Cardinal connections between occupied fence tiles. Gates only connect at ends.
import {rectOf} from './world.js';
import {TILE} from './terrain.js';
const cache=new WeakMap();
const directions=[[1,0],[0,1],[-1,0],[0,-1]];
export function fenceJoins(world) {
  const old=cache.get(world);if(old?.rev===world.rev)return old.joins;
  const tiles=new Map(), joins=new Map();
  for(const o of world.objects){
    if(o.bp || !['fence','gate','gatebell'].includes(o.type))continue;
    const r=rectOf(o),vertical=o.rot%2;
    for(let i=0;i<2;i++){
      const x=Math.floor(r.x/TILE)+(vertical?0:i),y=Math.floor(r.y/TILE)+(vertical?i:0);
      tiles.set(`${x},${y}`,{o,x,y,axis:vertical,index:i});
    }
  }
  for(const t of tiles.values()){
    let mask=0;
    for(let d=0;d<4;d++){
      const [dx,dy]=directions[d],n=tiles.get(`${t.x+dx},${t.y+dy}`);
      if(!n)continue;
      const axis=d%2;
      if(t.o.type!=='fence' && axis!==t.axis)continue;
      if(n.o.type!=='fence' && axis!==n.axis)continue;
      if(t.axis===n.axis && axis!==t.axis)continue; // parallel rows stay separate
      mask|=1<<d;
    }
    if(!joins.has(t.o.id))joins.set(t.o.id,[]);
    // Convert directions and tile order to the object's unrotated drawing space.
    const rot=t.o.rot||0,local=((mask>>rot)|(mask<<(4-rot)))&15;
    joins.get(t.o.id)[rot>=2?1-t.index:t.index]=local;
  }
  cache.set(world,{rev:world.rev,joins});return joins;
}

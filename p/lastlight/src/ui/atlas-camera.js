// View state belongs to the expedition panel, so sidebar redraws preserve the map.
export function createAtlasCamera(el) {
  let box=[0,0,1536,1024], drag=null, suppressClick=false;
  const svg=()=>el.querySelector('.ex-atlas');
  function paint() {
    const map=svg();if(!map)return;
    map.setAttribute('viewBox',box.join(' '));
    const scale=Math.max(.2,box[2]/1536);
    map.querySelectorAll('[data-map-symbol]').forEach(g=>g.setAttribute('transform',`scale(${scale})`));
  }
  function bound() {
    box[0]=Math.max(0,Math.min(1536-box[2],box[0]));
    box[1]=Math.max(0,Math.min(1024-box[3],box[1]));
    paint();
  }
  function point(e) {
    const map=svg(),p=map.createSVGPoint();p.x=e.clientX;p.y=e.clientY;
    return p.matrixTransform(map.getScreenCTM().inverse());
  }
  function zoom(factor,p={x:box[0]+box[2]/2,y:box[1]+box[3]/2}) {
    const f=Math.max(240/box[2],Math.min(1536/box[2],1024/box[3],factor));
    box=[p.x-(p.x-box[0])*f,p.y-(p.y-box[1])*f,box[2]*f,box[3]*f];bound();
  }
  el.addEventListener('wheel',e=>{
    if(!e.target.closest('.ex-atlas'))return;
    e.preventDefault();const delta=e.deltaY*(e.deltaMode===1?16:e.deltaMode===2?600:1);
    zoom(Math.exp(Math.max(-.5,Math.min(.5,delta*.0015))),point(e));
  },{passive:false});
  el.addEventListener('pointerdown',e=>{
    if(e.button!==0||!e.isPrimary||!e.target.closest('.ex-atlas'))return;
    drag={id:e.pointerId,x:e.clientX,y:e.clientY,box:[...box],moved:false};
    suppressClick=false;
  });
  el.addEventListener('pointermove',e=>{
    if(!drag||drag.id!==e.pointerId)return;
    const dx=e.clientX-drag.x,dy=e.clientY-drag.y;
    if(!drag.moved&&Math.hypot(dx,dy)<5)return;
    drag.moved=true;el.setPointerCapture(e.pointerId);
    const matrix=svg()?.getScreenCTM();if(!matrix)return;
    box=[drag.box[0]-dx/matrix.a,drag.box[1]-dy/matrix.d,box[2],box[3]];bound();
  });
  function end(e) {
    if(!drag||drag.id!==e.pointerId)return;
    suppressClick=drag.moved;drag=null;
    if(el.hasPointerCapture(e.pointerId))el.releasePointerCapture(e.pointerId);
  }
  el.addEventListener('pointerup',end);el.addEventListener('pointercancel',end);
  el.addEventListener('click',e=>{if(suppressClick){suppressClick=false;e.stopImmediatePropagation();e.preventDefault();}},true);
  el.addEventListener('keydown',e=>{
    if(!e.target.matches('.ex-atlas'))return;
    if(['+','=','-','0','ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(e.key)) {
      e.preventDefault();e.stopPropagation();
      if(e.key==='+'||e.key==='=')zoom(.8);
      else if(e.key==='-')zoom(1.25);
      else if(e.key==='0')focus(false);
      else {box[0]+=({'ArrowLeft':-1,'ArrowRight':1}[e.key]||0)*box[2]*.1;box[1]+=({'ArrowUp':-1,'ArrowDown':1}[e.key]||0)*box[3]*.1;bound();}
    }
  });
  function focus(local) {box=local?[95,565,460,365]:[0,0,1536,1024];paint();}
  return {paint,zoom,focus,viewBox:()=>box.join(' ')};
}

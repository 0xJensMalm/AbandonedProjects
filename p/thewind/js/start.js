/* ---------- Drawing a frame, the loop, and the start. This file loads last. ---------- */
let fps=60;
function draw(){devTick();shadows();sky.material.uniforms.uInv.value.copy(cam.matrixWorld).multiply(cam.projectionMatrixInverse);sea.position.set(cam.position.x*.35+G.x*.65,0,cam.position.z*.35+G.z*.65);
  R.setRenderTarget(rt);R.clear();R.render(scene,cam);R.setRenderTarget(null);R.render(flat,fcam);R.render(over,cam)}
let last=0,slow=0,n=0;
function loop(now){if(window.STOP)return;requestAnimationFrame(loop);const raw=(now-last)/1000;last=now;if(raw>1)return;if(paused){if(redraw-->0)draw();return}fps=fps*.95+.05/Math.max(raw,.001);n++;if(n>40){slow=slow*.95+raw*.05;if(slow>.027&&qual>.5&&n>90){qual*=.82;n=0;slow=0;size()}}
  let dt=Math.min(raw,.25);if(mode!='end'||G.t<G.T+60)keys(dt);while(dt>0){step(Math.min(dt,.04));dt-=.04}draw()}
// pause when hidden, and keep the music with the voyage
document.addEventListener('visibilitychange',()=>soundRun(!document.hidden&&!paused));
pick(0,0);reset();size();step(.016);
window.GAME={joy:()=>inp,step,draw,size,inp,decide,get G(){return G},get mode(){return mode}};
requestAnimationFrame(t=>{last=t;loop(t)});

/* ---------- The film camera: while you sail, the view changes slowly between wide pictures, like the ones in the intro. ----------
   eye and aim are metres from the boat, turned with her heading (x: right, y: above the sea, z: astern), each given as [first, last]; the camera drifts between the two.
   The boat stays small in the picture. rough: how well a view stands heavy seas; the low ones wait for calmer water. */
const CINEMA={secs:17,fade:.9,shots:[
  {name:'On the quarter',eye:[[88,8,96],[100,8,82]],aim:[[-16,17,-8],[-18,17,-10]],fov:35},
  {name:'From high above',eye:[[42,96,44],[32,110,34]],aim:[[10,0,-16],[6,0,-12]],fov:38,rough:true},
  {name:'Along the coast',eye:[[205,13,34],[205,13,-6]],aim:[[-10,21,-12],[-10,21,-4]],fov:25,rough:true},
  {name:'Ahead of the bow',eye:[[92,7,-168],[76,7,-160]],aim:[[-34,26,0],[-38,25,0]],fov:42},
  {name:'The long wake',eye:[[24,27,150],[34,24,142]],aim:[[-8,22,-30],[-10,22,-30]],fov:34,rough:true},
  {name:'Gull\'s view',eye:[[118,46,118],[104,41,128]],aim:[[-26,14,-30],[-26,15,-30]],fov:40,rough:true}]};
{
 const veil=document.createElement('div');veil.id='dip';$('c').after(veil);
 let on=false,i=-1,t=0,k=0,head=0,up=0; // k: 0 the usual camera, 1 the film camera
 const usual=camera,film=$('film'),pick=()=>{const S=CINEMA.shots,rough=U.uSea.value>.42||G.bigs.length>0;do i=(i+1)%S.length;while(rough&&!S[i].rough)};
 function set(v){if(v==on)return;on=v;t=0;film.setAttribute('aria-pressed',on)}
 film.onclick=()=>{set(!on);film.blur()};addEventListener('keydown',e=>{if(/^c$/i.test(e.key)&&!e.repeat&&mode=='play'&&!paused)set(!on)});
 const f=CINEMA.fade;
 camera=function(dt,h,st){usual(dt,h,st);
  // the arrival has its own picture, so the film camera hands over there
  const want=on&&mode=='play'&&!G.fin;t+=dt;
  let dark=0;
  if(want&&!k){dark=smooth(0,f,t);if(t>=f){k=1;t=0;pick();G.look=0;view.tilt=view.want.tilt=0;head=G.camH;up=0}}
  else if(!want&&k){if(mode!='play'){k=0;t=9}else{if(k==1){k=2;t=0}dark=smooth(0,f,t);if(t>=f){k=0;t=0}}}
  else if(k==2){k=1;t=f}
  else if(k){dark=Math.max(1-smooth(0,f*1.4,t),smooth(CINEMA.secs-f,CINEMA.secs,t));if(t>=CINEMA.secs){pick();G.look=0;view.tilt=view.want.tilt=0;t=0;head=G.camH;up=0;dark=1}}
  else if(!on&&t<f*1.4&&mode=='play'&&G.c>1)dark=1-smooth(0,f*1.4,t);
  else if(G.fin&&on&&t<f*1.4)dark=1-smooth(0,f*1.4,t);
  veil.style.opacity=dark;if(!k)return;
  const s=CINEMA.shots[i],u=calm?.5:clamp(t/CINEMA.secs),L=(a,n)=>mix(a[0][n],a[1][n],u);head+=wrap((G.camH-head)/D2R)*D2R*Math.min(1,dt*.35);
  const c=Math.cos(head),n=Math.sin(head),X=(x,z)=>G.x+x*c-z*n,Z=(x,z)=>G.z+x*n+z*c,a=G.look||0,x0=L(s.eye,0),z0=L(s.eye,2),r0=Math.hypot(x0,z0),r1=clamp(r0*view.zoom,34,240),lift=Math.cos(Math.max(0,view.tilt)),m=r1/r0*lift,ex=(x0*Math.cos(a)-z0*Math.sin(a))*m,ez=(z0*Math.cos(a)+x0*Math.sin(a))*m; // zoom, drag and tilt work here too
  eye.set(X(ex,ez),0,Z(ex,ez));
  // stay above the water, and high enough that no crest hides the boat
  let need=Math.max(L(s.eye,1)*Math.pow(r1/r0,.7)+r1*Math.sin(view.tilt),waveAt(eye.x,eye.z).y+2.2);const by=G.y+3;for(let j=1;j<=8;j++){const q=.12+j*.1,y=waveAt(mix(G.x,eye.x,q),mix(G.z,eye.z,q)).y+.8;need=Math.max(need,Math.min(by+(y-by)/q,40))}
  up=up?up+(need-up)*Math.min(1,dt*(look||Math.abs(view.want.zoom-view.zoom)>.01||Math.abs(view.want.tilt-view.tilt)>.01?6:need>up?1.6:.4)):need;eye.y=up;
  aim.set(X(L(s.aim,0),L(s.aim,2)),L(s.aim,1),Z(L(s.aim,0),L(s.aim,2)));
  cam.position.copy(eye);cam.up.set(0,1,0);cam.lookAt(aim);
  const fov=2*Math.atan(Math.tan(s.fov*D2R/2)*Math.sqrt(clamp(1.6/(W/H),1,1.9)))/D2R;if(Math.abs(cam.fov-fov)>.01){cam.fov=fov;spM.uniforms.uH.value=rt.height/(2*Math.tan(fov*D2R/2))}
  post.material.uniforms.spd.value=0;cam.clearViewOffset();cam.updateProjectionMatrix();cam.updateMatrixWorld()};
 window.CINEMA_AT=(n,u)=>{set(true);k=1;i=n;t=u*CINEMA.secs;head=G.camH;up=0}; // for testing
}

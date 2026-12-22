const $=i=>document.getElementById(i),clamp=(x,a=0,b=1)=>Math.min(b,Math.max(a,x)),mix=(a,b,t)=>a+(b-a)*t,
  smooth=(a,b,x)=>{x=clamp((x-a)/(b-a));return x*x*(3-2*x)},D2R=Math.PI/180,
  wrap=d=>((d+180)%360+360)%360-180;
let seed=7;const rnd=()=>{seed=(seed*16807)%2147483647;return seed/2147483647};

/* ---------- The name, cut out like paper letters. The same shapes make the title and the lettering on the boat. ----------
   Each letter is 100 high: its width, its outline, and a hole where it has one. */
const arc=(x,y,a,b,n)=>[...Array(n+1)].map((_,i)=>{const t=Math.PI*(i/n-.5);return[x+Math.cos(t)*a,y+Math.sin(t)*b]});
const LETTER={T:[72,[[0,3],[72,0],[73,27],[51,28],[53,100],[21,99],[22,29],[1,30]]],H:[79,[[2,0],[31,2],[30,36],[49,36],[48,1],[77,0],[79,99],[49,100],[49,63],[30,63],[31,100],[0,98]]],
 E:[62,[[3,1],[60,0],[59,25],[32,26],[32,38],[55,37],[55,61],[32,62],[33,74],[62,73],[61,100],[0,99]]],W:[118,[[0,2],[31,0],[38,54],[47,8],[70,7],[80,54],[87,0],[118,3],[98,100],[69,99],[59,56],[49,100],[20,99]]],
 I:[33,[[2,0],[31,2],[33,99],[0,100]]],N:[82,[[0,99],[3,0],[31,1],[53,47],[51,0],[81,2],[79,100],[53,99],[28,53],[30,100]]],D:[81,[[2,0],...arc(33,50,48,50,14),[0,99]],[[31,27],...arc(35,50,15,23,10),[31,73]]]};
function lettering(t){let x=0;const out=[];for(const c of t){if(c==' '){x+=32;continue}const[w,...p]=LETTER[c];out.push(p.map(q=>q.map(([a,b])=>[a+x,b])));x+=w+7}return{w:x-7,out}}
{const L=lettering('THE WIND');document.querySelectorAll('.mark').forEach(h=>h.innerHTML=`<svg viewBox="-4 -4 ${L.w+8} 108" aria-hidden="true"><path fill-rule="evenodd" d="${L.out.flat().map(p=>'M'+p.map(q=>q.map(n=>+n.toFixed(1)).join(' ')).join('L')+'z').join('')}"/></svg>`)}

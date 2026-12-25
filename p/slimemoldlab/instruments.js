// Live data as old lab instruments: needle gauges, mechanical counters and a paper strip. Only looks; app.js feeds them.
const Panel={
  // a needle gauge. `red` colours a stretch of the scale, from and to as shares of it
  gauge(k,name,red) { const at=(a,r)=>[54+r*Math.sin(a),60-r*Math.cos(a)].map(v=>v.toFixed(1)).join(), A=.92, arc=(p,q,r)=>`M${at(-A+2*A*p,r)}A${r},${r} 0 0 1 ${at(-A+2*A*q,r)}`;
    return `<button class="gauge" id="i-${k}" data-k="${k}"><svg viewBox="0 0 108 62" aria-hidden="true"><rect class="bezel" width="108" height="62" rx="9"/><rect class="face" x="4" y="4" width="100" height="54" rx="6"/>${red?`<path class="red" d="${arc(...red,38)}"/>`:''}<path class="scale" d="${arc(0,1,41)}${Array.from({length:11},(_,i)=>{ const a=-A+2*A*i/10; return `M${at(a,41)}L${at(a,i%5?37:34)}`; }).join('')}"/><text class="lo" x="17" y="29"></text><text class="mid" x="54" y="15"></text><text class="hi" x="91" y="29"></text><g class="needle"><path d="M54 60V21"/></g><path class="cover" d="M4 52h100v0a6 6 0 0 1-6 6H10a6 6 0 0 1-6-6Z"/><circle class="hub" cx="54" cy="54" r="5"/></svg><span><b></b> <i>${name}</i></span></button>`; },
  // a row of number wheels
  counter(k,name,n) { return `<button class="counter" id="i-${k}" data-k="${k}"><span class="wheels" aria-hidden="true">${'<s><u>0<br>1<br>2<br>3<br>4<br>5<br>6<br>7<br>8<br>9</u></s>'.repeat(n)}</span><i>${name}</i></button>`; },
  // each only touches the page when its value changed
  needle(k,share,lo,hi,mid,value,name) { const e=$('i-'+k), key=[share.toFixed(3),lo,hi,mid,value,name].join('|'); if (e.dataset.v===key) return; e.dataset.v=key; const q=s=>e.querySelector(s); q('.needle').style.transform=`rotate(${-52.7+105.4*clamp(share,-.03,1.03)}deg)`; q('.lo').textContent=lo; q('.mid').textContent=mid; q('.hi').textContent=hi; q('b').textContent=value; if (name) q('i').textContent=name; },
  wheels(k,v,name) { const e=$('i-'+k), U=e.querySelectorAll('u'), n=U.length, d=String(Math.min(10**n-1,Math.max(0,Math.round(v)))).padStart(n,'0'); if (e.dataset.v===d+name) return; e.dataset.v=d+name; U.forEach((u,i)=>{ u.style.transform=`translateY(${-d[i]*10}%)`; }); if (name) e.querySelector('i').textContent=name; e.setAttribute('aria-label',`${name||e.querySelector('i').textContent}: ${+d}`); },
  // the smallest round full scale that fits, so that the needle stays in view
  full:v=>{ for (const f of [1,2,5,10,20,50,100,200,500,1000,2000,5000]) if (v<=f*.95) return f; return 1e4; }
};

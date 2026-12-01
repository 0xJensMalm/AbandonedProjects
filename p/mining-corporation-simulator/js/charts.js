// Minimal sparkline on a <canvas> with class "sparkline"
function renderSparkline(canvas, values){
    const ctx = canvas.getContext('2d');
    const w = canvas.width = canvas.clientWidth;
    const h = canvas.height = canvas.clientHeight;
  
    ctx.clearRect(0,0,w,h);
  
    const min = Math.min(...values);
    const max = Math.max(...values);
    const xStep = w / (values.length - 1 || 1);
  
    // line
    ctx.lineWidth = 1;
    ctx.beginPath();
    values.forEach((v, i) => {
      const x = i * xStep;
      const y = h - ( (v - min) / Math.max(1e-6, (max - min)) ) * (h-2) - 1;
      if (i === 0) ctx.moveTo(x,y); else ctx.lineTo(x,y);
    });
    ctx.strokeStyle = '#1f7a8c';
    ctx.stroke();
  
    // last value marker
    const last = values[values.length-1];
    const yLast = h - ( (last - min) / Math.max(1e-6, (max - min)) ) * (h-2) - 1;
    ctx.fillStyle = '#1f7a8c';
    ctx.beginPath(); ctx.arc(w-2, yLast, 2, 0, Math.PI*2); ctx.fill();
  }
function viewSimulateShift(gs, onNext){
    const root = document.createElement('section');
    root.className = 'modal';
  
    root.innerHTML = `
      <h3 style="margin:0 0 8px">Shift Simulation</h3>
      <div class="progress"><div id="bar"></div></div>
      <div class="log mt-12" id="log"></div>
      <div class="actions">
        <button class="btn btn-primary" id="btn-continue" disabled>Continue →</button>
      </div>
    `;
  
    const bar = root.querySelector('#bar');
    const log = root.querySelector('#log');
    const btn = root.querySelector('#btn-continue');
  
    // run sim with small timer to show logs
    const report = simulateShift(gs);
    let i = 0;
    const logs = report.logs.slice();
    const total = logs.length || 1;
  
    const timer = setInterval(()=>{
      if (i < logs.length){
        const line = document.createElement('div');
        line.textContent = logs[i];
        log.appendChild(line);
        log.scrollTop = log.scrollHeight;
        bar.style.width = `${Math.round((i+1)/total*100)}%`;
        i++;
      } else {
        clearInterval(timer);
        bar.style.width = '100%';
        btn.disabled = false;
      }
    }, 120);
  
    btn.addEventListener('click', onNext);
    return root;
  }
function viewShiftReport(gs, onNext){
    const r = gs.lastShift || { produced:{iron:0,copper:0,gold:0}, wages:0, accidents:[] };
    const root = document.createElement('section');
    root.className = 'modal';
  
    // Fax again
    root.innerHTML = `
      <div class="fax-wrap">
        <div class="fax-hatch"></div>
        <div class="fax-paper">
          <div class="fax-heading">
            <div><strong>SHIFT REPORT</strong></div>
            <div class="small">Day ${gs.day} • Weather: ${gs.weather}</div>
          </div>
          <table class="table">
            <tr><th>Produced (iron)</th><td>${r.produced.iron}</td></tr>
            <tr><th>Produced (copper)</th><td>${r.produced.copper}</td></tr>
            <tr><th>Produced (gold)</th><td>${r.produced.gold}</td></tr>
            <tr><th>Wages</th><td>$${r.wages}</td></tr>
            <tr><th>Accidents</th><td>${r.accidents.length ? r.accidents.map(a=>`${a.type} (${a.staff})`).join(', ') : 'None'}</td></tr>
          </table>
          <div class="actions">
            <button class="btn btn-primary" id="btn-continue">Proceed → Warehouse</button>
          </div>
        </div>
      </div>
    `;
    root.querySelector('#btn-continue').addEventListener('click', onNext);
    return root;
  }
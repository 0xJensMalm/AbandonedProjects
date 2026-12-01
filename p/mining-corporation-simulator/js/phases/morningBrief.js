function viewMorningBrief(gs, onNext){
    const root = document.createElement('section');
    root.className = 'modal';
  
    // compute date from start 04.10.1926 + (day-1)
    const startDate = new Date(Date.UTC(1926, 9, 4));
    const thisDate = new Date(startDate.getTime() + (gs.day - 1) * 24*60*60*1000);
    const pad = n => String(n).padStart(2, '0');
    const dateStr = `${pad(thisDate.getUTCDate())}.${pad(thisDate.getUTCMonth()+1)}.${thisDate.getUTCFullYear()}`;

    const events = (gs.events.length? gs.events : [
      "Steady demand holds across industrial buyers as rail congestion eases in the valley. Local cooperatives continue to signal modest intake through the week.",
      "No inspector is scheduled today. Workshop notes minor wear on pumps; routine maintenance advised before weekend operations."
    ]);

    const price = k => gs.prices[k][gs.prices[k].length-1] || 0;
    const prev = k => gs.prices[k][gs.prices[k].length-2] || 0;
    const delta = (c,p) => c - p;
    const deltaCls = d => d >= 0 ? 'up' : 'down';
    const sign = d => (d>0?'+':'') + d;

    root.innerHTML = `
      <div class="fax-wrap">
        <div class="fax-hatch"></div>
        <div class="fax-paper">
          <div class="fax-heading">
            <div><strong>MORNING BRIEF</strong></div>
            <div class="small">Day ${gs.day} • ${dateStr}</div>
          </div>

          <div class="brief-top">
            <div>
              <div class="small">Headlines</div>
              <div class="news-body mt-8">${ events.join(' ') }</div>
            </div>
            <div class="brief-weather">
              <div class="small"><strong>Weather</strong></div>
              <div class="small mt-8">Today: ${gs.weatherType||gs.weather}</div>
              <div class="small mt-8">Temperature: ${gs.temperatureC||22}°C</div>
              <div class="small mt-8">${(function(){
                const t = gs.weatherType||'Clear';
                if (t==='Heavy rain') return 'Heavy rain, there is a risk of flooding!';
                if (t==='Heat wave') return 'Hot conditions';
                if (t==='Rain') return 'Rainy conditions';
                return 'Normal conditions';
              })()}</div>
            </div>
          </div>

          <div class="section-sep"></div>

          <div class="markets-title mt-12">MINERAL MARKETS</div>
          <div class="markets-grid">
            <table class="markets-table">
              <thead>
                <tr><th>Mineral</th><th class="num">Now</th><th class="num">Prev</th><th class="num">Δ</th></tr>
              </thead>
              <tbody>
                <tr><td>Iron</td><td class="num">$${price('iron')}</td><td class="num">$${prev('iron')}</td><td class="num"><span class="delta ${deltaCls(delta(price('iron'), prev('iron')))}">${sign(delta(price('iron'), prev('iron')))}</span></td></tr>
                <tr><td>Copper</td><td class="num">$${price('copper')}</td><td class="num">$${prev('copper')}</td><td class="num"><span class="delta ${deltaCls(delta(price('copper'), prev('copper')))}">${sign(delta(price('copper'), prev('copper')))}</span></td></tr>
                <tr><td>Gold</td><td class="num">$${price('gold')}</td><td class="num">$${prev('gold')}</td><td class="num"><span class="delta ${deltaCls(delta(price('gold'), prev('gold')))}">${sign(delta(price('gold'), prev('gold')))}</span></td></tr>
              </tbody>
            </table>
            <div>
              <div class="small">Iron (last 7)</div>
              <canvas class="sparkline sparkline-tall" id="sp-iron-v"></canvas>
              <div class="small mt-8">Copper (last 7)</div>
              <canvas class="sparkline sparkline-tall" id="sp-copper-v"></canvas>
              <div class="small mt-8">Gold (last 7)</div>
              <canvas class="sparkline sparkline-tall" id="sp-gold-v"></canvas>
            </div>
          </div>

          <div class="actions">
            <button class="btn btn-primary" id="btn-continue">Shift Management →</button>
          </div>
        </div>
      </div>
    `;
  
    requestAnimationFrame(() => {
      const spIron = root.querySelector('#sp-iron-v');
      const spCopper = root.querySelector('#sp-copper-v');
      const spGold = root.querySelector('#sp-gold-v');
      if (spIron) renderSparkline(spIron, gs.prices.iron);
      if (spCopper) renderSparkline(spCopper, gs.prices.copper);
      if (spGold) renderSparkline(spGold, gs.prices.gold);
    });
  
    root.querySelector('#btn-continue').addEventListener('click', onNext);
    return root;
  }
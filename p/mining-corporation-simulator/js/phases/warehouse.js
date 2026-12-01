function viewWarehouse(gs, onEndDay){
    const root = document.createElement('section');
    root.className = 'modal sketch';

    const price = k => gs.prices[k][gs.prices[k].length-1];

    const inventoryTable = () => `
      <table class="table mt-8">
        <thead><tr><th>Mineral</th><th>Qty</th><th>Price</th><th>Value</th><th>Sell 25%</th></tr></thead>
        <tbody>
          ${['iron','copper','gold'].map(k=>{
            const qty = gs.storehouse[k]||0, p = price(k), val = qty*p;
            return `<tr>
              <td>${k}</td><td>${qty}</td><td>$${p}</td><td>$${val}</td>
              <td><button class="btn sell" data-k="${k}">Sell</button></td>
            </tr>`;
          }).join('')}
        </tbody>
      </table>`;

    const card = (title, statusBody, upgradesBody='') => `
      <div class="card" data-card-title="${title}">
        <div style="display:flex; justify-content:space-between; align-items:center">
          <strong>${title}</strong>
          ${upgradesBody ? `<button class="btn btn-ghost small toggle" data-card="${title}">Click for upgrades</button>` : ''}
        </div>
        <div class="mt-8 view-status">${statusBody}</div>
        ${upgradesBody ? `<div class="mt-8 view-upgrades" style="display:none">${upgradesBody}</div>` : ''}
      </div>
    `;

    const storageStatus = `
      ${inventoryTable()}
      <table class="table mt-8">
        <tbody>
          <tr>
            <td>Capacity</td>
            <td>${100 + (gs.upgrades.storageCapacity||0)*100} units</td>
            <td></td>
          </tr>
          <tr>
            <td>Security level</td>
            <td>Lvl ${(gs.upgrades.security||0)}</td>
            <td></td>
          </tr>
        </tbody>
      </table>
    `;
    const storageUpgrades = `
      <table class="table">
        <tbody>
          <tr><td>Capacity</td><td>+100 per level</td><td><button class="btn buy" data-k="storageCapacity" data-cost="${State.getUpgradeCost('storageCapacity')}">Buy $${State.getUpgradeCost('storageCapacity')}</button></td></tr>
          <tr><td>Security</td><td>Reduces theft risk</td><td><button class="btn buy" data-k="security" data-cost="${State.getUpgradeCost('security')}">Buy $${State.getUpgradeCost('security')}</button></td></tr>
        </tbody>
      </table>
    `;

    const toolsBody = `
      <table class="table">
        <thead><tr><th>Tool</th><th>Effect</th><th>Stock</th><th>Buy</th></tr></thead>
        <tbody>
          <tr>
            <td>Pickaxe</td>
            <td>+8% efficiency</td>
            <td>${(gs.tools||[]).filter(t=>t.type==='pickaxe').length}</td>
            <td><button class="btn buy-tool" data-type="pickaxe" data-cost="800">$800</button></td>
          </tr>
          <tr>
            <td ${gs.upgrades.electricity? '':'style="color:#777"'}>Power drill</td>
            <td ${gs.upgrades.electricity? '':'style="color:#777"'}>+25% (requires electricity)</td>
            <td ${gs.upgrades.electricity? '':'style="color:#777"'}>${(gs.tools||[]).filter(t=>t.type==='drill').length}</td>
            <td>
              ${gs.upgrades.electricity ? '<button class="btn buy-tool" data-type="drill" data-cost="5000">$5000</button>' : '<button class="btn" disabled title="Requires electricity upgrade">$5000</button>'}
            </td>
          </tr>
        </tbody>
      </table>
    `;

    const infraStatus = `
      <table class="table">
        <tbody>
          <tr><td>Electricity</td><td>${(gs.upgrades.electricity||0) ? 'Online' : 'None'}</td><td></td></tr>
          <tr><td>Pumps</td><td>${(gs.upgrades.pumps||0) ? 'Lvl '+gs.upgrades.pumps : 'None'}</td><td></td></tr>
          <tr><td>Ventilation</td><td>${(gs.upgrades.ventilation||0) ? 'Lvl '+gs.upgrades.ventilation : 'None'}</td><td></td></tr>
          <tr><td>Mineral transport</td><td>${(gs.upgrades.transport||0) ? 'Rail carts' : 'Manual'}</td><td></td></tr>
          <tr><td>Depth</td><td>${gs.mineDepthM||0} m</td><td></td></tr>
        </tbody>
      </table>
    `;
    const infraUpgrades = `
      <table class="table">
        <tbody>
          <tr><td>Electricity</td><td>Unlock drills, improve safety</td><td><button class="btn buy" data-k="electricity" data-cost="${State.getUpgradeCost('electricity')}">Buy $${State.getUpgradeCost('electricity')}</button></td></tr>
          <tr><td>Pumps</td><td>Reduce flooding risk</td><td><button class="btn buy" data-k="pumps" data-cost="${State.getUpgradeCost('pumps')}">Buy $${State.getUpgradeCost('pumps')}</button></td></tr>
          <tr><td>Ventilation</td><td>Reduce respiratory risk</td><td><button class="btn buy" data-k="ventilation" data-cost="${State.getUpgradeCost('ventilation')}">Buy $${State.getUpgradeCost('ventilation')}</button></td></tr>
          <tr><td>Mineral transport</td><td>Faster hauling</td><td><button class="btn buy" data-k="transport" data-cost="${State.getUpgradeCost('transport')}">Buy $${State.getUpgradeCost('transport')}</button></td></tr>
          <tr><td>Depth</td><td>Increase shaft depth by 20 m per level</td><td><button class="btn buy" data-k="depth" data-cost="${State.getUpgradeCost('depth')}">Buy $${State.getUpgradeCost('depth')}</button></td></tr>
        </tbody>
      </table>
    `;

    const highestRisk = (()=>{
      const safety = (gs.mineSafety||60)/100;
      const baseVent = Math.max(0, 0.25 - (gs.upgrades.ventilation||0)*0.08);
      const routines = (gs.upgrades.safetyRoutines||0) * 0.06;
      const electricity = (gs.upgrades.electricity||0) * 0.03;
      const pneumonia = Math.round((Math.max(0, baseVent - electricity)*(1-safety))*100);
      const falling = Math.round((Math.max(0, 0.18 - routines - electricity)*(1-safety))*100);
      const sprain = Math.round((Math.max(0, 0.12 - routines)*(1-safety))*100);
      const map = [ ['Pneumonia', pneumonia], ['Falling rock', falling], ['Slip / sprain', sprain] ];
      map.sort((a,b)=> b[1]-a[1]);
      return map[0][0];
    })();

    const safetyStatus = `
      <table class="table">
        <tbody>
          <tr><td>Overall safety</td><td>${gs.mineSafety}%</td><td></td></tr>
          <tr><td>Highest risk</td><td>${highestRisk}</td><td></td></tr>
        </tbody>
      </table>
    `;
    const safetyUpgrades = `
      <table class="table">
        <tbody>
          <tr><td>Safety routines</td><td>General safety improvement</td><td><button class="btn buy" data-k="safetyRoutines" data-cost="${State.getUpgradeCost('safetyRoutines')}">Buy $${State.getUpgradeCost('safetyRoutines')}</button></td></tr>
          <tr><td>Protective gear</td><td>Reduces injury severity</td><td><button class="btn buy" data-k="protectiveGear" data-cost="${State.getUpgradeCost('protectiveGear')}">Buy $${State.getUpgradeCost('protectiveGear')}</button></td></tr>
          <tr><td>Training</td><td>Better practices, fewer incidents</td><td><button class="btn buy" data-k="training" data-cost="${State.getUpgradeCost('training')}">Buy $${State.getUpgradeCost('training')}</button></td></tr>
          <tr><td>First aid stations</td><td>Improves recovery</td><td><button class="btn buy" data-k="firstAid" data-cost="${State.getUpgradeCost('firstAid')}">Buy $${State.getUpgradeCost('firstAid')}</button></td></tr>
          <tr><td>Emergency drills</td><td>Faster response to events</td><td><button class="btn buy" data-k="emergencyDrills" data-cost="${State.getUpgradeCost('emergencyDrills')}">Buy $${State.getUpgradeCost('emergencyDrills')}</button></td></tr>
        </tbody>
      </table>
    `;

    root.innerHTML = `
      <h2>Warehouse & Upgrades</h2>
      <div class="row">
        <div class="col" style="flex:1">
          ${card('Storage Shed', storageStatus, storageUpgrades)}
          <div class="mt-16"></div>
          ${card('Mine Infrastructure', infraStatus, infraUpgrades)}
        </div>
        <div class="col" style="flex:1">
          ${card('Business Intelligence', `
            <div class="bi-status">
              <div class="small">Dashboards</div>
              <div class="mt-8">${(gs.tech && (gs.tech['bi-analyst']||gs.tech['bi-ticker'])) ? 'See the Morning Brief for enhanced charts.' : 'None'}</div>
        
            </div>
          `, '<div class="small">Open upgrade tree for intelligence</div>')}
          <div class="mt-16"></div>
          ${card('Tool Store', toolsBody, '<div class="small">Open upgrade tree for tools</div>')}
          <div class="mt-16"></div>
          ${card('Health & Safety', safetyStatus, safetyUpgrades)}
        </div>
      </div>

      <div class="actions">
        <button class="btn" id="btn-print-risk">Print risk assessment report</button>
        <button class="btn btn-ghost" id="btn-end">End Day →</button>
      </div>
    `;
    // Toggle upgrades/status in cards; if tree exists, open full-screen upgrades modal
    root.querySelectorAll('.toggle').forEach(btn => {
      btn.addEventListener('click', (e)=>{
        const cardEl = e.currentTarget.closest('.card');
        if (!cardEl) return;
        const title = cardEl.dataset.cardTitle || '';
        const map = { 'Storage Shed':'storage', 'Tool Store':'tools', 'Mine Infrastructure':'infrastructure', 'Health & Safety':'safety', 'Business Intelligence':'intelligence' };
        const secKey = map[title];
        if (secKey && typeof viewUpgrades === 'function'){
          const modal = viewUpgrades(gs, secKey);
          root.replaceWith(modal);
          const back = modal.querySelector('#btn-close');
          if (back){
            back.addEventListener('click', ()=>{
              const newView = viewWarehouse(gs, onEndDay);
              modal.replaceWith(newView);
            });
          }
          return;
        }
        // fallback inline toggle (should not happen with tree)
        const status = cardEl.querySelector('.view-status');
        const upgrades = cardEl.querySelector('.view-upgrades');
        if (status && upgrades){
          const showUp = upgrades.style.display === 'none';
          upgrades.style.display = showUp ? '' : 'none';
          status.style.display = showUp ? 'none' : '';
          e.currentTarget.textContent = showUp ? 'Back to status' : 'Click for upgrades';
        }
      });
    });
  
    function renderUpgrade(key, title, cost, img, effect){
      const lvl = (gs.upgrades[key]||0);
      const imgTag = '';
      return `
        <div style="margin-bottom:12px; padding-bottom:10px; border-bottom:1px dotted #cfc7b6">
          ${imgTag}
          <div style="display:flex; justify-content:space-between; align-items:center; gap:12px">
            <div>
              <div><strong>${title}</strong> (lvl ${lvl})</div>
              <div class="small">${effect}</div>
            </div>
            <button class="btn buy" data-k="${key}" data-cost="${cost}">Buy $${cost}</button>
          </div>
        </div>
      `;
    }
  
    root.querySelectorAll('.sell').forEach(btn=>{
      btn.addEventListener('click', e=>{
        const k = e.currentTarget.dataset.k;
        const qty = Math.floor((gs.storehouse[k]||0) * 0.25);
        const rev = qty * price(k);
        gs.storehouse[k] -= qty;
        gs.cash += rev;
        // re-render
        const newView = viewWarehouse(gs, onEndDay);
        root.replaceWith(newView);
        updateHeader(gs);
      });
    });
  
    root.querySelectorAll('.buy').forEach(btn=>{
      btn.addEventListener('click', e=>{
        const key = e.currentTarget.dataset.k;
        const cost = Number(e.currentTarget.dataset.cost);
        if (State.buyUpgrade(key, cost)){
          const newView = viewWarehouse(gs, onEndDay);
          root.replaceWith(newView);
          updateHeader(gs);
        } else {
          alert("Not enough cash.");
        }
      });
    });

    root.querySelectorAll('.buy-tool').forEach(btn=>{
      btn.addEventListener('click', e=>{
        const type = e.currentTarget.dataset.type;
        const cost = Number(e.currentTarget.dataset.cost);
        if (State.buyTool(type, cost)){
          const newView = viewWarehouse(gs, onEndDay);
          root.replaceWith(newView);
          updateHeader(gs);
        } else {
          alert('Not enough cash or unavailable.');
        }
      });
    });
  
    root.querySelector('#btn-end').addEventListener('click', ()=>{
      onEndDay();
    });

    // Print risk assessment report (fax-like)
    const printBtn = root.querySelector('#btn-print-risk');
    if (printBtn){
      printBtn.addEventListener('click', ()=>{
        const report = document.createElement('section');
        report.className = 'modal';
        report.innerHTML = `
          <div class="fax-wrap">
            <div class="fax-hatch"></div>
            <div class="fax-paper">
              <div class="fax-heading">
                <div><strong>RISK ASSESSMENT REPORT</strong></div>
                <div class="small">Day ${gs.day}</div>
              </div>
              <div class="small">Overall safety: ${gs.mineSafety}%</div>
              <div class="section-sep"></div>
              <table class="markets-table">
                <thead><tr><th>Risk</th><th>Chance</th><th>Notes</th></tr></thead>
                <tbody>
                  ${(()=>{
                    const safety = (gs.mineSafety||60)/100;
                    const baseVent = Math.max(0, 0.25 - (gs.upgrades.ventilation||0)*0.08);
                    const baseFlood = Math.max(0, 0.20 - (gs.upgrades.pumps||0)*0.06);
                    const routines = (gs.upgrades.safetyRoutines||0) * 0.06;
                    const electricity = (gs.upgrades.electricity||0) * 0.03;
                    const gear = (gs.upgrades.protectiveGear||0) * 0.02;
                    const train = (gs.upgrades.training||0) * 0.03;
                    const drills = (gs.upgrades.emergencyDrills||0) * 0.03;
                    const firstAid = (gs.upgrades.firstAid||0) * 0.02;
                    const pneumonia = Math.round((Math.max(0, baseVent - electricity - train)*(1-safety))*100);
                    const falling = Math.round((Math.max(0, 0.18 - routines - electricity - train)*(1-safety))*100);
                    const sprain = Math.round((Math.max(0, 0.12 - routines - gear)*(1-safety))*100);
                    const flood = Math.round((Math.max(0, baseFlood - drills)*(1-safety))*100);
                    const caveIn = Math.round((Math.max(0, 0.10 - routines - train)*(1-safety))*100);
                    const equipmentFailure = Math.round((Math.max(0, 0.08 - firstAid - train)*(1-safety))*100);
                    const dustInhalation = Math.round((Math.max(0, 0.14 - baseVent - gear)*(1-safety))*100);
                    const heatStress = Math.round((Math.max(0, 0.10 - routines)*(1-safety))*100);
                    const electricalHazard = Math.round((Math.max(0, 0.06 - electricity - train)*(1-safety))*100);
                    const entrapment = Math.round((Math.max(0, 0.05 - drills - routines)*(1-safety))*100);
                    const toxicGas = Math.round((Math.max(0, 0.07 - baseVent - routines)*(1-safety))*100);
                    return `
                      <tr><td>Pneumonia (ventilation)</td><td>${pneumonia}%</td><td>Mitigated by ventilation/training</td></tr>
                      <tr><td>Falling rock</td><td>${falling}%</td><td>Reduced by routines/electricity/training</td></tr>
                      <tr><td>Slip / sprain</td><td>${sprain}%</td><td>Protective gear and routines</td></tr>
                      <tr><td>Flooding</td><td>${flood}%</td><td>Pumps and emergency drills</td></tr>
                      <tr><td>Cave-in</td><td>${caveIn}%</td><td>Routines and training</td></tr>
                      <tr><td>Equipment failure</td><td>${equipmentFailure}%</td><td>Training and first aid</td></tr>
                      <tr><td>Dust inhalation</td><td>${dustInhalation}%</td><td>Ventilation and protective gear</td></tr>
                      <tr><td>Heat stress</td><td>${heatStress}%</td><td>Routines and breaks</td></tr>
                      <tr><td>Electrical hazard</td><td>${electricalHazard}%</td><td>Electricity upgrade and training</td></tr>
                      <tr><td>Entrapment</td><td>${entrapment}%</td><td>Emergency drills, routines</td></tr>
                      <tr><td>Toxic gas exposure</td><td>${toxicGas}%</td><td>Ventilation and routines</td></tr>
                    `;
                  })()}
                </tbody>
              </table>
              <div class="actions">
                <button class="btn btn-ghost" id="btn-close-risk">Close</button>
              </div>
            </div>
          </div>
        `;
        root.replaceWith(report);
        report.querySelector('#btn-close-risk').addEventListener('click', ()=>{
          const newView = viewWarehouse(gs, onEndDay);
          report.replaceWith(newView);
        });
      });
    }
  
    return root;
  }
function viewUpgrades(gs, sectionKey){
  const root = document.createElement('section');
  root.className = 'modal sketch';

  const sec = Tech.sections[sectionKey];
  if (!sec){
    root.innerHTML = `<h2>Upgrades</h2><div class="actions"><button class="btn btn-ghost" id="btn-close">Back</button></div>`;
    return root;
  }

  root.innerHTML = `
    <h2>${sec.title} — Upgrades</h2>
    <div class="tree-wrap">
      <canvas class="tree-canvas" id="tree-lines"></canvas>
      <div class="tree-lanes" id="tree-lanes">
        <div class="lane" data-lane="A"></div>
        <div class="lane" data-lane="B"></div>
      </div>
    </div>
    <div class="actions">
      <button class="btn btn-ghost" id="btn-close">Back</button>
    </div>
  `;

  const lanesEl = root.querySelector('#tree-lanes');
  const canvas = root.querySelector('#tree-lines');
  const tooltip = document.createElement('div');
  tooltip.className = 'tooltip';
  tooltip.style.display = 'none';
  root.appendChild(tooltip);

  const nodes = sec.nodes.slice();
  const laneA = (sec.lanes && sec.lanes.A) ? sec.lanes.A : nodes.filter((_,i)=> i%2===0).map(n=> (typeof n==='string'?n:n.id));
  const laneB = (sec.lanes && sec.lanes.B) ? sec.lanes.B : nodes.filter((_,i)=> i%2===1).map(n=> (typeof n==='string'?n:n.id));
  const nodeById = new Map(nodes.map(n => [n.id, n]));

  function createNodeEl(n){
    const el = document.createElement('div');
    const tierCls = n.tier ? ` node--${n.tier}` : '';
    el.className = 'node'+tierCls;
    el.dataset.id = n.id;
    const badges = (n.badges||[]).map(b => `<span class="badge badge--${n.tier||'unlock'}">${b}</span>`).join('');
    el.innerHTML = `<div class="title">${n.title}</div><div class="badges">${badges}</div><div class="cost">$${(typeof n.cost==='function'?n.cost():n.cost)||0}</div>`;
    return el;
  }
  const laneAEl = lanesEl.querySelector('[data-lane="A"]');
  const laneBEl = lanesEl.querySelector('[data-lane="B"]');
  laneA.forEach(id => { const n = nodeById.get(id); if (n) laneAEl.appendChild(createNodeEl(n)); });
  laneB.forEach(id => { const n = nodeById.get(id); if (n) laneBEl.appendChild(createNodeEl(n)); });

  function isUnlocked(node){
    if (!node.requires || node.requires.length===0) return true;
    return node.requires.every(req => purchased.has(req));
  }

  function getPurchased(){
    const set = new Set();
    // naive: infer from state where possible
    for (const n of nodes){
      if (n.id.startsWith('storage-cap') && (gs.upgrades.storageCapacity||0) >= (n.id.endsWith('2')?2:1)) set.add(n.id);
      if (n.id.startsWith('storage-sec') && (gs.upgrades.security||0) >= (n.id.endsWith('2')?2:1)) set.add(n.id);
      if (n.id === 'tool-electricity' && (gs.upgrades.electricity||0)>0) set.add(n.id);
      if (n.id === 'tool-drill' && (gs.tools||[]).some(t=>t.type==='drill')) set.add(n.id);
      if (n.id === 'infra-vent-1' && (gs.upgrades.ventilation||0)>0) set.add(n.id);
      if (n.id === 'infra-pumps-1' && (gs.upgrades.pumps||0)>0) set.add(n.id);
      if (n.id === 'infra-depth-1' && (gs.mineDepthM||0) >= 40) set.add(n.id);
      if (n.id === 'safety-routines' && (gs.upgrades.safetyRoutines||0)>0) set.add(n.id);
      if (n.id === 'safety-gear' && (gs.upgrades.protectiveGear||0)>0) set.add(n.id);
      if (n.id === 'safety-training' && (gs.upgrades.training||0)>0) set.add(n.id);
      if (n.id === 'safety-firstaid' && (gs.upgrades.firstAid||0)>0) set.add(n.id);
      if (n.id === 'safety-drills' && (gs.upgrades.emergencyDrills||0)>0) set.add(n.id);
    }
    return set;
  }

  let purchased = getPurchased();

  function refreshNodeStates(){
    purchased = getPurchased();
    nodes.forEach(n=>{
      const el = lanesEl.querySelector(`.node[data-id="${n.id}"]`);
      if (!el) return;
      el.classList.toggle('purchased', purchased.has(n.id));
      el.classList.toggle('locked', !isUnlocked(n) && !purchased.has(n.id));
    });
    drawLines();
  }

  function drawLines(){
    const dpr = window.devicePixelRatio || 1;
    const rect = lanesEl.getBoundingClientRect();
    canvas.width = rect.width * dpr; canvas.height = rect.height * dpr;
    canvas.style.width = rect.width + 'px'; canvas.style.height = rect.height + 'px';
    const ctx = canvas.getContext('2d');
    ctx.scale(dpr,dpr);
    ctx.clearRect(0,0,rect.width,rect.height);
    ctx.strokeStyle = '#ccbfa8'; ctx.lineWidth = 2;
    function lineBetween(fromEl, toEl){
      const a = fromEl.getBoundingClientRect(); const b = toEl.getBoundingClientRect();
      const x1 = a.left - rect.left + a.width/2, y1 = a.top - rect.top + a.height;
      const x2 = b.left - rect.left + b.width/2, y2 = b.top - rect.top;
      ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
    }
    // Lane vertical links
    [laneA, laneB].forEach(lane => {
      for (let i=0; i<lane.length-1; i++){
        const from = lanesEl.querySelector(`.node[data-id="${lane[i]}"]`);
        const to = lanesEl.querySelector(`.node[data-id="${lane[i+1]}"]`);
        if (from && to) lineBetween(from, to);
      }
    });
    // Explicit requires
    nodes.forEach(n=>{
      if (!n.requires) return;
      n.requires.forEach(reqId=>{
        const from = lanesEl.querySelector(`.node[data-id="${reqId}"]`);
        const to = lanesEl.querySelector(`.node[data-id="${n.id}"]`);
        if (from && to) {
          ctx.setLineDash(purchased.has(reqId)?[]:[4,4]);
          ctx.strokeStyle = purchased.has(reqId)?'#8a7f6b':'#d0c6b3';
          lineBetween(from, to);
          ctx.setLineDash([]);
          ctx.strokeStyle = '#ccbfa8';
        }
      });
    });
  }

  function showTooltip(node, el){
    const cost = (typeof node.cost === 'function') ? node.cost() : node.cost;
    const dataLines = (node.data||[]).map(d=>`<div>• ${d}</div>`).join('') || '<div>• No direct simulation impact</div>';
    const isLocked = !isUnlocked(node);
    const isBought = purchased.has(node.id);
    tooltip.innerHTML = `
      <div><strong>${node.title}</strong></div>
      <div class="row mt-8">
        <div class="col" style="flex:1">
          <div class="small"><strong>Data</strong></div>
          <div class="small mt-8">${dataLines}</div>
        </div>
        <div class="col" style="flex:1">
          <div class="small"><strong>Description</strong></div>
          <div class="small mt-8">${node.desc}</div>
        </div>
      </div>
      <div class="small mt-8">Cost: $${cost} ${isBought ? '(Purchased)' : isLocked ? '(Locked)' : ''}</div>
      <div class="actions mt-8">
        <button class="btn btn-primary" id="btn-buy-node" ${isLocked || isBought ? 'disabled' : ''}>Buy</button>
        <button class="btn btn-ghost" id="btn-cancel-node">Cancel</button>
      </div>
    `;
    tooltip.classList.add('center');
    tooltip.style.display = '';
    lanesEl.querySelectorAll('.node').forEach(n=> n.classList.remove('selected'));
    el.classList.add('selected');
    const buyBtn = tooltip.querySelector('#btn-buy-node');
    const cancelBtn = tooltip.querySelector('#btn-cancel-node');
    buyBtn.addEventListener('click', ()=>{
      if (purchased.has(node.id)) return hideTooltip();
      if (!isUnlocked(node)) return hideTooltip();
      const ok = node.effect && node.effect(cost);
      if (ok){ refreshNodeStates(); updateHeader(gs); hideTooltip(); }
      else alert('Not enough cash or unavailable.');
    });
    cancelBtn.addEventListener('click', hideTooltip);
  }
  function hideTooltip(){ tooltip.style.display = 'none'; }

  lanesEl.querySelectorAll('.node').forEach(el=>{
    const node = nodes.find(n=> n.id === el.dataset.id);
    el.addEventListener('click', ()=> showTooltip(node, el));
  });

  refreshNodeStates();
  window.addEventListener('resize', drawLines);

  // Back button wired by caller
  return root;
}



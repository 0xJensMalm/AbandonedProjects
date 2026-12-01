function viewRoster(gs, onNext){
    const root = document.createElement('section');
    root.className = 'modal sketch';
  
    root.innerHTML = `
      <h2>Shift Management / <a href="#" id="tab-staff" class="h2-link">Staff Management</a></h2>
      <div class="row mt-8">
        <div class="col" style="flex:2">
          <strong>Staff Overview</strong>
          <table class="table mt-8">
            <thead>
              <tr>
                <th>Name</th><th>Skill</th><th>Efficiency</th><th>Health</th><th>Wage</th><th>Tool</th><th>Assign</th><th>Assignment</th>
              </tr>
            </thead>
            <tbody id="tbl-staff"></tbody>
          </table>
        </div>
      </div>

      <div class="row mt-16">
        <div class="col" style="flex:1">
          <strong>Hiring Pool</strong>
          <table class="table mt-8">
            <thead><tr><th>Name</th><th>Skill</th><th>Wage</th><th></th></tr></thead>
            <tbody id="tbl-hire"></tbody>
          </table>
        </div>
        <div class="col" style="flex:2">
          <strong>Vein Status</strong>
          <table class="table mt-8">
            <thead>
              <tr>
                <th>Vein</th><th>Mineral</th><th>Richness</th><th>Depth</th><th>Hazard</th><th>Assigned Workers</th>
              </tr>
            </thead>
            <tbody id="tbl-veins"></tbody>
          </table>
        </div>
      </div>
      <div class="actions">
        <button class="btn btn-ghost" id="btn-next">Start Shift →</button>
      </div>
    `;
  
    // Staff table
    const tbody = root.querySelector('#tbl-staff');
    const assignmentOf = sid => gs.assignments.find(a=>a.staffId===sid)?.veinId || '-';
    const toolCell = s => {
      const ta = gs.toolAssignments && gs.toolAssignments[s.id];
      if (!ta) return '-';
      const t = (gs.tools||[]).find(tt=>tt.id===ta.toolId);
      const cap = str => str ? str.charAt(0).toUpperCase() + str.slice(1) : 'Tool';
      return `${cap(t?.type||'Tool')} (+${Math.round((ta.efficiency||0)*100)})`;
    };
    tbody.innerHTML = gs.staff.map(s => `
      <tr>
        <td>${s.name} ${s.injured?'<span title="injured">⚕</span>':''}</td>
        <td>${s.skill}</td>
        <td>${s.efficiency||Math.round(0.5*(s.skill||50)+0.5*(gs.morale||70))}%</td>
        <td>${Math.max(0, s.health||100)}%</td>
        <td>$${s.wage}</td>
        <td>${toolCell(s)}</td>
        <td>
          <button class="btn btn-success assign-btn" data-staff-id="${s.id}">⛏️ Assign</button>
        </td>
        <td>${assignmentOf(s.id)}</td>
      </tr>
    `).join('');

    // Assign popover helpers
    function closeAnyAssignPopovers(){
      document.querySelectorAll('.assign-popover').forEach(el => el.remove());
      window.removeEventListener('keydown', handleEscClose, true);
      window.removeEventListener('mousedown', handleOutsideClick, true);
    }
    function handleEscClose(e){ if (e.key === 'Escape') closeAnyAssignPopovers(); }
    function handleOutsideClick(e){
      const pop = document.querySelector('.assign-popover');
      if (!pop) return;
      if (!pop.contains(e.target)) closeAnyAssignPopovers();
    }
    function openVeinMenu(staffId, anchor){
      // Toggle if already open for this staff
      const existing = document.querySelector(`.assign-popover[data-staff-id="${staffId}"]`);
      if (existing) { closeAnyAssignPopovers(); return; }
      closeAnyAssignPopovers();
      const rect = anchor.getBoundingClientRect();
      const menu = document.createElement('div');
      menu.className = 'assign-popover';
      menu.setAttribute('role','menu');
      menu.setAttribute('data-staff-id', String(staffId));
      const currentVein = (gs.assignments.find(a=>a.staffId===staffId)?.veinId) || null;
      const availableVeins = (typeof State !== 'undefined' && State.getAvailableVeins) ? State.getAvailableVeins() : (gs.veins||[]);
      menu.innerHTML = `
        <div class="assign-popover-inner">
          ${availableVeins.map(v=>{
            const isCurrent = currentVein === v.id;
            const label = `${v.id} — ${v.mineral}`;
            return `<button class="btn btn-ghost menu-item${isCurrent?' is-current':''}" ${isCurrent?'disabled':''} data-vein="${v.id}" data-staff="${staffId}">${isCurrent?'✓ ':''}${label}</button>`;
          }).join('')}
        </div>
      `;
      document.body.appendChild(menu);
      // Position below the button
      const top = Math.min(rect.bottom + 6, window.innerHeight - (menu.offsetHeight + 8));
      const left = Math.min(rect.left, window.innerWidth - (menu.offsetWidth + 8));
      menu.style.position = 'fixed';
      menu.style.top = `${Math.max(8, top)}px`;
      menu.style.left = `${Math.max(8, left)}px`;
      // Wire clicks
      menu.querySelectorAll('.menu-item').forEach(btn => {
        btn.addEventListener('click', e => {
          const sid = Number(e.currentTarget.dataset.staff);
          const veinId = e.currentTarget.dataset.vein;
          State.assign(sid, veinId);
          closeAnyAssignPopovers();
          const newView = viewRoster(gs, onNext); root.replaceWith(newView);
        });
      });
      // Close handlers
      window.addEventListener('keydown', handleEscClose, true);
      // Delay to avoid immediate close from originating click
      setTimeout(()=>{
        window.addEventListener('mousedown', handleOutsideClick, true);
      }, 0);
    }

    // Assign button event binding
    tbody.querySelectorAll('.assign-btn').forEach(btn => {
      btn.addEventListener('click', e => {
        openVeinMenu(Number(e.currentTarget.dataset.staffId), e.currentTarget);
      });
    });

    // Hiring Pool table
    const tblHire = root.querySelector('#tbl-hire');
    tblHire.innerHTML = gs.applicants.map(a=>`
      <tr>
        <td>${a.name}</td>
        <td>${a.skill}</td>
        <td>$${a.wage}</td>
        <td><button class="btn hire" data-id="${a.id}">Hire</button></td>
      </tr>
    `).join('');
    tblHire.querySelectorAll('.hire').forEach(btn=>{
      btn.addEventListener('click', e=>{
        State.hire(Number(e.currentTarget.dataset.id));
        const newView = viewRoster(gs, onNext); root.replaceWith(newView);
      });
    });

    // Vein Status table
    const tblVeins = root.querySelector('#tbl-veins');
    const assignedByVein = new Map();
    gs.assignments.forEach(a=>{ if(!assignedByVein.has(a.veinId)) assignedByVein.set(a.veinId, []); assignedByVein.get(a.veinId).push(a.staffId); });
    const workerChip = (sid) => {
      const s = gs.staff.find(x=>x.id===sid);
      return s ? `<span class="pill" data-sid="${sid}">${s.name} <button class="btn" data-unassign="${sid}" title="Remove" style="padding:2px 6px; margin-left:6px">×</button></span>` : '';
    };
    const visibleVeins = (typeof State !== 'undefined' && State.getAvailableVeins) ? State.getAvailableVeins() : (gs.veins||[]);
    tblVeins.innerHTML = visibleVeins.map(v=>`
      <tr>
        <td>${v.id}</td>
        <td>${v.mineral}</td>
        <td>${Math.round(v.richness*100)}%</td>
        <td>${v.depth}</td>
        <td>${Math.round(v.hazard*100)}%</td>
        <td>${(assignedByVein.get(v.id)||[]).map(workerChip).join(' ') || '-'}</td>
      </tr>
    `).join('');
    tblVeins.querySelectorAll('button[data-unassign]').forEach(btn=>{
      btn.addEventListener('click', e=>{
        State.unassign(Number(e.currentTarget.dataset.unassign));
        const newView = viewRoster(gs, onNext); root.replaceWith(newView);
      });
    });
  
    root.querySelector('#btn-next').addEventListener('click', onNext);
    const tabStaff = root.querySelector('#tab-staff');
    if (tabStaff) tabStaff.addEventListener('click', (e)=>{ e.preventDefault(); if (window.navigateTo) window.navigateTo(Phase.STAFF); });
    return root;
  }
function viewStaffManagement(gs, onClose){
    const root = document.createElement('section');
    root.className = 'modal sketch';

    const rows = gs.staff.map(s=>{
      const ta = (gs.toolAssignments && gs.toolAssignments[s.id]) || null;
      const tool = ta ? (gs.tools || []).find(t=>t.id===ta.toolId) : null;
      const cap = str => str ? str.charAt(0).toUpperCase() + str.slice(1) : 'Tool';
      const toolLabel = ta ? `${cap(tool?.type||'Tool')} (+${Math.round((ta.efficiency||0)*100)})` : '-';
      return `
      <tr>
        <td>${s.name} ${s.injured?'<span title="injured">⚕</span>':''}</td>
        <td>${s.skill}</td>
        <td>${s.efficiency||Math.round(0.5*(s.skill||50)+0.5*(gs.morale||70))}%</td>
        <td>$${s.wage}</td>
        <td>${Math.max(0, s.health||100)}%</td>
        <td>${toolLabel}</td>
      </tr>
    `;
    }).join('');

    root.innerHTML = `
      <h2>Staff Management <span class="small">/ <a href="#" id="tab-shift">Shift Management</a></span></h2>
      <div class="row">
        <div class="col">
          <strong>Workers</strong>
          <table class="table mt-8">
            <thead><tr><th>Name</th><th>Skill</th><th>Fatigue</th><th>Wage</th><th>Health</th><th>Tool</th></tr></thead>
            <tbody>${rows}</tbody>
          </table>
          <div class="actions">
            <button class="btn btn-ghost" id="btn-close">Close</button>
            <button class="btn btn-primary" id="btn-auto-tools">Auto-assign Tools</button>
          </div>
        </div>
      </div>
    `;

    root.querySelector('#btn-close').addEventListener('click', onClose);
    const tabShift = root.querySelector('#tab-shift');
    if (tabShift) tabShift.addEventListener('click', (e)=>{ e.preventDefault(); if (window.navigateTo) window.navigateTo(Phase.ROSTER); });
    root.querySelector('#btn-auto-tools').addEventListener('click', ()=>{
      State.autoAssignTools();
      const newView = viewStaffManagement(gs, onClose);
      root.replaceWith(newView);
    });

    return root;
}



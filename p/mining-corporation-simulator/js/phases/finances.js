function viewFinances(gs, onClose){
    const root = document.createElement('section');
    root.className = 'modal sketch';

    root.innerHTML = `
      <h2>Finances</h2>
      <div class="row">
        <div class="col">
          <strong>Overview</strong>
          <div class="mt-8 small">This section will show cashflow, revenue, wages, and contracts in a future update.</div>
        </div>
      </div>
      <div class="actions">
        <button class="btn btn-ghost" id="btn-close">Close</button>
      </div>
    `;

    root.querySelector('#btn-close').addEventListener('click', onClose);
    return root;
}



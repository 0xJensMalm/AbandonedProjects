// Simple phase router
const Phase = {
    MORNING: 'morning',
    ROSTER: 'roster',
    STAFF: 'staff',
    SIM: 'sim',
    REPORT: 'report',
    WAREHOUSE: 'warehouse',
    FINANCES: 'finances',
  };
  
  let currentPhase = Phase.MORNING;
  const root = document.getElementById('phase-root');
  
  function updateHeader(gs){
    document.getElementById('hdr-day').textContent = gs.day;
    const depthEl = document.getElementById('hdr-depth');
    if (depthEl) depthEl.textContent = (gs.mineDepthM||0) + ' m';
    document.getElementById('hdr-cash').textContent = gs.cash;
    document.getElementById('hdr-rep').textContent = gs.reputation;
    const moraleEl = document.getElementById('hdr-morale');
    if (moraleEl) moraleEl.textContent = Math.round(50 + (gs.reputation||0)/2);
    const safetyEl = document.getElementById('hdr-safety');
    if (safetyEl) safetyEl.textContent = Math.round(gs.mineSafety||0);
    const ironEl = document.getElementById('hdr-iron');
    const copperEl = document.getElementById('hdr-copper');
    const goldEl = document.getElementById('hdr-gold');
    if (ironEl) ironEl.textContent = gs.storehouse.iron;
    if (copperEl) copperEl.textContent = gs.storehouse.copper;
    if (goldEl) goldEl.textContent = gs.storehouse.gold;
  }
  
  function render(){
    updateHeader(gameState);
    root.innerHTML = '';
    let view;
    if (currentPhase === Phase.MORNING){
      view = viewMorningBrief(gameState, ()=>{
        currentPhase = Phase.ROSTER; render();
      });
    }
    else if (currentPhase === Phase.ROSTER){
      view = viewRoster(gameState, ()=>{
        // auto-assign tools before sim
        State.autoAssignTools();
        currentPhase = Phase.SIM; render();
      });
    }
    else if (currentPhase === Phase.STAFF){
      view = viewStaffManagement(gameState, ()=>{
        // back to roster by default
        currentPhase = Phase.ROSTER; render();
      });
    }
    else if (currentPhase === Phase.SIM){
      view = viewSimulateShift(gameState, ()=>{
        currentPhase = Phase.REPORT; render();
      });
    }
    else if (currentPhase === Phase.REPORT){
      view = viewShiftReport(gameState, ()=>{
        currentPhase = Phase.WAREHOUSE; render();
      });
    }
    else if (currentPhase === Phase.WAREHOUSE){
      view = viewWarehouse(gameState, ()=>{
        // End day
        gameState.cash = Math.round(gameState.cash); // tidy
        State.nextDay();
        currentPhase = Phase.MORNING;
        render();
      });
    }
    else if (currentPhase === Phase.FINANCES){
      view = viewFinances(gameState, ()=>{
        currentPhase = Phase.MORNING; render();
      });
    }
    if (view) root.appendChild(view);
  }
  
  window.addEventListener('DOMContentLoaded', ()=>{
    // simple nav helper for bookmarks
    window.navigateTo = (phase)=>{ currentPhase = phase; render(); };

    // topbar nav (if present)
    const navMorning = document.getElementById('nav-morning');
    if (navMorning) navMorning.addEventListener('click', (e)=>{ e.preventDefault(); currentPhase = Phase.MORNING; render(); });
    const navRoster = document.getElementById('nav-roster');
    if (navRoster) navRoster.addEventListener('click', (e)=>{ e.preventDefault(); currentPhase = Phase.STAFF; render(); });
    const navShifts = document.getElementById('nav-shifts');
    if (navShifts) navShifts.addEventListener('click', (e)=>{ e.preventDefault(); currentPhase = Phase.ROSTER; render(); });
    const navWarehouse = document.getElementById('nav-warehouse');
    if (navWarehouse) navWarehouse.addEventListener('click', (e)=>{ e.preventDefault(); currentPhase = Phase.WAREHOUSE; render(); });
    const navFin = document.getElementById('nav-finances');
    if (navFin) navFin.addEventListener('click', (e)=>{ e.preventDefault(); currentPhase = Phase.FINANCES; render(); });
    render();
  });
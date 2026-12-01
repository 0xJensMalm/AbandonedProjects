// Keep simulation time independent from the cost of presenting it.
export function createFrameBudget() {
  let lastRender=-Infinity, lastUi=-Infinity;
  return {
    next(now, {paused, covered, hidden=false, interactive=false}) {
      if(hidden) { lastRender=-Infinity; lastUi=-Infinity; return {render:false,ui:false}; }
      const ui=interactive || now-lastUi>=100;
      if(ui)lastUi=now;
      const render=!covered && (!paused || interactive || now-lastRender>=100);
      if(covered)lastRender=-Infinity; // closing the map must redraw immediately
      else if(render)lastRender=now;
      return {render,ui};
    },
  };
}

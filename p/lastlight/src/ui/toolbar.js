// The build menu: tabs of tiles with a drawn thumbnail, name and cost. Docked above the bottom bar.
import { $ } from './dom.js';
import { TYPES, CELL_COST } from '../types.js';
import { canAfford, costText } from '../world.js';
import { thumbnail } from '../render.js';

const TABS = [
  ['Structure', ['cell:wall', 'cell:door', 'cell:window', 'cell:floor', 'cell:erase']],
  ['Furniture', ['obj:bed', 'obj:hide', 'obj:fireplace', 'obj:stove', 'obj:workbench']],
  ['Storage', ['obj:chest', 'obj:woodrack', 'obj:crate', 'obj:box', 'obj:shelf', 'obj:sacks', 'obj:keg', 'obj:barrel', 'obj:cellar']],
  ['Power', ['cell:cable', 'obj:junction', 'obj:switch', 'obj:lamp', 'obj:fusebox', 'obj:battery', 'obj:pole']],
  ['Farm', ['plot:field', 'obj:fishtrap']],
  ['Defence', ['obj:fence', 'obj:gate', 'obj:gatebell', 'obj:bell']],
];
const NAMES = { cable: 'Cable', wall: 'Wall', door: 'Door', window: 'Window', floor: 'Floor', erase: 'Remove', field: 'Field' };
const TIPS = {
  'obj:fence':'Blocks movement without forming a room. Rotate with R; place sections end to end.',
  'obj:gate':'A walkable entrance. Place over a fence to replace it; direction snaps to the fence. Opens for anyone.',
  'obj:gatebell':'A wooden gate with a bell. Warns you when a stranger passes through; no power needed.',
  'obj:chest':'General storage in a compact footprint. 5 × 4 slots. Not locked.',
  'obj:woodrack':'Wood only. 6 × 4 slots. The stack shrinks as wood is used.',
  'cell:wall': 'Drag to paint a run of wall.', 'cell:door': 'On a wall it becomes a door.', 'cell:window': 'On a wall it becomes a window.',
  'cell:floor': 'Drag to lay planks.', 'cell:erase': 'Remove blueprints, walls, floors or furniture. Built things refund half.',
  'obj:lamp': 'Needs a roof, and the fuse box or a live junction box within about 4 tiles.', 'obj:fusebox': 'Mounts on a wall. Brings power into the building.',
  'obj:crate': 'Holds anything. 6 × 4 slots.', 'obj:box': 'Holds anything. 3 × 2 slots.',
  'obj:shelf': 'Food and small things. 2 × 6 slots.', 'obj:sacks': 'Food only. 4 × 4 slots.', 'obj:keg': 'Food only. 2 × 2 slots.',
  'obj:barrel': 'Holds 100 L of water. Fills a little when it rains outside.',
  'obj:battery': 'Needs a roof and a fuse box in the building. Stores 1200 Wh.',
  'obj:fireplace': 'An open fire on stones. Indoors it warms the room; outside it lights the yard. Burns wood fast.',
  'obj:stove': 'Needs a roof; the pipe goes up through it. Small, but warms a room better than an open fire on half the wood.',
  'obj:cellar': 'Dug with a shovel. Stays cool all year: food keeps far longer.',
  'plot:field': 'Drag out an area. Elias turns the soil with a shovel; then choose what it grows. The Garden lens (P) shows the soil.',
  'obj:fishtrap': 'Goes in the stream. Fills with fish over time; emptied by Haul.',
  'cell:cable': 'Drag to lay copper cable, through walls or along the ground. Shown in the Power lens (P).',
  'obj:junction': 'Mounts on a wall. Live when cable links it to the fuse box; lamps within about 4 tiles hook up to it.',
  'obj:switch': 'Mounts on a wall. Turns this room\'s lamps on or off.',
  'obj:workbench': 'Make tools and parts from blueprints. Select it to queue what to make.',
  'obj:pole': 'Carries the power line. Each span reaches about 8 tiles from the last pole or the turbine.',
  'obj:bell': 'A cord across a path. Wakes you when someone walks into it. No power needed.', 'obj:bed': 'Where your survivor sleeps.', 'obj:hide': 'A rug. Walkable.',
};
const costFor = (id) => { const [kind, type] = id.split(':'); return kind === 'plot' ? {} : kind === 'cell' ? (type === 'erase' ? {} : CELL_COST[type]) : TYPES[type].cost || {}; };
const nameOf = (id) => { const [kind, type] = id.split(':'); return kind === 'cell' || kind === 'plot' ? NAMES[type] : TYPES[type].name; };

export function createToolbar(app) {
  const el = $('tools');
  let tab = 0;
  function build() {
    el.innerHTML = `<div class="bhead"><div class="tabs">${TABS.map(([name], i) => `<button class="tab ${i === tab ? 'on' : ''}" data-tab="${i}">${name}</button>`).join('')}</div>
<span class="bhint" id="bhint">Pick something to build</span><button class="x" data-close aria-label="Close">×</button></div>
<div class="tiles">${TABS[tab][1].map((id) => `<button class="bt" data-tool="${id}" title="${TIPS[id] || ''}"><span class="th" data-th="${id}"></span><span class="bn">${nameOf(id)}</span><span class="bc">${id === 'cell:erase' ? 'refunds half' : id.startsWith('plot:') ? 'shovel work, seeds' : costText(costFor(id))}</span></button>`).join('')}</div>`;
    for (const h of el.querySelectorAll('[data-th]')) h.appendChild(thumbnail(h.dataset.th));
  }
  build();
  el.addEventListener('click', (e) => {
    if (e.target.closest('[data-close]')) return app.toggleBuild();
    const t = e.target.closest('[data-tab]');
    if (t) { tab = +t.dataset.tab; build(); return; }
    const b = e.target.closest('button[data-tool]');
    if (!b) return;
    const [kind, type] = b.dataset.tool.split(':');
    const s = app.state.tool;
    if (s && s.kind === kind && s.type === type) return app.cancelBuild();
    app.setTool({ kind, type });
  });
  return {
    sync() {
      const { state, world } = app;
      const instant = world.settings.instantBuild;
      for (const b of el.querySelectorAll('button[data-tool]')) {
        const [kind, type] = b.dataset.tool.split(':');
        b.classList.toggle('on', !!(state.tool && state.tool.kind === kind && state.tool.type === type));
        b.classList.toggle('poor', !canAfford(world, costFor(b.dataset.tool)));
      }
      const hint = $('bhint');
      if (hint) {
        const t = state.tool;
        const txt = !t ? 'Pick something to build' : `${(t.kind === 'cell' || t.kind === 'plot') && t.type !== 'erase' ? 'Click or drag to place' : t.type === 'erase' ? 'Click or drag to remove' : 'Click to place · R rotates'} · Esc or right-click to stop${!instant && t.type !== 'erase' ? ' · placed as blueprints' : ''}`;
        if (hint.textContent !== txt) hint.textContent = txt;
      }
    },
  };
}

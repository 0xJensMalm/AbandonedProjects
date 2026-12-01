// What the info panel says about each object type. A = context from inspect.buildContext().
// Inventory (grid, space, food value) is added generically by the inspector for anything with storage.

export const axes = (out, rel, eff) => [
  { axis: 'Output', name: out[0], effect: out[1], cost: out[2] },
  { axis: 'Reliability', name: rel[0], effect: rel[1], cost: rel[2] },
  { axis: 'Efficiency', name: eff[0], effect: eff[1], cost: eff[2] },
];
const secure = (cost) => [{ axis: 'Security', name: 'Lockable lid', effect: 'Contents are stolen last', cost }];

export const INFO = {
  fence:()=>({tag:'Yard · boundary',desc:'Weathered timber rails between stout posts. Blocks passage, but does not enclose a room.',rows:[['Passage','Blocked']]}),
  gate:()=>({tag:'Yard · entrance',desc:'A braced timber gate on iron hinges. Opens for anyone passing, including strangers. It is not locked.',rows:[['Passage','Automatic']]}),
  gatebell:o=>({tag:'Yard · alarm',desc:'A gate latch linked to a brass bell. A passing stranger rings it and can wake Elias. Needs no electricity.',rows:[['Passage','Automatic'],['Last rang',o.rang || 'Never']]}),
  chest:()=>({tag:'Storage · chest',desc:'A planked lid, iron straps and a simple clasp. Compact general storage; the clasp is not a lock.'}),
  woodrack:()=>({tag:'Storage · firewood',desc:'Split wood stacked between timber uprights. Accepts only wood. The visible stack reflects the supply available for building and heating.'}),
  tree: (o) => ({
    tag: 'Nature · tree',
    desc: ['A tall pine, wind-bent to the east.', 'Old birch, half the leaves already gone.', 'A spruce with a dead lower crown.', 'A wide oak that has outlived everyone who planted here.'][o.seed % 4],
    rows: [['Girth', `${Math.round(o.r * 0.9)} cm`], ['Wood yield', `~${Math.round(o.r / 5)} wood`], ['Shade', 'Heavy at midday']],
  }),
  bush: (o) => ({
    tag: 'Nature · shrub',
    desc: o.berries ? 'Thorny and stubborn, but the berries are worth the scratches.' : 'Dense scrub that hides small animals and the occasional thief.',
    rows: [['Yield', o.berries ? 'Berries, ~4 per day (placeholder)' : `~${Math.round(o.r / 8)} wood`], ['Cover', 'Hides things from view']],
  }),
  stump: () => ({ tag: 'Nature · remains', desc: 'What is left after the axe. It will rot slowly, or you can dig it out.', rows: [['Rot', 'Slow']] }),
  crate: () => ({
    tag: 'Storage · container', desc: 'An open slatted crate. Its contents are visible from above; holds any item that fits.',
    material: { name: 'Pine slats', upgrade: 'Lockable lid' }, rows: [['Secured', 'No: stolen first']], upgrades: secure('Scrap ×3, Lock ×1'),
  }),
  box: () => ({
    tag: 'Storage · container', desc: 'A crate on its side. Holds a book, a chipped cup, and nothing worth stealing.',
    material: { name: 'Salvaged boards', upgrade: 'Lockable lid' }, rows: [['Secured', 'No: stolen first']], upgrades: secure('Scrap ×2'),
  }),
  barrel: (o, A) => ({
    tag: 'Storage · liquid', desc: 'Hauled by hand from the stream every morning. This is the chore a pump will replace.',
    material: { name: 'Oak staves, iron hoops', upgrade: 'Lidded barrel' },
    connected: [{ key: 'stream', via: 'filled from' }],
    rows: [['Water', `${o.water ?? 0} / 100 L`], ['Refill', 'By hand, 20 trips']],
    upgrades: [{ axis: 'Automation', name: 'Pump and pipe', effect: 'Fills itself', cost: 'Phase 2' }],
  }),
  keg: () => ({ tag: 'Storage · food', desc: 'A small sealed keg. Smells of brine.', material: { name: 'Pine staves', upgrade: 'Sealed lid' } }),
  bed: () => ({
    tag: 'House · furniture', desc: 'A plank frame, a straw mattress and a wool blanket. The only place you are truly vulnerable.',
    material: { name: 'Plank frame, straw mattress', upgrade: 'Feather mattress' },
    rows: [['Rest per night', '8 h → full rest (placeholder)'], ['Wake threshold', 'Light sleeper']],
    upgrades: [{ axis: 'Comfort', name: 'Feather mattress', effect: 'Rest +20%', cost: 'Feathers ×30' }, { axis: 'Safety', name: 'Bedside alarm cord', effect: 'Wakes you on trigger', cost: 'Wire ×4, Tin ×2' }],
  }),
  shelf: () => ({
    tag: 'Storage · shelving', desc: 'Preserves, tins and a few things you are unsure about.',
    material: { name: 'Plank shelf', upgrade: 'Locked cabinet' }, rows: [['Secured', 'No: stolen first']],
    upgrades: [{ axis: 'Security', name: 'Locked cabinet', effect: 'Contents stolen last', cost: 'Planks ×8, Lock ×1' }],
  }),
  sacks: () => ({ tag: 'Storage · food', desc: 'Three sacks, one with a hole you keep meaning to mend.', material: { name: 'Burlap', upgrade: 'Patched burlap' }, rows: [['Secured', 'No: stolen first']] }),
  pile: () => ({ tag: 'Storage · loose', desc: 'Things on the ground: felled wood, or whatever was in a container you took apart. Out in the open, it is the first thing a thief takes.', rows: [['Secured', 'No: stolen first']] }),
  hide: () => ({ tag: 'House · furniture', desc: 'A rug woven from rag strips and wool. Hides a loose floorboard.', material: { name: 'Woven rags', upgrade: 'Wool rug' }, rows: [['Warmth', '+1'], ['Hiding spot', 'Under the hide (empty)']] }),
  lamp: (o, A) => ({
    tag: 'Power · consumer', desc: 'A bare bulb under a tin shade. Warm enough to read by and bright enough to be seen from the treeline.',
    material: { name: 'Filament bulb, tin shade', upgrade: 'LED bulb' },
    connected: A.lampWired(o) && A.fusebox ? [{ key: A.fusebox, via: 'powered by' }] : [],
    rows: [['Mode', o.mode === 'on' ? 'On' : o.mode === 'off' ? 'Off' : 'Auto (dusk to dawn)'], ['Draw', A.lampWired(o) ? (A.powered ? '25 W when lit' : '0 W (no supply)') : '0 W (not hooked up: no live junction box or fuse box within reach)'], ['Light radius', '4 m'], ['Visible from outside', 'Yes, through the windows']],
    upgrades: axes(['Brighter bulb', 'Radius +1 m', 'Copper ×1'], ['Shielded socket', 'Fewer failures', 'Scrap ×1'], ['LED bulb', '25 W → 8 W', 'Parts ×3']),
  }),
  fusebox: (o, A) => ({
    tag: 'Power · distribution', desc: 'Two glass fuses and a hand-scrawled warning. Everything in the house hangs off this.',
    material: { name: 'Steel case, glass fuses', upgrade: 'Breaker panel' },
    connected: A.isMainFuse(o)
      ? [...(A.wire ? [{ key: 'wire', via: 'power line in' }] : []), ...(A.wireIn ? [{ key: 'wire-in', via: 'ceiling run' }] : []), ...A.lamps.map((k) => ({ key: k, via: 'feeds' }))]
      : [],
    rows: A.isMainFuse(o)
      ? [['Breaker limit', '500 W'], ['Current draw', A.cut ? '0 W (no supply)' : `${A.pw.loadW} W`], ['Battery slot', 'Empty (Phase 1)']]
      : [['Status', 'Not connected: the power line runs to another fuse box']],
    upgrades: axes(['Heavier breaker', 'Limit 500 → 800 W', 'Copper ×4, Scrap ×3'], ['Surge guard', 'Survives brownout spikes', 'Scrap ×5'], ['Priority switch', 'Sheds lights before traps', 'Wire ×6']),
  }),
  rope: () => ({ tag: 'Tool', desc: 'Forty metres of mixed twine, mostly knots.', rows: [['Length', '40 m']] }),
  logs: (o) => ({ tag: 'Outside · stock', desc: 'Split last autumn. Stacked against the east wall where the rain gets it anyway.', rows: [['Stock', `${o.logs ?? 0} logs`], ['Burn rate', '2 / night in winter']] }),
  generator: (o, A) => (o.fix ? {
    tag: 'Power · generator, empty', desc: 'The hunters\' turbine housing: a belt, a pulley, and an empty space where the alternator sat. Someone took it, or it rotted out.',
    connected: A.wheel ? [{ key: A.wheel, via: 'belt drive' }] : [],
    rows: [['Production', '0 W: no alternator'], ['Needs', 'An alternator and 2 scrap (the old car has one)'], ['How', 'Select Elias, right-click: Fit the alternator']],
  } : {
    tag: 'Power · generator, DIY', desc: 'Hand-wound copper coil on a scrapped alternator frame. Loud, warm, and mostly reliable.',
    material: { name: 'Salvaged alternator, copper wire', upgrade: 'Re-wound coil' },
    connected: [...(A.wire ? [{ key: A.fusebox || 'wire', via: 'power line' }] : []), ...(A.wheel ? [{ key: A.wheel, via: 'belt drive' }] : [])],
    rows: [['Production', A.cut ? `${A.pw.genW} W (stranded: line cut)` : `${A.pw.genW} W (85% of shaft)`], ['Output', 'DC, unregulated'], ['Noise', 'Carries at night (placeholder)']],
    upgrades: axes(['Re-wound coil', '+20% output', 'Copper wire ×12'], ['Sealed bearings', 'Failure chance −40%', 'Scrap ×5'], ['Better magnets', 'Conversion 85% → 91%', 'Magnets ×4']),
  }),
  wheel: (o, A) => (o.fix ? {
    tag: 'Power · mechanical, broken', desc: 'The paddle wheel the hunters built. Ice took most of the paddles; the hub just rocks in the current.',
    connected: [...(A.generator ? [{ key: A.generator, via: 'belt drive' }] : []), { key: 'stream', via: 'sits in' }],
    rows: [['Production', '0 W: the paddles are smashed'], ['Needs', '6 wood for new paddles'], ['How', 'Select Elias, right-click: Rebuild the paddles']],
  } : {
    tag: 'Power · mechanical', desc: 'A paddle wheel nailed together from salvaged boards. It turns whenever the stream runs.',
    material: { name: 'Wooden planks', upgrade: 'Iron-banded paddles' },
    connected: [...(A.generator ? [{ key: A.generator, via: 'belt drive' }] : []), { key: 'stream', via: 'driven by' }],
    rows: [['Production', `${A.pw.wheelW} W shaft (stream flow ${A.flow})`], ['Rotation', A.pw.wheelW ? '~14 rpm' : 'Stopped']],
    upgrades: axes(['Wider paddles', '+15% shaft power', 'Planks ×6'], ['Greased bearings', 'Wear −30%', 'Animal fat ×2'], ['Flume intake', 'More power from the same flow', 'Planks ×8, Nails ×20']),
  }),
  workbench: (o) => ({
    tag: 'Work · production', desc: 'A plank top on trestles, a vice bolted to one end, and tools hung on nails. Where broken things become useful.',
    material: { name: 'Planks, a salvaged vice', upgrade: 'Tool wall' },
  }),
  radio: (o, A) => ({
    tag: 'Power · radio', desc: 'The hunters\' set, for weather and news. Wooden case, one big dial, a wire out of the window for an aerial.',
    connected: A.radioWired(o) && A.fusebox ? [{ key: A.fusebox, via: 'powered by' }] : [],
    rows: [
      ['Status', !A.radioWired(o) ? 'Dead: no live fuse box or junction box within reach' : A.radioOn ? 'On, listening' : 'No power on the line'],
      ['Draw', '10 W, day and night'],
      ['Broadcasts', '08:00 and 19:00. Without power, they are missed'],
      ['Heard', `${A.radio.heard} broadcast${A.radio.heard === 1 ? '' : 's'}${A.radio.missed ? `, missed ${A.radio.missed}` : ''}`],
    ],
  }),
  wreck: (o) => ({
    tag: 'Salvage · wreck', desc: 'An old Volvo estate someone drove up the track and left. Rust, moss, and parts worth having.',
    rows: [['Left to strip', o.salvage && o.salvage.length ? `${o.salvage.length} of 3 (next: ${o.salvage[0].map(([id]) => id).join(', ')})` : 'Nothing: a shell'], ['How', o.mark ? 'Marked: Elias strips it when there is time (1 h a load)' : 'Select Elias, right-click: Salvage. He keeps at it until it is stripped.']],
  }),
  rubble: (o) => ({
    tag: 'Salvage · ruin', desc: 'Half the cabin roof, where it came down. Good boards under the rot, and whatever the hunters kept up in the rafters.',
    rows: [['Left to clear', `${o.salvage ? o.salvage.length : 0} loads`], ['How', o.mark ? 'Marked: Elias strips it when there is time (1 h a load)' : 'Select Elias, right-click: Salvage. He keeps at it until it is stripped.']],
  }),
  cairn: () => ({
    tag: 'Way out · trailhead',
    desc: 'Stones stacked where the path leaves the clearing, and a plank someone nailed up pointing east. Beyond it: the woods, the road, whatever is left of the town.',
    rows: [['Leads to', 'The abandoned bus on the Storvatn road'], ['Distance to the house', 'About 300 m']],
  }),
  fireplace: (o, A) => ({
    tag: 'Warmth · heat and light', desc: 'Fieldstones and clay around a pit of ash. It warms the room, lights it a little, and eats wood.',
    material: { name: 'Fieldstone, clay', upgrade: 'Cast-iron stove' },
    rows: [['Fire', o.lit ? `Burning, about ${Math.max(0, Math.round(o.burn || 0))} min left on this piece` : 'Out'], ['Room', A.roomTempText(o)], ['Lights itself', 'When the room is cold, or cool in the evening'], ['Burns', '1 wood every 1½ hours']],
    upgrades: [{ axis: 'Efficiency', name: 'Cast-iron stove', effect: 'Half the wood, more heat (build it from the Furniture tab)', cost: 'Scrap ×10' }],
  }),
  stove: (o, A) => ({
    tag: 'Warmth · heat', desc: 'A small cast-iron box stove on four short legs, a firedoor with a glow slot, and a pipe up through the roof. Ugly, heavy, and warm.',
    material: { name: 'Cast iron, a stovepipe' },
    rows: [['Fire', o.lit ? `Burning, about ${Math.max(0, Math.round(o.burn || 0))} min left on this piece` : 'Out'], ['Room', A.roomTempText(o)], ['Lights itself', 'When the room is cold, or cool in the evening'], ['Burns', '1 wood every 3 hours'], ['Heat', 'About 1½ times an open fire']],
  }),
  cellar: (o, A) => ({
    tag: 'Storage · cold', desc: 'A hole in the hillside lined with planks. Down there it is the same cool temperature in July and January.',
    material: { name: 'Earth, planks', upgrade: 'Stone-lined cellar' },
    rows: [['Down there', `${Math.round(A.cellarTemp)} °C all year`], ['Food keeps', 'Several times longer than in the house']],
    upgrades: [{ axis: 'Capacity', name: 'Dig deeper', effect: '+12 slots', cost: 'Shovel work' }],
  }),
  fishtrap: () => ({
    tag: 'Food · trap', desc: 'A woven willow cone staked in the current. Fish swim in and cannot find the way out.',
    material: { name: 'Willow, twine', upgrade: 'Bigger trap' },
    rows: [['Catches', 'About one fish every 8 hours (hardly any in winter)'], ['Emptied by', 'Haul work, or right-click it with the survivor']],
  }),
  junction: (o, A) => ({
    tag: 'Power · junction box', desc: 'A tin box on the wall where the cable splits. Ceiling lamps within reach hook up to it.',
    material: { name: 'Tin box, screw terminals', upgrade: 'Breaker' },
    rows: [['Live', A.isLiveSource(o) ? 'Yes: cable runs back to the fuse box' : 'No: lay cable from the fuse box to it'], ['Reaches', 'Lamps within about 4 tiles, under the same roof']],
  }),
  switch: (o) => ({
    tag: 'Power · light switch', desc: 'A brass toggle by the door. Decides whether this room\'s lamps come on at dusk.',
    rows: [['Lights in this room', o.mode === 'on' ? 'On' : o.mode === 'off' ? 'Off' : 'Auto: on from dusk to dawn']],
  }),
  battery: (o, A) => ({
    tag: 'Power · storage', desc: 'Three car batteries in a crate, wired in parallel. Banks the day for the night.',
    material: { name: 'Lead-acid cells, plank crate', upgrade: 'Deep-cycle cells' },
    connected: A.isWiredBattery(o) && A.fusebox ? [{ key: A.fusebox, via: 'charged through' }] : [],
    rows: [['Charge', `${Math.round(o.charge || 0)} / 1200 Wh (${Math.round(((o.charge || 0) / 1200) * 100)}%)`], ['Status', !A.isWiredBattery(o) ? 'Not wired: needs a fuse box in this building' : A.battState], ['Lamps at night', `about ${A.lampHours} h on a full charge`]],
    upgrades: axes(['More cells', '+600 Wh', 'Scrap ×8'], ['Charge controller', 'Lasts more cycles', 'Copper ×4'], ['Insulated box', 'Holds charge in the cold', 'Cloth ×4']),
  }),
  bell: (o) => ({
    tag: 'Defence · alarm', desc: 'A cord pulled tight across the ground with a brass bell on it. Anyone who walks into it rings it, and you wake up.',
    material: { name: 'Twine, bell, two stakes', upgrade: 'Two bells' },
    rows: [['Power', 'None needed'], ['Last rang', o.rang ? o.rang : 'Never'], ['Cost of a false alarm', 'A broken night']],
  }),
  trader: (o, A) => {
    const t = A.trader(o.tid), left = o.since != null ? Math.max(0, Math.round(((o.since + t.waitMin - t.now) / 60) * 10) / 10) : null;
    return {
      tag: `Trader · ${t.title}`, desc: 'A handcart under a tarpaulin, and a woman who knows the price of everything in the valley.',
      rows: [
        ['Doing', { approach: 'Coming up the path', wait: left != null ? `Waiting by the cabin, about ${left} h more` : 'Waiting by the cabin', leave: 'Going on up the valley' }[o.state] || 'On the path'],
        ['Her book', t.slate > 0 ? `She owes you ${t.slate}` : 'Square'],
        ['Visit', `${t.visits + 1}`],
      ],
    };
  },
  stranger: (o, A) => {
    const who = A.who(o.sid);
    return {
      tag: `Stranger · ${who.seen ? who.name : 'not seen clearly'}`, desc: who.seen ? who.note : 'Hood up, moving quietly in the dark.',
      rows: [
        ['Doing', { flee: 'Running off', leave: 'Leaving', rummage: 'Going through your things', look: 'Standing at the treeline, watching', plead: 'Waiting to see what you do' }[o.state] || 'Coming closer'],
        ['Carrying', o.inv.items.length ? o.inv.items.map((s) => s.id).join(', ') : 'Nothing yet'],
        ...(who.visits ? [['Been here before', `${who.visits} time${who.visits > 1 ? 's' : ''}`]] : []),
      ],
    };
  },
  tracks: (o, A) => {
    const who = A.who(o.sid);
    return {
      tag: 'Evidence · tracks', desc: `${o.clue[0].toUpperCase()}${o.clue.slice(1)}, from the east path and back again.`,
      rows: [['Made', `In the night, about ${A.clock(o.made)}`], ['Whose', who.seen ? who.name : 'Not known yet'], ['Fades', 'By tomorrow night']],
    };
  },
  pole: (o) => ({
    tag: 'Power · support', desc: 'A leaning timber with a crossarm and a glass cup. Raiders cut lines here, not at the ends.',
    material: { name: 'Treated timber', upgrade: 'Concrete footing' }, connected: [{ key: 'wire', via: 'holds up' }],
    rows: [['Height', '5 m'], ['Lean', o.seed % 2 ? 'Noticeable' : 'Slight']],
    upgrades: axes(['Taller pole', 'Fewer sags', 'Timber ×2'], ['Concrete footing', 'Survives storms', 'Gravel ×6'], ['Cross-brace', 'Stays upright longer', 'Planks ×3']),
  }),
};

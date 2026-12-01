// Item types. Everything a container or a survivor can hold. Sizes are grid cells (w × h).
// worth: what it is worth in barter, in the same units for every trader (traders.js sets their margins).
export const ITEMS = {
  wood: { worth: 1, name: 'Wood', size: [2, 1], stack: 20, cat: 'material', desc: 'Split logs. Walls, floors, furniture and repairs.' },
  scrap: { worth: 3, name: 'Scrap metal', size: [1, 1], stack: 10, cat: 'material', desc: 'Bent sheet, bolts and bracket. Anything electrical needs it.' },
  wire: { worth: 2, name: 'Copper wire', size: [1, 1], stack: 20, cat: 'material', desc: 'Stripped from old cars and fences. Every cable you lay uses some.' },
  cloth: { worth: 3, name: 'Cloth', size: [1, 1], stack: 10, cat: 'material', desc: 'Old blankets and sacking, cut to size.' },
  grain: { worth: 4, name: 'Grain', unit: 'kg', size: [2, 2], stack: 10, cat: 'food', day: 0.5, desc: 'Rye, mostly. Keeps for a year if it stays dry.' },
  jars: { worth: 5, name: 'Preserve jar', unit: 'jars', size: [1, 1], stack: 3, cat: 'food', day: 0.5, desc: 'Pickled beets and plums. Someone else\'s summer.' },
  fish: { worth: 3, name: 'Salted fish', unit: 'fish', size: [1, 1], stack: 4, cat: 'food', day: 0.5, desc: 'From the stream, salted hard. Makes you thirsty.' },
  berries: { worth: 2, name: 'Berries', unit: 'kg', size: [1, 1], stack: 5, cat: 'food', day: 0.25, desc: 'Picked this week. Will not last.' },
  rawfish: { worth: 2, name: 'Fresh fish', unit: 'fish', size: [1, 1], stack: 4, cat: 'food', day: 0.5, desc: 'Caught today. Eat it, salt it, or keep it cold.' },
  potatoes: { worth: 2, name: 'Potatoes', unit: 'kg', size: [2, 1], stack: 10, cat: 'food', day: 0.35, desc: 'Lumpy, earthy, and they keep for months somewhere cool.' },
  beans: { worth: 4, name: 'Beans', unit: 'kg', size: [1, 1], stack: 5, cat: 'food', day: 0.5, desc: 'Dried in the pod. Hard as gravel until they are soaked.' },
  seedpotato: { worth: 3, name: 'Seed potatoes', size: [1, 1], stack: 10, cat: 'seed', desc: 'Small potatoes kept back for planting, one per plot.' },
  beanseed: { worth: 1, name: 'Bean seeds', size: [1, 1], stack: 20, cat: 'seed', desc: 'Last year\'s beans, saved for sowing, one per plot.' },
  turnips: { worth: 2, name: 'Turnips', unit: 'kg', size: [1, 1], stack: 8, cat: 'food', day: 0.3, desc: 'Small, sharp and quick to grow. Keeps a few weeks somewhere cool.' },
  watercress: { worth: 2, name: 'Watercress', unit: 'kg', size: [1, 1], stack: 4, cat: 'food', day: 0.2, desc: 'Peppery greens from the wet ground. Wilts in a day or two.' },
  flax: { worth: 2, name: 'Flax', unit: 'bundles', size: [1, 2], stack: 8, cat: 'material', desc: 'Pulled stalks, tied in bundles. Beaten and combed, they make linen.' },
  turnipseed: { worth: 1, name: 'Turnip seeds', size: [1, 1], stack: 20, cat: 'seed', desc: 'A twist of paper with tiny round seeds, one pinch per plot.' },
  cressseed: { worth: 1, name: 'Watercress seeds', size: [1, 1], stack: 20, cat: 'seed', desc: 'For the stream edge or the bog. One pinch per plot.' },
  flaxseed: { worth: 1, name: 'Flax seeds', size: [1, 1], stack: 20, cat: 'seed', desc: 'Small, flat and glossy. One pinch per plot.' },
  // Tools: one per stack, each with its own condition. Survivors equip the right one for the job.
  axe: {
    worth: 30, name: 'Rusty axe', size: [1, 3], stack: 1, cat: 'tool', cond: 62, desc: 'The head wobbles a little. It still bites.',
    tool: { use: 'chop', for: 'Felling trees', damage: 6, speed: 1.4, wood: 2, wear: 1, bonus: '+2 wood per tree, fells 40% faster', drawback: '−1% condition per tree, +1% more against metal' },
  },
  hammer: {
    worth: 20, name: 'Hammer', size: [1, 2], stack: 1, cat: 'tool', cond: 80, desc: 'A claw hammer with a taped handle.',
    tool: { use: 'build', for: 'Building and repairs', damage: 4, speed: 1.3, wear: 0.5, bonus: 'Builds and repairs 30% faster', drawback: '−0.5% condition per job' },
  },
  shovel: {
    worth: 25, name: 'Shovel', size: [1, 3], stack: 1, cat: 'tool', cond: 70, desc: 'Dug the garden, the grave and the drainage ditch. Not in that order.',
    tool: { use: 'dig', for: 'Digging out stumps (later: soil, ditches)', damage: 5, speed: 1, wear: 1, bonus: 'Needed to dig', drawback: '−1% condition per dig' },
  },
  rod: {
    worth: 15, name: 'Fishing rod', size: [1, 3], stack: 1, cat: 'tool', cond: 75, desc: 'Hazel pole, waxed line, a hook bent from a nail.',
    tool: { use: 'fish', for: 'Fishing in the stream', damage: 1, speed: 1, wear: 0.5, bonus: 'Needed to fish', drawback: '−0.5% condition per catch' },
  },
  // Clothes: worn on head, torso, legs or feet (wear.js). warmth: °C of comfort; speed: a share faster on foot.
  cap: { worth: 8, name: 'Wool cap', size: [1, 1], stack: 1, cat: 'wear', cond: 90, desc: 'Knitted from an old jumper. Itchy, and it keeps your ears.', wear: { slot: 'head', warmth: 2, color: '#8a5a44' } },
  furhat: { worth: 25, name: 'Fur-lined hat', size: [1, 1], stack: 1, cat: 'wear', cond: 85, desc: 'Ear flaps and a rabbit lining. Someone\'s good winter hat.', wear: { slot: 'head', warmth: 4, color: '#6b5b48' } },
  jacket: { worth: 12, name: 'Work jacket', size: [2, 2], stack: 1, cat: 'wear', cond: 70, desc: 'Orange once, and a lineman\'s. Thin in the elbows.', wear: { slot: 'torso', warmth: 2, color: '#c0563d' } },
  winterjacket: { worth: 50, name: 'Padded winter jacket', size: [2, 2], stack: 1, cat: 'wear', cond: 85, desc: 'Down-filled, a size too big, and warm as a stove.', wear: { slot: 'torso', warmth: 6, color: '#3f5f78' } },
  trousers: { worth: 10, name: 'Work trousers', size: [2, 2], stack: 1, cat: 'wear', cond: 70, desc: 'Canvas knees, a pocket for the pliers.', wear: { slot: 'legs', warmth: 1, color: '#3e4f6e' } },
  woolpants: { worth: 25, name: 'Wool-lined trousers', size: [2, 2], stack: 1, cat: 'wear', cond: 80, desc: 'Heavy, scratchy and not going anywhere cold.', wear: { slot: 'legs', warmth: 3, color: '#5a5448' } },
  boots: { worth: 10, name: 'Worn boots', size: [2, 1], stack: 1, cat: 'wear', cond: 60, desc: 'Resoled twice. They know the way to the transformer.', wear: { slot: 'feet', warmth: 1, color: '#4a3426' } },
  hikingboots: { worth: 30, name: 'Hiking boots', size: [2, 1], stack: 1, cat: 'wear', cond: 85, desc: 'Stiff soles, good grip. You walk faster in them.', wear: { slot: 'feet', warmth: 2, speed: 0.12, color: '#7a5434' } },
  winterboots: { worth: 40, name: 'Insulated winter boots', size: [2, 1], stack: 1, cat: 'wear', cond: 85, desc: 'Felt liners and a thick rubber sole. Warm toes, steady feet.', wear: { slot: 'feet', warmth: 4, speed: 0.06, color: '#2f2a26' } },
  alternator: { worth: 80, name: 'Car alternator', size: [2, 2], stack: 1, cat: 'part', desc: 'Out of the old Volvo. Fitted to the turbine, it turns the wheel into electricity.' },
  matches: { worth: 6, name: 'Matchbox', size: [1, 1], stack: 1, cat: 'misc', desc: 'Eleven matches left. You counted.' },
  // From traders. Battery cells go into the house battery bank; the radio parts fit the set's empty slots (radio.js PARTS).
  cells: { worth: 12, name: 'Battery cells', size: [1, 1], stack: 4, cat: 'part', desc: 'Four fat old cells in a tin. The battery bank needs them.' },
  radiopack: { worth: 60, name: 'Radio battery pack', size: [2, 1], stack: 1, cat: 'part', desc: 'Fits the Kurér\'s battery bay. Keeps the set listening through a dead night.' },
  longwire: { worth: 45, name: 'Long-wire aerial', size: [1, 2], stack: 1, cat: 'part', desc: 'Thirty metres of wire and two insulators, to hang high between trees. Twice the reach.' },
  candles: { worth: 2, name: 'Candles', size: [1, 1], stack: 6, cat: 'misc', desc: 'Tallow stubs. An hour of light each.' },
};
export const MATERIALS = ['wood', 'scrap', 'cloth', 'wire'];
export const FOOD = Object.fromEntries(Object.entries(ITEMS).filter(([, d]) => d.cat === 'food').map(([k, d]) => [k, { name: d.name, unit: d.unit || '', day: d.day }]));
export const CATS = ['material', 'food', 'seed', 'tool', 'wear', 'part', 'misc'];

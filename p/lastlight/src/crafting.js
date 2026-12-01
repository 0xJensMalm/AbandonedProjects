// The workbench: blueprints Elias knows, and a production queue per bench (bench.bills, plain data).
// He works the queue from the top under the Craft work type (sim.js JOBS.craft). Finished things are
// left beside the bench; tools are picked up by order, like any tool lying around.
// Some blueprints need a manual found out there; until then they show, greyed, as something to look for.
export const RECIPES = {
  rod: { makes: 'rod', name: 'Fishing rod', cost: { wood: 1, cloth: 1, wire: 1 }, min: 45, desc: 'A hazel pole, line from unravelled cloth, a hook bent from wire.' },
  linen: { makes: 'cloth', name: 'Linen from flax', cost: { flax: 3 }, min: 90, desc: 'Beat the stalks, comb out the fibre, twist and weave it. Slow, but it is cloth.' },
  hammer: { makes: 'hammer', name: 'Hammer', cost: { wood: 1, scrap: 2 }, min: 60, desc: 'A lump of steel on a split handle.' },
  axe: { makes: 'axe', name: 'Axe', cost: { wood: 2, scrap: 3 }, min: 90, desc: 'A blade ground out of a leaf spring.' },
  shovel: { makes: 'shovel', name: 'Shovel', cost: { wood: 2, scrap: 3 }, min: 90, desc: 'A blade beaten flat from a road sign.' },
  cap: { makes: 'cap', name: 'Wool cap', cost: { cloth: 2 }, min: 40, desc: 'Cloth cut and stitched into something for your ears.' },
  woolpants: { makes: 'woolpants', name: 'Wool-lined trousers', cost: { cloth: 5 }, min: 120, manual: 'a tailor\'s pattern book', desc: 'Thick, lined, and slow to make.' },
  knife: { name: 'Knife', cost: { scrap: 2, cloth: 1 }, min: 60, manual: 'a knife-maker\'s manual', desc: 'For skinning, cutting rope and worse.' },
  bow: { name: 'Bow', cost: { wood: 3, cloth: 2 }, min: 180, manual: 'bowyer\'s notes', desc: 'Ash or yew, if you know how.' },
};
export const MADE_COND = 90; // a home-made tool starts nearly new

export const knows = (w, id) => { const r = RECIPES[id]; return !!r && (!r.manual || !!(w.manuals && w.manuals[id])); };
export const billsOf = (bench) => (bench.bills ||= []);

export function addBill(w, bench, id, qty = 1) {
  if (!knows(w, id) || !RECIPES[id].makes) return false;
  const bills = billsOf(bench);
  const last = bills[bills.length - 1];
  if (last && last.recipe === id) last.qty += qty; // tapping the same blueprint again adds to its line
  else bills.push({ recipe: id, qty });
  return true;
}
export function changeBill(bench, i, by) {
  const b = billsOf(bench)[i];
  if (!b) return;
  b.qty += by;
  if (b.qty <= 0) bench.bills.splice(i, 1);
}
export function moveBill(bench, i, by) {
  const bills = billsOf(bench), j = i + by;
  if (j < 0 || j >= bills.length) return;
  [bills[i], bills[j]] = [bills[j], bills[i]];
}
export const removeBill = (bench, i) => { billsOf(bench).splice(i, 1); };
export const madeName = (id) => RECIPES[id].name;

// Elias's skills (FEEL.md Part C): six of them, levels 0–10, grown by experience (XP). Headless and saved
// with the survivor (p.skills holds XP per skill). This first cut keeps XP and levels and takes the plan's
// bonuses (notebook.js PLAN); XP from work and what a level changes come with Part C.
import { logEvent } from './world.js';
import { say } from './dialogue.js';

export const SKILLS = [
  { id: 'electrics', name: 'Electrics', start: 4, up: 'The old work comes back to my hands. Wire does what I tell it.' },
  { id: 'mechanics', name: 'Mechanics', start: 2, up: 'I am getting a feel for what is seized and what is only stuck.' },
  { id: 'carpentry', name: 'Carpentry', start: 1, up: 'The saw runs straighter. Fewer bent nails.' },
  { id: 'fishing', name: 'Fishing', start: 0, up: 'The knots hold now. The fish do not get away so easily.' },
  { id: 'farming', name: 'Farming', start: 0, up: 'I am starting to read the soil. Wet, dry, ready.' },
  { id: 'foraging', name: 'Foraging', start: 0, up: 'I see the berries before I see the bush now.' },
];
export const SKILL = Object.fromEntries(SKILLS.map((s) => [s.id, s]));
export const MAX_LEVEL = 10;
// total XP to reach a level: an hour's practice for the first, a little more for each after (1 XP ≈ a game minute of work)
export const xpFor = (level) => (60 * level * (level + 1)) / 2;

export function skillsOf(p) { return (p.skills ||= Object.fromEntries(SKILLS.map((s) => [s.id, xpFor(s.start)]))); }
export function levelOf(p, id) {
  const xp = skillsOf(p)[id] || 0;
  let l = 0;
  while (l < MAX_LEVEL && xp >= xpFor(l + 1)) l++;
  return l;
}
// how far to the next level, 0..1 (1 at the top)
export function progressOf(p, id) {
  const l = levelOf(p, id);
  if (l >= MAX_LEVEL) return 1;
  return ((skillsOf(p)[id] || 0) - xpFor(l)) / (xpFor(l + 1) - xpFor(l));
}

// Add XP; a new level is logged and Elias says so. Returns the levels gained.
export function addXp(w, p, id, n) {
  if (!SKILL[id] || !p || !(n > 0)) return 0;
  const before = levelOf(p, id);
  skillsOf(p)[id] += n;
  const gained = levelOf(p, id) - before;
  if (gained > 0) {
    logEvent(w, `${p.name}: ${SKILL[id].name} ${levelOf(p, id)}`, 'skill');
    say(w, { kind: 'thought', title: `${SKILL[id].name} · level ${levelOf(p, id)}`, pause: false, lines: [{ who: 'elias', text: SKILL[id].up, thought: true }] });
  }
  return gained;
}

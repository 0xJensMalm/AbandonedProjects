// The intro (DIALOGUE.md, V5): six paintings, full screen, with the story told in a few lines over each,
// in Elias's voice; then the clearing. Text is set by the player (ui/intro.js), never painted into the
// pictures, so it can be edited here. Each still names its picture file; until that file exists the player
// draws an ink picture in code (art). The paintings show the thaw: the dark came at the end of winter, and
// Elias reaches his old cabin in early spring.

// optional: shown only when its picture file exists. The time on screen follows the length of the text.
export const STILLS = [
  { id: 'power-cuts', image: 'assets/intro/01-power-cuts.webp', art: 'town',
    lines: ['That winter the lights went out across the north, one valley at a time.', 'The radio said it was temporary. Then the radio went quiet too.'] },
  { id: 'evacuation', image: 'assets/intro/02-evacuation.webp', art: 'buses',
    lines: ['Then the buses came, to take people from the dark districts to the lit ones.', 'Bring warm clothes, they said, and your papers. Nobody said where.'] },
  { id: 'substation', image: 'assets/intro/03-substation.webp', art: 'substation',
    lines: ['I am a lineman. For twenty years I kept the power on in this valley.', 'I was on shift at the substation when the order came, with a code I had never seen.', 'Disconnect the line to the town. I did.'] },
  { id: 'last-bus', image: 'assets/intro/04-last-bus.webp', art: 'busstop',
    lines: ['By the time I got back, the last buses had gone. The house was empty.', 'The neighbours said the buses had taken everyone. Ingrid. Maja.'] },
  { id: 'cabin-table', image: 'assets/intro/05-cabin-table.webp', art: 'table',
    lines: ['Years ago we made a promise.', 'If anything went badly wrong, we would meet at my old cabin, past the end of the road.'] },
  { id: 'arrival', image: 'assets/intro/06-arrival.webp', art: null, optional: true,
    lines: ['So I walked north. It was spring when I got there.', 'Half the roof had come down. The water wheel was smashed.', 'The radio on the table was dead. I had a rusty axe, a bent hammer and three days of food.'] },
];
// seconds a still stays before it moves on by itself: time to read, and a breath
export const holdOf = (s) => 3.5 + s.lines.join(' ').length * 0.055 + 0.9 * s.lines.length;

// What Elias says when the intro hands over to the clearing (the dialogue box).
export const HANDOVER = ['Nobody is here yet. I will keep a light on, so they can find the way.', 'I need a plan to survive.'];
export const HANDOVER_TITLE = 'My old cabin · day 1';

// Only at the start of a new game from rags: not on loading a save, not for the test starts, not when the
// URL moves the clock (a dev scene). ?intro=1 forces it, ?intro=0 turns it off.
export function introWanted(params, w) {
  const v = params.get('intro');
  if (v === '1') return true;
  if (v === '0') return false;
  return w.start === 'rags' && !w.loadedFrom && !params.get('t');
}

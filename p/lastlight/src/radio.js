// The hunters' radio. It draws a little power and picks up broadcasts at set hours (08:00 and 19:00).
// If it has power at that hour, Elias hears it; if not, it is gone for good (story beats marked
// 'repeat' come round again until heard). The first time it gets power is a moment of its own.
// Headless: the sim calls radioTick every step; the UI reads w.radio and w.moments.
import { outdoorTemp, frostIn } from './climate.js';
import { logEvent, stored, spend } from './world.js';
import { fmtClock } from './clock.js';
import { say } from './dialogue.js';
import { traderNews } from './traders.js';

export const SLOTS = [8, 19]; // broadcast hours
const slotTime = (k) => Math.floor(k / 2) * 1440 + SLOTS[k % 2] * 60;
// the last broadcast slot at or before this minute (slot k: day floor(k/2)+1, morning or evening)
export function slotIndex(min) {
  const d = Math.floor(min / 1440), h = (min % 1440) / 60;
  return d * 2 + (h >= SLOTS[1] ? 1 : h >= SLOTS[0] ? 0 : -1);
}

const ES = 'Emergency service', TOR = 'Tor, on the hunters\' channel', SIG = 'An automatic signal';
const WHO = { [ES]: 'es', [TOR]: 'tor', [SIG]: 'kv7' }; // speaker ids in portraits.js
export const FIRST = {
  from: ES,
  text: '…is the emergency service on the northern band. Stay where you are. Keep warm, and boil your water. We broadcast at eight in the morning and seven in the evening, for as long as we can.',
};
// [day, 0 morning | 1 evening, from, text, { repeat, note }]
export const SCRIPT = [
  [1, 1, ES, 'The E6 is closed north of the river crossing. Do not travel after dark.'],
  [2, 0, ES, 'The evacuation buses have left the collection points. No more departures are planned from the northern districts.', { repeat: true, note: 'The buses. Ingrid and Maja were on one of them.' }],
  [2, 1, ES, 'Boil all water from streams and wells. Keep your doors closed after dark.'],
  [3, 0, ES, 'People are on the move along the old roads. Keep your doors closed at night and your things inside.'],
  [3, 1, TOR, 'This is Tor. If anyone hears this, I am at the lake south of the pass. I listen at seven.', { repeat: true, note: 'Someone else up here. A hunter, by the sound of it.' }],
  [4, 0, ES, 'Priority zones remain supplied. Do not travel to the priority zones. You will be turned back.', { repeat: true, note: 'Priority zones. Somebody decided who keeps the light.' }],
  [4, 1, TOR, 'Smoke east of the old road today. Somebody has been through the cabins down there.'],
  [5, 0, ES, 'Warm days ahead in the valleys. They will not last: plant now, and put food by for the winter.'],
  [5, 1, SIG, '…K-V seven. K-V seven. Isfossen control. Hold position. K-V seven…', { repeat: true, note: 'KV-7. That was the code on the order I followed the night the town went dark.' }],
  [6, 0, TOR, 'Someone is taking from the cabins at night. Keep a light on or keep it dark. I cannot tell you which is better.'],
  [6, 1, ES, 'This service will continue for as long as we have power.'],
  [5, 0, TOR, 'There is a bus on its side by the substation on the Storvatn road. Nobody in it. Papers everywhere.', { repeat: true, note: 'A bus. I have to see it.', place: 'bus' }],
  [7, 1, SIG, '…K-V seven. Isfossen control. Hold. K-V seven…'],
  [5, 1, TOR, 'There is a woman with a boy on the old road. Hungry, both of them. Be kind if you can.'],
  [9, 1, TOR, 'A big fellow with a dog asked me about the cabins up your way. I told him nothing.'],
  [11, 0, ES, 'Groups are reported moving between the valleys. Keep your lights low after dark.'],
  [12, 1, TOR, 'Two on bicycles came past the lake today. I would swear they were counting chimneys.'],
].map(([day, slot, from, text, o = {}], i) => ({ id: `s${i}`, day, slot, from, text, ...o }));

// A forecast is real: it reads the same temperature model the world uses. The morning one also looks
// ahead to the first frost; the radio is the only way Elias learns the night it comes.
const NIGHTS = ['tonight', 'tomorrow night', 'in two nights', 'in three nights'];
function outlookLine(n) {
  if (n == null || n === 0) return '';
  if (n <= 3) return ` Frost ${NIGHTS[n]}. Cover or harvest what you have planted.`;
  if (n <= 9) return ` The first night frost is expected in about ${n} days.`;
  return ` The long outlook: the first frost in about ${n <= 16 ? 'two' : 'three'} weeks.`;
}
function forecast(w, k) {
  const t0 = slotTime(k), day0 = Math.floor(t0 / 1440) * 1440, day = Math.floor(t0 / 1440) + 1;
  const at = (h) => Math.round(outdoorTemp(w, day0 + h * 60));
  const night = Math.min(at(24 + 2), at(24 + 5));
  const frost = night <= 0 ? ', with frost' : '';
  if (k % 2 === 0) return `Today up to ${at(15)} °C. Tonight down to ${night} °C${frost}.${outlookLine(frostIn(w, 21, day))}`;
  const n = frostIn(w, 3, day);
  return `Tonight down to ${night} °C${frost}. Tomorrow up to ${at(24 + 15)} °C.${n ? outlookLine(n) : ''}`;
}

const radioState = (w) => (w.radio ||= { alive: false, heard: [], missed: 0, aired: {}, slot: slotIndex(w.clock.min) });
// The frost night Elias has heard of, counted from today: 0 tonight, 1 tomorrow night… (null if none)
export function frostKnown(w) {
  const f = w.radio && w.radio.frost;
  const today = Math.floor(w.clock.min / 1440) + 1;
  return f != null && f >= today ? f - today : null;
}
// On the line, or on its battery pack when the line is dead (the pack charges while the line is live)
export const radioOn = (w) => !!(w.power && w.power.radio) || (kitOf(w).battery === 'pack' && ((w.radio && w.radio.pack) || 0) > 0);
const PACK_CHARGE_H = 8; // hours on a live line from empty to full
function packTick(w, r) {
  const dt = Math.max(0, w.clock.min - (r.at ?? w.clock.min));
  r.at = w.clock.min;
  if (kitOf(w).battery !== 'pack' || !dt) return;
  const full = part('battery', 'pack').hours;
  if (w.power && w.power.radio) r.pack = Math.min(full, (r.pack || 0) + (dt / 60) * (full / PACK_CHARGE_H));
  else if (r.pack > 0) r.pack = Math.max(0, r.pack - dt / 60);
}
// Fit a part from storage into the set: the item is used up and the slot changes (radio page, V4).
export function fitPart(w, slot, id) {
  const p = PARTS[slot] && PARTS[slot].find((q) => q.id === id);
  if (!p || !p.item || stored(w, p.item) < 1) return false;
  spend(w, { [p.item]: 1 });
  const r = radioState(w);
  r.kit = { ...kitOf(w), [slot]: id };
  if (slot === 'battery') r.pack = 0; // it arrives flat
  logEvent(w, `Elias fitted the ${p.name.toLowerCase()} to the radio`, 'radio');
  return true;
}
// After the clock is moved by hand (dev tools, tests): don't replay the broadcasts that were skipped.
export function resyncRadio(w) { if (w.radio) w.radio.slot = slotIndex(w.clock.min); }

function hear(w, entry) {
  const r = radioState(w);
  r.heard.push(entry);
  for (const id of entry.ids || []) { r.aired[id] = true; const place=SCRIPT.find(s=>s.id===id)?.place; if(place) (w.places ||= {})[place]=true; }
}

function broadcast(w, k, on) {
  const r = radioState(w);
  const day = Math.floor(k / 2) + 1, slot = k % 2;
  const due = SCRIPT.filter((s) => !r.aired[s.id] && ((s.day === day && s.slot === slot) || (s.repeat && (s.day < day || (s.day === day && s.slot < slot)))));
  const time = `${fmtClock(slotTime(k))}`;
  if (!on) {
    if (r.alive) {
      r.missed++;
      logEvent(w, `${w.trip && w.trip.phase !== 'complete' ? 'Elias was away' : 'The radio had no power'} at ${time}: the ${slot ? 'evening' : 'morning'} broadcast was missed`, 'radio');
    }
    return;
  }
  const lines = [...due.map((s) => ({ from: s.from, text: s.text, note: s.note })), ...traderNews(w, day, slot), { from: ES, text: forecast(w, k) }];
  const entry = { day, slot, time, lines, ids: due.map((s) => s.id) };
  hear(w, entry);
  // through the dialogue box: each line, and what Elias makes of a story beat right after it
  say(w, { kind: 'radio', title: `${slot ? 'Evening' : 'Morning'} broadcast · ${time}`, lines: lines.flatMap((l) => [{ who: WHO[l.from] || 'es', text: l.text }, ...(l.note ? [{ who: 'elias', text: l.note, thought: true }] : [])]) });
  const n = frostIn(w, 3, day);
  r.frost = n == null ? null : day + n; // the night he was told of (Elias writes it on the clock)
  logEvent(w, `The radio, ${time}: ${lines[0].text}`, 'radio');
  (w.moments ||= []).push({ kind: 'radio', entry });
}

export function radioTick(w) {
  const r = radioState(w);
  packTick(w, r);
  const absent=!!w.trip && w.trip.phase!=='complete';
  const on = radioOn(w) && !absent;
  if (on && !r.alive) {
    r.alive = true;
    const entry = { day: Math.floor(w.clock.min / 1440) + 1, slot: -1, time: fmtClock(w.clock.min), lines: [{ ...FIRST }], ids: [] };
    hear(w, entry);
    say(w, { kind: 'radio', first: true, title: 'The radio crackles', lines: [{ who: 'es', text: FIRST.text }, { who: 'elias', text: 'A voice. Not alone, then. Not quite.', thought: true }] });
    logEvent(w, 'The radio crackled into life', 'radio');
    (w.moments ||= []).push({ kind: 'radio-first', entry });
  }
  const now = slotIndex(w.clock.min);
  while (r.slot < now) { r.slot++; broadcast(w, r.slot, on); }
}

// ---------- the dial ----------
// One shortwave band on the hunters' Radionette Kurér. Stations sit at fixed frequencies, distances and
// bearings from the cabin. The set has a reach in km (receiver × aerial, farther after dark when shortwave
// skips off the sky, less in rain); a station comes in as tx · (reach / km)², so near or strong ones are clear
// and far ones fade through fair and weak to nothing. Tuning changes what you hear right now, not whether
// Elias writes down the broadcasts.
export const BAND = [2, 12]; // MHz
export const SET_NAME = 'Radionette Kurér';
export const STATIONS = [
  { id: 'es', name: 'Emergency service', freq: 5.8, km: 150, bearing: 215, tx: 6, since: 0,
    idle: 'A steady carrier hum. They speak at 08:00 and 19:00.' },
  { id: 'tor', name: 'Hunters\' channel', freq: 7.15, km: 40, bearing: 180, tx: 0.25, since: 3,
    idle: 'Quiet on the hunters\' channel. Tor listens at seven.' },
  { id: 'kv7', name: 'Isfossen control', freq: 4.62, km: 95, bearing: 80, tx: 0.4, since: 5,
    idle: 'Five short bursts, a pause, five again. The same letters over and over: K-V seven.' },
  { id: 'far1', name: 'Something far off', freq: 9.41, km: 700, bearing: 160, tx: 8, far: true, since: 0,
    idle: 'Voices under the static, maybe. Too faint to make out. A better aerial would pull it in.' },
  { id: 'far2', name: 'Something far off', freq: 3.33, km: 1400, bearing: 250, tx: 10, far: true, since: 0,
    idle: 'Music? A tune, then nothing. Far beyond the mountains.' },
];
const WIDTH = 0.09; // MHz either side where a station still bleeds through
export const BASE_KM = 60; // the Kurér on its window wire, by day

// The set is modular: a receiver, an aerial, its power and a battery bay. Only the first of each is in the game yet.
export const SLOT_NAMES = { receiver: 'Receiver', antenna: 'Aerial', battery: 'Battery bay' };
export const PARTS = {
  receiver: [
    { id: 'kurer', name: 'Kurér chassis', sens: 1, note: 'Four bands: long, medium, fishing, short. Drifts when the room is cold.' },
    { id: 'comms', name: 'Communications receiver', sens: 2.4, note: 'Hears signals the Kurér cannot, and holds a station steady.' },
  ],
  antenna: [
    { id: 'builtin', name: 'Wire out of the window', gain: 1, note: 'A few metres of wire, tacked to the frame.' },
    { id: 'longwire', name: 'Long wire, tree to tree', gain: 2, item: 'longwire', note: 'Thirty metres of wire, high up.' },
    { id: 'mast', name: 'Mast and dipole', gain: 3.6, note: 'Above the trees.' },
  ],
  battery: [
    { id: null, name: 'Empty', note: 'Runs on the line only. When the line goes dead, so does the set.' },
    { id: 'pack', name: 'Battery pack', hours: 14, item: 'radiopack', note: 'Keeps the set listening through a dead night.' },
  ],
};
export const DEFAULT_KIT = { receiver: 'kurer', antenna: 'builtin', battery: null };
export const kitOf = (w) => ({ ...DEFAULT_KIT, ...(w.radio && w.radio.kit) });
export const part = (slot, id) => PARTS[slot].find((p) => p.id === id) || PARTS[slot][0];
export const tunedTo = (w) => (w.radio && w.radio.freq != null ? w.radio.freq : STATIONS[0].freq);
export function tune(w, f) {
  const r = radioState(w);
  r.freq = Math.round(Math.max(BAND[0], Math.min(BAND[1], f)) * 100) / 100;
  return r.freq;
}

// how far the band carries at this hour and weather: ×1 by day, ×1.9 after dark
function carry(w, min) {
  const h = (min % 1440) / 60, dark = h >= 20 || h < 6 ? 1 : h >= 18 || h < 8 ? 0.5 : 0;
  const wx = w.weather || {};
  return (1 + 0.9 * dark) * (1 - 0.25 * (wx.rain || 0) - (wx.kind === 'downpour' ? 0.2 : 0));
}
// The set's reach in km, now (or with another kit, at a given hour)
export function reachKm(w, { kit = kitOf(w), min = w.clock.min } = {}) {
  return BASE_KM * part('receiver', kit.receiver).sens * part('antenna', kit.antenna).gain * carry(w, min);
}
// How a station comes in, tuned spot on: 0..1
export function stationStrength(w, s, opts) {
  return Math.min(1, s.tx * (reachKm(w, opts) / s.km) ** 2);
}
export const gradeOf = (v) => (v >= 0.6 ? 'clear' : v >= 0.35 ? 'fair' : v >= 0.1 ? 'weak' : 'none');
export const onAirYet = (w, s) => Math.floor(w.clock.min / 1440) + 1 >= s.since;
// What the set gives at a frequency: the strongest station within reach of the needle, and how strong.
export function signalAt(w, f = tunedTo(w)) {
  let best = null, strength = 0;
  for (const s of STATIONS) {
    if (!onAirYet(w, s)) continue;
    const off = Math.abs(s.freq - f);
    if (off > WIDTH) continue;
    const v = stationStrength(w, s) * (1 - off / WIDTH) ** 1.5;
    if (v > strength) { strength = v; best = s; }
  }
  const grade = gradeOf(strength);
  return { station: grade === 'none' ? null : best, strength, grade, readable: strength >= 0.35 };
}

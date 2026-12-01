// Day traders (DIALOGUE.md, V3). Ragnhild comes up the east path with her handcart by daylight, announced on
// the radio the evening before, waits by the cabin about three hours, and goes on. Elias goes out to meet
// her (a conversation in the dialogue box); a trade is barter by worth (items.js) with her margin, and
// what she owes him goes on her slate for the next visit. Headless: the sim calls tradersTick every step.
import { ITEMS } from './items.js';
import { addObject, removeObject, logEvent, stored, spend, storeItems } from './world.js';
import { dayOf, hourOf, fmtClock } from './clock.js';
import { say, onChoice, dropQuestion } from './dialogue.js';
import { EXIT, ROADWAY, walk } from './strangers.js';
import { TILE } from './terrain.js';

export const WAIT_MIN = 3 * 60; // how long she waits by the cabin
const WALK_SPEED = 1.5 * TILE; // a handcart is slow
export const TALK_RANGE = 2.5 * TILE;

export const TRADERS = {
  ragnhild: {
    id: 'ragnhild', name: 'Ragnhild', title: 'Ragnhild with the handcart', coat: '#7a5a3a',
    first: 4, gap: [4, 5], // first visit, then every 4–5 days
    sell: 1.25, buy: 0.8, wants: ['wood', 'fish', 'jars', 'berries'], // she pays full worth for what she wants
    // [id, qty, once]: everyday goods come back every visit; the big things only until bought
    stock: [['candles', 6], ['matches', 2], ['grain', 6], ['jars', 3], ['seedpotato', 8], ['beanseed', 20], ['turnipseed', 12], ['cressseed', 10], ['flaxseed', 12], ['cloth', 4], ['wire', 8], ['cells', 4],
      ['winterjacket', 1, true], ['winterboots', 1, true], ['radiopack', 1, true], ['longwire', 1, true]],
    news: [
      'A man in a grey coat has been asking which cabins stand empty. I told him they are all taken.',
      'Two on bicycles came down from the pass. They looked at everything and bought nothing.',
      'They say the lights still burn at Isfossen. People say a lot of things.',
    ],
    hello: ['Ragnhild. I trade up and down the valley. Salt is gone, but I have candles and seed, and a few things worth saving for.', 'Back again. Let us see what you have put by.'],
    bye: 'Keep a light on. It tells people somebody is home.',
    announce: 'A woman with a handcart is heading up the valley towards you. Ragnhild. She trades fair.',
  },
};

// ---------- prices ----------
const worth = (id) => (ITEMS[id] && ITEMS[id].worth) || 0;
const round1 = (v) => Math.round(v * 10) / 10;
export const sellPrice = (tid, id) => round1(worth(id) * TRADERS[tid].sell); // what she asks
export const buyPrice = (tid, id) => round1(worth(id) * (TRADERS[tid].wants.includes(id) ? 1 : TRADERS[tid].buy)); // what she pays
const sum = (o, f) => Object.entries(o || {}).reduce((a, [id, q]) => a + f(id) * q, 0);

export const traderState = (w, tid) => ((w.traders ||= {})[tid] ||= { next: TRADERS[tid].first, visits: 0, slate: 0, sold: {}, arriveAt: null, met: false });
export const traderHere = (w, tid) => w.objects.find((o) => o.type === 'trader' && o.tid === tid);
export const waiting = (w) => w.objects.find((o) => o.type === 'trader' && o.state === 'wait');

function freshStock(w, tid) {
  const st = traderState(w, tid), out = {};
  for (const [id, q, once] of TRADERS[tid].stock) if (!(once && st.sold[id])) out[id] = q;
  return out;
}

// What a trade comes to: give is what Elias hands over, take what he gets. balance ≥ 0 means she agrees.
export function quote(w, tid, give = {}, take = {}) {
  const st = traderState(w, tid);
  const gives = round1(sum(give, (id) => buyPrice(tid, id))), takes = round1(sum(take, (id) => sellPrice(tid, id)));
  return { gives, takes, slate: st.slate, balance: round1(gives + st.slate - takes) };
}

export function trade(w, tid, give = {}, take = {}) {
  const t = traderHere(w, tid), st = traderState(w, tid);
  if (!t) return { ok: false, reason: `${TRADERS[tid].name} is not here.` };
  for (const [id, q] of Object.entries(give)) if (!(q > 0) || stored(w, id) < q) return { ok: false, reason: `You do not have ${q} ${ITEMS[id].name.toLowerCase()}.` };
  for (const [id, q] of Object.entries(take)) if (!(q > 0) || (t.stock[id] || 0) < q) return { ok: false, reason: `She has no ${q} ${ITEMS[id].name.toLowerCase()} to spare.` };
  const qt = quote(w, tid, give, take);
  if (qt.balance < -1e-9) return { ok: false, reason: `Not enough: ${-qt.balance} short.`, ...qt };
  spend(w, give);
  const at = w.objects.find((o) => o.type === 'pawn') || t;
  for (const [id, q] of Object.entries(take)) {
    t.stock[id] -= q;
    if (!t.stock[id]) delete t.stock[id];
    if (TRADERS[tid].stock.some(([sid, , once]) => sid === id && once)) st.sold[id] = true;
    storeItems(w, id, q, at);
  }
  st.slate = Math.floor(qt.balance * 10) / 10; // what she owes him, written in her book
  const list = (o) => Object.entries(o).map(([id, q]) => `${ITEMS[id].name.toLowerCase()} ×${q}`).join(', ') || 'nothing';
  logEvent(w, `Traded with ${TRADERS[tid].name}: gave ${list(give)}, got ${list(take)}.${st.slate > 0 ? ` She owes you ${st.slate}.` : ''}`, 'trade');
  if (qt.gives + qt.takes >= 20) w.night.rep = Math.min(3, (w.night.rep || 0) + 0.1); // a well-stocked place gets talked about
  return { ok: true, ...qt, slate: st.slate };
}

// ---------- meeting her ----------
export function meetTalk(w, tid) {
  const T = TRADERS[tid], st = traderState(w, tid);
  return {
    kind: 'person', title: `${fmtClock(w.clock.min)} · ${T.title.toLowerCase()}`,
    lines: [{ who: tid, text: T.hello[st.visits ? 1 : 0] }, ...(st.slate > 0 ? [{ who: tid, text: `I owe you ${st.slate} from last time. It is in my book.` }] : [])],
    choices: [
      { label: 'Let us trade', sub: 'See what is on the cart.', action: 'trader', args: [tid, 'trade'] },
      { label: 'Any news on the road?', sub: 'Traders hear everything.', action: 'trader', args: [tid, 'news'] },
      { label: 'Not today', sub: 'She goes on up the valley.', action: 'trader', args: [tid, 'bye'] },
    ],
  };
}
export function meet(w, tid) {
  const t = traderHere(w, tid), st = traderState(w, tid);
  if (!t || st.met) return false;
  st.met = true;
  say(w, meetTalk(w, tid));
  logEvent(w, `Elias met ${TRADERS[tid].name} by the path`, 'trade');
  return true;
}
// done with her: she packs up and goes
export function farewell(w, tid) {
  const t = traderHere(w, tid);
  w.tradeOpen = null;
  dropQuestion(w, 'trader');
  if (t) { t.state = 'leave'; t.path = null; }
}
onChoice('trader', (w, tid, what) => {
  const T = TRADERS[tid], st = traderState(w, tid);
  if (what === 'trade') { w.tradeOpen = tid; return null; } // the trade page (V4); farewell() when it closes
  if (what === 'news') {
    const line = T.news[(st.heard = (st.heard ?? -1) + 1) % T.news.length];
    return { ...meetTalk(w, tid), lines: [{ who: tid, text: line }] }; // she answers, and asks again
  }
  farewell(w, tid);
  return { kind: 'person', lines: [{ who: tid, text: T.bye }] };
});

// ---------- the radio, the evening before ----------
export function traderNews(w, day, slot) {
  if (slot !== 1) return [];
  return Object.keys(TRADERS).filter((tid) => traderState(w, tid).next === day + 1).map((tid) => ({ from: 'Tor, on the hunters\' channel', text: TRADERS[tid].announce }));
}

// ---------- each tick ----------
export function tradersTick(w, dt) {
  const day = dayOf(w.clock.min);
  for (const tid of Object.keys(TRADERS)) {
    const st = traderState(w, tid);
    let t = traderHere(w, tid);
    if (!t && day === st.next && st.arriveAt == null) st.arriveAt = (day - 1) * 1440 + (10 + w.rand() * 2) * 60; // between 10 and 12
    if (!t && st.arriveAt != null && w.clock.min >= st.arriveAt) {
      t = addObject(w, 'trader', EXIT.x, EXIT.y, { name: TRADERS[tid].name, tid, coat: TRADERS[tid].coat, state: 'approach', via: 0, path: null, since: null, stock: freshStock(w, tid) });
      st.arriveAt = null;
      st.met = false;
      logEvent(w, `${TRADERS[tid].title} came up the east path`, 'trade');
      (w.notices ||= []).push(`${TRADERS[tid].name} is coming up the path with her handcart`);
    }
    if (!t) { if (day > st.next && st.arriveAt == null) st.next = day; continue; } // a missed day (a save from before): she comes today
    if (t.state === 'approach') {
      const wp = ROADWAY[t.via];
      const res = walk(w, t, [[Math.floor(wp.x / TILE), Math.floor(wp.y / TILE)]], dt, WALK_SPEED);
      if (res === 'there' || res === 'stuck') { t.via++; t.path = null; }
      if (t.via >= ROADWAY.length) { t.state = 'wait'; t.since = w.clock.min; logEvent(w, `${TRADERS[tid].name} stopped her handcart by the cabin`, 'trade'); }
    } else if (t.state === 'wait') {
      const trading = w.tradeOpen === tid; // the trade page gives her two more hours, and nobody keeps her past six
      if (w.clock.min - t.since >= WAIT_MIN + (trading ? 120 : 0) || hourOf(w.clock.min) >= 18) {
        if (!st.met) logEvent(w, `${TRADERS[tid].name} waited by the cabin, then went on`, 'trade');
        farewell(w, tid);
      }
    } else if (t.state === 'leave') {
      const res = walk(w, t, [[Math.floor(EXIT.x / TILE), Math.floor(EXIT.y / TILE)]], dt, WALK_SPEED);
      if (res === 'there' || res === 'stuck') {
        removeObject(w, t);
        st.visits++;
        st.next = day + TRADERS[tid].gap[w.rand() < 0.5 ? 0 : 1];
      }
    }
  }
}

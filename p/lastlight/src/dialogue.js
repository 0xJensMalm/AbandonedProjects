// Conversations for the dialogue box (DIALOGUE.md). Who says what is data: a conversation is a list of
// lines { who, text, thought? }, queued in the world (w.talk). The sim and the radio push talk; the box
// in ui/dialogue.js reads it a page at a time. Headless and saved with the world.
export const PAGE_CHARS = 170; // about three lines in the box
export const MAX_TALK = 8; // unread conversations kept (a headless run never reads them)

// Break text into pages of at most PAGE_CHARS, at sentence ends where possible.
export function pages(text, max = PAGE_CHARS) {
  const sentences = text.trim().match(/[.!?…]*[^.!?…]+(?:[.!?…]+[”"’)]*|$)/g)?.map((s) => s.trim()).filter(Boolean) || [];
  const out = [];
  let cur = '';
  const push = () => { if (cur) out.push(cur); cur = ''; };
  for (const s of sentences) {
    if (s.length > max) { // one sentence longer than a page: break it at spaces
      push();
      for (const word of s.split(' ')) { if (cur && cur.length + 1 + word.length > max) push(); cur = cur ? `${cur} ${word}` : word; }
      continue;
    }
    if (cur && cur.length + 1 + s.length > max) push();
    cur = cur ? `${cur} ${s}` : s;
  }
  push();
  return out;
}

export const talkOf = (w) => (w.talk ||= []);

// What a choice does, by name (choices are saved with the world, so they name an action instead of holding
// a function). An action may return a conversation to say next, before anything else in the queue.
const ACTIONS = {};
export const onChoice = (name, fn) => { ACTIONS[name] = fn; };

// kind: 'radio' | 'person' | 'thought'; pause: stop the world while it is read (default yes)
// choices: [{ label, sub?, action, args? }] offered on the last page; the conversation waits for one
// then: what the screen opens once it has been read ('plan': the notebook on the plan page)
export function say(w, { kind = 'person', title = '', first = false, pause = true, lines, choices = null, then = null }, { next = false } = {}) {
  const q = talkOf(w);
  const c = {
    kind, title, first, pause, at: w.clock.min, i: 0,
    lines: lines.flatMap((l) => pages(l.text).map((text) => ({ who: l.who, text, ...(l.thought ? { thought: true } : {}) }))),
    ...(choices ? { choices } : {}),
    ...(then ? { then } : {}),
  };
  if (next) q.unshift(c); else q.push(c);
  while (q.length > MAX_TALK) { const i = q.findIndex((x) => !x.choices); q.splice(i < 0 ? 0 : i, 1); } // drop the oldest that does not wait for an answer
}

export function current(w) {
  const c = talkOf(w)[0];
  if (!c) return null;
  const last = c.i >= c.lines.length - 1;
  return { convo: c, line: c.lines[c.i], page: c.i, of: c.lines.length, choices: last && c.choices ? c.choices : null };
}
// the next page, or the next conversation once this one is read; a question waits for its answer
export function advance(w) {
  const c = talkOf(w)[0];
  if (!c) return null;
  if (c.choices && c.i >= c.lines.length - 1) return current(w);
  c.i++;
  if (c.i >= c.lines.length) talkOf(w).shift();
  return current(w);
}
// a question answered some other way (dev tools, a headless run): take it out of the queue
export function dropQuestion(w, action) { if (w.talk) w.talk = w.talk.filter((c) => !(c.choices && c.choices.some((ch) => ch.action === action))); }

// close the whole conversation now (not one that waits for an answer)
export function finish(w) { const c = talkOf(w)[0]; if (c && !c.choices) talkOf(w).shift(); return current(w); }
// answer the question on the last page: the conversation closes, its action runs, and any reply comes next
export function choose(w, i) {
  const cur = current(w);
  const ch = cur && cur.choices && cur.choices[i];
  if (!ch) return cur;
  talkOf(w).shift();
  const reply = ACTIONS[ch.action] ? ACTIONS[ch.action](w, ...(ch.args || [])) : null;
  if (reply) say(w, reply, { next: true });
  return current(w);
}

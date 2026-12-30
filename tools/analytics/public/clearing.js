// The Clearing's playtest: where players stop, what they build, and each player's first ten minutes and compound.
// The notes are written by src/app/playtest.ts and src/sim/watch.ts in the game's repository. They come from outside, so
// everything is escaped. clearing-names.json has the game's own names: K for what can be built, T for steps, J for jobs.
import { $, esc, num, many, count, span, mid, nice, get, rows, chart, tip } from "./kit.js";

let K = {}, T = {}, J = {}, START = 0, open = null;
const name = k => K[k]?.[0] ?? String(k ?? ""), low = s => { s = String(s ?? ""); return s ? s[0].toLowerCase() + s.slice(1) : ""; };
const clock = s => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;
const when = ms => new Date(num(ms)).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

const has = (p, f) => p.ev.some(([, , , k, d]) => f(k, d ?? {})), at = (k, d) => k === "where" ? String(d.at ?? "") : "";
const dayOf = p => Math.max(1, Math.floor(num(p.t) / 1440) + 1, ...p.ev.filter(e => e[3] === "day").map(e => num(e[4]?.day, 1)));
const STEPS = [
  ["Opened the game", () => true],
  ["Pressed New game", p => has(p, (k, d) => at(k, d) === "opening" || k === "new game")],
  ["Saw Elias come to the cabin", p => has(p, k => k === "new game")],
  ["Got to the first morning", p => has(p, (k, d) => at(k, d).startsWith("morning") || at(k, d) === "game")],
  ["Took over the day themselves", p => has(p, (k, d) => at(k, d) === "game")],
  ["Finished building something", p => has(p, k => k === "built")],
  ...[2, 3, 5, 8, 14].map(n => [`Reached day ${n}${n === 14 ? ", autumn" : ""}`, p => dayOf(p) >= n]),
  ["Reached the winter, day 29", p => dayOf(p) >= 29],
];
// A player who got to a later step has been through the ones before it.
const reach = p => STEPS.reduce((n, [, f], i) => f(p) ? i : n, 0);

const PLACE = d => { const a = String(d.at ?? ""); return a === "menu" ? "In the main menu" : a === "opening" ? "Watches the opening" : a === "game" ? "Plays on their own" : a.replace(/^evening, /, "First evening: ").replace(/^morning, /, "First morning: "); };
const does = k => k === "sleep" ? "asleep" : J[k] ? low(J[k]) : String(k ?? "");
// [text, class] for one note, or null for what is too small to show.
const tell=([,,,k,d])=>{d??={};const w=low(name(d.kind));switch(k){
  case'opened':return[`Opened the game${num(d.sit)>1?` for the ${num(d.sit)}th time`:''}, window ${num(d.wide)} × ${num(d.high)}${d.touch?', touch screen':''}`];
  case'where':return[PLACE(d)];
  case'opening':return[`The opening ended after ${num(d.seen)} s`];
  case'new game':return['A new game began','big'];
  case'goes on':return[`Went on with their game on day ${num(d.day)}`,'big'];
  case'drawn':return[`Drew a plan: ${w}`];
  case'ordered':return[`Wants built: ${w}`];
  case'begun':return[`Elias started on: ${w}`];
  case'built':return[`Finished: ${w}`,'big'];
  case'gone':return[`Gone: ${w}`];
  case'rubbed out':return[`Threw away the plan: ${w}`];
  case'job':return[`Added a job: ${low(J[d.job]??d.job)}`];
  case'step':return[`Done: ${low(T[d.id]??d.id)}`,'big'];
  case'day':return[`Day ${num(d.day)} began`,'big'];
  case'speed':return[num(d.x)?`Set the speed to ${num(d.x)}×`:'Paused'];
  case'plan':return[d.open?'Opened building':'Closed building'];
  case'met':return['Met a stranger at night'];
  case'left':return['Left the page','hot'];
  case'back':return['Came back to the page'];
  case'minute':return d.day?[`Day ${num(d.day)} at ${clock(num(d.hour)*60)}, food for ${num(d.food)} days, ${many(num(d.jobs),'job')} waiting, Elias: ${does(d.does)}. ${num(d.fps)} pictures a second`,'state']:null;
  default:return null}};

// The compound from above. The stream, the pond and the road are where the game has them.
function map(save,own){const L=Array.isArray(save?.list)?save.list:[];if(!L.length)return'';
  const line=[[-30,-17],[-23.9,-10.2],[-22.7,-8.4],[-19.4,-4],[-16.6,.4],[-15.2,3],[-14.3,4.7],[-10.8,8.6],[-6,12.4],[0,15.6],[6,20.6]],road=[[-3.4,1.7],[-1.2,4.6],[4,6.6],[10,5.2],[17,2.6],[25,2.4]],pts=a=>a.map(p=>p.join()).join(' ');
  const order=b=>b.r?(b.kind==='cover'||b.kind==='extension'?1:0):2,box=[-15,-13,15,11];for(const b of L){box[0]=Math.min(box[0],num(b.x)-2);box[1]=Math.min(box[1],num(b.z)-2);box[2]=Math.max(box[2],num(b.x)+2);box[3]=Math.max(box[3],num(b.z)+2)}
  const shape=b=>{const mine=own(b),done=!!b.fin,f=done?(mine?'var(--mark)':'var(--wood)'):'none',st=`fill="${f}" stroke="${mine?'var(--mark)':'var(--muted)'}" stroke-width=".09" ${done?'':'stroke-dasharray=".3 .2"'} data-t="${esc(name(b.kind))}${done?'':b.draft?', only a plan':', not finished'}"`;
    if(b.l){const[a,c,d,e]=b.l.map(v=>num(v));return`<path d="M${a} ${c}L${d} ${e}" ${st} style="stroke-width:.2"/>`}
    if(b.r){const[a,c,d,e]=b.r.map(v=>num(v));return`<rect x="${a}" y="${c}" width="${Math.max(0,d-a)}" height="${Math.max(0,e-c)}" ${st} fill-opacity="${String(b.kind).includes('room')?.55:.28}"/>`}
    const[,w=.45,h=.45]=K[b.kind]??[];return`<rect x="${-w}" y="${-h}" width="${2*w}" height="${2*h}" rx=".12" transform="translate(${num(b.x)} ${num(b.z)}) rotate(${-num(b.ry)*180/Math.PI})" ${st}/>`};
  return`<svg class="map" viewBox="${box[0]} ${box[1]} ${box[2]-box[0]} ${box[3]-box[1]}" role="img" aria-label="The compound from above"><polyline points="${pts(line)}" fill="none" stroke="var(--water)" stroke-width="2.6" stroke-linejoin="round"/><ellipse cx="-.6" cy="15.4" rx="7.4" ry="5.2" fill="var(--water)"/><polyline points="${pts(road)}" fill="none" stroke="var(--path)" stroke-width="1.5" stroke-linejoin="round"/>${[...L].sort((a,b)=>order(a)-order(b)).map(shape).join('')}${L.filter(b=>b.r&&own(b)&&b.kind!=='deck').map(b=>`<text x="${(num(b.r[0])+num(b.r[2]))/2}" y="${(num(b.r[1])+num(b.r[3]))/2+.2}" text-anchor="middle">${esc(name(b.kind))}</text>`).join('')}</svg>`}

function player(box, p, { ev, save }) {
  const own = b => num(b?.id) > START, list = Array.isArray(save?.list) ? save.list : [], mine = list.filter(own), fin = mine.filter(b => b.fin).length;
  ev = ev.filter(Array.isArray).sort((a, b) => a[0] - b[0]);
  let all = false, drawn = "";
  try { drawn = map(save, own); } catch { drawn = `<p class="soft">The compound couldn't be drawn.</p>`; }
  const lines = () => ev.filter(e => all || e[1] <= 600).map(e => [e, tell(e)]).filter(([, t]) => t).map(([e, [t, c]]) => `<li><time>${clock(num(e[1]))}</time><span class="${c ?? ""}">${esc(t)}</span></li>`).join("");
  box.innerHTML = `<h3>${when(p.first)}, played for ${span(p.secs)}</h3><div class="cols"><div>${save ? `${drawn}
    <div class="key"><span><i style="background:var(--mark)"></i>Built by the player</span><span><i style="background:var(--wood)"></i>There from the start</span><span>Dashed: not finished</span></div>
    <p>${many(fin, "thing")} finished and ${mine.length - fin} under way on day ${dayOf(p)}. The seed is ${num(save.s?.seed)}.</p>
    <button class="btn more copy">Copy this compound</button><p class="soft more">Paste it in the game's dev menu (F2) under "A tester's compound" to walk around in it.</p>`
    : `<p>They stopped before there was a compound to keep. It starts when the player takes over on the first morning.</p>`}</div>
    <div><h3 class="what">The first ten minutes</h3><ol>${lines()}</ol>${ev.some(e => e[1] > 600 && tell(e)) ? `<button class="btn more rest">Show everything after that too</button>` : ""}</div></div>`;
  const copy = box.querySelector(".copy"), rest = box.querySelector(".rest"), svg = box.querySelector(".map");
  if (copy) copy.onclick = async () => { try { await navigator.clipboard.writeText(JSON.stringify(save)); copy.textContent = "Copied"; } catch { copy.textContent = "The browser wouldn't copy it"; } };
  if (rest) rest.onclick = () => { all = true; box.querySelector("ol").innerHTML = lines(); box.querySelector(".what").textContent = "Everything they did"; rest.remove(); };
  if (svg) { svg.onpointermove = e => tip(e, e.target.dataset?.t); svg.onpointerleave = () => tip(); }
}

function people(P) {
  const box = $("people"); box.innerHTML = "";
  for (const p of P) {
    const b = document.createElement("button"); b.type = "button"; b.setAttribute("aria-expanded", open === p.id);
    b.innerHTML = `<span>${when(p.first)}</span><span>${span(p.secs)}</span><span>Day ${dayOf(p)}</span><span class="end">Stopped after: ${low(STEPS[reach(p)][0])}${p.sits > 1 ? `, opened the game ${num(p.sits)} times` : ""}</span>`;
    b.onclick = () => { open = open === p.id ? null : p.id; people(P); };
    box.append(b); if (open !== p.id) continue;
    const d = document.createElement("div"); d.className = "one"; d.textContent = "Fetching..."; box.append(d);
    get("player?id=" + encodeURIComponent(p.id)).then(r => player(d, p, { ev: r.packs.flat(), save: r.save })).catch(e => { d.textContent = e.message; });
  }
}

// How many are still playing after so long: one bar for each stretch of time.
function stay(P) {
  const top = Math.min(180, Math.max(20, Math.ceil(Math.max(...P.map(p => p.secs)) / 1200) * 20)), by = top / 20;
  return Array.from({ length: 20 }, (_, i) => { const m = i * by, n = P.filter(p => p.secs >= m * 60).length; return { name: `${m} min`, long: `After ${m} min`, n }; });
}

// Everything written, whatever the period, so that nothing is missed.
const letters = list => `<section><h2>What they wrote</h2>${list.length ? `<p class="soft">All feedback, newest first. It can't be tied to a player.</p><ul class="letters">${list.map(f => `<li><span class="soft">${/^\d{4}-\d\d-\d\d$/.test(f.day) ? nice(f.day) : ""}</span><div><p>${esc(f.words)}</p>${f.email ? `<p class="soft">Answer to: ${esc(f.email)}</p>` : ""}</div></li>`).join("")}</ul>` : `<p class="soft">No feedback yet.</p>`}</section>`;

export async function clearing(main, days, current) {
  if (!START) ({ K, T, J, START } = await fetch("clearing-names.json").then(r => r.json()));
  let P = [];
  const wrote = letters(await get("feedback")); if (!current()) return;
  for (let from = 0, more = true; more && from < 5000; from += 40) { const r = await get("players?at=" + from); if (!current()) return; P.push(...r.players); more = r.more; }
  // The period goes by when a player first opened the game.
  const since = days >= 3650 ? 0 : Math.floor(Date.now() / 864e5) * 864e5 - (days - 1) * 864e5, before = P.length;
  P = P.filter(p => num(p.first) >= since).map(p => ({ ...p, secs: num(p.secs), sits: num(p.sits), ev: (p.ev ?? []).filter(Array.isArray) }));
  const n = P.length;
  if (!n) { main.innerHTML = `<p class="note">${before ? "No new players in this period." : "Nobody has played yet. When the first tester has said yes and started a game, they show up here within a minute."}</p>${wrote}`; return; }
  const R = P.map(reach), got = STEPS.map((_, i) => R.filter(r => r >= i).length), lost = got.map((g, i) => g - (got[i + 1] ?? g)), worst = lost.indexOf(Math.max(...lost)), half = mid(P.map(p => p.secs));
  const M = {}; for (const p of P) for (const e of p.ev) if (e[3] === "built") { const o = M[String(e[4]?.kind)] ??= {}; o[p.id] = Math.min(o[p.id] ?? 1e9, num(e[1])); }
  const made = Object.entries(M).map(([k, o]) => [k, Object.values(o)]).sort((a, b) => b[1].length - a[1].length || mid(a[1]) - mid(b[1])).slice(0, 20);
  const fig = (b, t, s = "") => `<div><b>${b}</b>${t}<small>${s}</small></div>`;
  main.innerHTML = `<div class="nums">${fig(count(n), n === 1 ? "new player" : "new players", "who said yes to sharing")}${fig(span(half), "typical playing time", "half play longer")}${fig(P.filter(p => p.sits > 1).length, "came back", "opened the game again")}${fig("Day " + Math.max(...P.map(dayOf)), "furthest anyone got", "winter comes on day 29")}</div>
    <section style="margin-top:28px"><h2>Still playing after so long</h2><svg class="chart" id="chart"></svg></section>
    <section class="wide"><h2>Where they stop</h2><p class="soft">How many got to each step. The step before the biggest loss is red.</p>${rows(STEPS.map(([s], i) => ({ label: s, n: got[i], cls: i === worst && lost[i] ? "worst" : "", small: lost[i] && i !== worst ? `${lost[i]} stopped here` : "", lost: lost[i] && i === worst ? `${lost[i]} stopped here` : "" })), n)}</section>
    <section class="wide"><h2>What they build, and when</h2><p class="soft">Things they finished themselves, and how long half of the builders had played by then.</p>${rows(made.map(([k, v]) => ({ label: esc(name(k)), n: v.length, small: `after ${span(mid(v))}` })), n)}</section>
    ${wrote}
    <section><h2>The players</h2><p class="soft">Newest first. Open one to see the first ten minutes and the compound as they left it.</p><div id="people"></div></section>`;
  chart($("chart"), stay(P), { word: c => `${many(c, "player")}, ${Math.round(c / n * 100)}%`, label: "How many are still playing, by time played" });
  people(P);
}

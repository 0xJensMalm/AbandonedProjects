// The Clearing's playtest: how far everybody got, what they built and when, and one player's game played back.
// The notes are written by src/app/playtest.ts and src/sim/watch.ts in the game's repository. They come from outside, so
// everything is escaped. clearing-names.json has the game's own names: K for what can be built, T for steps, J for jobs.
import { $, esc, num, many, count, span, clock, mid, low, get, nice, tally, list, who, face, flag, land, from } from "./kit.js";

let K = {}, T = {}, J = {}, START = 0, letters = [], stopPlay = () => {};
const name = k => K[k]?.[0] ?? String(k ?? "");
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


export async function load() {
  if (!START) ({ K, T, J, START } = await fetch("clearing-names.json").then(r => r.json()));
  letters = await get("feedback").catch(() => []); const P = [];
  for (let at = 0, more = true; more && at < 5000; at += 40) { const r = await get("players?at=" + at); P.push(...r.players); more = r.more; }
  return P.map(p => { const q = { ...p, first: num(p.first), secs: num(p.secs), sits: num(p.sits), ev: (p.ev ?? []).filter(Array.isArray) }, d = q.ev.find(e => e[3] === "opened")?.[4]; return { ...q, game: "the-clearing", day: new Date(q.first).toISOString().slice(0, 10), when: when(q.first), country: String(p.country || ""), device: d?.touch ? "phone" : "computer", stop: reach(q), days: dayOf(q) }; });
}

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
  case'wrote':return T[d.id]?[`Wrote in the notebook: ${low(T[d.id])}`]:null;
  case'job':return[`Added a job: ${low(J[d.job]??d.job)}`];
  case'step':return[`Done: ${low(T[d.id]??d.id)}`,'big'];
  case'day':return[`Day ${num(d.day)} began`,'big'];
  case'speed':return[num(d.x)?`Set the speed to ${num(d.x)}×`:'Paused'];
  case'plan':return[d.open?'Opened building':'Closed building'];
  case'met':return['Met a stranger at night'];
  case'left':return['Left the page','hot'];
  case'back':return['Came back to the page'];
  default:return null}};

// The compound from above. The stream, the pond and the road are where the game has them.
function map(L,own){
  const line=[[-30,-17],[-23.9,-10.2],[-22.7,-8.4],[-19.4,-4],[-16.6,.4],[-15.2,3],[-14.3,4.7],[-10.8,8.6],[-6,12.4],[0,15.6],[6,20.6]],road=[[-3.4,1.7],[-1.2,4.6],[4,6.6],[10,5.2],[17,2.6],[25,2.4]],pts=a=>a.map(p=>p.join()).join(' ');
  const order=b=>b.r?(b.kind==='cover'||b.kind==='extension'?1:0):2,box=[-15,-13,15,11];for(const b of L){box[0]=Math.min(box[0],num(b.x)-2);box[1]=Math.min(box[1],num(b.z)-2);box[2]=Math.max(box[2],num(b.x)+2);box[3]=Math.max(box[3],num(b.z)+2)}
  const shape=b=>{const mine=own(b),done=!!b.fin,f=done?(mine?'var(--blue)':'var(--rest)'):'none',st=`fill="${f}" stroke="${mine?'var(--blue)':'var(--soft)'}" stroke-width=".09" ${done?'':'stroke-dasharray=".3 .2"'} data-t="${esc(name(b.kind))}${done?'':b.draft?', only a plan':', not finished'}"`;
    if(b.l){const[a,c,d,e]=b.l.map(v=>num(v));return`<path d="M${a} ${c}L${d} ${e}" ${st} style="stroke-width:.2"/>`}
    if(b.r){const[a,c,d,e]=b.r.map(v=>num(v));return`<rect x="${a}" y="${c}" width="${Math.max(0,d-a)}" height="${Math.max(0,e-c)}" ${st} fill-opacity="${String(b.kind).includes('room')?.55:.28}"/>`}
    const[,w=.45,h=.45]=K[b.kind]??[];return`<rect x="${-w}" y="${-h}" width="${2*w}" height="${2*h}" rx=".12" transform="translate(${num(b.x)} ${num(b.z)}) rotate(${-num(b.ry)*180/Math.PI})" ${st}/>`};
  return`<svg class="map" viewBox="${box[0]} ${box[1]} ${box[2]-box[0]} ${box[3]-box[1]}" role="img" aria-label="The compound from above"><polyline points="${pts(line)}" fill="none" stroke="var(--water)" stroke-width="2.6" stroke-linejoin="round"/><ellipse cx="-.6" cy="15.4" rx="7.4" ry="5.2" fill="var(--water)"/><polyline points="${pts(road)}" fill="none" stroke="var(--road)" stroke-width="1.5" stroke-linejoin="round"/>${[...L].sort((a,b)=>order(a)-order(b)).map(shape).join('')}${L.filter(b=>b.r&&own(b)&&b.kind!=='deck').map(b=>`<text x="${(num(b.r[0])+num(b.r[2]))/2}" y="${(num(b.r[1])+num(b.r[3]))/2+.2}" text-anchor="middle">${esc(name(b.kind))}</text>`).join('')}</svg>`}


// ---- Everybody on the same time line. It is squeezed towards the end, because most of what matters happens early. ----
const TICKS = [1, 5, 10, 20, 40, 60, 120, 240, 480, 960];
const MARK = { built: ["Built something", "var(--blue)"], step: ["Got something done", "var(--aqua)"], day: ["A new day", "var(--ink)"], opened: ["Came back", "var(--orange)"] };
const marks = p => p.ev.filter(e => MARK[e[3]] && (e[3] !== "opened" || num(e[4]?.sit) > 1));
const say = e => tell(e)?.[0] ?? "";
export const playStrip = p => `<span class="strip">${marks(p).slice(0, 40).map(e => `<i style="--c:${MARK[e[3]][1]}" data-tip="${esc(`${clock(e[1])}  ${say(e)}`)}"></i>`).join("") || `<em>${esc(low(STEPS[p.stop][0]))}</em>`}</span>`;
const axis = top => { const at = s => Math.sqrt(Math.min(1, s / top)) * 100, T = TICKS.filter(m => m * 60 <= top); return { at, lines: T.map(m => `<u style="left:${at(m * 60)}%"></u>`).join(""), names: T.map(m => `<span style="left:${at(m * 60)}%">${m < 60 ? m : m / 60 + " h"}</span>`).join("") + "" }; };
const lane = (p, A) => `<span class="lane">${A.lines}<s style="width:${A.at(p.secs)}%"></s>${marks(p).map(e => `<i class="${e[3] === "day" ? "day" : ""}" style="left:${A.at(num(e[1]))}%;--c:${MARK[e[3]][1]}" data-tip="${esc(`${clock(e[1])}  ${say(e)}`)}"></i>`).join("")}</span>`;

export function clearing(main, { people, filter, chosen, near, sorted, shown, hits, inDay }) {
  stopPlay();
  const pass = skip => people.filter(p => (!filter.day || inDay(p.day)) && (skip === "country" || !filter.country || p.country === filter.country) && (!filter.device || p.device === filter.device) && (skip === "stop" || filter.stop === "" || p.stop === +filter.stop));
  const L = pass(), n = L.length, top = Math.max(600, ...people.map(p => p.secs)), A = axis(top), one = people.find(p => p.id === chosen), all = pass("stop"), order = sorted === "long" ? [...L].sort((a, b) => b.secs - a.secs) : L;
  const seen = hits.rows.filter(r => r[1] === "the-clearing" && (!filter.day || inDay(r[0]))), opened = seen.reduce((a, r) => a + r[7], 0);
  const lands = all.some(p => p.country) ? tally(pass("country").filter(p => p.country), p => p.country).slice(0, 6).map(([c, x]) => ({ html: `${flag(c)} ${esc(land(c))}`, n: x, f: ["country", c] })) : null, views = tally(seen, r => r[3], r => r[7]).slice(0, 6).map(([c, x]) => ({ html: `${flag(c)} ${esc(land(c))}`, n: x }));
  const made = {}; for (const p of L) for (const e of p.ev) if (e[3] === "built") { const o = made[String(e[4]?.kind)] ??= {}; o[p.id] = Math.min(o[p.id] ?? 1e9, num(e[1])); }
  const things = Object.entries(made).map(([k, o]) => [k, Object.entries(o)]).sort((a, b) => b[1].length - a[1].length || mid(a[1].map(x => x[1])) - mid(b[1].map(x => x[1]))).slice(0, 16), by = Object.fromEntries(people.map(p => [p.id, p]));
  main.classList.toggle("split", !!one);
  main.innerHTML = `${one ? `<aside class="card person wide" id="one"></aside>` : ""}
    <section class="card c8 fill"><div class="top"><h2>${n ? `${many(n, "player")}, half played longer than ${span(mid(L.map(p => p.secs)))}` : "Nobody that fits yet"}</h2><div class="legend">${Object.values(MARK).map(([t, c]) => `<span><i class="dot" style="background:${c}"></i>${t}</span>`).join("")}</div><div class="seg"><button data-sort="new" aria-pressed="${sorted !== "long"}">Newest</button><button data-sort="long" aria-pressed="${sorted === "long"}">Played longest</button></div></div>
      ${n ? `<div class="people play"><div class="scale"><span>Minutes played</span><span class="names">${A.names}</span></div>${order.slice(0, shown).map(p => `<button data-go="the-clearing/${esc(p.id)}"${p.id === chosen ? ` aria-current="true"` : ""}>${who(p)}${lane(p, A)}</button>`).join("")}</div>` : `<p class="soft">Players show up here within a minute of saying yes and starting a game.</p>`}${n > shown ? `<button class="more" data-more>Show more of the ${count(n)}</button>` : ""}</section>
    <section class="card c4 fill"><div class="top"><h2>Where they stopped</h2><span class="hint">Choose one to see who</span></div>${list(STEPS.map(([s], i) => ({ html: esc(s), n: all.filter(p => p.stop === i).length, f: ["stop", i], c: "var(--orange)" })).filter(r => r.n))}
      <h2 style="margin:14px 0 6px">${lands ? "Players from" : "Who opened the page"}</h2>${list(lands ?? views)}<p class="hint" style="margin-top:6px">The page was opened ${many(opened, "time")}, and ${many(pass().length, "player")} said yes to sharing.</p></section>
    ${things.length ? `<section class="card"><div class="top"><h2>What they build, and when</h2><span class="hint">Each dot is one player's first. Choose a dot to follow that player.</span></div><div class="people play"><div class="scale"><span>Minutes played</span><span class="names">${A.names}</span></div>${things.map(([k, v]) => `<div class="thing"><span>${esc(name(k))} <span class="soft">${v.length}</span></span><span class="lane">${A.lines}${v.map(([id, s]) => `<button data-go="the-clearing/${esc(id)}" class="${id === chosen ? "on" : ""}" style="left:${A.at(s)}%" data-tip="${esc(`${by[id].name}, after ${span(s)}`)}" aria-label="${esc(by[id].name)}"></button>`).join("")}</span></div>`).join("")}</div></section>` : ""}
    <section class="card"><div class="top"><h2>What they wrote</h2><span class="hint">Kept apart from the players, so it can't be tied to one</span></div>${letters.length ? `<div class="letters">${letters.map(f => `<div><p>${esc(f.words)}</p><span class="soft">${/^\d{4}-\d\d-\d\d$/.test(f.day) ? nice(f.day) : ""}${f.email ? `, answer to ${esc(f.email)}` : ""}</span></div>`).join("")}</div>` : `<p class="soft">No feedback yet.</p>`}</section>`;
  if (one) follow($("one"), one, near);
  return order.map(p => p.id);
}

// ---- One player, played back ----
async function follow(box, p, near) {
  const head = `<div class="id">${face(p)}<div><h1>${esc(p.name)}</h1><span class="soft">${p.country ? `${flag(p.country)} from ${esc(from(p.country))}, ` : ""}on a ${p.device === "phone" ? "touch screen" : "computer"}, first here ${p.when}</span></div>${near}</div>`;
  box.innerHTML = head + `<p class="about soft">Fetching what they did…</p>`;
  let ev, save;
  try { const r = await get("player?id=" + encodeURIComponent(p.id)); ev = r.packs.flat().filter(e => Array.isArray(e) && e[4] && typeof e[4] === "object").sort((a, b) => a[0] - b[0]); save = r.save; } catch (e) { box.querySelector(".about").textContent = e.message; return; }
  if (!box.isConnected) return;
  const end = Math.max(p.secs, ...ev.map(e => num(e[1])), 1), begin = Math.max(-1, ...ev.map((e, i) => e[3] === "new game" ? i : -1)), game = ev.slice(begin + 1);
  // When each thing was drawn, finished and taken away, in the game that the compound belongs to.
  const life = {}; for (const e of game) { const d = e[4], k = e[3]; if (d.id === undefined || !["drawn", "ordered", "begun", "built", "gone", "rubbed out"].includes(k)) continue; const o = life[d.id] ??= { from: num(e[1]) }; if (k === "built") o.fin ??= num(e[1]); else if (k === "gone" || k === "rubbed out") o.to = num(e[1]); if (d.x !== undefined) o.b = { id: d.id, kind: d.kind, x: num(d.x), z: num(d.z), ry: 0, ...(d.w && d.d ? { r: [d.x - d.w / 2, d.z - d.d / 2, d.x + d.w / 2, d.z + d.d / 2] } : {}) }; }
  const kept = Array.isArray(save?.list) ? save.list.filter(b => b && typeof b === "object") : [], ids = new Set(kept.map(b => b.id)), lost = Object.values(life).filter(o => o.b && !ids.has(o.b.id)).map(o => o.b), own = b => num(b.id) > START;
  const at = s => [...kept, ...lost].filter(b => { const o = life[b.id]; return !own(b) || (o ? o.from <= s && !(o.to <= s) : s >= end); }).map(b => { const o = life[b.id]; return own(b) && o ? { ...b, fin: o.fin !== undefined && o.fin <= s } : b; });
  const lines = ev.map(e => [e, tell(e)]).filter(([, t]) => t), COLOR = { built: "var(--blue)", step: "var(--aqua)", wrote: "var(--aqua)", day: "var(--ink)", left: "var(--orange)", met: "var(--violet)" }, SMALL = new Set(["speed", "plan", "where", "begun", "opening"]);
  let now = end, every = false, run = 0;
  box.innerHTML = head + `<p class="about">Played for ${span(p.secs)}${p.sits > 1 ? ` over ${p.sits} visits` : ""} and got to day ${p.days}. Furthest step: ${low(STEPS[p.stop][0])}.</p>
    <div class="replay"><div>${kept.length ? `<div id="yard"></div>` : `<p class="soft" style="padding:20px 0">There is no compound yet. It starts when the player takes over on the first morning.</p>`}
      <div class="scrub"><button id="play">Play</button><input type="range" id="time" min="0" max="${end}" value="${end}" aria-label="Time played"><span id="clock"></span></div><p class="hint" id="state"></p>
      <div class="legend"><span><i class="dot" style="background:var(--blue)"></i>Built by the player</span><span><i class="dot" style="background:var(--rest)"></i>There from the start</span><span>Dashed: not finished</span>${save ? `<button class="link" id="copy" data-tip="Paste it in the game's dev menu (F2) under &quot;A tester's compound&quot;. Seed ${num(save.s?.seed)}.">Copy this compound</button>` : ""}</div></div>
      <div><div class="top"><h2>What they did</h2><button class="link" id="every">Show every detail</button></div><ol class="trail timed" id="trail"></ol></div></div>`;
  const trail = $("trail"), slider = $("time"); let marksOf = [];
  const fill = () => { const L = lines.filter(([e]) => every || !SMALL.has(e[3])); trail.innerHTML = L.map(([e, [t, c]]) => `<li data-at="${num(e[1])}"><time>${clock(e[1])}</time><i class="dot" style="background:${COLOR[e[3]] || "var(--rest)"}"></i><span class="${c === "big" ? "big" : ""}">${esc(t)}</span></li>`).join("") || `<li>Nothing yet.</li>`; marksOf = [...trail.querySelectorAll("[data-at]")]; };
  let drawn = "";
  const show = (scroll = true) => {
    slider.value = now; $("clock").textContent = `${clock(now)} of ${clock(end)}`;
    if (kept.length) { let html = ""; try { html = map(at(now), own); } catch { html = `<p class="soft">The compound couldn't be drawn.</p>`; } if (html !== drawn) $("yard").innerHTML = drawn = html; }
    const s = ev.findLast(e => e[3] === "minute" && num(e[1]) <= now)?.[4]; $("state").textContent = s ? `Day ${num(s.day)} at ${clock(num(s.hour) * 60)}, food for ${num(s.food)} days, ${many(num(s.jobs), "job")} waiting. Elias: ${does(s.does)}.` : "";
    let last; marksOf.forEach(li => { const past = +li.dataset.at <= now; li.classList.toggle("later", !past); if (past) last = li; });
    if (scroll && last) trail.scrollTop = last.offsetTop - trail.offsetTop - trail.clientHeight / 2;
  };
  stopPlay = () => { cancelAnimationFrame(run); run = 0; const b = $("play"); if (b) b.textContent = "Play"; };
  const start = () => { if (now >= end) now = 0; $("play").textContent = "Pause"; const pace = end / Math.min(40, Math.max(8, marksOf.length * .7)); let was = performance.now(); const beat = t => { if (!box.isConnected) return; now = Math.min(end, now + (t - was) / 1000 * pace); was = t; show(); if (now < end) run = requestAnimationFrame(beat); else stopPlay(); }; run = requestAnimationFrame(beat); };
  $("play").onclick = () => run ? stopPlay() : start();
  slider.oninput = () => { stopPlay(); now = +slider.value; show(); };
  trail.onclick = e => { const li = e.target.closest("[data-at]"); if (li) { stopPlay(); now = +li.dataset.at; show(false); } };
  $("every").onclick = e => { every = !every; e.target.textContent = every ? "Show less" : "Show every detail"; fill(); show(); };
  if ($("copy")) $("copy").onclick = async e => { try { await navigator.clipboard.writeText(JSON.stringify(save)); e.target.textContent = "Copied"; } catch { e.target.textContent = "The browser wouldn't copy it"; } };
  fill(); show();
}

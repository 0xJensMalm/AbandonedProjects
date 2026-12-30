// The pages: all traffic, one page for each project that follows its steps, and The Clearing.
import { $, esc, count, many, span, share, mid, nice, get, rows, buckets, chart, tip } from "./kit.js";
import { clearing } from "./clearing.js";

const SITE = "https://techdemos.app", main = $("main");
let days = 30, only = "", measure = "views", turn = 0, followed = [];
const projects = await fetch(SITE + "/projects.json").then(r => r.json()).catch(() => []);
const info = Object.fromEntries(projects.map(p => [p.slug, p]));
const NAMES = { home: "The front page", stats: "The public stats page", "the-clearing": "The Clearing", lastlight: "The Clearing, the old version" };
const title = p => NAMES[p] || info[p]?.title || p;
const lands = new Intl.DisplayNames(["en"], { type: "region" });
const land = c => { try { return /^[A-Z]{2}$/.test(c) && c !== "XX" ? lands.of(c) : "Unknown"; } catch { return "Unknown"; } };
const VIA = { museum: "Through the museum", link: "Straight to the demo", shared: "A link made by another visitor" };
const pic = p => info[p] ? `<img src="${SITE}/thumbs/${esc(p)}.webp" alt="" loading="lazy">` : "";
const PERIOD = () => ({ 1: "today", 7: "the last 7 days", 30: "the last 30 days" })[days] || "all days";
const number = (big, name, more = "") => `<div><b>${big}</b>${name}<small>${more}</small></div>`;

// ---- All traffic ----
async function traffic(mine) {
  const s = await get(`traffic?days=${days}&page=${only}`); if (mine !== turn) return;
  if (s.followed.join() !== followed.join()) { followed = s.followed; tabs(); }
  const sum = (l, k) => l.reduce((a, r) => a + (r[k] || 0), 0), views = sum(s.days, "views"), secs = sum(s.days, "secs"), people = sum(s.visitors, "n");
  // "More than last time" only means something when the whole period before was counted too.
  const compare = days < 3650 && s.first && s.first <= s.beforeFrom, was = (now, old) => !compare ? "" : `${count(old)} in the ${days === 1 ? "day" : days + " days"} before`;
  const from = days >= 3650 || s.from < s.first ? s.first || s.today : s.from;
  const MEASURES = {
    views: { big: count(views), name: views === 1 ? "view" : "views", more: was(views, s.before.views), by: s.days, k: "views", word: n => many(n, "view") },
    ...(!only && { visitors: { big: count(people), name: people === 1 ? "visitor" : "visitors", more: was(people, s.before.n) || "counted once a day", by: s.visitors, k: "n", word: n => many(n, "visitor") } }),
    time: { big: span(secs), name: "spent", more: views ? `${span(secs / views)} per view` : "", by: s.days, k: "secs", time: true, word: span },
  };
  if (!MEASURES[measure]) measure = "views";
  const demos = s.pages.filter(p => info[p.page] || p.page === "the-clearing").length;
  const list = (l, name) => rows(l.map(r => ({ label: name(r), n: r.views, small: r.secs && r.views ? span(r.secs / r.views) : "" })));
  const pages = s.pages.map(p => ({ label: pic(p.page) + `<span>${esc(title(p.page))}</span>`, n: p.views, small: p.secs && p.views ? span(p.secs / p.views) : "", page: p.page }));
  main.innerHTML = `
    ${only ? `<div class="filters"><span>Only ${esc(title(only))}</span><button class="btn" data-page="">Show all pages</button>${tabOf(only) ? `<a href="#${esc(tabOf(only))}">What people do in it</a>` : ""}</div>` : ""}
    <div class="nums">${Object.entries(MEASURES).map(([k, m]) => `<button type="button" data-measure="${k}" aria-pressed="${k === measure}"><b>${m.big}</b>${m.name}<small>${m.more}</small></button>`).join("")}${only ? "" : number(demos, demos === 1 ? "demo opened" : "demos opened", projects.length ? `of ${projects.length} in the museum` : "")}</div>
    <svg class="chart" id="chart"></svg>
    ${only ? "" : `<section class="wide"><h2>What they open</h2><p class="soft">Views, and the average time. Choose one to see only its traffic.</p>${rows(pages.slice(0, 12), pages[0]?.n)}${pages.length > 12 ? `<details><summary>${pages.length - 12} more</summary>${rows(pages.slice(12), pages[0].n)}</details>` : ""}</section>`}
    <div class="two">
      <section><h2>Sent by</h2>${list(s.refs, r => r.ref ? esc(r.ref) : "Nobody, or not told")}</section>
      <section><h2>How they come in</h2>${list(s.via, r => esc(VIA[r.via] || r.via))}<h2 style="margin-top:32px">On what</h2>${list(s.devices, r => r.device === "phone" ? "Phone or tablet" : "Computer")}</section>
      <section><h2>Countries</h2>${list(s.countries.slice(0, 12), r => esc(land(r.country)))}${s.countries.length > 12 ? `<details><summary>${s.countries.length - 12} more</summary>${list(s.countries.slice(12), r => esc(land(r.country)))}</details>` : ""}</section>
      <section><h2>Cities</h2>${list(s.cities.filter(c => c.city).slice(0, 12), r => esc(r.city))}</section>
    </div>`;
  const draw = () => {
    const m = MEASURES[measure], fresh = $("chart").cloneNode(); $("chart").replaceWith(fresh);
    chart(fresh, buckets(from, s.today, Object.fromEntries(m.by.map(d => [d.day, d[m.k]]))), { word: m.word, time: m.time, label: `${m.name}, day by day` });
    main.querySelectorAll("[data-measure]").forEach(b => b.setAttribute("aria-pressed", b.dataset.measure === measure));
  };
  main.querySelectorAll("[data-measure]").forEach(b => b.onclick = () => { measure = b.dataset.measure; draw(); });
  main.querySelectorAll("[data-page]").forEach(b => b.onclick = () => { only = b.dataset.page; show(); scrollTo(0, 0); });
  draw();
}

// ---- One project that follows its steps ----
const STAY = [[10, "Under 10 s"], [30, "10 to 30 s"], [60, "30 to 60 s"], [180, "1 to 3 min"], [600, "3 to 10 min"], [Infinity, "Over 10 min"]];
async function game(page, mine) {
  const s = await get(`game?days=${days}&page=${page}`); if (mine !== turn) return;
  const p = info[page] || {}, words = Object.fromEntries(p.steps || []), pick = { device: "", ref: "", country: "" };
  const known = k => k === "open" || k in words;
  const say = step => { const [k, d] = step.split(":"); return (words[k] || k) + (d ? ` (${d})` : ""); };
  const options = (k, name) => { const n = {}; s.visits.forEach(v => n[v[k]] = (n[v[k]] || 0) + 1); return Object.entries(n).sort((a, b) => b[1] - a[1]).map(([v, c]) => `<option value="${esc(v || "-")}">${esc(name(v))} (${c})</option>`).join(""); };
  main.innerHTML = `<div class="filters">
      <label>On <select data-pick="device"><option value="">everything</option>${options("device", v => v === "phone" ? "phone or tablet" : v)}</select></label>
      <label>Sent by <select data-pick="ref"><option value="">anyone</option>${options("ref", v => v || "nobody, or not told")}</select></label>
      <label>From <select data-pick="country"><option value="">anywhere</option>${options("country", land)}</select></label>
      <a href="#traffic" data-only="${esc(page)}">All its traffic</a></div><div id="body"></div>`;
  main.querySelector("[data-only]").onclick = e => { e.preventDefault(); only = page; if (location.hash.slice(1) === "traffic") show(); else location.hash = "traffic"; };
  let shown = 25;
  const draw = () => {
    const L = s.visits.filter(v => Object.entries(pick).every(([k, x]) => !x || (v[k] || "-") === x)), n = L.length, has = (v, l) => l.some(x => v.steps.includes(x));
    if (!n) { $("body").innerHTML = `<p class="note">No visits followed ${days === 1 ? "today" : "in " + PERIOD()} yet.</p>`; return; }
    const goals = (p.goals || []).map(([name, what, any, base]) => { const of = base ? L.filter(v => v.steps.includes(base)) : L; return number(share(of.filter(v => has(v, any)).length, of.length), esc(name), esc(what)); });
    const did = {}, last = {}, detail = {};
    for (const v of L) {
      const plain = v.steps.filter(x => !x.includes(":")); plain.forEach(x => did[x] = (did[x] || 0) + 1);
      // The order is when a step was first taken, so the last one is the last new thing they tried.
      const end = plain.filter(x => x !== "error" && x !== "slow").at(-1) || "open"; last[end] = (last[end] || 0) + 1;
      v.steps.filter(x => x.includes(":")).forEach(x => { const [k, d] = x.split(":"); (detail[k] ??= {})[d] = (detail[k][d] || 0) + 1; });
    }
    const order = [...Object.keys(words), ...Object.keys(did).filter(k => !known(k))], byDay = {}; L.forEach(v => byDay[v.day] = (byDay[v.day] || 0) + 1);
    const lasts = Object.entries(last).sort((a, b) => b[1] - a[1]), stay = STAY.map(([to, name], i) => ({ label: name, n: L.filter(v => v.secs < to && v.secs >= (STAY[i - 1]?.[0] || 0)).length }));
    const first = s.visits.reduce((a, v) => v.day < a ? v.day : a, s.today), of = r => ({ ...r, text: share(r.n, n), small: count(r.n) });
    const line = v => `<li><span>${nice(v.day)}</span><span>${span(v.secs)}</span><span>${v.device === "phone" ? "Phone" : "Computer"}, ${esc(land(v.country))}${v.ref ? `<br><span class="soft">${esc(v.ref)}</span>` : ""}</span><span class="did">${esc(v.steps.filter(x => x !== "open" && !(x in detail)).map(say).join(", ")) || `<span class="soft">Only looked</span>`}</span></li>`;
    $("body").innerHTML = `<div class="nums">${number(count(n), n === 1 ? "visit" : "visits", s.cut ? "only the newest 5,000 are read" : "")}${number(span(mid(L.map(v => v.secs))), "typical visit", "half stay longer")}${goals.join("")}</div>
      <svg class="chart" id="chart"></svg>
      <section class="wide"><h2>What they do</h2><p class="soft">The share of visits that did each thing.</p>${rows(order.filter(k => did[k]).map(k => of({ label: esc(say(k)), n: did[k] })), n)}</section>
      <div class="two">
        <section><h2>The last new thing they did</h2><p class="soft">Where interest ended.</p>${rows(lasts.map(([k, c]) => of({ label: k === "open" ? "opened it, nothing more" : esc(say(k)), n: c })))}</section>
        <section><h2>How long they stay</h2>${rows(stay.map(of))}</section>
        ${Object.entries(detail).map(([k, d]) => `<section><h2>Which: ${esc(words[k] || k)}</h2>${rows(Object.entries(d).sort((a, b) => b[1] - a[1]).map(([x, c]) => ({ label: esc(x), n: c })))}</section>`).join("")}
      </div>
      <section><h2>The latest visits</h2><p class="soft">Each visit, with what they did in the order they first did it.</p><ul class="visits">${L.slice(0, shown).map(line).join("")}</ul>${n > shown ? `<button class="btn more" id="more">Show 50 more</button>` : ""}</section>`;
    if ($("more")) $("more").onclick = () => { shown += 50; draw(); };
    chart($("chart"), buckets(s.from < first ? first : s.from, s.today, byDay), { word: c => many(c, "visit"), label: "Visits day by day" });
  };
  main.querySelectorAll("[data-pick]").forEach(el => el.onchange = () => { pick[el.dataset.pick] = el.value; shown = 25; draw(); });
  draw();
}

// ---- Which page ----
// A project gets its own tab when it has "steps" in projects.json, or when steps have come in from it.
const games = () => [...new Set([...projects.filter(p => p.steps).map(p => p.slug), ...followed])].filter(p => p !== "the-clearing");
const tabOf = p => p === "the-clearing" || games().includes(p) ? p : "";
const here = () => location.hash.slice(1) || "traffic";
function tabs() {
  $("tabs").innerHTML = [["traffic", "All traffic"], ["the-clearing", "The Clearing"], ...games().map(p => [p, title(p)])].map(([k, t]) => `<a href="#${esc(k)}"${k === here() ? ` aria-current="page"` : ""}>${esc(t)}</a>`).join("");
}
async function show() {
  const mine = ++turn, at = here(); tabs(); tip();
  $("range").querySelectorAll("button").forEach(b => b.setAttribute("aria-pressed", +b.dataset.days === days));
  main.style.opacity = .5;
  try {
    if (at === "the-clearing") await clearing(main, days, () => mine === turn);
    else if (at !== "traffic" && /^[a-z0-9-]{1,40}$/.test(at)) await game(at, mine);
    else await traffic(mine);
  } catch (e) { if (mine === turn) main.innerHTML = `<p class="note">${esc(e.message)} <button class="btn" id="again">Try again</button></p>`, $("again").onclick = show; }
  if (mine === turn) main.style.opacity = "";
}
$("range").onclick = e => { const b = e.target.closest("button"); if (b) { days = +b.dataset.days; show(); } };
addEventListener("hashchange", () => { show(); scrollTo(0, 0); });
show();

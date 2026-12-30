// Which page, which filters and which person. The address says it too: #slimemoldlab/<person>.
import { $, esc, get, land, site, persona, long, nice, periods, tip } from "./kit.js";
import { overview } from "./overview.js";
import { steps, stepStrip } from "./steps.js";
import { clearing, load as loadPlayers, playStrip } from "./clearing.js";

const SITE = "https://techdemos.app", GAME = "the-clearing", main = $("main"), NONE = { day: "", country: "", device: "", source: "", page: "", path: "", stop: "" };
let days = 30, filter = { ...NONE }, sorted = "new", shown = 40, turn = 0, data = null, order = [], where = "";
const [projects, map] = await Promise.all([fetch(SITE + "/projects.json").then(r => r.json()).catch(() => []), fetch(SITE + "/assets/world.txt").then(r => r.text()).catch(() => "")]);
const info = Object.fromEntries(projects.map(p => [p.slug, p]));
const NAMES = { home: "Front page", stats: "Public stats page", [GAME]: "The Clearing", lastlight: "The Clearing, old version" };
const title = p => NAMES[p] || info[p]?.title || p, pic = p => info[p] ? `<img class="pic" src="${SITE}/thumbs/${esc(p)}.webp" alt="" loading="lazy">` : `<span class="pic"></span>`;
// A page keeps its colour whatever is filtered.
const color = p => ({ slimemoldlab: "var(--blue)", [GAME]: "var(--orange)", home: "var(--aqua)" })[p] || "var(--rest)";

async function load() {
  const [hits, visits, players] = await Promise.all([get("hits?days=" + days), get("visits?days=" + days), loadPlayers()]);
  // A visit to The Clearing's page is counted too, but its players are followed by the game itself.
  const people = visits.rows.filter(r => r[0] !== GAME).map(([game, day, id, via, country, ref, device, secs, steps]) => { let l = []; try { l = JSON.parse(steps); } catch { /* then only the visit is known */ } return { game, day, id, via, country, ref, device, secs, steps: l, when: nice(day), ...persona(id) }; });
  const mine = players.filter(p => p.day >= hits.from).map(p => ({ ...p, ...persona(p.id) }));
  return { hits, visits: people, players: mine, all: [...mine, ...people].sort((a, b) => a.day < b.day ? 1 : a.day > b.day ? -1 : b.secs - a.secs), games: [GAME, ...new Set([...projects.filter(p => p.steps && p.slug !== GAME).map(p => p.slug), ...people.map(p => p.game)])] };
}

const at = () => { const [game, person] = location.hash.slice(1).split("/"); return { game: /^[a-z0-9-]{1,40}$/.test(game) && game !== "traffic" ? game : "", person: person || "" }; };
const period = () => periods(data.hits.from, data.hits.today).find(p => p.key === filter.day), inDay = d => !!period()?.days.has(d);
const CHIP = { day: () => period()?.long || filter.day, country: land, device: d => d === "phone" ? "Phone or tablet" : "Computer", source: s => `Sent by ${s}`, page: title, path: p => { const w = Object.fromEntries(info[at().game]?.steps || []); return p.split(",").map(k => w[k] || k).join(", then "); }, stop: () => "Stopped at one step" };

function draw() {
  const { game, person } = at(), chosen = person, near = `<div class="nav"><button data-step="-1" aria-label="The one before" data-tip="The one before (arrow up)">↑</button><button data-step="1" aria-label="The next one" data-tip="The next one (arrow down)">↓</button><button data-close aria-label="Close" data-tip="Close (Esc)">×</button></div>`;
  $("tabs").innerHTML = [["", "Overview"], ...data.games.map(g => [g, title(g)])].map(([g, t]) => `<a href="#${esc(g)}"${g === game ? ` aria-current="page"` : ""}>${g ? pic(g) : ""}${esc(t)}</a>`).join("");
  $("range").querySelectorAll("button").forEach(b => b.setAttribute("aria-pressed", +b.dataset.days === days));
  const on = Object.entries(filter).filter(([, v]) => v !== ""); $("chips").hidden = !on.length;
  $("chips").innerHTML = `<span class="soft">Only</span>${on.map(([k, v]) => `<button data-f="${k}" data-v="${esc(v)}" aria-label="Remove this filter">${esc(CHIP[k](v))} ×</button>`).join("")}`;
  main.classList.remove("split"); tip();
  const all = { filter, chosen, near, sorted, shown, hits: data.hits, inDay };
  if (!game) {
    const fits = p => (!filter.day || inDay(p.day)) && (!filter.country || p.country === filter.country) && (!filter.device || p.device === filter.device) && (!filter.source || p.game !== GAME && site(p.ref) === filter.source) && (!filter.page || p.game === filter.page);
    overview(main, { ...all, map, title, pic, color, people: data.all.filter(fits), strip: p => p.game === GAME ? playStrip(p) : stepStrip(p, info[p.game]) }); order = [];
  } else order = game === GAME ? clearing(main, { ...all, people: data.players }) : steps(main, { ...all, game, info: info[game], people: data.visits.filter(p => p.game === game) });
}

async function show(fresh) {
  const mine = ++turn; main.style.opacity = .5;
  try { if (fresh || !data) { const d = await load(); if (mine !== turn) return; data = d; } draw(); } catch (e) { if (mine !== turn) return; main.innerHTML = `<section class="card">${esc(e.message)} <button class="more" id="again">Try again</button></section>`; $("again").onclick = () => show(true); }
  main.style.opacity = "";
}
const go = (game, person = "") => { location.hash = person ? `${game}/${person}` : game; };

addEventListener("hashchange", () => {
  const { game, person } = at();
  if (game !== where) { where = game; filter = { ...NONE }; shown = 40; scrollTo(0, 0); }
  if (!data) return; const y = scrollY; draw(); scrollTo(0, y);
  if (person) (document.querySelector(".person"))?.scrollIntoView({ block: "nearest" });
});
addEventListener("click", e => {
  const t = e.target.closest("[data-go],[data-page],[data-f],[data-path],[data-day],[data-sort],[data-more],[data-step],[data-close]"); if (!t || !data) return;
  const d = t.dataset, { game, person } = at(), redraw = () => { const y = scrollY; draw(); scrollTo(0, y); }, set = (k, v) => { filter[k] = filter[k] === v ? "" : v; shown = 40; redraw(); };
  if (d.go) { const [g, p] = d.go.split("/"); go(g, p === person ? "" : p); }
  else if (d.page) data.games.includes(d.page) ? go(d.page) : set("page", d.page);
  else if (d.f) set(d.f, d.v);
  else if (d.path) set("path", d.path);
  else if (d.day) set("day", d.day);
  else if (d.sort) { sorted = d.sort; redraw(); }
  else if ("more" in d) { shown += 100; redraw(); }
  else if (d.step) step(+d.step);
  else if ("close" in d) go(game);
});
const step = by => { const { game, person } = at(), i = order.indexOf(person); if (person && order[i + by]) go(game, order[i + by]); };
addEventListener("keydown", e => { if (!at().person || /INPUT|SELECT/.test(e.target.tagName)) return; if (e.key === "Escape") go(at().game); else if (e.key === "ArrowDown" || e.key === "ArrowUp") { e.preventDefault(); step(e.key === "ArrowDown" ? 1 : -1); } });
$("range").onclick = e => { const b = e.target.closest("button"); if (b) { days = +b.dataset.days; filter.day = ""; show(true); } };
where = at().game;
show(true);

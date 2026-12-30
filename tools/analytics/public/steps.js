// A project that follows its steps (track() in assets/count.js): everyone's path, what they tried, and one visit at a time.
import { $, esc, count, many, span, share, mid, tally, land, from, flag, who, face, list, bars, periods, sum, long, site, DIRECT, paint } from "./kit.js";

// What sort of thing a step is decides its colour. Steps that aren't here are "Tried things".
const SORTS = { start: ["Opening", "var(--aqua)"], play: ["Tried things", "var(--blue)"], build: ["Built their own", "var(--violet)"], share: ["Shared or thanked", "var(--orange)"], bad: ["Trouble", "var(--red)"] };
const SORT = { hello: "start", oat: "start", opening: "start", skip: "start", build: "build", run: "build", save: "build", share: "share", film: "share", coffee: "share", shared: "share", slow: "bad", error: "bad", nogl: "bad" };
const color = k => SORTS[SORT[k] || "play"][1];
const plain = v => v.steps.filter(s => s !== "open" && !s.includes(":"));
const words = info => { const w = Object.fromEntries(info?.steps || []); return k => w[k] || k; };

export const stepStrip = (p, info) => { const say = words(info), l = plain(p); return `<span class="strip">${l.map(k => `<i style="--c:${color(k)}" data-tip="${esc(say(k))}"></i>`).join("") || "<em>only looked</em>"}</span>`; };

/** Every visit from left to right: visits that did the same share a block, and split where they part. */
function paths(svg, people, say, chosen) {
  const DEEP = 9, H = innerWidth < 1000 ? 300 : 340;
  paint(svg, W => {
    const deep = W < 600 ? 5 : DEEP, w = W / deep; let s = "";
    const walk = (group, depth, y, h, path) => {
      if (depth >= deep || h < 1.5) return;
      let at = y;
      for (const [k, n] of tally(group.filter(p => plain(p)[depth]), p => plain(p)[depth])) {
        const mine = group.filter(p => plain(p)[depth] === k), high = n / group.length * h, here = [...path, k], key = here.join(), on = !chosen || key.startsWith(chosen) || chosen.startsWith(key), room = high > 15, label = say(k), fit = Math.floor((w - 14) / 6.2);
        s += `<g data-path="${esc(key)}" data-tip="${esc(`${label}\n${many(n, "visit")}, ${share(n, people.length)} of all`)}"${on ? "" : ` opacity=".3"`}><rect x="${depth * w}" y="${at}" width="${w - 2}" height="${Math.max(1, high - 2)}" rx="3" fill="${color(k)}" fill-opacity=".28"/><rect x="${depth * w}" y="${at}" width="3" height="${Math.max(1, high - 2)}" fill="${color(k)}"/>${room ? `<text class="strong" x="${depth * w + 8}" y="${at + Math.min(15, high / 2 + 4)}">${esc(label.length > fit ? label.slice(0, fit - 1) + "…" : label)}</text>${high > 32 ? `<text x="${depth * w + 8}" y="${at + 29}">${n}</text>` : ""}` : ""}</g>`;
        walk(mine, depth + 1, at, high, here); at += high;
      }
    };
    walk(people, 0, 0, H, []); return [H, s];
  });
}

function visit(p, info, near) {
  const say = words(info), details = k => p.steps.filter(s => s.startsWith(k + ":")).map(s => s.split(":")[1]), l = plain(p);
  return `<aside class="card c5 person"><div class="id">${face(p)}<div><h1>${esc(p.name)}</h1><span class="soft">${flag(p.country)} from ${esc(from(p.country))}</span></div>${near}</div>
    <p class="about">Came on ${long(p.day)} ${p.ref ? `through ${esc(site(p.ref))}` : p.via === "museum" ? "through the museum" : p.via === "shared" ? "through a link that somebody made" : "straight to the page"}, on a ${p.device}, and stayed for ${span(p.secs)}.</p>
    <ol class="trail"><li><i class="dot" style="background:var(--rest)"></i><span>opened the page</span></li>${l.map(k => `<li><i class="dot" style="background:${color(k)}"></i><span>${esc(say(k))}${details(k).length ? `<br><span class="d">${details(k).map(esc).join(", ")}</span>` : ""}</span></li>`).join("")}<li><i class="dot" style="background:transparent;border:2px solid var(--rest)"></i><span>left after ${span(p.secs)}</span></li></ol>
    <p class="hint" style="margin-top:10px">In the order each thing was first done. The counter doesn't note the time of each step, or whether somebody has been here before.</p></aside>`;
}

const STAY = [[10, "Under 10 s"], [60, "10 to 60 s"], [180, "1 to 3 min"], [600, "3 to 10 min"], [Infinity, "Over 10 min"]];
export function steps(main, { game, info, people, filter, chosen, near, sorted, shown, hits, inDay }) {
  const say = words(info), starts = p => !filter.path || (plain(p).join() + ",").startsWith(filter.path + ",");
  const pass = skip => people.filter(p => (skip === "day" || !filter.day || inDay(p.day)) && (skip === "country" || !filter.country || p.country === filter.country) && (skip === "device" || !filter.device || p.device === filter.device) && (skip === "source" || !filter.source || site(p.ref) === filter.source) && (skip === "path" || starts(p)));
  const L = pass(), n = L.length, P = periods(hits.from, hits.today), byDay = tally(pass("day"), p => p.day);
  const did = {}; for (const p of L) for (const s of p.steps) if (s.includes(":")) { const [k, d] = s.split(":"); ((did[k] ??= {})[d] ??= 0); did[k][d]++; }
  const top = (skip, key, f, name, m = 5) => list(tally(pass(skip), key).slice(0, m).map(([k, c]) => ({ html: name(k), n: c, f: [f, k] })));
  const order = sorted === "long" ? [...L].sort((a, b) => b.secs - a.secs) : L, one = people.find(p => p.id === chosen); let was = "";
  main.classList.toggle("split", !!one);
  main.innerHTML = `
    <section class="card c8 fill"><div class="top"><h2>${many(n, "visit")}, half stayed longer than ${span(mid(L.map(p => p.secs)))}</h2><div class="legend">${Object.values(SORTS).map(([t, c]) => `<span><i class="dot" style="background:${c}"></i>${t}</span>`).join("")}</div></div><svg id="paths" role="img" aria-label="The paths people took, step by step"></svg><p class="hint" style="margin-top:6px">Read it from left to right. Empty space after a step is where people left. Choose a step to see only those who took that path.</p></section>
    <section class="card c4 fill"><svg id="days" role="img" aria-label="Visits by day"></svg><div class="lists" style="margin-top:8px"><div><h2>From</h2>${top("country", p => p.country, "country", c => `${flag(c)} ${esc(land(c))}`)}</div><div><h2>Sent by</h2>${top("source", p => site(p.ref), "source", esc)}</div><div><h2>On</h2>${top("device", p => p.device, "device", d => d === "phone" ? "Phone or tablet" : "Computer")}</div><div><h2>Stayed</h2>${list(STAY.map(([to, t], i) => ({ html: t, n: L.filter(p => p.secs < to && p.secs >= (STAY[i - 1]?.[0] || 0)).length })))}</div></div></section>
    <section class="card${one ? " c7" : ""}" id="crowd"><div class="top"><h2>Everyone, one by one</h2><div class="seg"><button data-sort="new" aria-pressed="${sorted !== "long"}">Newest</button><button data-sort="long" aria-pressed="${sorted === "long"}">Stayed longest</button></div></div><div class="people walk">${order.slice(0, shown).map(p => { const head = sorted !== "long" && p.day !== was ? `<div class="daybreak">${long(was = p.day)}</div>` : ""; return head + `<button data-go="${esc(game)}/${esc(p.id)}"${p.id === chosen ? ` aria-current="true"` : ""}>${who(p)}<span class="soft from">${flag(p.country)} ${esc(land(p.country))}</span><span class="soft from hide">${p.ref ? esc(site(p.ref)) : ""}</span>${stepStrip(p, info)}<span class="t">${span(p.secs)}</span></button>`; }).join("") || `<p class="soft">Nobody that fits.</p>`}</div>${n > shown ? `<button class="more" data-more>Show more of the ${count(n)}</button>` : ""}</section>
    ${one ? visit(one, info, near) : ""}
    ${Object.keys(did).length ? `<section class="card"><div class="lists">${Object.entries(did).map(([k, d]) => `<div><h2>${esc(say(k)[0].toUpperCase() + say(k).slice(1))}</h2>${list(Object.entries(d).sort((a, b) => b[1] - a[1]).slice(0, 8).map(([x, c]) => ({ html: esc(x), n: c, c: color(k) })))}</div>`).join("")}</div></section>` : ""}`;
  paths($("paths"), pass("path"), say, filter.path);
  const map = Object.fromEntries(byDay); bars($("days"), P, [{ name: "Visits", color: "var(--blue)", n: P.map(p => sum([...p.days], d => map[d] || 0)) }], { height: 110, word: "visit", on: filter.day });
  return order.map(p => p.id);
}

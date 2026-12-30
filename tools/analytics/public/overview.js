// Everything on one screen: visits by day, where in the world, from where to what, and who came by last.
import { $, esc, count, many, span, sum, tally, nice, periods, land, flag, site, persona, who, share, list, bars, paint } from "./kit.js";

const HIT = { day: 0, page: 1, via: 2, country: 3, city: 4, ref: 5, device: 6, views: 7, secs: 8 };
const views = r => r[HIT.views];

/** The world as rows of small squares, from the same drawing as the public stats page. */
function world(svg, text, by, on) {
  const rows = text.trim().split("|").map(r => { let x = 0; const out = []; for (const [, c, n] of r.matchAll(/(\.|[A-Z-]{2})(\d+)/g)) { if (c !== ".") for (let i = 0; i < +n; i++) out.push([x + i, c]); x += +n; } return out; });
  const most = Math.max(1, ...Object.values(by)), wide = Math.max(...rows.flat().map(c => c[0])) + 1;
  // Few visits must still be seen next to many, so the strength follows the square root.
  paint(svg, W => { const s = W / wide, h = s * 1.75; return [rows.length * h, rows.map((r, y) => r.map(([x, c]) => { const n = by[c] || 0; return `<rect x="${(x * s).toFixed(1)}" y="${(y * h).toFixed(1)}" width="${(s * .82).toFixed(2)}" height="${(h * .82).toFixed(2)}" rx="${(s * .25).toFixed(2)}" fill="${n ? `color-mix(in oklab, var(--blue) ${Math.round(30 + 70 * Math.sqrt(n / most))}%, var(--card))` : "var(--line)"}"${n ? ` data-f="country" data-v="${c}" data-tip="${esc(land(c))}: ${many(n, "view")}"` : ""}${on && on !== c ? ` opacity=".5"` : ""}/>`; }).join("")).join("")]; });
}

/** Two rows of blocks with bands between them: who sent people, and what they opened. */
function flow(svg, rows, title, color) {
  const left = tally(rows, r => site(r[HIT.ref]), views), right = tally(rows, r => r[HIT.page], views), L = left.slice(0, 7).map(x => x[0]), R = right.slice(0, 7).map(x => x[0]), OTHER = "\0";
  const a = r => L.includes(site(r[HIT.ref])) ? site(r[HIT.ref]) : OTHER, b = r => R.includes(r[HIT.page]) ? r[HIT.page] : OTHER, all = sum(rows, views) || 1;
  if (left.length > 7) L.push(OTHER); if (right.length > 7) R.push(OTHER);
  paint(svg, W => {
    const H = Math.max(L.length, R.length) * (innerWidth < 1000 ? 34 : 54) + 10, gap = 8, side = Math.min(150, W * .3), put = (keys, get) => { const min = 14, free = H - gap * (keys.length - 1), n = keys.map(k => sum(rows.filter(r => get(r) === k), views)), small = n.map(x => x / all * free < min), rest = free - min * small.filter(Boolean).length, big = sum(n.filter((_, i) => !small[i]), x => x) || 1; let y = 0; return Object.fromEntries(keys.map((k, i) => { const h = small[i] ? min : n[i] / big * rest, o = { y, h, n: n[i], at: 0 }; y += h + gap; return [k, o]; })); };
    const A = put(L, a), B = put(R, b), x1 = side + 6, x2 = W - side - 6, m = (x1 + x2) / 2; let s = "";
    for (const k of L) for (const q of R) {
      const n = sum(rows.filter(r => a(r) === k && b(r) === q), views); if (!n) continue;
      const f = A[k], t = B[q], h1 = n / f.n * f.h, h2 = n / t.n * t.h, y1 = f.y + f.at, y2 = t.y + t.at; f.at += h1; t.at += h2;
      s += `<path d="M${x1} ${y1}C${m} ${y1} ${m} ${y2} ${x2} ${y2}V${y2 + h2}C${m} ${y2 + h2} ${m} ${y1 + h1} ${x1} ${y1 + h1}Z" fill="${color(q)}" opacity=".32" data-tip="${esc(`${k === OTHER ? "Others" : k} to ${q === OTHER ? "other pages" : title(q)}: ${many(n, "view")}`)}"/>`;
    }
    const cut = (t, w) => t.length * 6.4 > w ? t.slice(0, Math.max(3, Math.floor(w / 6.4) - 1)) + "…" : t;
    for (const k of L) s += `<g${k === OTHER ? "" : ` data-f="source" data-v="${esc(k)}"`}><rect x="${side}" y="${A[k].y}" width="6" height="${A[k].h}" rx="2" fill="var(--soft)"/><text class="strong" x="${side - 8}" y="${A[k].y + A[k].h / 2 + 4}" text-anchor="end">${esc(cut(k === OTHER ? "Others" : k, side - 40))}  ${A[k].n}</text></g>`;
    for (const k of R) s += `<g${k === OTHER ? "" : ` data-f="page" data-v="${esc(k)}"`}><rect x="${x2}" y="${B[k].y}" width="6" height="${B[k].h}" rx="2" fill="${color(k)}"/><text class="strong" x="${x2 + 14}" y="${B[k].y + B[k].h / 2 + 4}">${B[k].n}  ${esc(cut(k === OTHER ? "Other pages" : title(k), side - 40))}</text></g>`;
    return [H, s];
  });
}

export function overview(main, { hits, people, map, filter, title, pic, color, strip, inDay }) {
  // Each filter leaves out itself in its own picture, so that there is still something to compare with.
  const pass = skip => hits.rows.filter(r => (skip === "day" || !filter.day || inDay(r[HIT.day])) && (skip === "country" || !filter.country || r[HIT.country] === filter.country) && (!filter.device || r[HIT.device] === filter.device) && (!filter.source || site(r[HIT.ref]) === filter.source) && (!filter.page || r[HIT.page] === filter.page));
  const rows = pass(), daily = pass("day"), P = periods(hits.from, hits.today), all = sum(rows, views), free = !filter.country && !filter.device && !filter.source && !filter.page;
  const visitors = sum(Object.entries(hits.visitors).filter(([d]) => !filter.day || inDay(d)), x => x[1]), secs = sum(rows, r => r[HIT.secs]);
  const by = tally(daily, r => r[HIT.page], views), KEYS = ["slimemoldlab", "the-clearing", "home"].filter(k => by.some(x => x[0] === k)), place = r => P.findIndex(p => p.days.has(r[HIT.day]));
  const layer = (name, c, test) => { const n = P.map(() => 0); for (const r of daily) if (test(r[HIT.page])) n[place(r)] += views(r); return { name, color: c, n }; };
  const layers = [...KEYS.map(k => layer(title(k), color(k), p => p === k)), layer("Other pages", color(""), p => !KEYS.includes(p))].filter(l => sum(l.n, x => x));
  const lands = tally(pass("country"), r => r[HIT.country], views), pages = tally(rows, r => r[HIT.page], views), towns = c => tally(rows.filter(r => r[HIT.country] === c && r[HIT.city]), r => r[HIT.city], views).slice(0, 6).map(([t, n]) => `${t} ${n}`).join("\n");
  const last = people.slice(0, 14), devices = Object.fromEntries(tally(rows, r => r[HIT.device], views));
  main.innerHTML = `
    <section class="card c8 fill"><div class="top"><h2>${many(all, "view")}${free ? ` by ${many(visitors, "visitor")}` : ""}, ${span(secs)} in all</h2><div class="legend">${layers.map(l => { const k = KEYS.find(k => title(k) === l.name); return k ? `<button data-f="page" data-v="${k}"><i class="dot" style="background:${l.color}"></i>${esc(l.name)}</button>` : `<span><i class="dot" style="background:${l.color}"></i>${l.name}</span>`; }).join("")}</div></div><svg id="days" role="img" aria-label="Views by day and page"></svg></section>
    <section class="card c4 fill"><div class="top"><h2>Where they are</h2><span class="hint">${many(lands.filter(l => l[1]).length, "country", "countries")}</span></div><svg id="world" role="img" aria-label="Views by country on a world map"></svg><div style="margin-top:8px">${list(lands.slice(0, 5).map(([c, n]) => ({ html: `${flag(c)} ${esc(land(c))}`, n, f: ["country", c], tip: towns(c) })))}</div></section>
    <section class="card c5 fill"><div class="top"><h2>From where, to what</h2><span class="hint">${Object.keys(devices).length ? `<button data-f="device" data-v="phone" class="link">${share(devices.phone || 0, all)} on a phone</button>` : ""}</span></div>${all ? `<svg id="flow" role="img" aria-label="Who sent people, and what they opened"></svg>` : `<p class="soft">Nothing here yet.</p>`}</section>
    <section class="card c7 fill"><div class="top"><h2>Who came by last</h2><span class="hint">Choose one to follow what they did</span></div><div class="people feed">${last.map(p => `<button data-go="${esc(p.game)}/${esc(p.id)}">${who(p)}<span class="game" data-tip="${esc(title(p.game))}">${pic(p.game)}</span><span class="soft from">${p.country ? `${flag(p.country)} ${esc(land(p.country))}` : ""}</span>${strip(p)}<span class="t" data-tip="${esc(title(p.game))}, ${esc(p.when)}">${span(p.secs)}</span></button>`).join("") || `<p class="soft">Nobody that fits.</p>`}</div></section>
    <section class="card"><div class="top"><h2>Every page, day by day</h2><span class="hint">Stronger blue is more views. The last number is the average time.</span></div><div class="heat" id="heat"></div></section>`;
  bars($("days"), P, layers, { height: innerWidth < 1000 ? 240 : 385, on: filter.day });
  world($("world"), map, Object.fromEntries(lands), filter.country);
  if (all) flow($("flow"), rows, title, color);
  const cells = Object.fromEntries(pages.map(([p]) => [p, P.map(() => 0)])); for (const r of rows) cells[r[HIT.page]][place(r)] += views(r);
  const most = Math.max(1, ...Object.values(cells).flat()), shade = n => n ? `background:color-mix(in oklab, var(--blue) ${Math.round(25 + 75 * Math.sqrt(n / most))}%, var(--card))` : "";
  $("heat").innerHTML = pages.map(([p, n]) => `<button class="r" data-page="${esc(p)}"><span class="n">${pic(p)}${esc(title(p))}</span><span class="cells">${cells[p].map((c, i) => `<i style="${shade(c)}" data-tip="${esc(`${title(p)}, ${P[i].name}: ${many(c, "view")}`)}"></i>`).join("")}</span><span>${count(n)} <small class="soft">${span(sum(rows.filter(r => r[HIT.page] === p), r => r[HIT.secs]) / Math.max(1, n))}</small></span></button>`).join("") + `<div class="r"><span></span><span class="axis"><span>${P[0].name}</span>${P.length > 1 ? `<span>${P.at(-1).name}</span>` : ""}</span><span></span></div>`;
}

// Small things every page uses: words, numbers, made-up names, marks and the tooltip.
export const $ = id => document.getElementById(id);
export const esc = s => String(s ?? "").replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
export const num = (v, d = 0) => Number.isFinite(+v) ? +v : d;
export const count = n => num(n).toLocaleString("en-GB");
export const many = (n, one, more = one + "s") => `${count(n)} ${n === 1 ? one : more}`;
export const span = s => { s = Math.round(num(s)); if (s < 60) return `${s} s`; const m = Math.round(s / 60); return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h${m % 60 ? ` ${m % 60} min` : ""}`; };
export const clock = s => `${Math.floor(num(s) / 60)}:${String(Math.floor(num(s) % 60)).padStart(2, "0")}`;
export const share = (a, b) => b ? `${Math.round(a / b * 100)}%` : "0%";
export const mid = list => { const l = [...list].sort((a, b) => a - b); return l.length ? l[l.length >> 1] : 0; };
export const sum = (list, f) => list.reduce((a, x) => a + f(x), 0);
/** Adds up `f` for each value of `key`, biggest first: [[key, sum], …]. */
export const tally = (list, key, f = () => 1) => { const m = new Map(); for (const x of list) { const k = key(x); m.set(k, (m.get(k) || 0) + f(x)); } return [...m].sort((a, b) => b[1] - a[1]); };
export const low = s => { s = String(s ?? ""); return s ? s[0].toLowerCase() + s.slice(1) : ""; };

export const date = d => new Date(d + "T12:00:00Z");
export const nice = d => date(d).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });
export const long = d => date(d).toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" });
/** Every day from `from` to `to`, put together in weeks or months once there are too many: [{ key, name, days: Set }]. */
export function periods(from, to) {
  const days = []; for (let t = +date(from); t <= +date(to); t += 864e5) days.push(new Date(t).toISOString().slice(0, 10));
  const size = days.length <= 45 ? 1 : days.length <= 300 ? 7 : 0, out = [];
  days.forEach((d, i) => { const k = size ? days[i - i % size] : d.slice(0, 7), at = out.at(-1); if (at?.key === k) at.days.add(d); else out.push({ key: k, days: new Set([d]), name: size ? nice(k) : date(k + "-01").toLocaleDateString("en-GB", { month: "short", year: "2-digit", timeZone: "UTC" }), long: size === 1 ? long(k) : size ? `Week from ${nice(k)}` : date(k + "-01").toLocaleDateString("en-GB", { month: "long", year: "numeric", timeZone: "UTC" }) }); });
  return out;
}

const lands = new Intl.DisplayNames(["en"], { type: "region" });
export const land = c => { try { return /^[A-Z]{2}$/.test(c) && c !== "XX" && c !== "T1" ? lands.of(c) : "Unknown country"; } catch { return "Unknown country"; } };
export const flag = c => /^[A-Z]{2}$/.test(c) && c !== "XX" && c !== "T1" ? String.fromCodePoint(...[...c].map(x => 127397 + x.charCodeAt(0))) : "🏳️";
export const from = c => ({ US: "the USA", GB: "the UK", NL: "the Netherlands", CZ: "Czechia", AE: "the Emirates", PH: "the Philippines" })[c] || (land(c) === "Unknown country" ? "an unknown country" : land(c));

// The site that sent somebody, by the name people know it by.
const SITES = [[/reddit/, "Reddit"], [/facebook/, "Facebook"], [/instagram/, "Instagram"], [/android\.gm$|mail\.google/, "Gmail"], [/google/, "Google"], [/github/, "GitHub"], [/^(t\.co|x\.com|twitter)/, "X"], [/youtu/, "YouTube"], [/ycombinator/, "Hacker News"], [/bing/, "Bing"], [/duckduckgo/, "DuckDuckGo"], [/linkedin|lnkd/, "LinkedIn"], [/discord/, "Discord"]];
export const DIRECT = "Direct or unknown";
export const site = r => r ? SITES.find(([x]) => x.test(r))?.[1] || r : DIRECT;

// ---- Made-up names. The same random number always gives the same name, and the name says nothing about who it is. ----
const HOW = "Quiet Brave Sleepy Curious Lucky Gentle Swift Clever Happy Bold Shy Merry Calm Eager Jolly Wise Nimble Proud Rusty Silver Golden Misty Sunny Frosty Mossy Windy Dusty Velvet Copper Amber Crimson Scarlet Snowy Stormy Polite Patient Wandering Dancing Humming Whistling Daring Dreamy Fuzzy Lively Mellow Plucky Quick Rosy Sturdy Tidy".split(" ");
const WHAT = "🦊Fox 🦉Owl 🦫Beaver 🦦Otter 🫎Moose 🐻Bear 🐺Wolf 🦔Hedgehog 🐇Hare 🐿️Squirrel 🦡Badger 🦢Swan 🦆Duck 🦅Eagle 🐸Frog 🦭Seal 🐋Whale 🐬Dolphin 🐙Octopus 🦀Crab 🐌Snail 🐝Bee 🦋Butterfly 🪲Beetle 🐞Ladybird 🐢Turtle 🐐Goat 🐑Sheep 🦌Deer 🦬Bison 🦣Mammoth 🦜Parrot 🦩Flamingo 🦚Peacock 🦝Raccoon 🦥Sloth 🦘Kangaroo 🐪Camel 🦙Llama 🐧Penguin".split(" ").map(x => x.match(/^(\P{L}+)(.+)$/u).slice(1));
const hash = s => { let h = 2166136261; for (const c of String(s)) h = Math.imul(h ^ c.charCodeAt(0), 16777619); h ^= h >>> 15; h = Math.imul(h, 2246822507); return (h ^ h >>> 13) >>> 0; };
export function persona(id) { const h = hash(id), [face, animal] = WHAT[h % WHAT.length]; return { name: `${HOW[(h >>> 8) % HOW.length]} ${animal}`, face, hue: (h >>> 16) % 360 }; }
export const face = p => `<span class="face" style="background:light-dark(hsl(${p.hue} 55% 86%),hsl(${p.hue} 30% 28%))">${p.face}</span>`;
export const who = p => `<span class="who">${face(p)}<span>${esc(p.name)}</span>${p.country ? `<span class="land" data-tip="${esc(land(p.country))}">${flag(p.country)}</span>` : ""}</span>`;

export async function get(path) {
  const r = await fetch("/api/" + path);
  if (r.status === 401) { location.assign("/"); return new Promise(() => {}); }
  const body = await r.json().catch(() => ({}));
  if (!r.ok) throw Error(body.error || "The page didn't get an answer.");
  return body;
}

export const tip = (e, text) => {
  const b = $("tip"); b.hidden = !text; if (!text) return;
  b.textContent = text;
  b.style.left = Math.min(innerWidth - b.offsetWidth - 8, Math.max(8, e.clientX - b.offsetWidth / 2)) + "px";
  b.style.top = (e.clientY - b.offsetHeight - 14 < 4 ? e.clientY + 18 : e.clientY - b.offsetHeight - 14) + "px";
};
// Anything with data-tip says it when pointed at.
addEventListener("pointermove", e => { const t = e.target.closest?.("[data-tip]"); tip(e, t?.dataset.tip); });

/** Draws into an svg now and each time its width changes. `draw(width)` gives [height, inside]. */
export function paint(svg, draw) {
  const go = () => { const w = svg.clientWidth; if (!w) return; const [h, html] = draw(w); svg.setAttribute("viewBox", `0 0 ${w} ${h}`); svg.style.height = h + "px"; svg.innerHTML = html; };
  let was = 0; new ResizeObserver(() => { if (svg.clientWidth !== was) { was = svg.clientWidth; go(); } }).observe(svg); was = svg.clientWidth; go();
}
/** Rows with the bar behind the words: [{ html, n, text, small, f: [filter, value], c }]. */
export const list = (rows, top = Math.max(1, ...rows.map(r => r.n))) => `<div class="list">${rows.map(r => { const tag = r.f ? "button" : "div"; return `<${tag}${r.f ? ` type="button" data-f="${esc(r.f[0])}" data-v="${esc(r.f[1])}"` : ""}${r.tip ? ` data-tip="${esc(r.tip)}"` : ""}><i style="width:${r.n / top * 100}%${r.c ? `;--c:${r.c}` : ""}"></i><span>${r.html}</span><b>${r.text ?? count(r.n)}</b>${r.small ? `<small>${r.small}</small>` : ""}</${tag}>`; }).join("") || `<p class="soft">Nothing yet.</p>`}</div>`;
export const niceTop = most => { const p = 10 ** Math.floor(Math.log10(Math.max(1, most / 3))), by = Math.max(1, [1, 2, 5, 10].map(m => m * p).find(s => most / s <= 3)); return [Math.ceil(Math.max(1, most) / by) * by, by]; };
/** Upright bars in layers: `layers` is [{ name, color, n: [one for each period] }], from the bottom up. */
export function bars(svg, P, layers, { height = 200, word = "view", on = "" } = {}) {
  paint(svg, W => {
    const l = 30, b = 20, t = 6, tot = P.map((_, i) => sum(layers, x => x.n[i])), [top, by] = niceTop(Math.max(...tot)), w = (W - l) / P.length, bw = Math.min(56, Math.max(2, w - 3)), y = n => t + (height - t - b) * (1 - n / top), every = Math.ceil(56 / w);
    let s = ""; for (let v = 0; v <= top; v += by) s += `<path class="grid" d="M${l} ${y(v)}H${W}"/><text x="${l - 6}" y="${y(v) + 4}" text-anchor="end">${count(v)}</text>`;
    P.forEach((p, i) => {
      const x = l + w * i + (w - bw) / 2; let at = 0;
      const tipText = `${p.long}\n${many(tot[i], word)}${layers.length > 1 ? layers.filter(q => q.n[i]).map(q => `\n${q.name}: ${q.n[i]}`).join("") : ""}`;
      s += `<g data-day="${p.key}" data-tip="${esc(tipText)}"${on && on !== p.key ? ` opacity=".35"` : ""}><rect x="${l + w * i}" y="0" width="${w}" height="${height}" fill="transparent"/>`;
      for (const q of layers) { const n = q.n[i]; if (!n) continue; const h = Math.max(1, y(at) - y(at + n) - (at ? 2 : 0)); s += `<rect x="${x}" y="${y(at + n)}" width="${bw}" height="${h}" rx="${Math.min(2, h / 2)}" fill="${q.color}"/>`; at += n; }
      s += `</g>${(P.length - 1 - i) % every ? "" : `<text x="${Math.min(W - 20, x + bw / 2)}" y="${height - 5}" text-anchor="middle">${p.name}</text>`}`;
    });
    return [height, s];
  });
}

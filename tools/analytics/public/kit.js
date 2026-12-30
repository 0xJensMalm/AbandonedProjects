// Small things both kinds of page use: text, numbers, bars and the chart.
export const $ = id => document.getElementById(id);
export const esc = s => String(s ?? "").replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
export const num = (v, d = 0) => Number.isFinite(+v) ? +v : d;
export const count = n => num(n).toLocaleString("en-GB");
export const many = (n, one, more = one + "s") => `${count(n)} ${n === 1 ? one : more}`;
export const span = s => { s = Math.round(num(s)); if (s < 60) return `${s} s`; const m = Math.round(s / 60); return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h${m % 60 ? ` ${m % 60} min` : ""}`; };
export const share = (a, b) => b ? `${Math.round(a / b * 100)}%` : "0%";
export const mid = list => { const l = [...list].sort((a, b) => a - b); return l.length ? l[l.length >> 1] : 0; };
export const date = d => new Date(d + "T12:00:00Z");
export const nice = d => date(d).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });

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
  b.style.top = Math.max(4, e.clientY - b.offsetHeight - 14) + "px";
};

// Sideways bars: { label (html), n, text, small, page, cls, lost }. With `page` a row is a button.
export const rows = (list, top = Math.max(1, ...list.map(r => r.n))) => list.length ? `<div class="rows">${list.map(r => {
  const tag = r.page ? "button" : "div";
  return `<${tag} class="${r.cls || ""}"${r.page ? ` type="button" data-page="${esc(r.page)}"` : ""}><span class="lab">${r.label}</span><span class="bar"><i class="${r.n ? "" : "zero"}" style="width:${r.n / top * 100}%"></i></span><span class="val">${r.text ?? count(r.n)}${r.small ? `<small>${r.small}</small>` : ""}${r.lost ? `<span class="lost">${r.lost}</span>` : ""}</span></${tag}>`;
}).join("")}</div>` : `<p class="soft">Nothing yet.</p>`;

// Every day from `from` to `to`, in weeks or months once there are too many for a bar each.
export function buckets(from, to, byDay) {
  const days = []; for (let t = date(from); t <= date(to); t = new Date(+t + 864e5)) days.push(t.toISOString().slice(0, 10));
  if (days.length <= 62) return days.map(d => ({ name: nice(d), long: date(d).toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" }), n: byDay[d] || 0 }));
  const by = {}, week = days.length <= 366;
  days.forEach((d, i) => { const k = week ? days[i - i % 7] : d.slice(0, 7); by[k] = (by[k] || 0) + (byDay[d] || 0); });
  return Object.entries(by).map(([k, n]) => { const name = week ? nice(k) : date(k + "-01").toLocaleDateString("en-GB", { month: "short", year: "numeric", timeZone: "UTC" }); return { name, long: week ? `The week from ${name}` : name, n }; });
}

const step = (top, time) => {
  if (time) return [1, 5, 10, 30, 60, 300, 600, 1800, 3600, 7200, 18000, 36000, 86400].find(s => top / s <= 4) || Math.ceil(top / 4 / 86400) * 86400;
  const p = 10 ** Math.floor(Math.log10(Math.max(1, top / 4)));
  return [1, 2, 5, 10].map(m => m * p).find(s => top / s <= 4);
};
// Upright bars. Give it an <svg class="chart">; it is drawn again when the width changes.
export function chart(svg, bars, { word = n => count(n), time = false, label = "" } = {}) {
  const draw = () => {
    const W = svg.clientWidth, H = 240, b = 26, t = 10; if (!W || !bars.length) return;
    const most = Math.max(1, ...bars.map(x => x.n)), by = step(most, time), top = Math.ceil(most / by) * by, l = time ? 76 : 46, w = (W - l) / bars.length, y = n => t + (H - t - b) * (1 - n / top);
    const lines = []; for (let v = 0; v <= top; v += by) lines.push(v);
    const bw = Math.min(46, Math.max(1, w - 2)), every = Math.ceil(68 / w);
    svg.setAttribute("viewBox", `0 0 ${W} ${H}`); svg.setAttribute("role", "img"); svg.setAttribute("aria-label", label);
    svg.innerHTML = lines.map(v => `<path class="grid" d="M${l} ${y(v)}H${W}"/><text x="${l - 8}" y="${y(v) + 4}" text-anchor="end">${time ? span(v) : count(v)}</text>`).join("")
      + bars.map((x, i) => { const X = l + w * i + (w - bw) / 2, h = y(0) - y(x.n), r = Math.min(4, bw / 2, h); return x.n ? `<path class="bar" data-i="${i}" d="M${X} ${y(0)}V${y(x.n) + r}q0 ${-r} ${r} ${-r}h${bw - 2 * r}q${r} 0 ${r} ${r}V${y(0)}Z"/>` : ""; }).join("")
      + bars.map((x, i) => (bars.length - 1 - i) % every ? "" : `<text x="${Math.min(W - 26, l + w * (i + .5))}" y="${H - 6}" text-anchor="middle">${x.name}</text>`).join("");
    svg.onpointermove = e => { const i = Math.floor((e.clientX - svg.getBoundingClientRect().left - l) / w); svg.querySelectorAll(".bar").forEach(p => p.classList.toggle("on", +p.dataset.i === i)); tip(e, bars[i] && `${bars[i].long}\n${word(bars[i].n)}`); };
    svg.onpointerleave = () => { tip(); svg.querySelectorAll(".on").forEach(p => p.classList.remove("on")); };
  };
  new ResizeObserver(draw).observe(svg); draw();
}

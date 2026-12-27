// The stats page: visits from the counter (tools/counter.js), and work from assets/work.json (tools/work.py).
const num = n => Number(n || 0).toLocaleString("en");
const many = (n, word) => `${num(n)} ${word}${n === 1 ? "" : "s"}`;
const span = s => s < 60 ? `${Math.round(s)}s` : s < 3600 ? `${Math.floor(s / 60)}m ${String(Math.round(s % 60)).padStart(2, "0")}s` : `${Math.floor(s / 3600)}h ${Math.floor(s % 3600 / 60)}m`;
const day = d => new Date(d + "T12:00:00");
const nice = (d, year = true) => day(d).toLocaleDateString("en-GB", { day: "numeric", month: "short", ...(year && { year: "numeric" }) });
const daysBetween = (a, b) => Math.round((day(b) - day(a)) / 864e5);
const HASH = "#".repeat(160);
const panel = (name, note, body, cls = "") => `<section class="panel ${cls}">${["tl", "tr", "bl", "br"].map(c => `<i class="corner ${c}" aria-hidden="true">+</i>`).join("")}<h2>[ ${name} ] <span>${note || ""}</span></h2>${body}</section>`;
const facts = list => `<dl class="facts">${list.map(([k, v, more]) => `<div><dd>${v}</dd><dt>${k}</dt>${more ? `<small>${more}</small>` : ""}</div>`).join("")}</dl>`;
// Sideways bars: [label, value, text after the bar]
const bars = (rows, cls = "") => {
  const top = Math.max(1, ...rows.map(r => r[1]));
  return rows.length ? `<div class="bars ${cls}">${rows.map(([label, v, after]) => `<div><span class="lab">${label}</span><span class="hash" aria-hidden="true"><i style="width:${v ? Math.max(2, v / top * 100) : 0}%">${HASH}</i></span><span class="val">${after ?? num(v)}</span></div>`).join("")}</div>` : `<p class="none">nothing yet</p>`;
};
// Upright bars: [label under the bar, value, title]
const columns = (cols, cls = "") => {
  const top = Math.max(1, ...cols.map(c => c[1]));
  return `<div class="cols ${cls}" style="--c:${cols.length}">${cols.map(([label, v, title]) => `<div title="${esc(title)}"><span class="up" aria-hidden="true"><i style="height:${v ? Math.max(6, v / top * 100) : 0}%">${"#\n".repeat(24)}</i></span><small>${label}</small></div>`).join("")}</div>`;
};

function visitorPanels(s, map, projects, range) {
  const title = Object.fromEntries(projects.map(p => [p.slug, p.title]));
  const sum = (l, k) => l.reduce((a, r) => a + (r[k] || 0), 0);
  const views = sum(s.days, "views"), secs = sum(s.days, "secs"), people = sum(s.visitors, "n");
  if (!views) return panel("VISITORS", "", `<p>Nobody counted ${range ? "in this period" : "yet"}. Be the first: go and click on something.</p>`, "full");
  const places = new Intl.DisplayNames(["en"], { type: "region" });
  const country = c => { try { return /^[A-Z]{2}$/.test(c) && c !== "XX" ? places.of(c) : "somewhere"; } catch (e) { return "somewhere"; } };

  // Views per day, or per month once there are many days.
  const byDay = Object.fromEntries(s.days.map(d => [d.day, d.views])), first = range ? s.from : s.days.map(d => d.day).sort()[0];
  const all = [];
  for (let t = day(first); t <= day(s.today); t.setDate(t.getDate() + 1)) all.push(`${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, "0")}-${String(t.getDate()).padStart(2, "0")}`);
  while (all.length < 7) { const t = day(all[0]); t.setDate(t.getDate() - 1); all.unshift(`${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, "0")}-${String(t.getDate()).padStart(2, "0")}`); }
  let cols;
  if (all.length <= 45) cols = all.map((d, i) => [all.length <= 10 || (all.length - 1 - i) % 7 === 0 ? nice(d, false).replace(" ", "<br>") : "", byDay[d] || 0, `${nice(d)}: ${many(byDay[d] || 0, "view")}`]);
  else {
    const m = {};
    all.forEach(d => { m[d.slice(0, 7)] = (m[d.slice(0, 7)] || 0) + (byDay[d] || 0); });
    cols = Object.entries(m).map(([k, v]) => [MONTHS[+k.slice(5) - 1] + (k.endsWith("-01") ? "<br>" + k.slice(0, 4) : ""), v, `${k}: ${many(v, "view")}`]);
  }

  const demos = s.pages.filter(p => title[p.page]), rooms = Object.fromEntries(s.pages.map(p => [p.page, p]));
  const demoRow = p => [`<a href="project.html?p=${p.page}"><img src="thumbs/${p.page}.webp" alt="" loading="lazy" width="28" height="28"><span>${esc(title[p.page])}</span></a>`, p.views, `${num(p.views)}<small>${p.views && p.secs ? span(p.secs / p.views) + " each" : ""}</small>`];
  const seen = Object.fromEntries(s.countries.map(c => [c.country, c.views])), most = Math.max(...Object.values(seen));
  const world = map.split("|").map(row => row.replace(/(\.|[A-Z-]{2})(\d+)/g, (_, c, n) => {
    if (c === ".") return " ".repeat(n);
    const v = seen[c];
    return v ? `<b title="${esc(country(c))}: ${v}">${(v > most / 3 ? "#" : "+").repeat(n)}</b>` : ".".repeat(n);
  })).join("\n");
  const via = Object.fromEntries(s.via.map(v => [v.via, v.views])), dev = Object.fromEntries(s.devices.map(v => [v.device, v.views]));
  return panel("VISITORS", range ? `last ${range} days` : `since ${nice(first)}`, facts([[views === 1 ? "view" : "views", num(views)], [people === 1 ? "visitor" : "visitors", num(people), "counted once a day"], ["time spent", span(secs)], ["demos opened", `${demos.length} of ${projects.length}`]]) + columns(cols), "full")
    + panel("WHERE THEY ARE", many(s.countries.length, "country").replace("countrys", "countries"), `<div class="where"><pre class="world" role="img" aria-label="World map of visits. The list below has the same numbers.">${world}</pre><div class="split">${bars(s.countries.slice(0, 10).map(c => [esc(country(c.country)), c.views]))}${bars(s.cities.filter(c => c.city).slice(0, 10).map(c => [esc(c.city), c.views]))}</div></div>`, "full")
    + panel("WHAT THEY OPEN", "views, and time on average", bars(demos.slice(0, 12).map(demoRow), "demos") + (demos.length > 12 ? `<details><summary>all ${demos.length}</summary>${bars(demos.slice(12).map(demoRow), "demos")}</details>` : ""))
    + `<div class="stack">${panel("HOW THEY GET HERE", "", bars([["walked in the museum", via.museum || 0], ["direct link to a demo", via.link || 0], ...(via.shared ? [["link made by a visitor", via.shared]] : [])]) + `<h3>sent by</h3>` + bars(s.refs.filter(r => r.ref).slice(0, 8).map(r => [esc(r.ref), r.views])))}${panel("ON WHAT", "", bars([["computer", dev.computer || 0], ["phone or tablet", dev.phone || 0]]))}</div>`;
}

// One project's visits: its goals, and every step someone can take. Both are listed in projects.json.
function stepsPanel(p, s, range) {
  const n = Object.fromEntries(s.steps.map(x => [x.step, x.n])), of = (a, b) => b ? `${Math.round(a / b * 100)}%` : "-";
  const details = p.steps.map(([k, label]) => [label, s.steps.filter(x => x.step.startsWith(k + ":"))]).filter(d => d[1].length);
  const note = `<a href="project.html?p=${p.slug}">${esc(p.title)}</a>, ${range ? `last ${range} days` : `since ${nice(s.from)}`}`;
  if (!s.visits) return panel("WHAT THEY DO", note, `<p class="none">no visits followed yet</p>`, "full");
  return panel("WHAT THEY DO", note, facts([[s.visits === 1 ? "visit" : "visits", num(s.visits)], ["typical visit", span(s.median), "half stay longer"], ...(p.goals || []).map(([name, what, , base], i) => [name, of(s.any[i], base ? n[base] : s.visits), what])])
    + bars(p.steps.filter(([k]) => n[k]).map(([k, label]) => [esc(label), n[k], `${of(n[k], s.visits)}<small>${num(n[k])}</small>`]), "steps")
    + details.map(([label, list]) => `<details><summary>${esc(label)}: which</summary>${bars(list.map(x => [esc(x.step.split(":")[1]), x.n]))}</details>`).join(""), "full");
}

function workPanels(w, projects) {
  const info = Object.fromEntries(projects.map(p => [p.slug, p])), dates = Object.keys(w.days), total = d => Object.values(w.days[d]).reduce((a, b) => a + b, 0);
  const demos = {};
  dates.forEach(d => Object.entries(w.days[d]).forEach(([s, n]) => { const x = demos[s] ||= { n: 0, days: 0, first: d }; x.n += n; x.days++; x.last = d; }));
  const busiest = dates.reduce((a, b) => total(b) > total(a) ? b : a);
  let gap = [0];
  dates.forEach((d, i) => { if (i && daysBetween(dates[i - 1], d) > gap[0]) gap = [daysBetween(dates[i - 1], d), dates[i - 1], d]; });

  // A creative period: work with no break longer than 30 days, on at least three different days.
  const periods = [];
  dates.forEach(d => { const p = periods[periods.length - 1]; p && daysBetween(p[p.length - 1], d) <= 30 ? p.push(d) : periods.push([d]); });
  const today = new Date().toISOString().slice(0, 10), real = periods.filter(p => p.length >= 3).reverse();
  const describe = p => {
    const from = p[0], to = p[p.length - 1], work = {}, kinds = {};
    p.forEach(d => Object.entries(w.days[d]).forEach(([s, n]) => { work[s] = (work[s] || 0) + n; }));
    Object.keys(work).forEach(s => { const k = info[s]?.cat; if (k) kinds[k] = (kinds[k] || 0) + 1; });
    const [kind, k] = Object.entries(kinds).sort((a, b) => b[1] - a[1])[0] || [], slugs = Object.keys(work).sort((a, b) => work[b] - work[a]);
    const months = {};
    for (let m = monthNo(from); m <= monthNo(to); m++) months[m] = 0;
    p.forEach(d => { months[monthNo(d)]++; });
    const now = daysBetween(to, today) <= 30;
    return `<li><div class="when"><b>${nice(from)} ${now ? "until now" : "to " + nice(to)}</b><span>${many(slugs.length, "demo")} in ${many(p.length, "day")} of work${slugs.length > 2 && k > slugs.length / 2 ? `, mostly ${CATS[kind]}` : ""}</span></div>
      <pre aria-hidden="true">${Object.entries(months).map(([m, n]) => `${monthName(+m)} ${"#".repeat(n) || "."}`).join("\n")}</pre>
      <div class="pics">${slugs.slice(0, 8).map(s => `<a href="project.html?p=${s}" title="${esc(info[s]?.title || s)}"><img src="thumbs/${s}.webp" alt="${esc(info[s]?.title || s)}" loading="lazy" width="44" height="44"></a>`).join("")}${slugs.length > 8 ? `<span>+${slugs.length - 8}</span>` : ""}</div></li>`;
  };

  // One character per day, one column per week.
  const calendar = [...new Set(dates.map(d => d.slice(0, 4)))].reverse().map(y => {
    const start = new Date(+y, 0, 1, 12), lead = (start.getDay() + 6) % 7, rows = Array.from({ length: 7 }, () => []);
    let months = Array(54).fill(" ");
    for (let t = new Date(start); t.getFullYear() === +y; t.setDate(t.getDate() + 1)) {
      const i = Math.round((t - start) / 864e5) + lead, d = `${y}-${String(t.getMonth() + 1).padStart(2, "0")}-${String(t.getDate()).padStart(2, "0")}`, n = w.days[d] ? total(d) : 0;
      if (t.getDate() === 1) [...MONTHS[t.getMonth()]].forEach((c, k) => { months[Math.floor(i / 7) + k] = c; });
      rows[i % 7][Math.floor(i / 7)] = d > today ? " " : n ? `<b title="${nice(d)}: ${Object.keys(w.days[d]).map(s => esc(info[s]?.title || s)).join(", ")}">${n > 9 ? "#" : n > 2 ? "+" : ":"}</b>` : ".";
    }
    return `<div class="year"><span>${y}</span><pre>${months.join("").trimEnd()}\n${rows.map(r => Array.from({ length: 53 }, (_, i) => r[i] || " ").join("")).join("\n")}</pre></div>`;
  }).join("");

  const life = [["one day", d => d === 1], ["2 or 3 days", d => d > 1 && d < 4], ["4 to 9 days", d => d > 3 && d < 10], ["10 days or more", d => d > 9]].map(([l, f]) => [l, Object.values(demos).filter(x => f(x.days)).length]);
  const peak = w.hours.indexOf(Math.max(...w.hours)), names = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"], bestDay = w.weekdays.indexOf(Math.max(...w.weekdays));
  return panel("HOW JENS WORKS", `since ${nice(dates[0])}`, facts([["commits", num(w.commits)], ["days with work", num(dates.length)], ["busiest day", nice(busiest), many(total(busiest), "commit")], ["longest silence", `${gap[0]} days`, `${nice(gap[1])} to ${nice(gap[2])}`]]) + `<div class="calendar">${calendar}</div><p class="key"><b>:</b> some &nbsp;<b>+</b> a good day &nbsp;<b>#</b> obsessed</p>`, "full")
    + panel("CREATIVE PERIODS", "work without a break longer than a month", `<ol class="periods">${real.map(describe).join("")}</ol>`, "full")
    + panel("TIME OF DAY", `mostly around ${String(peak).padStart(2, "0")}:00`, columns(w.hours.map((n, h) => [h % 6 ? "" : String(h).padStart(2, "0"), n, `${String(h).padStart(2, "0")}:00: ${many(n, "commit")}`])))
    + panel("DAY OF THE WEEK", `mostly ${["Mondays", "Tuesdays", "Wednesdays", "Thursdays", "Fridays", "Saturdays", "Sundays"][bestDay]}`, bars(w.weekdays.map((n, i) => [names[i], n])))
    + panel("MOST WORKED ON", "commits, and days", bars(Object.entries(demos).filter(([s]) => info[s]).sort((a, b) => b[1].n - a[1].n).slice(0, 10).map(([s, x]) => [`<a href="project.html?p=${s}"><img src="thumbs/${s}.webp" alt="" loading="lazy" width="28" height="28"><span>${esc(info[s].title)}</span></a>`, x.n, `${num(x.n)}<small>${many(x.days, "day")}</small>`]), "demos"))
    + panel("HOW LONG A DEMO GETS", "days of work before it is abandoned", bars(life));
}

async function renderStats() {
  const $ = id => document.getElementById(id), get = (u, as = "json") => fetch(u).then(r => { if (!r.ok) throw r; return r[as](); });
  const range = $("range"), uncount = $("uncount");
  const off = () => store.get("ap-uncounted") === "1";
  const label = () => { uncount.textContent = off() ? "This browser is not counted. Count it again" : "Do not count this browser"; };
  uncount.addEventListener("click", () => { store.set("ap-uncounted", off() ? "0" : "1"); label(); });
  label();
  countVisit("stats");
  $("visitors").innerHTML = panel("VISITORS", "", `<p class="none">loading...</p>`, "full");
  const [projects, work, map] = await Promise.all([load(), get("assets/work.json"), get("assets/world.txt", "text")]);
  $("work").innerHTML = workPanels(work, projects);
  let latest = 0;
  async function show(days) {
    const me = ++latest;
    range.querySelectorAll("button").forEach(b => b.setAttribute("aria-pressed", b.dataset.days === days));
    try {
      const s = await get(`${window.STATS_URL || window.COUNTER + "/stats"}${days ? "?days=" + days : ""}`);
      if (me !== latest) return;
      $("visitors").innerHTML = visitorPanels(s, map, projects, +days || 0);
      if (me === 1 && location.hash) document.querySelector(location.hash)?.scrollIntoView();
      for (const p of projects.filter(p => p.steps)) get(`${window.COUNTER}/steps?page=${p.slug}${days ? "&days=" + days : ""}${(p.goals || []).map(g => "&any=" + g[2].join(".")).join("")}`)
        .then(r => { if (me === latest) $("visitors").insertAdjacentHTML("beforeend", stepsPanel(p, r, +days || 0)); }).catch(() => {});
      return;
    } catch (e) { if (me === latest) $("visitors").innerHTML = panel("VISITORS", "", `<p>The counter did not answer. An ad blocker may be stopping it.</p>`, "full"); }
    if (location.hash && me === 1) document.querySelector(location.hash)?.scrollIntoView();
  }
  range.addEventListener("click", e => { const b = e.target.closest("button"); if (b) show(b.dataset.days); });
  show("30");
}

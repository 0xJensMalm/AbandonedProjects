// Museum of Abandoned Tech Demos: shared script (floor plan + project page)
// name: [page background, colour of the cube]. The other colours live at the top of style.css. The first is the default.
const THEMES = {
  blue: ["#173F8A", "#2F6BFF"], white: ["#FFFFFF", "#FFFFFF"], bubblegum: ["#FF8CC6", "#FF3FA4"], acid: ["#D6FF1F", "#B4E600"],
  terminal: ["#07110A", "#1FD655"], tangerine: ["#FF7A2E", "#FF5A00"], vapor: ["#1D0B45", "#FF5FD2"], hotdog: ["#FFD21F", "#E3001B"],
  mint: ["#A8F0D4", "#3FD9A4"], grape: ["#4A148C", "#9B3DFF"], paper: ["#F1E8D6", "#DCC79C"], black: ["#121212", "#000000"],
};
const CATS = { live: "live sites", game: "games & toys", sim: "simulations", art: "generative art", tool: "tools" };
// Demos that have changed name: old links go to the new one. The old folder also has a small page that sends people on.
const MOVED = { lastlight: "the-clearing" };
const SITE = "Museum of Abandoned Tech Demos";

const store = {
  get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } },
  set(k, v) { try { localStorage.setItem(k, v); } catch (e) {} },
};
const themeNames = Object.keys(THEMES);
function applyTheme() {
  const saved = store.get("ap-colour"), name = themeNames.includes(saved) ? saved : themeNames[0];
  document.documentElement.dataset.theme = name;
  document.querySelector('meta[name="theme-color"]')?.setAttribute("content", THEMES[name][0]);
  const cube = document.getElementById("cube");
  if (!cube) return;
  cube.style.setProperty("--cube", THEMES[name][1]);
  cube.title = name;
  cube.setAttribute("aria-label", `Colour: ${name}. Change to ${nextTheme(name)}`);
}
const nextTheme = name => themeNames[(themeNames.indexOf(name) + 1) % themeNames.length];
applyTheme();
addEventListener("pageshow", applyTheme); // back from a page where the colour was changed
function themeCube() {
  document.getElementById("cube").addEventListener("click", () => {
    store.set("ap-colour", nextTheme(document.documentElement.dataset.theme));
    applyTheme();
  });
  applyTheme();
}

const esc = s => String(s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
function idle(date) {
  const [y, m] = date.split("-").map(Number), now = new Date();
  const t = Math.max(0, (now.getFullYear() - y) * 12 + (now.getMonth() + 1 - m));
  const yy = Math.floor(t / 12), mm = t % 12;
  return [yy && `${yy} year${yy > 1 ? "s" : ""}`, mm && `${mm} month${mm > 1 ? "s" : ""}`].filter(Boolean).join(", ") || "under a month";
}
const monthYear = date => { const [y, m] = date.split("-"); return new Date(+y, m - 1, 1).toLocaleDateString("en-GB", { month: "short", year: "numeric" }); };

// Live sites first in the order of projects.json, then everything else by last update, newest first.
const order = all => [
  ...all.filter(p => p.cat === "live"),
  ...all.filter(p => p.cat !== "live").sort((a, b) => b.date.localeCompare(a.date)),
];
// The list is kept for the visit, so pages after the first draw at once.
// "no-cache" makes the browser check for a newer list, so new projects show up right away.
const kept = () => { try { return JSON.parse(sessionStorage.getItem("ap-list")); } catch (e) { return null; } };
const load = () => fetch("projects.json", { cache: "no-cache" }).then(r => r.json()).then(all => {
  try { sessionStorage.setItem("ap-list", JSON.stringify(all)); } catch (e) {}
  return all;
});
const host = url => new URL(url).host;

const piece = p => `
  <a class="piece" id="${p.slug}" href="project.html?p=${p.slug}" title="${esc(p.blurb)}"><img src="thumbs/${p.slug}.webp" alt="" loading="lazy" width="640" height="640"><span>${esc(p.title)}</span></a>`;

// Rooms by year or by kind. A big room gets a floor of its own, smaller ones share, and a tiny last one is a closet.
function floorPlan(all, by) {
  const live = all.filter(p => p.cat === "live"), rest = all.filter(p => p.cat !== "live");
  const count = l => `${l.length} demo${l.length === 1 ? "" : "s"}`;
  const rooms = (by === "kind"
    ? Object.keys(CATS).filter(k => k !== "live").map(k => ({ id: k, name: CATS[k].toUpperCase(), list: rest.filter(p => p.cat === k) }))
    : [...new Set(rest.map(p => p.date.slice(0, 4)))].map(y => ({ id: y, name: "ROOM " + y, list: rest.filter(p => p.date.startsWith(y)) }))
  ).filter(r => r.list.length).map(r => ({ ...r, note: count(r.list) }));
  const floors = live.length ? [[{ id: "lobby", name: "LOBBY", note: "still alive", list: live, cls: " lobby" }]] : [];
  for (let i = 0; i < rooms.length; i++) {
    const a = rooms[i], b = rooms[i + 1];
    if (a.list.length < 20 && b && b.list.length < 20) { floors.push([a, b]); i++; }
    else { if (!b && a.list.length <= 2) { a.cls = " closet"; a.name = a.name.replace("ROOM", "CLOSET"); } floors.push([a]); }
  }
  const flat = floors.flat(), last = flat[flat.length - 1];
  // Columns out of 7 (5 on tablets) for each room. Two rooms on a floor share them by size.
  const cols = (f, i, all) => {
    if (f[i].cls === " closet") return 2;
    if (f.length === 1) return all;
    const [a, b] = f.map(r => Math.sqrt(r.list.length)), left = Math.min(all - 2, Math.max(2, Math.round(all * a / (a + b))));
    return i ? all - left : left;
  };
  const html = floors.map((f, n) => `<div class="floor">${f.map((r, i) => `
    <section class="room${r.cls || ""}" id="room-${r.id}" style="--n7:${cols(f, i, 7)};--n5:${cols(f, i, 5)}">
      ${["tl", "tr", "bl", "br"].map(c => `<i class="corner ${c}" aria-hidden="true" style="font-style:normal">+</i>`).join("")}
      ${n === 0 && i === 0 ? '<i class="door top"></i>' : ""}${r !== last ? '<i class="door down"></i>' : ""}${i < f.length - 1 ? '<i class="door across"></i>' : ""}
      <h2>[ ${esc(r.name)} ] <span>${r.note}</span></h2>
      <div class="wall">${r.list.map(piece).join("")}</div>
    </section>`).join("")}</div>`).join("");
  return { html, jump: flat.map(r => `<a href="#room-${r.id}">${esc(r.id === "lobby" ? "lobby" : by === "kind" ? CATS[r.id] : r.id)}</a>`).join("") };
}

// Timeline: every project in the months it was worked on. "months" in projects.json lists them when there
// were several, otherwise it is the month of "date". Wide screens get it sideways, oldest to newest;
// narrow ones get it downwards, newest first.
const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
const monthNo = m => +m.slice(0, 4) * 12 + +m.slice(5, 7) - 1;
const monthName = n => MONTHS[n % 12], yearOf = n => Math.floor(n / 12);
function timeline(all, wide) {
  const items = all.filter(p => p.date || p.months).map(p => {
    const on = (p.months || [p.date.slice(0, 7)]).map(monthNo).sort((a, b) => a - b);
    return { p, on, from: on[0], to: on[on.length - 1] };
  }).sort((a, b) => a.from - b.from || (b.to - b.from) - (a.to - a.from) || (a.p.date || "").localeCompare(b.p.date || ""));
  const first = Math.min(...items.map(i => i.from)), last = Math.max(...items.map(i => i.to));
  const months = Array.from({ length: last - first + 1 }, (_, i) => first + i);
  // Give each project the first free lane, so that projects running at the same time sit next to each other.
  const pack = list => {
    const ends = [];
    for (const i of list) {
      let l = ends.findIndex(e => e < i.from);
      if (l < 0) l = ends.length;
      ends[l] = i.to; i.lane = l;
    }
    return ends.length;
  };
  const undated = all.filter(p => !p.date && !p.months);
  const note = `<p class="tl-note"><b>####</b> worked on it &nbsp; <b>....</b> left alone${undated.length ? ` &nbsp; no date: ${undated.map(p => `<a class="u" href="project.html?p=${p.slug}">${esc(p.title)}</a>`).join(", ")}` : ""}</p>`;
  const years = [...new Set(months.map(yearOf))];
  const card = (p, id, extra) => `<a class="piece" ${id ? `id="${p.slug}" ` : ""}href="project.html?p=${p.slug}" title="${esc(p.title)}: ${esc(p.blurb)}" draggable="false"><img src="thumbs/${p.slug}.webp" alt="" loading="lazy" width="640" height="640" draggable="false"><span>${esc(p.title)}${extra || ""}</span></a>`;

  if (wide) {
    const LANE = 62, AXIS = 52, x = {}, w = {};
    let X = 0;
    for (const m of months) {
      w[m] = items.some(i => i.from === m) ? 176 : items.some(i => i.on.includes(m)) ? 104 : 38;
      x[m] = X; X += w[m];
    }
    // Lanes alternate below and above the line, with at most four above so the line stays near the top.
    const lanes = pack(items), up = Math.min(4, Math.floor(lanes / 2)), down = lanes - up, axis = up * LANE;
    const top = l => l < up * 2 ? (l % 2 ? axis - (l + 1) / 2 * LANE : axis + AXIS + l / 2 * LANE) : axis + AXIS + (l - up) * LANE;
    const html = `<section class="tl wide" aria-label="Timeline">
      ${["tl", "tr", "bl", "br"].map(c => `<i class="corner ${c}" aria-hidden="true" style="font-style:normal">+</i>`).join("")}
      <div class="tl-scroll" tabindex="0" role="group" aria-label="Timeline, scrolls sideways"><div class="tl-track" style="width:${X}px;height:${axis + AXIS + down * LANE}px">
        <div class="tl-axis" style="top:${axis}px;height:${AXIS}px">${months.map(m => `<span class="${items.some(i => i.on.includes(m)) ? "" : "quiet"}" style="left:${x[m]}px;width:${w[m]}px"${m === first || m % 12 === 0 ? ` id="tl-${yearOf(m)}"` : ""}>${m === first || m % 12 === 0 ? `<b>${yearOf(m)}</b>` : ""}<i>${monthName(m)}</i></span>`).join("")}</div>
        ${items.map(i => `<div class="tl-item" style="left:${x[i.from]}px;top:${top(i.lane)}px;width:${x[i.to] + w[i.to] - x[i.from]}px">${card(i.p, true)}${i.to > i.from ? `<span class="tl-bar" aria-hidden="true">${months.filter(m => m > i.from && m <= i.to).map(m => `<i class="${i.on.includes(m) ? "on" : ""}" style="width:${w[m]}px">${(i.on.includes(m) ? "#" : ".").repeat(30)}</i>`).join("")}</span>` : ""}</div>`).join("")}
      </div></div></section>
      <div class="tl-foot">${note}<span class="tl-move"><button class="btn" type="button" data-move="-1">&lt;- older</button> <button class="btn" type="button" data-move="1">newer -&gt;</button></span></div>`;
    return { html, jump: years.map(y => `<a href="#tl-${y}">${y}</a>`).join("") };
  }

  const long = items.filter(i => i.to > i.from), lanes = pack(long), seen = new Set(), rows = [];
  for (let m = last; m >= first; m--) {
    const here = items.filter(i => i.on.includes(m)).sort((a, b) => (b.p.date || "").localeCompare(a.p.date || ""));
    const rail = (n, quiet) => `<div class="tl-rail" aria-hidden="true" style="width:${(lanes + 1) * 11}px"><i>${"|\n".repeat(120)}</i>${long.filter(i => i.from <= n && i.to >= n).map(i => `<i class="${!quiet && i.on.includes(n) ? "on" : ""}" style="left:${(i.lane + 1) * 11}px">${(!quiet && i.on.includes(n) ? "#\n" : ".\n").repeat(120)}</i>`).join("")}</div>`;
    const year = m === last || m % 12 === 11 ? `<h2 id="tl-${yearOf(m)}">[ ${yearOf(m)} ]</h2>` : "";
    if (!here.length) {
      let n = m;
      while (n - 1 >= first && (n - 1) % 12 !== 11 && !items.some(i => i.on.includes(n - 1))) n--;
      const k = m - n + 1;
      rows.push(`<section class="tl-row">${rail(m, true)}<div class="tl-body">${year}<p class="tl-quiet">${k === 1 ? `${monthName(m)}: nothing` : `${monthName(n)} to ${monthName(m)}: nothing for ${k} months`}</p></div></section>`);
      m = n;
      continue;
    }
    rows.push(`<section class="tl-row">${rail(m)}<div class="tl-body">${year}<h3><span>*-- ${monthName(m)} </span></h3><div class="wall">${here.map(i => {
      const id = !seen.has(i.p.slug); seen.add(i.p.slug);
      const extra = m === i.from ? "" : `<small>${i.on.includes(m - 1) ? "still on it" : "back at it"}</small>`;
      return card(i.p, id, extra);
    }).join("")}</div></div></section>`);
  }
  return { html: `<div class="tl tall">${rows.join("")}</div>${note}`, jump: years.reverse().map(y => `<a href="#tl-${y}">${y}</a>`).join("") };
}
// The sideways timeline: starts at the newest end, can be dragged with the mouse, and keeps its place for the visit.
function moveTimeline(root) {
  const box = root.querySelector(".tl-scroll");
  if (!box) return;
  let at = null;
  try { at = sessionStorage.getItem("ap-tl"); } catch (e) {}
  box.scrollLeft = at === null ? box.scrollWidth : +at;
  const buttons = root.querySelectorAll("[data-move]");
  const edges = () => buttons.forEach(b => { b.disabled = b.dataset.move < 0 ? box.scrollLeft < 2 : box.scrollLeft > box.scrollWidth - box.clientWidth - 2; });
  box.addEventListener("scroll", () => { edges(); try { sessionStorage.setItem("ap-tl", Math.round(box.scrollLeft)); } catch (e) {} }, { passive: true });
  edges();
  buttons.forEach(b => b.addEventListener("click", () => box.scrollBy({ left: b.dataset.move * box.clientWidth * 0.8, behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" })));
  let from = null, moved = false;
  box.addEventListener("pointerdown", e => { moved = false; if (e.pointerType === "mouse" && !e.button) from = { x: e.clientX, left: box.scrollLeft }; });
  box.addEventListener("pointermove", e => {
    if (!from || !(e.buttons & 1)) { from = null; return; }
    if (!moved && Math.abs(e.clientX - from.x) > 5) { moved = true; box.setPointerCapture(e.pointerId); box.classList.add("drag"); }
    if (moved) box.scrollLeft = from.left - (e.clientX - from.x);
  });
  const stop = () => { from = null; box.classList.remove("drag"); };
  box.addEventListener("pointerup", stop);
  box.addEventListener("pointercancel", stop);
  box.addEventListener("click", e => { if (moved) { e.preventDefault(); e.stopPropagation(); moved = false; } }, true);
}

async function renderIndex() {
  const sort = document.getElementById("sort"), plan = document.getElementById("plan"), jump = document.getElementById("jump");
  let all = kept(), by = store.get("ap-rooms");
  if (!["kind", "timeline"].includes(by)) by = "year";
  const wide = matchMedia("(min-width: 761px)");
  function show() {
    sort.querySelectorAll("button").forEach(b => b.setAttribute("aria-pressed", b.dataset.sort === by));
    const f = by === "timeline" ? timeline(order(all), wide.matches) : floorPlan(order(all), by);
    plan.innerHTML = f.html; jump.innerHTML = f.jump;
    document.querySelector(".entrance").hidden = by === "timeline";
    if (by === "timeline") moveTimeline(plan);
  }
  // #slug (from a project's "floor plan" button) or #room-2024: go there once it is drawn.
  function goToHash() {
    const el = location.hash.length > 1 && document.getElementById(decodeURIComponent(location.hash.slice(1)));
    if (!el) return;
    if (el.matches(".piece")) { el.classList.add("here"); setTimeout(() => el.classList.remove("here"), 1600); }
    el.scrollIntoView({ block: el.matches(".piece") ? "center" : "start", inline: "center", behavior: "instant" });
  }
  sort.addEventListener("click", e => {
    const b = e.target.closest("button");
    if (b && all) { by = b.dataset.sort; store.set("ap-rooms", by); show(); }
  });
  wide.addEventListener("change", () => { if (all && by === "timeline") show(); });
  // Years of the sideways timeline: slide it there, and leave the page where it is.
  jump.addEventListener("click", e => {
    const a = e.target.closest("a"), box = plan.querySelector(".tl-scroll");
    if (!a || !box) return;
    e.preventDefault();
    const to = document.getElementById(a.hash.slice(1)).offsetLeft;
    box.scrollTo({ left: to, behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  });
  // The preview that was opened is the one that grows into the project page.
  plan.addEventListener("click", e => {
    const a = e.target.closest(".piece");
    if (!a) return;
    plan.querySelectorAll("img").forEach(i => { i.style.viewTransitionName = ""; });
    a.querySelector("img").style.viewTransitionName = "piece";
  });
  if (window.countVisit) countVisit("home");
  if (all) { show(); goToHash(); }
  const before = JSON.stringify(all);
  try { all = await load(); } catch (e) { if (!all) plan.textContent = "The list of projects did not load. Try reloading the page."; return; }
  if (JSON.stringify(all) !== before) { show(); goToHash(); }
}

async function renderProject() {
  const $ = id => document.getElementById(id);
  const asked = new URLSearchParams(location.search).get("p"), slug = MOVED[asked] || asked;
  if (slug !== asked) history.replaceState(null, "", "project.html?p=" + slug + location.hash);
  const stage = $("stage"), view = $("view"), frame = $("frame"), poster = $("poster");
  if (/^[\w-]+$/.test(slug || "")) { poster.src = `thumbs/${slug}.webp`; $("home").href = "./#" + slug; }
  let list = kept();
  if (!list || !list.some(p => p.slug === slug)) {
    try { list = await load(); } catch (e) { $("loading").textContent = "This project did not load. Try reloading the page."; return; }
  }
  const all = order(list);
  const i = Math.max(0, all.findIndex(p => p.slug === slug)), p = all[i];
  if (p.slug !== slug) { poster.src = `thumbs/${p.slug}.webp`; $("home").href = "./#" + p.slug; }
  const prev = all[(i - 1 + all.length) % all.length], next = all[(i + 1) % all.length];
  const params = p.params || [];
  let seed = Math.floor(Math.random() * 1e9), pinned = {};
  const query = () => "?" + new URLSearchParams({ seed, ...pinned });
  const src = p.url || `p/${p.slug}/${p.entry}` + (params.length ? query() : "");
  const again = p.url ? "reload" : p.cat === "art" ? "redraw" : "restart";
  document.title = `${p.title} | ${SITE}`;
  $("navs").innerHTML =
    `<a class="btn" href="project.html?p=${prev.slug}" title="${esc(prev.title)}" aria-label="Previous: ${esc(prev.title)}">&lt;- prev</a>
     <a class="btn" href="project.html?p=${next.slug}" title="${esc(next.title)}" aria-label="Next: ${esc(next.title)}">next -&gt;</a>`;
  // Prev and next take this page's place in the history, so one step back is always the floor plan.
  const plain = e => !(e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button);
  $("navs").addEventListener("click", e => {
    const a = e.target.closest("a");
    if (a && plain(e)) { e.preventDefault(); location.replace(a.href); }
  });
  // Back to where you were on the floor plan if you came from there, otherwise to this project's place on it.
  $("home").addEventListener("click", e => {
    const nav = window.navigation;
    if (!nav || !nav.entries || !plain(e)) return;
    const root = new URL("./", location.href).pathname;
    const from = nav.entries().slice(0, nav.currentEntry.index).reverse().find(x => x.url && [root, root + "index.html"].includes(new URL(x.url).pathname));
    if (from) { e.preventDefault(); nav.traverseTo(from.key); }
  });
  const [y, m, d] = (p.date || "").split("-");
  const month = p.date ? new Date(+y, +m - 1, +d).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" }) : "";
  const keys = (p.keys || []).map(([k, what]) => `<dt><kbd>${esc(k)}</kbd></dt><dd>${esc(what)}</dd>`).join("");
  document.getElementById("project").classList.toggle("wide", !!p.wide);
  // The address of just this one: a live site has its own, a demo runs alone at techdemos.app/slug.
  const own = p.url || new URL(p.slug, new URL("./", location.href)).href, ownText = own.replace(/^https?:\/\/(www\.)?/, "").replace(/\/$/, "");
  $("path").innerHTML = `<a href="${esc(own)}" target="_blank" rel="noopener">${esc(ownText)}</a>`;
  $("again").textContent = again;
  frame.title = `${p.title}, running live`;
  $("side").innerHTML = `
      <span class="tag">${CATS[p.cat]}</span>
      <h1>${esc(p.title)}</h1>
      <p>${esc(p.blurb)}</p>
      <div class="own"><a class="u" href="${esc(own)}" target="_blank" rel="noopener">${esc(ownText)}</a><button class="btn" id="copy" type="button">copy link</button><small>opens just this one, without the museum</small></div>
      <dl class="stats">${p.url ? `
        <dt>status</dt><dd><i class="pulse"></i>live</dd>
        <dt>address</dt><dd><a class="u" href="${esc(p.url)}" target="_blank" rel="noopener">${esc(host(p.url))}</a></dd>
        ${month ? `<dt>last touched</dt><dd>${month}</dd>` : ""}` : `
        <dt>last touched</dt><dd>${month}</dd>
        <dt>idle for</dt><dd>${idle(p.date)}</dd>
        <dt>size</dt><dd>${p.files} file${p.files === 1 ? "" : "s"} · ${p.lines.toLocaleString("en")} lines</dd>`}
        ${p.stack ? `<dt>built with</dt><dd>${esc(p.stack.join(", "))}</dd>` : ""}
      </dl>
      ${params.length ? `<div class="tweak" id="tweak">
        <div class="tweak-head"><small>tweak · same seed, your values</small><button class="btn" id="reset" type="button" hidden>reset</button></div>
        ${params.map(t => `<label class="knob" data-k="${t.k}"><span>${esc(t.label)}</span>
          <input type="range" min="${t.min}" max="${t.max}" step="${t.step}" value="${t.min}"><output>–</output></label>`).join("")}
        <small class="seed">seed <span id="seed">${seed}</span> · ${again} picks a new one</small>
      </div>` : ""}
      ${keys ? `<div class="keys"><small>controls</small><dl>${keys}</dl></div>` : ""}
      ${p.note ? `<div class="note"><small>note to self</small><span>${esc(p.note)}</span></div>` : ""}
      ${p.url ? `<a class="btn solid cta" href="${esc(p.url)}" target="_blank" rel="noopener">open ${esc(host(p.url))}</a>` : ""}
      ${p.repo ? `<a class="${p.url ? "src" : "btn cta"}" href="https://github.com/0xJensMalm/${encodeURIComponent(p.repo)}" target="_blank" rel="noopener">view source on GitHub</a>` : ""}`;

  // Phones get their own share sheet, everything else copies.
  const copy = $("copy"), sheet = navigator.share && matchMedia("(pointer: coarse)").matches;
  if (sheet) copy.textContent = "share";
  copy.addEventListener("click", async () => {
    if (sheet) { navigator.share({ title: p.title, url: own }).catch(() => {}); return; }
    try { await navigator.clipboard.writeText(own); copy.textContent = "copied"; } catch (e) { prompt("Copy this link:", own); }
    setTimeout(() => { copy.textContent = "copy link"; }, 1600);
  });
  if (window.countVisit) countVisit(p.slug);

  // The preview stays up until the piece itself has loaded.
  frame.addEventListener("load", () => {
    if (!frame.getAttribute("src")) return;
    view.classList.add("ready");
    // Sketches as large as the window overflow it by a few pixels of page margin: no scrollbars for that.
    try {
      const d = frame.contentDocument.documentElement, x = d.scrollWidth - d.clientWidth, y = d.scrollHeight - d.clientHeight;
      if ((x > 0 || y > 0) && x <= 24 && y <= 24) d.style.overflow = "hidden";
    } catch (e) {}
  });
  if (p.poster === false) { poster.hidden = true; frame.style.background = "#171310"; } // it has its own loading screen
  frame.src = src;

  // Size the frame: projects with a design size render at that size and are scaled down to fit,
  // so side panels and sliders are never cut off.
  function fit() {
    const full = stage.classList.contains("full");
    const W = view.clientWidth;
    let H = full ? view.clientHeight : p.wide ? Math.max(520, Math.min(innerHeight - 170, 900))
      : Math.max(460, Math.min(innerHeight - 190, Math.round(W * 0.8), 900));
    // On narrow screens a piece with a fixed size gets a frame of its own shape, without empty bands.
    if (!full && W < 700 && p.fit && p.fit.mode === "fixed") H = Math.max(220, Math.min(H, Math.round(W * p.fit.h / p.fit.w)));
    view.style.height = full ? "" : H + "px";
    const f = p.fit;
    if (!f) { Object.assign(frame.style, { width: "100%", height: "100%", transform: "", left: "", top: "" }); return; }
    const s = Math.min(full && f.mode === "fixed" ? 2 : 1, W / f.w, H / f.h);
    const fw = f.mode === "fixed" ? f.w : W / s, fh = f.mode === "fixed" ? f.h : H / s;
    Object.assign(frame.style, {
      width: fw + "px", height: fh + "px", transform: `scale(${s})`,
      left: Math.max(0, (W - fw * s) / 2) + "px", top: Math.max(0, (H - fh * s) / 2) + "px",
    });
  }
  new ResizeObserver(fit).observe(view);
  // Keys go to the piece right away, without a click on it first.
  frame.addEventListener("load", () => { if (!p.url && document.activeElement === document.body) frame.focus({ preventScroll: true }); });
  addEventListener("resize", fit);

  // Send a key press into the piece (same origin), e.g. its own "generate" shortcut.
  function press(k) {
    try {
      const w = frame.contentWindow, d = frame.contentDocument;
      const code = k.toUpperCase().charCodeAt(0);
      for (const type of ["keydown", "keyup"]) {
        const ev = new w.KeyboardEvent(type, { key: k, code: "Key" + k.toUpperCase(), bubbles: true });
        Object.defineProperty(ev, "keyCode", { get: () => code });
        Object.defineProperty(ev, "which", { get: () => code });
        (d.activeElement || d.body || d).dispatchEvent(ev);
      }
      return true;
    } catch (e) { return false; }
  }
  if (p.startKey) frame.addEventListener("load", () => setTimeout(() => press(p.startKey), 700));

  // Sliders: each change reloads the piece with the same seed and the values set so far.
  // After a load, sliders nobody has touched move to the values the piece picked itself.
  const fmt = (t, v) => t.labels ? t.labels[Math.round(v)] ?? v : +(+v).toFixed(Math.max(0, -Math.floor(Math.log10(t.step) + 1e-9)));
  const rerun = () => {
    // replace, so that slider changes do not pile up in the browser's history
    const url = new URL(`p/${p.slug}/${p.entry}` + query(), location.href).href;
    try { frame.contentWindow.location.replace(url); } catch (e) { frame.src = url; }
    document.getElementById("seed").textContent = seed;
    document.getElementById("reset").hidden = !Object.keys(pinned).length;
  };
  if (params.length) {
    const knobs = [...document.querySelectorAll(".knob")];
    frame.addEventListener("load", () => setTimeout(() => {
      let used = {};
      try { used = frame.contentWindow.__tweak || {}; } catch (e) {}
      knobs.forEach(el => {
        const t = params.find(t => t.k === el.dataset.k), v = pinned[t.k] ?? used[t.k];
        el.classList.toggle("set", t.k in pinned);
        if (v === undefined) return;
        el.querySelector("input").value = v;
        el.querySelector("output").textContent = fmt(t, v);
      });
    }, 150));
    let timer;
    knobs.forEach(el => {
      const t = params.find(t => t.k === el.dataset.k), input = el.querySelector("input");
      input.addEventListener("input", () => {
        el.querySelector("output").textContent = fmt(t, input.value);
        el.classList.add("set");
        pinned[t.k] = input.value;
        clearTimeout(timer);
        timer = setTimeout(rerun, 250);
      });
    });
    document.getElementById("reset").addEventListener("click", () => { pinned = {}; rerun(); });
  }

  // Redraw: a new seed for pieces with sliders, the piece's own "new" key if it has one,
  // otherwise a reload for a fresh seed.
  document.getElementById("again").addEventListener("click", () => {
    if (params.length) { seed = Math.floor(Math.random() * 1e9); rerun(); }
    else if (!(p.redrawKey && press(p.redrawKey))) {
      try { frame.contentWindow.location.reload(); } catch (e) { frame.src = src; }
    }
    frame.focus();
  });

  // Full screen: an in-page mode with a back button (this is all an iPhone allows) (plus the browser's real full screen where allowed).
  let pushed = false;
  function setFull(on) {
    stage.classList.toggle("full", on);
    document.body.classList.toggle("is-full", on);
    if (!on && document.fullscreenElement) document.exitFullscreen().catch(() => {});
    fit(); frame.focus();
  }
  document.getElementById("enter").addEventListener("click", () => {
    setFull(true);
    try { if (location.hash !== "#full") { location.hash = "full"; pushed = true; } } catch (e) {}
    try { stage.requestFullscreen && stage.requestFullscreen().catch(() => {}); } catch (e) {}
  });
  function leave() {
    const clean = () => { if (location.hash === "#full") try { history.replaceState(null, "", location.pathname + location.search); } catch (e) {} };
    const back = pushed;
    pushed = false;
    setFull(false);
    if (back) { history.back(); setTimeout(clean, 400); } else clean();
  }
  document.getElementById("exit").addEventListener("click", leave);
  addEventListener("hashchange", () => { const on = location.hash === "#full"; if (on !== stage.classList.contains("full")) { if (!on) pushed = false; setFull(on); } });
  addEventListener("keydown", e => { if (e.key === "Escape" && stage.classList.contains("full")) leave(); });
  document.addEventListener("fullscreenchange", () => { if (!document.fullscreenElement && stage.classList.contains("full")) leave(); });
  if (location.hash === "#full") setFull(true);
  fit();
}

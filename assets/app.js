// Jens's Abandoned tech demos — shared script (index + project page)
// name: [background, accent], shown on the swatches. Colours live at the top of style.css.
const THEMES = {
  light: ["#FAFAFA", "#2348D8"], paper: ["#F3EBDB", "#A63D1E"], rose: ["#F7DCD9", "#A8123F"],
  dark: ["#111214", "#8AB4FF"], midnight: ["#0B1630", "#FFB86B"], forest: ["#0F1F18", "#E8C95A"],
};
const CATS = { live: "live sites", art: "generative art", sim: "simulations", game: "games & toys", tool: "tools" };

const store = {
  get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } },
  set(k, v) { try { localStorage.setItem(k, v); } catch (e) {} },
};
// Light or dark follows the visitor's system until they pick a theme.
const system = matchMedia("(prefers-color-scheme: dark)");
function applyTheme() {
  const saved = store.get("ap-theme"), name = Object.hasOwn(THEMES, saved || "") ? saved : system.matches ? "dark" : "light";
  document.documentElement.dataset.theme = name;
  document.querySelectorAll(".swatch").forEach(b => b.setAttribute("aria-pressed", b.dataset.name === name));
}
applyTheme();
system.addEventListener("change", applyTheme);
function themePicker(el) {
  el.innerHTML = '<span>theme</span>' + Object.entries(THEMES).map(([k, [bg, ac]]) =>
    `<button class="swatch" type="button" data-name="${k}" aria-label="${k} theme" title="${k}" style="--sw-bg:${bg};--sw-accent:${ac}"></button>`).join("");
  el.addEventListener("click", e => {
    const b = e.target.closest(".swatch");
    if (b) { store.set("ap-theme", b.dataset.name); applyTheme(); }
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
// "no-cache" makes the browser check for a newer list, so new projects show up right away.
const load = () => fetch("projects.json", { cache: "no-cache" }).then(r => r.json()).then(all => [
  ...all.filter(p => p.cat === "live"),
  ...all.filter(p => p.cat !== "live").sort((a, b) => b.date.localeCompare(a.date)),
]);
const host = url => new URL(url).host;

const card = p => `
  <a class="card" href="project.html?p=${p.slug}" title="${esc(p.blurb)}">
    <img src="thumbs/${p.slug}.webp" alt="" loading="lazy" width="640" height="640">
    <span class="cap"><b>${esc(p.title)}</b><small>${p.url ? '<i class="pulse"></i> live' : monthYear(p.date)}</small></span>
  </a>`;
const group = (label, list, row) => `<section class="group"><h2>${label}</h2><div class="grid${row ? " row" : ""}">${list.map(card).join("")}</div></section>`;

async function renderIndex() {
  const all = await load(), sort = document.getElementById("sort"), groups = document.getElementById("groups");
  const live = all.filter(p => p.cat === "live"), rest = all.filter(p => p.cat !== "live");
  function show(by) {
    sort.querySelectorAll("button").forEach(b => b.setAttribute("aria-pressed", b.dataset.sort === by));
    groups.innerHTML = group(CATS.live, live, true) + (by === "category"
      ? Object.entries(CATS).filter(([k]) => k !== "live").map(([k, label]) => group(label, rest.filter(p => p.cat === k))).join("")
      : group("tech demos", rest));
  }
  sort.addEventListener("click", e => {
    const b = e.target.closest("button");
    if (b) { store.set("ap-sort", b.dataset.sort); show(b.dataset.sort); }
  });
  show(store.get("ap-sort") === "category" ? "category" : "updated");
}

async function renderProject() {
  const all = await load();
  const slug = new URLSearchParams(location.search).get("p");
  const i = Math.max(0, all.findIndex(p => p.slug === slug)), p = all[i];
  const prev = all[(i - 1 + all.length) % all.length], next = all[(i + 1) % all.length];
  const params = p.params || [];
  let seed = Math.floor(Math.random() * 1e9), pinned = {};
  const query = () => "?" + new URLSearchParams({ seed, ...pinned });
  const src = p.url || `p/${p.slug}/${p.entry}` + (params.length ? query() : "");
  const again = p.url ? "reload" : p.cat === "art" ? "redraw" : "restart";
  document.title = `${p.title} — Jens's Abandoned tech demos`;
  document.getElementById("navs").innerHTML =
    `<a class="pill" href="project.html?p=${prev.slug}" aria-label="Previous: ${esc(prev.title)}">←</a>
     <a class="pill" href="project.html?p=${next.slug}" aria-label="Next: ${esc(next.title)}">→</a>`;
  const [y, m, d] = (p.date || "").split("-");
  const month = p.date ? new Date(+y, +m - 1, +d).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" }) : "";
  const keys = (p.keys || []).map(([k, what]) => `<dt><kbd>${esc(k)}</kbd></dt><dd>${esc(what)}</dd>`).join("");
  document.getElementById("project").classList.toggle("wide", !!p.wide);
  document.getElementById("project").innerHTML = `
    <div class="stage" id="stage" style="--c:var(--${p.cat})">
      <div class="bar">
        <button class="mini back" id="exit" type="button">← back</button>
        <span class="path">${p.url ? esc(host(p.url)) + " — live" : "~/" + esc(p.slug) + " — running"}</span>
        <button class="mini" id="again" type="button">↻ ${again}</button>
        <button class="mini enter" id="enter" type="button">full screen ⤢</button>
      </div>
      <div class="view" id="view"><iframe id="frame" src="${src}" title="${esc(p.title)}, running live" allow="fullscreen; autoplay; clipboard-write"></iframe></div>
    </div>
    <div class="side" style="--c:var(--${p.cat})">
      <span class="tag">${CATS[p.cat]}</span>
      <h1>${esc(p.title)}</h1>
      <p>${esc(p.blurb)}</p>
      <dl class="stats">${p.url ? `
        <dt>status</dt><dd class="idle"><i class="pulse"></i>live</dd>
        <dt>address</dt><dd><a class="u" href="${esc(p.url)}" target="_blank" rel="noopener">${esc(host(p.url))}</a></dd>
        ${month ? `<dt>last touched</dt><dd>${month}</dd>` : ""}` : `
        <dt>last touched</dt><dd>${month}</dd>
        <dt>idle for</dt><dd class="idle">${idle(p.date)}</dd>
        <dt>size</dt><dd>${p.files} file${p.files === 1 ? "" : "s"} · ${p.lines.toLocaleString("en")} lines</dd>`}
        ${p.stack ? `<dt>built with</dt><dd>${esc(p.stack.join(", "))}</dd>` : ""}
      </dl>
      ${params.length ? `<div class="tweak" id="tweak">
        <div class="tweak-head"><small>tweak · same seed, your values</small><button class="mini" id="reset" type="button" hidden>reset</button></div>
        ${params.map(t => `<label class="knob" data-k="${t.k}"><span>${esc(t.label)}</span>
          <input type="range" min="${t.min}" max="${t.max}" step="${t.step}" value="${t.min}"><output>–</output></label>`).join("")}
        <small class="seed">seed <span id="seed">${seed}</span> · ${again} picks a new one</small>
      </div>` : ""}
      ${keys ? `<div class="keys"><small>controls · click the sketch first</small><dl>${keys}</dl></div>` : ""}
      ${p.note ? `<div class="note"><small>note to self</small><span>${esc(p.note)}</span></div>` : ""}
      ${p.url ? `<a class="cta" href="${esc(p.url)}" target="_blank" rel="noopener">open ${esc(host(p.url))} ↗</a>` : ""}
      ${p.repo ? `<a class="${p.url ? "src" : "cta"}" href="https://github.com/0xJensMalm/${encodeURIComponent(p.repo)}" target="_blank" rel="noopener">view source on GitHub</a>` : ""}
    </div>`;

  const stage = document.getElementById("stage"), view = document.getElementById("view"), frame = document.getElementById("frame");

  // Size the frame: projects with a design size render at that size and are scaled down to fit,
  // so side panels and sliders are never cut off.
  function fit() {
    const full = stage.classList.contains("full");
    const W = view.clientWidth;
    const H = full ? view.clientHeight : p.wide ? Math.max(520, Math.min(innerHeight - 170, 900))
      : Math.max(460, Math.min(innerHeight - 190, Math.round(W * 0.8), 900));
    view.style.height = full ? "" : H + "px";
    const f = p.fit;
    if (!f) { Object.assign(frame.style, { width: "100%", height: "100%", transform: "", left: "", top: "" }); return; }
    const s = Math.min(1, W / f.w, H / f.h);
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
    frame.src = `p/${p.slug}/${p.entry}` + query();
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

  // Full screen: an in-page mode with a back button (plus the browser's real full screen where allowed).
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
    if (pushed) { pushed = false; history.back(); } else { try { history.replaceState(null, "", location.pathname + location.search); } catch (e) {} }
    setFull(false);
  }
  document.getElementById("exit").addEventListener("click", leave);
  addEventListener("hashchange", () => { const on = location.hash === "#full"; if (on !== stage.classList.contains("full")) { if (!on) pushed = false; setFull(on); } });
  addEventListener("keydown", e => { if (e.key === "Escape" && stage.classList.contains("full")) leave(); });
  document.addEventListener("fullscreenchange", () => { if (!document.fullscreenElement && stage.classList.contains("full")) leave(); });
  if (location.hash === "#full") setFull(true);
  fit();
}

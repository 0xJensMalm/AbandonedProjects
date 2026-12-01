// Abandoned Projects — shared script (index + project page)
const THEMES = {
  daylight: ["#EEF3F8", "#2B59C3"], mint: ["#EAF5EF", "#1F7A52"], peach: ["#FBF1EA", "#B83D0B"],
  lilac: ["#F2EFFB", "#5B40BC"], paper: ["#F4F1E8", "#7A4E1D"], fog: ["#EEEEEC", "#1F1F1E"],
};
const CATS = { live: "live sites", art: "generative art", sim: "simulations", game: "games & toys", tool: "tools" };

function store(get, val) {
  try { return get ? localStorage.getItem("ap-theme") : localStorage.setItem("ap-theme", val); } catch (e) { return null; }
}
function applyTheme(name) {
  if (!THEMES[name]) name = "daylight";
  document.documentElement.dataset.theme = name;
  document.querySelectorAll(".swatch").forEach(b => b.setAttribute("aria-pressed", b.dataset.theme === name));
  store(false, name);
}
function themePicker(el) {
  el.innerHTML = '<span>theme</span>' + Object.entries(THEMES).map(([k, [bg, ac]]) =>
    `<button class="swatch" data-theme="${k}" aria-label="${k} theme" title="${k}" style="--sw-bg:${bg};--sw-accent:${ac}"></button>`).join("");
  el.addEventListener("click", e => { const b = e.target.closest(".swatch"); if (b) applyTheme(b.dataset.theme); });
  applyTheme(store(true) || "daylight");
}

const esc = s => String(s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
function idle(date, long) {
  const [y, m] = date.split("-").map(Number), now = new Date();
  const t = Math.max(0, (now.getFullYear() - y) * 12 + (now.getMonth() + 1 - m));
  const yy = Math.floor(t / 12), mm = t % 12;
  if (long) return [yy && `${yy} year${yy > 1 ? "s" : ""}`, mm && `${mm} month${mm > 1 ? "s" : ""}`].filter(Boolean).join(", ") || "under a month";
  return (yy ? yy + "y " : "") + mm + "m";
}
const load = () => fetch("projects.json").then(r => r.json());
const host = url => new URL(url).host;

async function renderIndex() {
  const all = await load();
  const cats = document.getElementById("cats"), groups = document.getElementById("groups");
  document.getElementById("count").textContent = all.filter(p => !p.url).length;
  document.getElementById("live").textContent = all.filter(p => p.url).length;
  cats.innerHTML = Object.entries(CATS).map(([k, label]) =>
    `<a href="#${k}" style="--c:var(--${k})">${label} <span>${all.filter(p => p.cat === k).length}</span></a>`).join("");
  groups.innerHTML = Object.entries(CATS).map(([k, label]) => {
    const list = all.filter(p => p.cat === k);
    return `<section class="group" id="${k}" style="--c:var(--${k})">
      <div class="group-head"><h2>${label}</h2><span class="rule"></span><span>${list.length} window${list.length > 1 ? "s" : ""}</span></div>
      <div class="grid">${list.map(p => `
        <a class="win" href="project.html?p=${p.slug}" title="${esc(p.title)}: ${esc(p.blurb)}">
          <div class="bar"><span class="dot"></span><span class="dot"></span>
            <span class="path">${p.url ? esc(host(p.url)) : "~/" + esc(p.slug)}</span>
            <small class="age">${p.url ? '<i class="pulse"></i>live' : p.date.slice(0, 4) + " · " + idle(p.date)}</small></div>
          <div class="shot"><img src="thumbs/${p.slug}.webp" alt="Screenshot of ${esc(p.title)}" loading="lazy" width="640" height="640"></div>
        </a>`).join("")}</div></section>`;
  }).join("");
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
  document.title = `${p.title} — Abandoned Projects`;
  document.getElementById("navs").innerHTML =
    `<a class="pill" href="project.html?p=${prev.slug}" aria-label="Previous: ${esc(prev.title)}">←</a>
     <a class="pill" href="project.html?p=${next.slug}" aria-label="Next: ${esc(next.title)}">→</a>`;
  const [y, m, d] = (p.date || "").split("-");
  const month = p.date ? new Date(+y, +m - 1, +d).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" }) : "";
  const keys = (p.keys || []).map(([k, what]) => `<dt><kbd>${esc(k)}</kbd></dt><dd>${esc(what)}</dd>`).join("");
  document.getElementById("project").innerHTML = `
    <div class="stage" id="stage" style="--c:var(--${p.cat})">
      <div class="bar">
        <button class="mini back" id="exit" type="button">← back</button>
        <span class="dot"></span><span class="dot"></span>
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
        <dt>idle for</dt><dd class="idle">${idle(p.date, true)}</dd>
        <dt>size</dt><dd>${p.files} files · ${p.lines.toLocaleString("en")} lines</dd>`}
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
    const H = full ? view.clientHeight : Math.max(460, Math.min(innerHeight - 190, Math.round(W * 0.8), 900));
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

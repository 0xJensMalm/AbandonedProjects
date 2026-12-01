// Abandoned Projects — shared script (index + project page)
const THEMES = {
  daylight: ["#EEF3F8", "#2B59C3"], mint: ["#EAF5EF", "#1F7A52"], peach: ["#FBF1EA", "#B83D0B"],
  lilac: ["#F2EFFB", "#5B40BC"], paper: ["#F4F1E8", "#7A4E1D"], fog: ["#EEEEEC", "#1F1F1E"],
};
const CATS = { art: "generative art", sim: "simulations", game: "games & toys", tool: "tools" };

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

async function renderIndex() {
  const all = await load();
  const cats = document.getElementById("cats"), groups = document.getElementById("groups");
  document.getElementById("count").textContent = all.length;
  cats.innerHTML = Object.entries(CATS).map(([k, label]) =>
    `<a href="#${k}" style="--c:var(--${k})">${label} <span>${all.filter(p => p.cat === k).length}</span></a>`).join("");
  groups.innerHTML = Object.entries(CATS).map(([k, label]) => {
    const list = all.filter(p => p.cat === k);
    return `<section class="group" id="${k}" style="--c:var(--${k})">
      <div class="group-head"><h2>${label}</h2><span class="rule"></span><span>${list.length} window${list.length > 1 ? "s" : ""}</span></div>
      <div class="grid">${list.map(p => `
        <a class="win" href="project.html?p=${p.slug}" title="${esc(p.blurb)}">
          <div class="bar"><span class="dot"></span><span class="dot"></span><span class="path">~/${esc(p.slug)}</span></div>
          <div class="shot"><img src="thumbs/${p.slug}.webp" alt="Screenshot of ${esc(p.title)}" loading="lazy" width="640" height="640"></div>
          <div class="meta"><b>${esc(p.title)}</b><small>${p.date.slice(0, 4)} · idle ${idle(p.date)}</small></div>
        </a>`).join("")}</div></section>`;
  }).join("");
}

async function renderProject() {
  const all = await load();
  const slug = new URLSearchParams(location.search).get("p");
  const i = Math.max(0, all.findIndex(p => p.slug === slug)), p = all[i];
  const prev = all[(i - 1 + all.length) % all.length], next = all[(i + 1) % all.length];
  const src = `p/${p.slug}/${p.entry}`;
  document.title = `${p.title} — Abandoned Projects`;
  document.getElementById("navs").innerHTML =
    `<a class="pill" href="project.html?p=${prev.slug}" aria-label="Previous: ${esc(prev.title)}">←</a>
     <a class="pill" href="project.html?p=${next.slug}" aria-label="Next: ${esc(next.title)}">→</a>`;
  const [y, m, d] = p.date.split("-");
  const month = new Date(+y, +m - 1, +d).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
  document.getElementById("project").innerHTML = `
    <div class="stage" style="--c:var(--${p.cat})">
      <div class="bar"><span class="dot"></span><span class="dot"></span><span class="path">~/${esc(p.slug)} — running</span>
        <a class="mini" href="${src}" target="_blank" rel="noopener">full screen ↗</a></div>
      <iframe src="${src}" title="${esc(p.title)}, running live" allow="fullscreen; autoplay; clipboard-write"></iframe>
    </div>
    <div class="side" style="--c:var(--${p.cat})">
      <span class="tag">${CATS[p.cat]}</span>
      <h1>${esc(p.title)}</h1>
      <p>${esc(p.blurb)}</p>
      <dl class="stats">
        <dt>last touched</dt><dd>${month}</dd>
        <dt>idle for</dt><dd class="idle">${idle(p.date, true)}</dd>
        <dt>size</dt><dd>${p.files} files · ${p.lines.toLocaleString("en")} lines</dd>
        <dt>built with</dt><dd>${esc(p.stack.join(", "))}</dd>
      </dl>
      ${p.note ? `<div class="note"><small>note to self</small><span>${esc(p.note)}</span></div>` : ""}
      <a class="cta" href="https://github.com/0xJensMalm/${encodeURIComponent(p.repo)}" target="_blank" rel="noopener">view source on GitHub</a>
    </div>`;
}

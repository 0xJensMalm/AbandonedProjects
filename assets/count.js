// The shared script for every project: visits, what people do, and the coffee button.
//   A demo in the museum:    <script src="/assets/count.js" data-project="slug"></script>
//   A project of its own:    <script src="https://techdemos.app/assets/count.js" data-project="name"></script>
//                            and its address in SITES in tools/counter.js
//   track("build")           a step someone took. Each is noted once per visit, in order. "preset:mud" adds a detail
//                            and "steps" and "goals" in projects.json put them on the stats page
//   <a data-coffee hidden>   becomes the coffee button. thank(element) adds a small coffee link after a line, once per visit
// No cookies, nothing is kept on the device, and the address is never stored: the counter is tools/counter.js.
// Nothing is sent for visitors who ask not to be tracked. Without the counter everything else works as before.
window.COUNTER = "https://api.techdemos.app";
window.COFFEE = "https://ko-fi.com/jensmalm"; // empty hides every coffee button
(() => {
  const project = document.currentScript && document.currentScript.dataset.project;
  // A demo in a frame shares the visit of the page around it.
  let outer = null;
  try { if (project && parent !== window && parent.countVisit) outer = parent; } catch (e) {}
  const steps = [];
  const track = window.track = s => {
    if (outer) { if (outer.track) outer.track(s); return; }
    for (const x of s.includes(":") ? [s.split(":")[0], s] : [s]) if (!steps.includes(x) && JSON.stringify(steps).length + x.length < 340) steps.push(x);
  };
  if (project) track("open");

  window.countVisit = (page, via) => {
    let off = false;
    try { off = localStorage.getItem("ap-uncounted") === "1"; } catch (e) {}
    const home = /^(www\.)?techdemos\.app$/.test(location.hostname), own = project && location.protocol === "https:" && !/(^|\.)(github\.io|claudeusercontent\.com)$/.test(location.hostname);
    if (off || !(home || own) || navigator.globalPrivacyControl || navigator.doNotTrack === "1") return;
    let ref = "";
    try { ref = new URL(document.referrer).hostname; } catch (e) {}
    if (ref === location.hostname || /(^|\.)techdemos\.app$/.test(ref)) ref = "";
    const i = Array.from(crypto.getRandomValues(new Uint8Array(6)), b => b.toString(16).padStart(2, "0")).join(""), d = new Date().toISOString().slice(0, 10);
    let sent = 0;
    const send = s => { navigator.sendBeacon(COUNTER + "/v", JSON.stringify({ p: page, a: via || "museum", r: ref, m: matchMedia("(pointer: coarse)").matches ? 1 : 0, ...(s && { s }), ...(steps.length && { i, d, e: steps }) })); sent = steps.length; };
    send();
    let since = document.hidden ? 0 : Date.now();
    const pause = () => {
      const s = since ? Math.round((Date.now() - since) / 1000) : 0;
      since = 0;
      if (s > 1 || steps.length > sent) send(Math.max(1, s));
    };
    document.addEventListener("visibilitychange", () => { if (document.hidden) pause(); else since = Date.now(); });
  };
  addEventListener("error", e => { if (e.message && !/ResizeObserver/.test(e.message)) track("error"); });

  // Opened by itself: a link with something in it was made by another visitor.
  if (project && !outer) countVisit(project, location.hash.length > 1 ? "shared" : "link");

  const link = a => { a.href = COFFEE; a.target = "_blank"; a.rel = "noopener"; a.addEventListener("click", () => track("coffee")); return a; };
  let thanked = !COFFEE;
  window.thank = el => {
    if (thanked || !el) return;
    thanked = true;
    el.append(" Enjoying this? ", Object.assign(link(document.createElement("a")), { textContent: "Buy me a coffee" }));
  };
  const show = () => { if (COFFEE) document.querySelectorAll("[data-coffee]").forEach(a => { link(a).hidden = false; }); };
  if (document.readyState === "loading") addEventListener("DOMContentLoaded", show); else show();
})();

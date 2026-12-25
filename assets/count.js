// Counts a visit to a page and the time spent on it, for /stats. No cookies, and the address is never stored:
// the counter is tools/counter.js. Nothing is sent for visitors who ask not to be tracked.
const COUNTER = "https://api.techdemos.app";
window.countVisit = function (page, via) {
  let off = false;
  try { off = localStorage.getItem("ap-uncounted") === "1"; } catch (e) {}
  if (off || !/^(www\.)?techdemos\.app$/.test(location.hostname) || navigator.globalPrivacyControl || navigator.doNotTrack === "1") return;
  let ref = "";
  try { ref = new URL(document.referrer).hostname; } catch (e) {}
  if (/(^|\.)techdemos\.app$/.test(ref)) ref = "";
  const send = more => navigator.sendBeacon(COUNTER + "/v", JSON.stringify({ p: page, a: via || "museum", r: ref, m: matchMedia("(pointer: coarse)").matches ? 1 : 0, ...more }));
  send();
  let since = document.hidden ? 0 : Date.now();
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden) { since = Date.now(); return; }
    const s = since ? Math.round((Date.now() - since) / 1000) : 0;
    since = 0;
    if (s > 1) send({ s });
  });
};

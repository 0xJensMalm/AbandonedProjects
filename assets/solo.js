// One demo alone, filling the window: the page behind a shared link such as techdemos.app/eyeballs.
function solo(p) {
  const frame = document.getElementById("frame");
  document.title = p.title;
  frame.title = p.title;
  const fit = () => {
    const f = p.fit, W = innerWidth, H = innerHeight;
    if (!f) return;
    const s = Math.min(f.mode === "fixed" ? 2 : 1, W / f.w, H / f.h);
    const w = f.mode === "fixed" ? f.w : W / s, h = f.mode === "fixed" ? f.h : H / s;
    Object.assign(frame.style, { width: w + "px", height: h + "px", transform: `scale(${s})`, left: Math.max(0, (W - w * s) / 2) + "px", top: Math.max(0, (H - h * s) / 2) + "px" });
  };
  addEventListener("resize", fit);
  fit();
  frame.addEventListener("load", () => {
    if (!frame.getAttribute("src")) return;
    document.body.classList.add("ready");
    try {
      const d = frame.contentDocument.documentElement, x = d.scrollWidth - d.clientWidth, y = d.scrollHeight - d.clientHeight;
      if ((x > 0 || y > 0) && x <= 24 && y <= 24) d.style.overflow = "hidden";
    } catch (e) {}
    frame.focus({ preventScroll: true });
    if (p.startKey) setTimeout(() => {
      try {
        const w = frame.contentWindow, d = frame.contentDocument, code = p.startKey.toUpperCase().charCodeAt(0);
        for (const type of ["keydown", "keyup"]) {
          const ev = new w.KeyboardEvent(type, { key: p.startKey, code: "Key" + p.startKey.toUpperCase(), bubbles: true });
          for (const k of ["keyCode", "which"]) Object.defineProperty(ev, k, { get: () => code });
          (d.activeElement || d.body || d).dispatchEvent(ev);
        }
      } catch (e) {}
    }, 700);
  });
  frame.src = `/p/${p.slug}/${p.entry}`;
  countVisit(p.slug, "link");
}

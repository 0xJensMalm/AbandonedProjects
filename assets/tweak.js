// Abandoned Projects: sliders for the generative pieces.
// Load this before anything else on a piece's page.
// - ?seed=N makes Math.random a seeded generator (p5's random() and noise() and the fxhash
//   snippet all draw from it), so the same seed draws the same piece while sliders change.
// - P(name, fallback) returns ?name=value from the URL, or the fallback. The value it used is
//   kept in window.__tweak, which the museum page reads to place its sliders.
// Opened on its own, without a query, a piece runs exactly as before.
(function () {
  var q = new URLSearchParams(location.search);
  var used = (window.__tweak = {});
  var seed = parseInt(q.get("seed"), 10);
  if (seed >= 0) {
    var a = seed >>> 0; // mulberry32
    Math.random = function () {
      a = (a + 0x6d2b79f5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  window.P = function (name, fallback) {
    var v = q.get(name);
    v = v === null || v === "" || isNaN(+v) ? fallback : +v;
    used[name] = v;
    return v;
  };
})();

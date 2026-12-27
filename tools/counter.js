// Visit counter for techdemos.app: a Cloudflare Worker with a D1 database bound as DB, served at api.techdemos.app.
// It keeps daily totals, and for projects that follow their steps (assets/count.js) one anonymous row per visit.
// IP addresses are never stored: a visitor is counted once a day through a hash with a random salt that is
// thrown away the next day. A visit's id is made up by the page, lives only as long as the page, and says nothing about who it is.
// Sites that may count here. Add the address of a project that lives somewhere else.
const SITES = ["https://techdemos.app", "https://www.techdemos.app"];
const VIAS = ["museum", "link", "shared"], KEEP = 400; // days a visit is kept
const text = (v, n) => String(v || "").slice(0, n);
const hex = async s => [...new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s)))].slice(0, 12).map(b => b.toString(16).padStart(2, "0")).join("");
const TABLES = [
  "CREATE TABLE IF NOT EXISTS hits (day TEXT, page TEXT, via TEXT, country TEXT, city TEXT, ref TEXT, device TEXT, views INT, secs INT, PRIMARY KEY (day, page, via, country, city, ref, device)) WITHOUT ROWID",
  "CREATE TABLE IF NOT EXISTS seen (day TEXT, who TEXT, n INT, PRIMARY KEY (day, who)) WITHOUT ROWID",
  "CREATE TABLE IF NOT EXISTS visitors (day TEXT PRIMARY KEY, n INT)",
  "CREATE TABLE IF NOT EXISTS salt (day TEXT PRIMARY KEY, v TEXT)",
  "CREATE TABLE IF NOT EXISTS visits (page TEXT, day TEXT, id TEXT, via TEXT, country TEXT, ref TEXT, device TEXT, secs INT, steps TEXT, PRIMARY KEY (page, day, id)) WITHOUT ROWID",
];
const back = (day, n) => new Date(Date.parse(day) - n * 864e5).toISOString().slice(0, 10);
const tables = env => env.DB.batch(TABLES.map(t => env.DB.prepare(t)));
const STEP = /^[a-z0-9]{1,16}(:[a-z0-9_-]{1,16})?$/;
export default {
  async fetch(req, env) {
    const url = new URL(req.url), origin = req.headers.get("Origin") || "", day = new Date().toISOString().slice(0, 10);
    const cors = { "Access-Control-Allow-Origin": "*" };
    if (req.method === "POST" && url.pathname === "/v") {
      const ua = req.headers.get("User-Agent") || "", cf = req.cf || {};
      if (!SITES.includes(origin) || /bot|crawl|spider|headless|preview|lighthouse/i.test(ua)) return new Response(null, { status: 204, headers: cors });
      let b;
      try { b = JSON.parse((await req.text()).slice(0, 600)); } catch { return new Response(null, { status: 400, headers: cors }); }
      const page = text(b.p, 40), via = VIAS.includes(b.a) ? b.a : "museum";
      if (!/^[a-z0-9-]+$/.test(page)) return new Response(null, { status: 400, headers: cors });
      const save = async () => {
        const secs = Math.max(0, Math.min(1800, Math.round(+b.s || 0))), view = secs ? 0 : 1;
        const fresh = await env.DB.prepare("INSERT OR IGNORE INTO salt VALUES (?, ?)").bind(day, crypto.randomUUID()).run();
        if (fresh.meta.changes) await env.DB.batch([...["seen", "salt"].map(t => env.DB.prepare(`DELETE FROM ${t} WHERE day < ?`).bind(day)), env.DB.prepare("DELETE FROM visits WHERE day < ?").bind(back(day, KEEP))]);
        const salt = await env.DB.prepare("SELECT v FROM salt WHERE day = ?").bind(day).first("v");
        const who = await hex(salt + (req.headers.get("CF-Connecting-IP") || "") + ua);
        const n = await env.DB.prepare("INSERT INTO seen VALUES (?, ?, 1) ON CONFLICT DO UPDATE SET n = n + 1 RETURNING n").bind(day, who).first("n");
        if (n > 600) return;
        if (n === 1) await env.DB.prepare("INSERT INTO visitors VALUES (?, 1) ON CONFLICT DO UPDATE SET n = n + 1").bind(day).run();
        const ref = /^[a-z0-9.-]{3,60}$/.test(b.r || "") ? b.r.replace(/^www\./, "") : "";
        const work = [env.DB.prepare("INSERT INTO hits VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?) ON CONFLICT DO UPDATE SET views = views + excluded.views, secs = secs + excluded.secs")
          .bind(day, page, via, text(cf.country, 2), text(cf.city, 60), ref, b.m ? "phone" : "computer", view, secs)];
        // The visit itself: how long, and the steps in the order they were first taken. It stays on the day it began.
        if (/^[a-z0-9]{8,16}$/.test(b.i || "") && Array.isArray(b.e)) {
          const steps = [...new Set(b.e.filter(e => typeof e === "string" && STEP.test(e)))].slice(0, 60), began = b.d === back(day, 1) ? b.d : day;
          work.push(env.DB.prepare("INSERT INTO visits VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?) ON CONFLICT DO UPDATE SET secs = secs + excluded.secs, steps = excluded.steps")
            .bind(page, began, b.i, via, text(cf.country, 2), ref, b.m ? "phone" : "computer", secs, JSON.stringify(steps)));
        }
        await env.DB.batch(work);
      };
      try { await save(); } catch (e) { if (!/no such table/.test(e.message)) throw e; await tables(env); await save(); }
      return new Response(null, { status: 204, headers: cors });
    }
    if (req.method === "GET" && url.pathname === "/stats") {
      const days = Math.min(3650, Math.max(1, parseInt(url.searchParams.get("days")) || 3650));
      const from = new Date(Date.now() - (days - 1) * 864e5).toISOString().slice(0, 10);
      const by = (col, limit) => `SELECT ${col}, SUM(views) views, SUM(secs) secs FROM hits WHERE day >= ?1 GROUP BY ${col} ORDER BY views DESC LIMIT ${limit}`;
      const q = { days: by("day", 4000), pages: by("page", 200), countries: by("country", 250), cities: by("country, city", 25), refs: by("ref", 15), via: by("via", 5), devices: by("device", 5), visitors: "SELECT day, n FROM visitors WHERE day >= ?1 ORDER BY day" };
      await tables(env);
      const r = await env.DB.batch(Object.values(q).map(s => env.DB.prepare(s).bind(from)));
      return Response.json({ from, today: day, ...Object.fromEntries(Object.keys(q).map((k, i) => [k, r[i].results])) }, { headers: { ...cors, "Cache-Control": "public, max-age=60" } });
    }
    // What people do in one project: /steps?page=slug&days=30&any=preset.build&any=share.film
    // `any` counts the visits that took at least one of the steps listed.
    if (req.method === "GET" && url.pathname === "/steps") {
      const page = url.searchParams.get("page") || "", days = Math.min(KEEP, Math.max(1, parseInt(url.searchParams.get("days")) || KEEP)), from = back(day, days - 1);
      const any = url.searchParams.getAll("any").slice(0, 6).map(a => a.split(".").slice(0, 8));
      if (!/^[a-z0-9-]{1,40}$/.test(page) || !any.flat().every(e => STEP.test(e))) return new Response(null, { status: 400, headers: cors });
      const where = "FROM visits WHERE page = ?1 AND day >= ?2", q = s => env.DB.prepare(s);
      const work = () => env.DB.batch([
        q(`SELECT COUNT(*) n ${where}`).bind(page, from),
        q(`SELECT secs ${where} ORDER BY secs LIMIT 1 OFFSET (SELECT COUNT(*) / 2 ${where})`).bind(page, from),
        q(`SELECT e.value step, COUNT(*) n FROM visits, json_each(visits.steps) e WHERE page = ?1 AND day >= ?2 GROUP BY step ORDER BY n DESC, step LIMIT 100`).bind(page, from),
        ...any.map(a => q(`SELECT COUNT(*) n ${where} AND EXISTS (SELECT 1 FROM json_each(visits.steps) WHERE value IN (${a.map((_, i) => "?" + (i + 3)).join()}))`).bind(page, from, ...a)),
      ]);
      const r = await work().catch(async e => { if (!/no such table/.test(e.message)) throw e; await tables(env); return work(); });
      return Response.json({ from, today: day, visits: r[0].results[0].n, median: r[1].results[0]?.secs || 0, steps: r[2].results, any: r.slice(3).map(x => x.results[0].n) }, { headers: { ...cors, "Cache-Control": "public, max-age=60" } });
    }
    return new Response("techdemos.app visit counter", { status: 404, headers: cors });
  },
};

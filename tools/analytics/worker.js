// analytics.techdemos.app: the numbers, for Jens only. Signs in with Google and lets in the address in OWNER_EMAIL, nobody else.
// It only reads: STATS is filled by ../counter.js, CLEARING by the playtest receiver of the game The Clearing.
const DAYS = 30, KEEP = 400; // days a sign-in lasts, and days the counter keeps a visit
const NEEDS = ["GOOGLE_CLIENT_ID", "GOOGLE_CLIENT_SECRET", "OWNER_EMAIL"];
const SAFE = {
  "Content-Security-Policy": "default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; img-src 'self' https://techdemos.app; connect-src 'self' https://techdemos.app; form-action 'self'; frame-ancestors 'none'; base-uri 'none'",
  "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff", "Referrer-Policy": "no-referrer", "X-Robots-Tag": "noindex",
  "Strict-Transport-Security": "max-age=31536000",
};

// ---- Who is asking ----
const enc = new TextEncoder();
const b64 = bytes => btoa(String.fromCharCode(...new Uint8Array(bytes))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const unb64 = s => Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/")), c => c.charCodeAt(0));
const random = () => b64(crypto.getRandomValues(new Uint8Array(24)));
const key = env => crypto.subtle.importKey("raw", enc.encode("cookies:" + env.GOOGLE_CLIENT_SECRET), { name: "HMAC", hash: "SHA-256" }, false, ["sign", "verify"]);
// A cookie holds what it says, when it ends and what it is for, signed so that nobody else can make one.
const seal = async (env, use, data, secs) => {
  const body = b64(enc.encode(JSON.stringify({ ...data, use, end: Date.now() + secs * 1000 })));
  return body + "." + b64(await crypto.subtle.sign("HMAC", await key(env), enc.encode(body)));
};
const unseal = async (env, use, value) => {
  try {
    const [body, sig] = value.split(".");
    if (!await crypto.subtle.verify("HMAC", await key(env), unb64(sig), enc.encode(body))) return null;
    const data = JSON.parse(new TextDecoder().decode(unb64(body)));
    return data.use === use && data.end > Date.now() ? data : null;
  } catch { return null; }
};
const cookie = (req, name) => (req.headers.get("Cookie") || "").split(/;\s*/).find(c => c.startsWith(name + "="))?.slice(name.length + 1) || "";
const setCookie = (name, value, secs) => `${name}=${value}; Path=/; Max-Age=${secs}; Secure; HttpOnly; SameSite=Lax`;
const same = (a, b) => typeof a === "string" && a.trim().toLowerCase() === b.trim().toLowerCase();
const go = (to, cookies = []) => {
  const h = new Headers({ ...SAFE, Location: to });
  cookies.forEach(c => h.append("Set-Cookie", c));
  return new Response(null, { status: 302, headers: h });
};

async function login(env, url) {
  const state = random(), nonce = random(), to = new URL("https://accounts.google.com/o/oauth2/v2/auth");
  to.search = new URLSearchParams({ client_id: env.GOOGLE_CLIENT_ID, redirect_uri: url.origin + "/callback", response_type: "code", scope: "openid email", state, nonce, prompt: "select_account" });
  return go(to.href, [setCookie("__Host-flow", await seal(env, "flow", { state, nonce }, 600), 600)]);
}

async function callback(req, env, url) {
  const flow = await unseal(env, "flow", cookie(req, "__Host-flow")), code = url.searchParams.get("code"), clear = setCookie("__Host-flow", "", 0);
  if (!flow || !code || url.searchParams.get("state") !== flow.state) return go("/?no=again", [clear]);
  const r = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    body: new URLSearchParams({ code, client_id: env.GOOGLE_CLIENT_ID, client_secret: env.GOOGLE_CLIENT_SECRET, redirect_uri: url.origin + "/callback", grant_type: "authorization_code" }),
  });
  if (!r.ok) return go("/?no=google", [clear]);
  // The token comes straight from Google over HTTPS, so what it says can be trusted once it is meant for this page and this sign-in.
  let who;
  try { who = JSON.parse(new TextDecoder().decode(unb64((await r.json()).id_token.split(".")[1]))); } catch { return go("/?no=google", [clear]); }
  if (!["https://accounts.google.com", "accounts.google.com"].includes(who.iss) || who.aud !== env.GOOGLE_CLIENT_ID || who.nonce !== flow.nonce || !(who.exp * 1000 > Date.now())) return go("/?no=google", [clear]);
  if (who.email_verified !== true || !same(who.email, env.OWNER_EMAIL)) return go("/?no=you", [clear]);
  return go("/", [clear, setCookie("__Host-session", await seal(env, "session", { email: who.email }, DAYS * 86400), DAYS * 86400)]);
}

const WHY = {
  you: "That Google account doesn't have access to this page.",
  google: "Google didn't confirm the sign-in. Check that the client ID and the client secret in Cloudflare are the right ones, then try again.",
  again: "The sign-in took too long or was interrupted. Try again.",
};
const door = (title, text, button) => new Response(`<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Analytics | techdemos.app</title><link href="https://fonts.googleapis.com/css2?family=DM+Mono:wght@400;500&display=swap" rel="stylesheet">
<style>body{margin:0;min-height:100vh;display:grid;place-items:center;background:#173F8A;color:#F0F5FF;font:16px/1.6 "DM Mono",ui-monospace,monospace}main{padding:32px 24px;max-width:36em}h1{font-size:26px;font-weight:500;margin:0 0 8px}p{margin:0 0 26px;color:#B9CBF2}a{display:inline-block;padding:12px 20px;background:#FFD95A;color:#122F66;text-decoration:none;font-weight:500}a:focus-visible{outline:2px solid #F0F5FF;outline-offset:3px}</style>
<main><h1>${title}</h1><p>${text}</p>${button ? `<a href="/login">Sign in with Google</a>` : ""}</main></html>`, { status: button ? 401 : 503, headers: { ...SAFE, "Content-Type": "text/html; charset=utf-8" } });

// ---- The numbers ----
const json = (body, status = 200) => new Response(typeof body === "string" ? body : JSON.stringify(body), { status, headers: { ...SAFE, "Content-Type": "application/json" } });
const back = n => new Date(Date.now() - n * 864e5).toISOString().slice(0, 10);

async function traffic(db, days, page) {
  const from = back(days - 1), before = back(days * 2 - 1), has = "day >= ?1 AND (?2 = '' OR page = ?2)";
  const by = (cols, limit) => db.prepare(`SELECT ${cols}, SUM(views) views, SUM(secs) secs FROM hits WHERE ${has} GROUP BY ${cols} ORDER BY views DESC, secs DESC LIMIT ${limit}`).bind(from, page);
  const q = {
    days: by("day", 4000), refs: by("ref", 40), countries: by("country", 250), cities: by("country, city", 40), devices: by("device", 5), via: by("via", 5),
    pages: db.prepare("SELECT page, SUM(views) views, SUM(secs) secs, MAX(day) last FROM hits WHERE day >= ?1 GROUP BY page ORDER BY views DESC, secs DESC LIMIT 300").bind(from),
    visitors: db.prepare("SELECT day, n FROM visitors WHERE day >= ?1 ORDER BY day").bind(from),
    before: db.prepare("SELECT SUM(views) views, SUM(secs) secs FROM hits WHERE day >= ?1 AND day < ?3 AND (?2 = '' OR page = ?2)").bind(before, page, from),
    visitorsBefore: db.prepare("SELECT SUM(n) n FROM visitors WHERE day >= ?1 AND day < ?2").bind(before, from),
    first: db.prepare("SELECT MIN(day) day FROM hits"),
    followed: db.prepare("SELECT DISTINCT page FROM visits"),
  };
  const r = await db.batch(Object.values(q)), out = Object.fromEntries(Object.keys(q).map((k, i) => [k, r[i].results]));
  return json({ ...out, from, today: back(0), beforeFrom: before, before: { ...out.before[0], n: out.visitorsBefore[0].n }, visitorsBefore: undefined, first: out.first[0].day, followed: out.followed.map(f => f.page) });
}

const MOST = 5000;
async function game(db, days, page) {
  const { results } = await db.prepare("SELECT day, via, country, ref, device, secs, steps FROM visits WHERE page = ? AND day >= ? ORDER BY day DESC, id LIMIT ?").bind(page, back(days - 1), MOST).all();
  return json({ from: back(days - 1), today: back(0), cut: results.length === MOST, visits: results.map(v => ({ ...v, steps: JSON.parse(v.steps || "[]") })) });
}

// The Clearing. The database puts the JSON together, so that the Worker has little to do.
const WANT = "'opened','opening','new game','goes on','where','built','step','day','left'", LOT = 40;
async function players(db, at) {
  const { results } = await db.prepare(`SELECT json_object('id', p.id, 'first', p.first, 'last', p.last, 'build', p.build, 'sits', p.sits, 'secs', p.secs, 't', p.t, 'ev', json((
    SELECT json_group_array(json(v.value)) FROM packs k, json_each(k.notes) v WHERE k.player = p.id AND json_extract(v.value, '$[3]') IN (${WANT})))) x
    FROM players p ORDER BY p.first DESC, p.id LIMIT ${LOT} OFFSET ?`).bind(at).all();
  return json(`{"more":${results.length === LOT},"players":[${results.map(r => r.x).join()}]}`);
}
// What players wrote with "Give feedback". It is kept apart from the players on purpose, so never try to match the two.
async function feedback(db) {
  const words = await db.prepare("SELECT day, words, email FROM feedback ORDER BY day DESC, id LIMIT 500").all().catch(e => { if (/no such table/.test(e.message)) return { results: [] }; throw e; });
  return json(words.results);
}
async function player(db, id) {
  const [packs, yard] = await db.batch([db.prepare("SELECT notes FROM packs WHERE player = ? ORDER BY n").bind(id), db.prepare("SELECT save FROM yards WHERE player = ? ORDER BY sit DESC LIMIT 1").bind(id)]);
  return json(`{"packs":[${packs.results.map(p => p.notes).join()}],"save":${yard.results[0]?.save || "null"}}`);
}

async function api(url, env) {
  const q = url.searchParams, days = Math.min(3650, Math.max(1, parseInt(q.get("days")) || 30)), page = q.get("page") || "";
  if (!/^[a-z0-9-]{0,40}$/.test(page)) return json({ error: "No such page" }, 400);
  if (url.pathname === "/api/traffic") return traffic(env.STATS, days, page);
  if (url.pathname === "/api/game") return game(env.STATS, Math.min(KEEP, days), page);
  if (url.pathname === "/api/players") return players(env.CLEARING, Math.max(0, parseInt(q.get("at")) || 0));
  if (url.pathname === "/api/feedback") return feedback(env.CLEARING);
  if (url.pathname === "/api/player") return /^[0-9a-f-]{36}$/.test(q.get("id") || "") ? player(env.CLEARING, q.get("id")) : json({ error: "No such player" }, 400);
  return json({ error: "Not found" }, 404);
}

export default {
  async fetch(req, env) {
    const url = new URL(req.url), missing = NEEDS.filter(n => !env[n]);
    if (missing.length) return door("Almost there", `Add ${missing.join(", ")} under Settings, Variables and Secrets for this Worker in Cloudflare.`);
    if (req.method === "POST" && url.pathname === "/logout") return req.headers.get("Origin") === url.origin ? go("/", [setCookie("__Host-session", "", 0)]) : json({ error: "No" }, 403);
    if (req.method !== "GET") return json({ error: "Only reading here" }, 405);
    if (url.pathname === "/login") return login(env, url);
    if (url.pathname === "/callback") return callback(req, env, url);
    const session = await unseal(env, "session", cookie(req, "__Host-session"));
    if (!session || !same(session.email, env.OWNER_EMAIL)) return url.pathname.startsWith("/api/") ? json({ error: "Signed out" }, 401) : door("techdemos.app analytics", WHY[url.searchParams.get("no")] || "Private. Only Jens can sign in.", true);
    if (url.pathname.startsWith("/api/")) {
      try { return await api(url, env); } catch (e) { return json({ error: /no such table/.test(e.message) ? "Nothing has been counted yet." : "The database didn't answer." }, 500); }
    }
    const file = await env.ASSETS.fetch(req), out = new Response(file.body, file);
    Object.entries(SAFE).forEach(([k, v]) => out.headers.set(k, v));
    return out;
  },
};

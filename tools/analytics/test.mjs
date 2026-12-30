// Who gets in, and who doesn't: node tools/analytics/test.mjs. Google and the databases are stand-ins.
import assert from "node:assert/strict";
import worker from "./worker.js";
const env = { GOOGLE_CLIENT_ID: "id", GOOGLE_CLIENT_SECRET: "secret", OWNER_EMAIL: "Owner@example.com", ASSETS: { fetch: async () => new Response("the page") } };
const at = "https://analytics.techdemos.app", ask = (path, o = {}, e = env) => worker.fetch(new Request(at + path, o), e);
const jar = r => r.headers.getSetCookie().map(c => c.split(";")[0]).filter(c => !c.endsWith("=")).join("; ");
async function signIn(change = {}, state) {
  const start = await ask("/login"), to = new URL(start.headers.get("Location"));
  const claims = { iss: "https://accounts.google.com", aud: "id", nonce: to.searchParams.get("nonce"), exp: Date.now() / 1000 + 3600, email: "owner@example.com", email_verified: true, ...change };
  globalThis.fetch = async () => Response.json({ id_token: "x." + Buffer.from(JSON.stringify(claims)).toString("base64url") + ".x" });
  return ask(`/callback?code=1&state=${state ?? to.searchParams.get("state")}`, { headers: { Cookie: jar(start) } });
}
assert.equal((await ask("/")).status, 401);
assert.equal((await ask("/app.js")).status, 401);
assert.equal((await ask("/api/traffic")).status, 401);
assert.equal((await ask("/api/feedback")).status, 401);
assert.equal((await ask("/", {}, { ...env, OWNER_EMAIL: "" })).status, 503);
const ok = await signIn(), cookie = jar(ok);
assert.equal(ok.headers.get("Location"), "/"); assert.match(cookie, /__Host-session=/);
assert.equal(await (await ask("/", { headers: { Cookie: cookie } })).text(), "the page");
for (const [what, change, state] of [["someone else", { email: "other@example.com" }], ["not verified", { email_verified: false }], ["another app's token", { aud: "other" }], ["another sign-in", { nonce: "other" }], ["too old", { exp: 1 }], ["not Google", { iss: "https://evil.example" }], ["wrong state", {}, "other"]])
  assert.doesNotMatch(jar(await signIn(change, state)), /session/, what);
const [body, sig] = cookie.split("=")[1].split("."), forged = Buffer.from(JSON.stringify({ email: "owner@example.com", use: "session", end: Date.now() + 1e9 })).toString("base64url");
for (const c of [`${forged}.${sig}`, `${body}.`, body, "x.y", ""]) assert.equal((await ask("/", { headers: { Cookie: "__Host-session=" + c } })).status, 401);
const flow = jar(await ask("/login")).split("=")[1];
assert.equal((await ask("/", { headers: { Cookie: "__Host-session=" + flow } })).status, 401, "a sign-in that was only begun");
assert.equal((await ask("/", { headers: { Cookie: cookie } }, { ...env, OWNER_EMAIL: "new@example.com" })).status, 401, "a new owner locks out the old one");
assert.equal((await ask("/api/player?id=1", { headers: { Cookie: cookie } })).status, 400);
assert.equal((await ask("/logout", { method: "POST", headers: { Origin: "https://evil.example" } })).status, 403);
console.log("Only the owner gets in.");

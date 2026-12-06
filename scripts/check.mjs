// Render every route of index.html in a Node vm with the real data files and fail on errors.
// Run: node scripts/check.mjs
import fs from "node:fs";
import vm from "node:vm";
const R = new URL("../", import.meta.url);
const html = fs.readFileSync(new URL("index.html", R), "utf8");
const code = html.slice(html.lastIndexOf("<script>") + 8, html.lastIndexOf("</script>"));
const el = () => ({ innerHTML: "", textContent: "", setAttribute() {}, removeAttribute() {}, getAttribute: () => "#home", querySelector: () => null, querySelectorAll: () => [] });
const ctx = { window: { __SIXMAN_TEST__: true, scrollTo() {} }, document: { querySelector: () => el(), querySelectorAll: () => [], addEventListener() {} }, location: { hash: "#home" }, console, URL, Date, Math, JSON, Intl };
ctx.window.addEventListener = () => {};
vm.createContext(ctx);
vm.runInContext(code + "\n;this.__api={build,db,state,render,renderHome,renderLeague,renderEu,renderTeam,renderPlayer,renderSearch,renderCompare,renderNews,renderColumns,renderColumn,renderGlossary,similarPlayers,compTools,LG,EU};", ctx);
const A = ctx.__api;
const data = {};
for (const f of fs.readdirSync(new URL("data/", R))) if (f.endsWith(".json")) data[f] = JSON.parse(fs.readFileSync(new URL("data/" + f, R), "utf8"));
A.build(data);
let fail = 0;
const ok = (cond, msg) => { if (!cond) { fail++; console.log("FAIL", msg); } };
const run = (name, fn) => { try { const h = fn(); ok(typeof h === "string" && h.length > 200, name + " empty"); ok(!/undefined|NaN|\[object Object\]/.test(h.replace(/data-[a-z-]+="[^"]*"/g, "")), name + " has undefined/NaN"); return h; } catch (e) { fail++; console.log("FAIL", name, e.stack.split("\n").slice(0, 3).join(" | ")); return ""; } };
const leagues = Object.keys(A.LG);
for (const l of ["kbl", "hs", "ucol", "nba", "ncaa", "el"]) { A.state.homeLeague = l; run("home " + l, A.renderHome); }
A.state.homeLeague = "eu_acb"; run("home eu_acb", A.renderHome);
for (const l of leagues) run("league " + l, () => A.renderLeague(l));
run("eu", A.renderEu);
for (const l of leagues) for (const t of (A.db.teams[l] || []).slice(0, 3)) run(`team ${l} ${t.id}`, () => A.renderTeam(l, t.id));
const sample = leagues.flatMap(l => A.db.players.filter(p => p.league === l).slice(0, 3));
for (const p of sample) run("player " + p.id, () => A.renderPlayer(p.id));
run("search", A.renderSearch);
A.state.search.q = "요키치"; const s = run("search ko", A.renderSearch); ok(/Jokic|요키치/.test(s), "Korean alias search");
A.state.search.q = "";
const pa = A.db.players.find(p => p.league === "kbl"), pb = A.db.players.find(p => p.league === "nba");
run("compare", () => A.renderCompare(pa.id, pb.id));
run("compare empty", () => A.renderCompare());
run("news", A.renderNews); run("columns", A.renderColumns); run("glossary", A.renderGlossary);
for (const c of A.db.columns) run("column " + c.id, () => A.renderColumn(c.id));
// Comp rules: pro players never get high-school or college comps
const pro = A.db.players.find(p => p.league === "kbl" && p.qual);
const sims = A.similarPlayers(pro);
ok(!("hs" in sims) && !("ucol" in sims), "pro comps exclude amateurs");
ok(Object.values(sims).flat().every(x => !["hs", "ucol"].includes(x.x.league)), "no amateur in pro comps");
const hs = A.db.players.find(p => p.league === "hs");
if (hs) ok("hs" in A.similarPlayers(hs) && "nba" in A.similarPlayers(hs), "hs comps span leagues");
// KBL number formats
const team = A.db.teams.kbl[0];
const th = A.renderLeague("kbl");
ok(/\d+:\d\d/.test(th), "KBL minutes as mm:ss");
ok(/0\.\d{3}/.test(th), "win pct as 0.xxx");
ok(!A.db.teams.kbl.some(t => t.ko === "합계"), "KBL total row removed");
const nb = A.db.players.filter(p => p.league === "kbl" && p.pos).length; console.log("KBL bio matched", nb, "/", A.db.players.filter(p => p.league === "kbl").length); ok(nb > 80, "KBL bio merged");
console.log(fail ? `${fail} failures` : `all checks passed (${A.db.players.length} players)`);
process.exit(fail ? 1 : 0);

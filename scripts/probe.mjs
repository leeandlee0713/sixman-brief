// One-off connectivity probe for candidate data sources (run by .github/workflows/probe.yml).
const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131 Safari/537.36";
const H = { "User-Agent": UA, "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8", "Accept-Language": "en-US,en;q=0.9,ko;q=0.8" };
const urls = (process.env.URLS || "").split(/\s+/).map(s => s.trim()).filter(Boolean);
for (const u of urls) {
  try {
    const r = await fetch(u, { headers: H, redirect: "follow", signal: AbortSignal.timeout(15000) });
    const t = await r.text();
    console.log("\n##", r.status, u, "len", t.length, "server", r.headers.get("server"), "cf", r.headers.get("cf-mitigated") || "");
    console.log(t.replace(/\s+/g, " ").slice(0, Number(process.env.CHARS || 400)));
  } catch (e) { console.log("\n## ERR", u, e.message); }
}

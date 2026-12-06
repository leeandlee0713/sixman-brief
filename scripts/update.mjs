// THE SIXMAN BRIEF updater. Runs every source; a failed source keeps its previous file.
// ONLY=kbl,nba,... limits the run (GitHub Actions input "only").
import fs from "node:fs";
import { D, log, readJSON, writeIfChanged, kstISO, SEASON_LABEL } from "./lib.mjs";
import * as S from "./sources.mjs";
import { updateNews } from "./news.mjs";

const only = new Set(String(process.env.ONLY || "").split(",").map(s => s.trim()).filter(Boolean));
const want = k => !only.size || only.has(k) || (k.startsWith("eu_") && only.has("eu"));
const status = readJSON(D("status.json"), { sources: {} });
status.sources ||= {};

const jobs = [
  ["kbl", () => S.kbl()],
  ["nba", () => S.nba()],
  ["ncaa", () => S.ncaa()],
  ["el", () => S.euroleague()],
  ["ucol", () => S.ucol()],
];

// Domestic leagues are owned only by the official daily pipeline.
for (const e of S.EURO) {
  const key = "eu_" + e.key;
  if (!want(key)) continue;
  const prev = readJSON(D(key + ".json"), null);
  status.sources[key] ||= { ok: !!prev, mode: "snapshot", at: prev?.updated || null, note: "공식 기록 수집 대기" };
}
// Existing KBL behavior remains independent of the domestic Europe pipeline.
const BLOCKED = new Set(["kbl"]);
for (const [key, fn] of jobs) {
  if (!want(key)) continue;
  if (BLOCKED.has(key) && process.env.TRY_BLOCKED !== "1") {
    const prev = readJSON(D(key + ".json"), null);
    status.sources[key] = { ok: !!prev, mode: "snapshot", at: prev?.updated || null, players: prev?.players?.length || 0, note: "브라우저 스냅샷" };
    continue;
  }
  const t0 = Date.now();
  try {
    const r = await fn();
    if (!r.players?.length) throw new Error("선수 0명");
    const out = { league: key, season: SEASON_LABEL, source: r.source, updated: kstISO, teams: r.teams, players: r.players };
    const changed = writeIfChanged(D(key + ".json"), JSON.stringify(out));
    status.sources[key] = { ok: true, at: kstISO, players: r.players.length, teams: r.teams.length, changed, ms: Date.now() - t0 };
  } catch (e) {
    log("FAIL", key, e.message);
    status.sources[key] = { ...(status.sources[key] || {}), ok: false, error: String(e.message).slice(0, 300), failedAt: kstISO };
  }
}

if (want("news")) {
  try {
    const prev = readJSON(D("news.json"), {});
    writeIfChanged(D("news.json"), JSON.stringify(await updateNews(prev), null, 0));
    status.sources.news = { ok: true, at: kstISO };
  } catch (e) { status.sources.news = { ok: false, error: e.message, failedAt: kstISO }; }
}

status.checked = kstISO;
status.season = SEASON_LABEL;
fs.writeFileSync(D("status.json"), JSON.stringify(status, null, 1));
const bad = Object.entries(status.sources).filter(([, v]) => !v.ok).map(([k]) => k);
log("done", bad.length ? "failed: " + bad.join(",") : "all ok");

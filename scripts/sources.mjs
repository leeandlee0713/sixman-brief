// Data collectors for THE SIXMAN BRIEF. Each returns {teams, players, source, note?}.
// Every value is a season total; per-game and rate stats are computed on the site.
import { getText, getJSON, sleep, log, tables, strip, attr, num, player, ftIn, BSEASON, int } from "./lib.mjs";

/* ───────────── KBL (KBL 기록실 공개 API) ───────────── */
const KBL_API = "https://api-stats.kbl.or.kr/api/records";
export async function kbl() {
  const seasons = await getJSON("https://kbl-api.sports2i.com/api/v1/Common/recent-seasons?seriesCd=1").catch(() => null);
  // seasonCode 49 = 2026-27. Use the newest listed season when the endpoint answers.
  let code = 49;
  const list = seasons?.data || seasons?.list || seasons;
  if (Array.isArray(list) && list.length) {
    const c = list.map(s => +(s.seasonCode ?? s.seasonCd ?? s.code)).filter(Number.isFinite);
    if (c.length) code = Math.max(...c);
  }
  const q = `seasonCode=${code}&gameCode=01&sortDataSc=SCORE&sortOrderSc=desc&perCn=0&lastCn=0&partIfList=0&draftNo=0`;
  const pj = await getJSON(`${KBL_API}/player/general/traditional?${q}&listCn=600&pageNo=1&ruleCk=0`);
  const tj = await getJSON(`${KBL_API}/team/general/traditional?${q}`);
  const rows = arr(pj), trows = arr(tj);
  log("kbl", "season", code, "players", rows.length, "teams", trows.length);
  if (rows[0]) log("kbl keys", Object.keys(rows[0]).join(","));
  if (trows[0]) log("kbl team keys", Object.keys(trows[0]).join(","));
  const teams = trows.filter(t => t.teamCode && !/합계|평균/.test(t.teamName1 || "")).map(t => ({
    id: String(t.teamCode), ko: t.teamName1 || t.teamName || t.teamName4, short: t.teamName4 || t.teamName2 || null,
    w: num(t.win), l: num(t.lose), gp: num(t.gameCount), pf: num(t.score), pa: t.lostScore != null ? num(t.lostScore) : null,
  }));
  const players = rows.map(r => {
    const fgm = r.fdg != null ? num(r.fdg) : num(r.fg) + num(r.threep);
    const fga = r.fdgA != null ? num(r.fdgA) : num(r.fgA) + num(r.threepA);
    return player({
      id: "kbl" + r.playerNo, n: r.kname, en: r.ename, t: String(r.teamCode), pos: r.position || r.pos || null,
      gp: r.gameCount, gs: r.startCount ?? r.start ?? null, min: num(r.playSec) / 60, pts: r.score, fgm, fga,
      tpm: r.threep, tpa: r.threepA, ftm: r.ft, fta: r.ftA, orb: r.oR, drb: r.dR, reb: r.rb, ast: r.aS,
      stl: r.sT, blk: r.bS, tov: r.tO, pf: r.foulTot,
    });
  }).filter(p => p.n && p.gp > 0);
  // Fill team names for teams missing from the team table
  for (const p of players) if (!teams.some(t => t.id === p.t)) teams.push({ id: p.t, ko: rows.find(r => String(r.teamCode) === p.t)?.teamName1 || p.t, w: null, l: null });
  // Bio (position, height) from RealGM's KBL page, matched by English name
  await realgmBio(63, "South-Korean-KBL", players, p => p.en).catch(e => log("kbl bio", e.message));
  return { teams, players, season: code, source: "KBL 기록실" };
}
const arr = j => Array.isArray(j) ? j : j?.list || j?.data?.list || j?.data || j?.result || [];

/* ───────────── ESPN (NBA · NCAA) ───────────── */
const ESPN = "https://site.web.api.espn.com/apis/common/v3/sports/basketball";
async function espnAthletes(sport, maxPlayers) {
  const out = [];
  for (let page = 1; page < 40 && out.length < maxPlayers; page++) {
    const j = await getJSON(`${ESPN}/${sport}/statistics/byathlete?region=us&lang=en&contentorigin=espn&isqualified=false&page=${page}&limit=200&sort=general.minutes:desc`);
    const cats = Object.fromEntries((j.categories || []).map(c => [c.name, c.names]));
    for (const a of j.athletes || []) {
      const v = {};
      for (const c of a.categories || []) (cats[c.name] || []).forEach((k, i) => { v[k] = c.values?.[i]; });
      out.push({ a: a.athlete, v });
    }
    if (page >= (j.pagination?.pages || 1)) break;
    await sleep(250);
  }
  return out.slice(0, maxPlayers);
}
function espnPlayer(prefix, { a, v }) {
  const team = a.teamShortName || a.teams?.[0]?.abbreviation || "FA";
  return player({
    id: prefix + a.id, n: a.displayName, en: a.displayName, t: team, pos: a.position?.abbreviation, age: a.age,
    gp: v.gamesPlayed, min: v.minutes, pts: v.points, fgm: v.fieldGoalsMade, fga: v.fieldGoalsAttempted,
    tpm: v.threePointFieldGoalsMade, tpa: v.threePointFieldGoalsAttempted, ftm: v.freeThrowsMade, fta: v.freeThrowsAttempted,
    reb: v.rebounds, ast: v.assists, stl: v.steals, blk: v.blocks, tov: v.turnovers, pf: v.fouls,
  });
}
function espnStandings(j) {
  const teams = [];
  const walk = (node, conf) => {
    for (const e of node.standings?.entries || []) {
      const s = {};
      for (const x of e.stats || []) if (!(x.name in s)) s[x.name] = x.value ?? num(x.displayValue);
      teams.push({ id: e.team.abbreviation, name: e.team.displayName, short: e.team.shortDisplayName, conf: conf || node.abbreviation || node.name,
        w: s.wins, l: s.losses, pf: s.pointsFor, pa: s.pointsAgainst, espn: e.team.id });
    }
    for (const c of node.children || []) walk(c, c.shortName || c.name || c.abbreviation);
  };
  walk(j, null);
  return teams;
}
export async function nba() {
  const raw = await espnAthletes("nba", 700);
  const players = raw.map(x => espnPlayer("nba", x)).filter(p => p.gp > 0);
  const teams = espnStandings(await getJSON("https://site.api.espn.com/apis/v2/sports/basketball/nba/standings"));
  // Height/weight from team rosters
  const bio = new Map();
  for (const t of teams) {
    try {
      const r = await getJSON(`https://site.api.espn.com/apis/site/v2/sports/basketball/nba/teams/${t.espn}/roster`);
      for (const a of r.athletes || []) bio.set("nba" + a.id, { ht: a.height ? Math.round(a.height * 2.54) : null, wt: a.weight ? Math.round(a.weight * 0.4536) : null, nat: a.birthPlace?.country || null, exp: a.experience?.years ?? null, jersey: a.jersey || null });
    } catch (e) { log("nba roster", t.id, e.message); }
    await sleep(150);
  }
  for (const p of players) Object.assign(p, Object.fromEntries(Object.entries(bio.get(p.id) || {}).filter(([, v]) => v != null)));
  log("nba", players.length, "players", teams.length, "teams", bio.size, "bios");
  return { teams, players, source: "ESPN" };
}
export async function ncaa() {
  const raw = await espnAthletes("mens-college-basketball", 900);
  const players = raw.map(x => espnPlayer("ncaa", x)).filter(p => p.gp > 0);
  const teams = espnStandings(await getJSON("https://site.api.espn.com/apis/v2/sports/basketball/mens-college-basketball/standings"));
  const keep = new Set(players.map(p => p.t));
  log("ncaa", players.length, "players", teams.length, "teams");
  return { teams: teams.filter(t => keep.has(t.id)), players, source: "ESPN" };
}

/* ───────────── RealGM (유럽 리그 · 유로리그 순위) ───────────── */
const RG = "https://basketball.realgm.com";
const RG_SEASON = BSEASON + 1; // RealGM labels 2026-27 as 2027
async function rgPage(path) { const { text } = await getText(RG + path, { headers: { Referer: RG + "/" } }); return text; }
const rgId = html => (String(html).match(/\/player\/[^"]*?\/(\d+)"/) || [])[1];
export async function realgmBio(id, slug, players, keyOf) {
  const html = await rgPage(`/international/league/${id}/${slug}/players`);
  const t = tables(html).find(t => t.head.includes("Pos") && t.head.includes("HT"));
  if (!t) return 0;
  const norm = s => String(s || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z]/g, "");
  const map = new Map();
  for (const r of t.rows) {
    const b = { pos: r.Pos || null, ht: ftIn(r.HT), wt: r.WT ? Math.round(num(r.WT) * 0.4536) || null : null, nat: r.Nationality || null };
    map.set(rgId(r._html), b); map.set(norm(r.Player), b);
    const parts = String(r.Player).split(" "); if (parts.length > 1) map.set(norm(parts.slice(1).join(" ") + parts[0]), b);
  }
  let n = 0;
  for (const p of players) {
    const b = map.get(p.rg) || map.get(norm(keyOf(p)));
    if (b) { n++; for (const [k, v] of Object.entries(b)) if (v != null && p[k] == null) p[k] = v; }
  }
  return n;
}
async function rgStandings(id, slug) {
  const html = await rgPage(`/international/league/${id}/${slug}/standings`);
  const t = tables(html).find(t => t.head.includes("W") && t.head.includes("L") && t.head.includes("Team"));
  if (!t) return [];
  return t.rows.map(r => {
    const href = r._html.match(/\/team\/(\d+)\/([^"]+)"/);
    return { id: href ? href[1] : r.Team, name: r.Team, w: num(r.W), l: num(r.L), pf: num(r.PPG) * (num(r.W) + num(r.L)), pa: num(r.OPPG) * (num(r.W) + num(r.L)) };
  });
}
export async function realgmLeague(id, slug) {
  const players = [];
  const abbr = new Map();
  for (let page = 1; page <= 6; page++) {
    const html = await rgPage(`/international/league/${id}/${slug}/stats/${RG_SEASON}/Totals/All/All/points/All/desc/${page}`);
    const t = tables(html).find(t => t.head.includes("PTS") && t.head.includes("Player"));
    if (!t || !t.rows.length) break;
    for (const r of t.rows) {
      const pid = rgId(r._html);
      const team = r._html.match(/\/team\/(\d+)\/[^"]*"[^>]*title="([^"]*)"/) || r._html.match(/\/team\/(\d+)\//);
      const tid = team ? team[1] : r.Team;
      if (team?.[2]) abbr.set(tid, { name: team[2], short: r.Team });
      const p = player({
        id: "rg" + pid, n: r.Player, en: r.Player, t: tid, gp: num(r.GP), min: num(r.MIN), pts: num(r.PTS),
        fgm: num(r.FGM), fga: num(r.FGA), tpm: num(r["3PM"]), tpa: num(r["3PA"]), ftm: num(r.FTM), fta: num(r.FTA),
        orb: num(r.ORB), drb: num(r.DRB), reb: num(r.REB), ast: num(r.AST), stl: num(r.STL), blk: num(r.BLK), tov: num(r.TOV), pf: num(r.PF),
      });
      p.rg = pid;
      if (pid && !players.some(x => x.id === p.id)) players.push(p);
    }
    if (t.rows.length < 100) break;
    await sleep(700);
  }
  let teams = [];
  try { teams = await rgStandings(id, slug); } catch (e) { log("standings", slug, e.message); }
  for (const [tid, v] of abbr) {
    const t = teams.find(t => t.id === tid);
    if (t) t.short = v.short; else teams.push({ id: tid, name: v.name, short: v.short, w: null, l: null });
  }
  await sleep(500);
  try { await realgmBio(id, slug, players, p => p.en); } catch (e) { log("bio", slug, e.message); }
  for (const p of players) delete p.rg;
  log(slug, players.length, "players", teams.length, "teams");
  return { teams, players, source: "RealGM" };
}

/* ───────────── EuroLeague (공식 피드) ───────────── */
export async function euroleague() {
  const code = "E" + BSEASON;
  const j = await getJSON(`https://feeds.incrowdsports.com/provider/euroleague-feeds/v3/competitions/E/statistics/players/traditional?seasonMode=Single&limit=500&seasonCode=${code}&statisticMode=accumulated`);
  const tmap = new Map();
  const players = (j.players || []).map(x => {
    const pl = x.player || {}, tm = pl.team || {};
    tmap.set(tm.code, { id: tm.code, name: tm.name });
    const [last, first] = String(pl.name || "").split(",").map(s => s.trim());
    const cap = s => String(s || "").toLowerCase().replace(/(^|[\s\-'])([a-zà-ž])/g, (m, a, b) => a + b.toUpperCase());
    const name = first ? `${cap(first)} ${cap(last)}` : cap(last);
    return player({
      id: "el" + pl.code, n: name, en: name, t: tm.code, age: pl.age, gp: x.gamesPlayed, gs: x.gamesStarted, min: x.minutesPlayed,
      pts: x.pointsScored, fgm: num(x.twoPointersMade) + num(x.threePointersMade), fga: num(x.twoPointersAttempted) + num(x.threePointersAttempted),
      tpm: x.threePointersMade, tpa: x.threePointersAttempted, ftm: x.freeThrowsMade, fta: x.freeThrowsAttempted,
      orb: x.offensiveRebounds, drb: x.defensiveRebounds, reb: x.totalRebounds, ast: x.assists, stl: x.steals, blk: x.blocks, tov: x.turnovers, pf: x.foulsCommited,
    });
  }).filter(p => p.gp > 0);
  for (const p of players) p.pir = null;
  (j.players || []).forEach(x => { const p = players.find(p => p.id === "el" + x.player?.code); if (p) p.pir = num(x.pir); });
  const FEED = "https://feeds.incrowdsports.com/provider/euroleague-feeds";
  // Bio: height, weight, birth date, position, nationality, jersey
  try {
    const pj = await getJSON(`${FEED}/v2/competitions/E/seasons/${code}/people?personType=J&limit=600`);
    const bio = new Map((pj.data || []).map(d => [d.person?.code, d]));
    for (const p of players) {
      const d = bio.get(p.id.slice(2)); if (!d) continue;
      const pe = d.person || {};
      p.ht = pe.height || null; p.wt = pe.weight || null; p.nat = pe.country?.name || null; p.jersey = d.dorsal || null;
      p.pos = { Guard: "G", Forward: "F", Center: "C" }[d.positionName] || d.positionName || null;
      if (pe.birthDate) { const b = new Date(pe.birthDate), n = new Date(); p.age = n.getFullYear() - b.getFullYear() - (n < new Date(n.getFullYear(), b.getMonth(), b.getDate()) ? 1 : 0); }
      if (d.club?.code && tmap.has(d.club.code)) p.t = p.t || d.club.code;
    }
  } catch (e) { log("el people", e.message); }
  // Standings: newest round whose table has games played
  let best = null;
  for (let r = 1; r <= 40; r++) {
    try {
      const s = await getJSON(`${FEED}/v3/competitions/E/seasons/${code}/rounds/${r}/basicstandings`);
      const gp = (s.teams || []).reduce((a, t) => a + (t.gamesPlayed || 0), 0);
      if (!s.teams?.length || (best && gp <= best.gp)) break;
      best = { gp, s };
    } catch { break; }
    await sleep(120);
  }
  let clubs = [];
  try { clubs = (await getJSON(`${FEED}/v2/competitions/E/seasons/${code}/clubs`)).data || []; } catch {}
  const st = new Map((best?.s.teams || []).map(t => [t.club?.code, t]));
  const ids = new Set([...clubs.map(c => c.code), ...st.keys()]);
  const teams = [...ids].filter(Boolean).map(id => {
    const s = st.get(id), c = clubs.find(c => c.code === id) || s?.club || tmap.get(id) || {};
    return { id, name: c.name || tmap.get(id)?.name || id, short: c.abbreviatedName || c.editorialName || null,
      w: s ? s.gamesWon : null, l: s ? s.gamesLost : null, pf: s ? s.pointsFor : null, pa: s ? s.pointsAgainst : null };
  });
  // Players whose club left the competition keep their team code
  for (const [id, t] of tmap) if (!ids.has(id)) teams.push({ id, name: t.name, w: null, l: null });
  log("euroleague", players.length, "players", teams.length, "teams");
  return { teams, players, source: "EuroLeague 공식 기록" };
}

/* ───────────── 대학농구 (KUSF U-리그) ───────────── */
export async function ucol() {
  const { text } = await getText("https://www.kusf.or.kr/league/league_ranking_player.html");
  const ts = tables(text);
  const names = ts.find(t => t.head.join("").includes("선수명"));
  const stats = ts.find(t => t.head.join("").includes("득점평균"));
  if (!names || !stats) throw new Error("KUSF table not found");
  const pct = s => { const x = parseFloat(String(s).replace("%", "")); return Number.isFinite(x) ? x / 100 : null; };
  const H = stats.head;
  const col = (r, k) => r._cells[H.indexOf(k)];
  const teams = new Map();
  // Names sit in <th> cells of a separate fixed column, in the same order as the stat rows.
  const nm = [...names.html.matchAll(/<th[^>]*>\s*<a[^>]*p_code=(\d+)[^>]*>([\s\S]*?)<\/a>\s*<\/th>/gi)].map(m => {
    const team = (m[2].match(/teamname[^>]*>\s*\(([^)]+)\)/) || [])[1] || "";
    return { code: m[1], n: strip(m[2].replace(/<span[\s\S]*$/i, "")), team: team.trim() };
  });
  log("kusf names", nm.length, "rows", stats.rows.length);
  const players = stats.rows.map((r, i) => {
    const x = nm[i] || {};
    const n = x.n || "", team = x.team || "";
    if (team && !teams.has(team)) teams.set(team, { id: team, ko: team, w: null, l: null });
    const gp = num(col(r, "경기수"));
    const p = player({ id: "uc" + (x.code || (n + team)), n, t: team, gp, pts: num(col(r, "득점")),
      ast: num(col(r, "AS")) * gp, reb: num(col(r, "리바운드")) * gp, stl: num(col(r, "스틸")) * gp, blk: num(col(r, "블록")) * gp });
    p.p2 = pct(col(r, "2점슛")); p.p3 = pct(col(r, "3점슛")); p.pft = pct(col(r, "자유투"));
    return p;
  }).filter(p => p.n && p.gp > 0);
  // Team table (승·패)
  try {
    const { text: tt } = await getText("https://www.kusf.or.kr/league/league_ranking.html");
    for (const t of tables(tt)) {
      const iw = t.head.findIndex(h => /^승$/.test(h)), il = t.head.findIndex(h => /^패$/.test(h));
      if (iw < 0 || il < 0) continue;
      for (const r of t.rows) {
        const name = r._cells.find(c => /대/.test(c) && !/^\d/.test(c));
        if (!name) continue;
        const short = name.replace(/학교$/, "").replace(/대학$/, "대").trim();
        const key = [...teams.keys()].find(k => k === short || short.startsWith(k) || k.startsWith(short)) || short;
        teams.set(key, { id: key, ko: key, w: num(r._cells[iw]), l: num(r._cells[il]) });
      }
      break;
    }
  } catch (e) { log("kusf team", e.message); }
  log("ucol", players.length, "players", teams.size, "teams");
  return { teams: [...teams.values()].filter(t => t.id), players, source: "KUSF 대학농구 U-리그" };
}

export const EURO = [
  { key: "acb", id: 4, slug: "Spanish-ACB", ko: "스페인 ACB", short: "ACB", nation: "스페인" },
  { key: "bsl", id: 7, slug: "Turkish-BSL", ko: "튀르키예 BSL", short: "BSL", nation: "튀르키예" },
  { key: "gbl", id: 8, slug: "Greek-HEBA-A1", ko: "그리스 GBL", short: "GBL", nation: "그리스" },
  { key: "lba", id: 6, slug: "Italian-Lega-Basket-Serie-A", ko: "이탈리아 LBA", short: "LBA", nation: "이탈리아" },
  { key: "lnb", id: 12, slug: "French-Jeep-Elite", ko: "프랑스 LNB 엘리트", short: "LNB", nation: "프랑스" },
  { key: "bbl", id: 15, slug: "German-BBL", ko: "독일 BBL", short: "BBL", nation: "독일" },
  { key: "aba", id: 18, slug: "Adriatic-League-Liga-ABA", ko: "아드리아틱 ABA", short: "ABA", nation: "발칸 연합" },
  { key: "lkl", id: 10, slug: "Lithuanian-LKL", ko: "리투아니아 LKL", short: "LKL", nation: "리투아니아" },
  { key: "isr", id: 11, slug: "Israeli-BSL", ko: "이스라엘 위너리그", short: "IBSL", nation: "이스라엘" },
  { key: "vtb", id: 35, slug: "VTB-United-League", ko: "VTB 유나이티드리그", short: "VTB", nation: "러시아 등" },
];

// Shared helpers for the THE SIXMAN BRIEF updater.
import fs from "node:fs";
import path from "node:path";

export const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
export const D = p => path.join(ROOT, "data", p);
export const S = p => path.join(ROOT, "scripts", p);
export const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131 Safari/537.36";
export const sleep = ms => new Promise(r => setTimeout(r, ms));
export const log = (...a) => console.log(new Date().toISOString().slice(11, 19), ...a);

export const NOW = Date.now();
const kst = new Date(NOW + 9 * 3600e3);
export const Y = kst.getUTCFullYear(), M = kst.getUTCMonth() + 1, DD = kst.getUTCDate(), HH = kst.getUTCHours();
// Season in progress or most recently finished (new season counted from 20 Mar)
export const SEASON = M < 3 || (M === 3 && DD < 20) ? Y - 1 : Y;
export const IN_SEASON = M >= 3 && M <= 11 && SEASON === Y;
export const pad = n => String(n).padStart(2, "0");
export const TODAY = `${Y}-${pad(M)}-${pad(DD)}`;
export const kstISO = `${TODAY}T${pad(HH)}:${pad(kst.getUTCMinutes())}+09:00`;
export const DAY = 864e5;

export async function getText(url, opt = {}, tries = 3) {
  for (let i = 0; i < tries; i++) {
    try {
      const r = await fetch(url, { signal: AbortSignal.timeout(30000), ...opt, headers: { "User-Agent": UA, "Accept-Language": "ko-KR,ko;q=0.9,ja;q=0.8,en;q=0.7", ...(opt.headers || {}) } });
      if (!r.ok) throw new Error("HTTP " + r.status);
      const buf = Buffer.from(await r.arrayBuffer());
      return { text: buf.toString("utf8"), res: r };
    } catch (e) {
      if (i === tries - 1) throw new Error(url + " → " + e.message);
      await sleep(1500 * (i + 1));
    }
  }
}
export const getJSON = async url => JSON.parse((await getText(url)).text);

export const decodeEnt = s => String(s ?? "")
  .replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">")
  .replace(/&quot;/g, '"').replace(/&#39;|&#039;/g, "'").replace(/&nbsp;/g, " ")
  .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(+n));
export const attr = (tag, n) => { const m = tag.match(new RegExp("\\b" + n + "\\s*=\\s*\"([^\"]*)\"", "i")); return m ? decodeEnt(m[1]) : null; };
export const strip = s => decodeEnt(String(s).replace(/<!--[\s\S]*?-->/g, "").replace(/<[^>]*>/g, "")).replace(/[\s\u3000]+/g, " ").trim();
export const num = v => { const x = parseFloat(String(v ?? "").replace(/[,()]/g, "")); return Number.isFinite(x) ? x : 0; };

// Generic <table> parser: returns {head, rows:[{header:cellText, _cells:[], _html}]}
export function tables(html) {
  const out = [];
  for (const t of html.matchAll(/<table\b[\s\S]*?<\/table>/gi)) {
    const tb = t[0];
    const trs = [...tb.matchAll(/<tr\b[^>]*>([\s\S]*?)<\/tr>/gi)].map(x => x[1]);
    if (!trs.length) continue;
    let head = [...(tb.match(/<thead[\s\S]*?<\/thead>/i)?.[0] || "").matchAll(/<th\b[^>]*>([\s\S]*?)<\/th>/gi)].map(x => strip(x[1]));
    let bodyRows = trs;
    if (!head.length) {
      const first = trs.find(r => /<th\b/i.test(r));
      if (first) { head = [...first.matchAll(/<t[hd]\b[^>]*>([\s\S]*?)<\/t[hd]>/gi)].map(x => strip(x[1])); bodyRows = trs.slice(trs.indexOf(first) + 1); }
    } else {
      const body = tb.match(/<tbody[\s\S]*?<\/tbody>/i)?.[0];
      bodyRows = body ? [...body.matchAll(/<tr\b[^>]*>([\s\S]*?)<\/tr>/gi)].map(x => x[1]) : trs.filter(r => !/<th\b/i.test(r));
    }
    const rows = bodyRows.map(r => {
      const cells = [...r.matchAll(/<td\b[^>]*>([\s\S]*?)<\/td>/gi)].map(x => x[1]);
      const o = { _cells: cells.map(strip), _html: r };
      head.forEach((h, i) => { o[h] = strip(cells[i] ?? ""); });
      return o;
    }).filter(o => o._cells.length);
    out.push({ head, rows, html: tb, start: t.index });
  }
  return out;
}

export function readJSON(p, fallback) {
  try { return JSON.parse(fs.readFileSync(p, "utf8")); } catch { return fallback; }
}
export function writeIfChanged(file, content) {
  const old = fs.existsSync(file) ? fs.readFileSync(file, "utf8") : null;
  if (old === content) return false;
  fs.writeFileSync(file, content);
  return true;
}
export const r1 = x => Math.round(x * 10) / 10;
export const int = x => Math.round(Number(x) || 0);
// Basketball seasons span two years: a season that starts in autumn Y is "Y-(Y+1)".
export const BSEASON = M >= 8 ? Y : Y - 1;            // e.g. 2026 for 2026-27
export const SEASON_LABEL = `${BSEASON}-${String(BSEASON + 1).slice(2)}`;
export const ftIn = s => { const m = String(s || "").match(/(\d+)\s*-\s*(\d+)/) || String(s || "").match(/(\d+)'\s*(\d+)/); return m ? Math.round((+m[1] * 12 + +m[2]) * 2.54) : null; };
// Standard player record (season totals). Missing values stay null so the site can hide them.
export function player(o) {
  const K = ["gp","gs","min","pts","fgm","fga","tpm","tpa","ftm","fta","orb","drb","reb","ast","stl","blk","tov","pf"];
  const p = { id: String(o.id), n: o.n, en: o.en || null, t: o.t, pos: o.pos || null, ht: o.ht || null, wt: o.wt || null, age: o.age || null, nat: o.nat || null };
  for (const k of K) p[k] = o[k] == null || o[k] === "" || !Number.isFinite(+o[k]) ? null : r1(+o[k]);
  if (p.reb == null && p.orb != null && p.drb != null) p.reb = p.orb + p.drb;
  for (const k of ["p2", "p3", "pft"]) if (o[k] != null) p[k] = o[k];
  return p;
}

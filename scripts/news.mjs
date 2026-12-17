// Basketball news from Google News RSS, grouped into stories and ranked by buzz
// (how many outlets cover the same story and how high Google ranks it).
import { getText, sleep, log, decodeEnt, NOW, kstISO } from "./lib.mjs";

const HOUR = 3600e3;
export const NEWS_Q = {
  kbl: ["KBL 프로농구 when:2d", "프로농구 when:2d", "KBL 외국인 선수 when:7d", "프로농구 감독 when:7d"],
  nba: ["NBA when:2d", "미국프로농구 when:2d", "NBA 트레이드 when:7d"],
  el: ["유로리그 농구 when:7d", "EuroLeague when:3d"],
  eu: ["유럽 농구 리그 when:7d", "ACB 농구 when:7d", "Euroleague basketball domestic league when:3d"],
  ncaa: ["NCAA 농구 when:7d", "미국 대학농구 when:7d", "college basketball when:2d"],
  ucol: ["대학농구 when:7d", "U-리그 농구 when:7d", "대학농구 고려대 OR 연세대 OR 중앙대 when:7d"],
  hs: ["고교농구 when:7d", "중고농구 when:7d", "농구 유망주 고교 when:14d"],
};
const KW = {
  kbl: /KBL|프로농구|농구|SK|KCC|LG|현대모비스|정관장|소노|DB|kt|KT|삼성 ?썬더스|가스공사|한국가스공사/,
  nba: /NBA|미국프로농구|농구|레이커스|워리어스|셀틱스|닉스|썬더|르브론|커리|요키치|돈치치/,
  el: /유로리그|EuroLeague|Euroleague|농구|basket/i,
  eu: /농구|ACB|유럽|basket|Liga|Euroleague|BSL|LBA/i,
  ncaa: /NCAA|대학농구|college basketball|농구|March Madness|basket/i,
  ucol: /대학농구|U-?리그|농구|대학리그/,
  hs: /고교농구|중고농구|고교|농구|주말리그|연맹전/,
};
const OFF = /배구|야구|축구|골프|e스포츠|드라마|예능|아이돌|시청률|웹툰|여자배구|프로배구|KBO|MLB|K리그/;

async function rss(q) {
  const ko = /[가-힣]/.test(q);
  const url = `https://news.google.com/rss/search?q=${encodeURIComponent(q)}&` + (ko ? "hl=ko&gl=KR&ceid=KR:ko" : "hl=en-US&gl=US&ceid=US:en");
  const { text } = await getText(url);
  return text.split("<item>").slice(1).map((it, i) => {
    const g = n => decodeEnt(it.match(new RegExp(`<${n}[^>]*>([\\s\\S]*?)</${n}>`))?.[1] || "").replace(/<!\[CDATA\[|\]\]>/g, "").trim();
    let title = g("title"); const src = g("source");
    if (src && title.endsWith(" - " + src)) title = title.slice(0, -(src.length + 3));
    return { title, source: src || "출처 미상", pub: Date.parse(g("pubDate")) || NOW, url: g("link"), pos: i };
  });
}
const grams = t => { const s = t.replace(/[^가-힣A-Za-z0-9]/g, ""); const g = new Set(); for (let i = 0; i < s.length - 1; i++) g.add(s.slice(i, i + 2)); return g; };
const sim = (a, b) => { let n = 0; for (const x of a) if (b.has(x)) n++; return n / Math.max(1, Math.min(a.size, b.size)); };

export async function updateNews(prev = {}, europe = new Set()) {
  // Preserve frozen feeds when the other leagues refresh this shared file.
  const out = { ...prev, collected: kstISO.replace("T", " ") + " (KST, 구글 뉴스 자동 수집 · 화제성 순)" };
  for (const [lg, qs] of Object.entries(NEWS_Q)) {
    if ((lg === "el" || lg === "eu") && !europe.has(lg)) continue;
    const arts = [];
    for (const q of qs) {
      try { for (const n of await rss(q)) if (!OFF.test(n.title) && KW[lg].test(n.title) && n.title.length >= 8) arts.push(n); }
      catch (e) { log("news", q, e.message); }
      await sleep(300);
    }
    const stories = [];
    for (const a of arts.sort((x, y) => x.pos - y.pos)) {
      if (NOW - a.pub > 8 * 24 * HOUR) continue;
      const g = grams(a.title);
      const s = stories.find(s => s.url === a.url || sim(s.g, g) >= 0.55);
      if (s) { s.sources.add(a.source); s.score += Math.max(0, 1 - a.pos / 40); s.latest = Math.max(s.latest, a.pub); }
      else stories.push({ g, title: a.title, url: a.url, source: a.source, pub: a.pub, latest: a.pub, sources: new Set([a.source]), score: 1.5 * Math.max(0, 1 - a.pos / 40) });
    }
    for (const s of stories) s.buzz = s.sources.size * 3 + s.score - (NOW - s.latest) / (24 * HOUR) * 0.6;
    const list = stories.sort((a, b) => b.buzz - a.buzz).slice(0, 30).map((s, i) => ({
      rank: i + 1, title: s.title, source: s.source, url: s.url, outlets: s.sources.size,
      date: new Date(s.pub + 9 * HOUR).toISOString().slice(0, 10), buzz: Math.round(s.buzz * 10) / 10,
    }));
    out[lg] = list.length ? list : prev[lg] || [];
    log("news", lg, list.length);
  }
  return out;
}

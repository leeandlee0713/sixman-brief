"""Step 1 probe for the 10 European domestic leagues, run from GitHub Actions (US IP).
For each league: robots.txt rule for the data path, HTTP status of the official site and of the data endpoints
seen on the league's own pages, and whether a finished game's player box score is present."""
import json, re, time, random
from urllib import robotparser
from urllib.parse import urlparse
import requests

UA = "SixmanBrief-stats/1.0 (+https://leeandlee0713.github.io/sixman-brief/)"
S = requests.Session(); S.headers.update({"User-Agent": UA, "Accept-Language": "en;q=0.9"})
def wait(): time.sleep(random.uniform(2, 3))

L = {
 "ACB (스페인)": ["https://www.acb.com/", "https://live.acb.com/partidos/real-madrid-vs-asisa-joventut-105455/estadisticas",
                  "https://api2.acb.com/api/seasondata/Competition/standings?competitionId=1&editionId=91&roundId=6024"],
 "BSL (튀르키예)": ["https://www.tbf.org.tr/", "https://www.tbf.org.tr/ligler/bsl-2026-2027"],
 "GBL (그리스)": ["https://www.esake.gr/el/action/EsakeResults", "https://www.esake.gr/el/action/EsakegameView?idgame=578190A6&mode=3"],
 "LBA (이탈리아)": ["https://www.legabasket.it/api/championships/get-championships-matches-scores-by-id?id=25435","https://www.legabasket.it/api/championships/get-championships-calendar-by-id?id=602&d=10",
                   "https://www.legabasket.it/game/25435/umana-reyer-venezia-bertram-derthona-tortona/tabellini"],
 "LNB (프랑스)": ["https://www.lnb.fr/", "https://www.lnb.fr/elite/calendrier"],
 "BBL (독일)": ["https://www.easycredit-bbl.de/", "https://api.basketball-bundesliga.de/"],
 "ABA (아드리아틱)": ["https://www.aba-liga.com/calendar/", "https://www.aba-liga.com/match/1/26/1/Boxscore/q1/1/home/borac-mozzart-crvena-zvezda-meridianbet/"],
 "LKL (리투아니아)": ["https://lkl.lt/api/livestream/boxscore/11600","https://www.lkl.lt/", "https://lkl.lt/tvarkarastis"],
 "이스라엘 위너리그": ["https://basket.co.il/pbp/json/games_all.json", "https://basket.co.il/game-zone.asp?GameId=26634","https://basket.co.il/", "https://basket.co.il/games.asp"],
 "VTB": ["https://vtb-league.com/en/calendar/", "https://org.infobasket.su/Comp/GetCalendar/?comps=55613&format=json"],
 "FIBA LiveStats 공통 피드": ["https://fibalivestats.dcd.shared.geniussports.com/"],
}
robots_cache = {}
def robots_ok(url):
    host = "{0.scheme}://{0.netloc}".format(urlparse(url))
    if host not in robots_cache:
        try:
            r = S.get(host + "/robots.txt", timeout=20); wait()
            if r.status_code == 200 and "user-agent" in r.text.lower():
                rp = robotparser.RobotFileParser(); rp.parse(r.text.splitlines()); robots_cache[host] = ("200", rp)
            else:
                robots_cache[host] = (str(r.status_code), None)
        except Exception as e:
            robots_cache[host] = ("ERR", None)
    code, rp = robots_cache[host]
    return code, ("허용" if rp is None or rp.can_fetch(UA, url) else "금지")

def signal(r):
    ct = r.headers.get("content-type", "")
    t = r.text
    if "json" in ct or t.lstrip().startswith(("{", "[")):
        try:
            j = r.json(); keys = list(j.keys())[:8] if isinstance(j, dict) else f"list[{len(j)}]"
            return f"JSON {keys}"
        except Exception: pass
    if "Just a moment" in t or r.headers.get("cf-mitigated"): return "Cloudflare 챌린지"
    rows = len(re.findall(r"<tr", t, re.I))
    stat = bool(re.search(r">\s*(PTS|Pts|Puntos|Punti|P)\s*<", t)) and bool(re.search(r"(REB|Reb|Rebotes|Rimbalzi|REBS)", t))
    return f"HTML {len(t)//1000}KB · <tr> {rows}개 · 박스스코어 머리글 {'있음' if stat else '없음'}"

out = []
for lg, urls in L.items():
    for u in urls:
        rc, rule = robots_ok(u)
        try:
            r = S.get(u, timeout=30); wait()
            out.append((lg, u, rc, rule, r.status_code, signal(r)))
            if "GetCalendar" in u and r.ok:   # VTB: try one finished game box score from the same provider
                games = r.json() if isinstance(r.json(), list) else r.json().get("Games", [])
                done = [g for g in games if (g.get("GameStatus") in (1, "1") or g.get("ScoreA") not in (None, 0))]
                print("VTB calendar games:", len(games), "finished:", len(done), "sample keys:", list(games[0].keys())[:20] if games else None)
                if done:
                    gid = done[0].get("GameID") or done[0].get("GameId") or done[0].get("ID")
                    for bu in (f"https://org.infobasket.su/Widget/GameBoxScore/{gid}?format=json", f"https://org.infobasket.su/Api/GetOnline/{gid}?format=json"):
                        rr = S.get(bu, timeout=30); wait()
                        out.append((lg, bu, *robots_ok(bu), rr.status_code, signal(rr)))
                        if rr.ok:
                            print("BOX", bu, json.dumps(rr.json(), ensure_ascii=False)[:1500]); break
        except Exception as e:
            out.append((lg, u, rc, rule, "ERR", str(e)[:80]))
print("\n| 리그 | URL | robots.txt | 규칙 | HTTP | 내용 |\n|---|---|---|---|---|---|")
for row in out:
    print("| " + " | ".join(str(x) for x in row) + " |")

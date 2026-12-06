"""KSSBF (한국중고농구연맹) boys' high-school adapter.

Flow: tournament list pages (남고부 only) → games not yet synced → game sheet PDF into a temp dir →
text-layer parsing with pdfplumber (word positions) → the PDF is deleted in `finally`.
If the text layer is missing or the numbers fail validation, an optional Gemini fallback reads the
same temp file (GEMINI_API_KEY) — it is still deleted right after. Nothing but numbers is kept.
The public tournament list page is the only source link stored; sheet download URLs never are.
"""
from __future__ import annotations
import base64, json, os, re, tempfile
from datetime import datetime
from bs4 import BeautifulSoup
import pdfplumber

from core.http import Polite
from core.schema import Match, PlayerLine, minutes
from core.validator import check_basketball, log_error

BASE = "http://www.kssbf.or.kr"
LIST = BASE + "/game/contest.php"
# ctchk codes for tournaments with a boys' high-school division (A = WKBL women's cup, skipped)
TOURNAMENTS = {"B": "춘계연맹전", "C": "협회장기", "D": "연맹회장기", "E": "쌍용기", "F": "대통령기",
               "G": "추계연맹전", "H": "주말리그 권역별", "I": "주말리그 왕중왕전", "J": "후반기 주말리그"}
FIELDS = ["q1", "q2", "q3", "q4", "ex", "pts", "min", "fg2m", "fg2a", "fg2p", "fg3m", "fg3a", "fg3p", "fgp",
          "ftm", "fta", "ftp", "oreb", "dreb", "reb", "ast", "stl", "gd", "blk", "tov", "pf", "w", "wo", "t", "u", "d"]


def short_school(name: str) -> str:
    n = re.sub(r"\s+", "", name)
    n = n.replace("대학교사범대학부설고등학교", "사대부고").replace("여자고등학교", "여고").replace("고등학교", "고")
    return n


def list_page_url(ctchk: str) -> str:
    return f"{LIST}?ctchk={ctchk}&bmode=list"


class KSSBF:
    source = "kssbf"

    def __init__(self, http: Polite | None = None, season: str | None = None):
        self.http = http or Polite()
        self.season = season or str(datetime.now().year)

    # ---------- listing ----------
    def _soup(self, params: dict) -> BeautifulSoup:
        r = self.http.get(LIST, params=params, check_robots=True)
        r.encoding = r.apparent_encoding or "utf-8"
        return BeautifulSoup(r.text, "html.parser")

    def contests(self) -> list[dict]:
        out = []
        for code, label in TOURNAMENTS.items():
            soup = self._soup({"ctchk": code, "bmode": "list", "tmchk": "A"})
            sel = soup.select_one("select[name=ctid]")
            opts = [(o.get("value"), o.get_text(strip=True)) for o in sel.select("option")] if sel else []
            picked = [(c, n) for c, n in opts if self.season in n]   # tournament not held/listed this season → skip
            for ctid, name in picked:
                out.append({"ctchk": code, "ctid": ctid, "name": name})
        return out

    def games(self, contest: dict) -> list[dict]:
        games, page = [], 1
        while page <= 30:
            soup = self._soup({"ctchk": contest["ctchk"], "bmode": "list", "ctid": contest["ctid"], "tmchk": "A", "page": page})
            rows = [tr for tr in soup.select("table tr") if tr.find("td") and tr.select_one("a[href*='gmid']")]
            for tr in rows:
                tds = [td.get_text(" ", strip=True) for td in tr.find_all("td")]
                view = tr.select_one("a[href*='gmid']")["href"]
                pdf = tr.select_one("a[href*='recfile_download']")
                m = re.search(r"(.+?)\s+(\d+)\s*:\s*(\d+)\s+(.+?)(?:\s+\d+)?$", tds[1]) if len(tds) > 1 else None
                if not m or not tds[0].startswith(self.season):
                    continue
                games.append({"gmid": re.search(r"gmid=(\d+)", view).group(1), "date": tds[0], "round": tds[2] if len(tds) > 2 else None,
                              "home": m.group(1).strip(), "away": m.group(4).strip(), "hs": int(m.group(2)), "as": int(m.group(3)),
                              "_sheet": pdf["href"] if pdf else None, "contest": contest})
            nxt = [a for a in soup.select("a[href*='page=']") if a.get_text(strip=True) == str(page + 1)]
            if not rows or not nxt:
                break
            page += 1
        return games

    # ---------- sheet parsing ----------
    @staticmethod
    def _lines(words, tol=2.5):
        rows = []
        for w in sorted(words, key=lambda w: (round(w["top"]), w["x0"])):
            for r in rows:
                if abs(r["top"] - w["top"]) <= tol:
                    r["words"].append(w); break
            else:
                rows.append({"top": w["top"], "words": [w]})
        for r in rows:
            r["words"].sort(key=lambda w: w["x0"])
            r["text"] = " ".join(w["text"] for w in r["words"])
        return sorted(rows, key=lambda r: r["top"])

    def parse_sheet(self, path: str) -> dict:
        """Return {"home": [lines], "away": [lines], "teams": [name, name], "periods": [[h,a]...]}"""
        with pdfplumber.open(path) as pdf:
            page = pdf.pages[0]
            raw_lines = page.extract_text_lines(return_chars=True, strip=True)
        if not raw_lines:
            raise ValueError("no text layer")
        lines = []
        for rl in raw_lines:   # rebuild words (with x positions) from each line's characters
            words, cur = [], None
            for ch in rl["chars"]:
                if ch["text"].isspace():
                    cur = None; continue
                if cur and ch["x0"] - cur["x1"] <= 1.2:
                    cur["text"] += ch["text"]; cur["x1"] = ch["x1"]
                else:
                    cur = {"text": ch["text"], "x0": ch["x0"], "x1": ch["x1"], "top": ch["top"]}
                    words.append(cur)
            if words:
                lines.append({"top": rl["top"], "words": words, "text": " ".join(w["text"] for w in words)})
        heads = [i for i, l in enumerate(lines) if "MIN" in l["text"].split() and "OR" in l["text"].split() and "DR" in l["text"].split()]
        if len(heads) != 2:
            raise ValueError(f"expected 2 team headers, found {len(heads)}")
        sides = []
        for k, hi in enumerate(heads):
            hdr = lines[hi]
            hw = [w for w in hdr["words"] if w["text"] in {"1Q", "2Q", "3Q", "4Q", "EX", "TOT", "MIN", "M", "A", "%", "OR", "DR", "AS", "ST", "GD", "BS", "TO", "W", "W/O", "T", "U", "D"}]
            if len(hw) < len(FIELDS):
                raise ValueError(f"header has {len(hw)} columns, expected {len(FIELDS)}")
            anchors = [((w["x0"] + w["x1"]) / 2, f) for w, f in zip(hw[:len(FIELDS)], FIELDS)]
            team_name = " ".join(w["text"] for w in hdr["words"] if w["x1"] < hw[0]["x0"])
            left_edge = hw[0]["x0"] - 4
            end = next(i for i in range(hi + 1, len(lines)) if lines[i]["words"][0]["text"] == "TOTAL")
            players = []
            for l in lines[hi + 1:end]:
                ws = l["words"]
                if not ws or not re.search(r"[가-힣A-Za-z]", ws[0]["text"]):
                    continue
                pre = [w["text"] for w in ws if w["x1"] <= left_edge]
                if not pre:   # long name running into the first column: take leading non-numeric words
                    pre = []
                    for w in ws:
                        if re.fullmatch(r"[\d:*]+", w["text"]):
                            break
                        pre.append(w["text"])
                    left_edge = max(left_edge, max((w["x1"] for w in ws if w["text"] in pre), default=left_edge))
                if not pre:
                    continue
                name = pre[0]
                starter = "*" in pre
                number = next((t for t in pre[1:] if t.isdigit()), None)
                vals = {}
                for w in ws:
                    if w["x1"] <= left_edge:
                        continue
                    cx = (w["x0"] + w["x1"]) / 2
                    dist, f = min((abs(cx - ax), f) for ax, f in anchors)
                    if dist < 9 and f not in vals:
                        vals[f] = w["text"]
                players.append({"name": name, "starter": starter, "number": number, "raw": vals})
            total = {}
            for w in lines[end]["words"][1:]:
                cx = (w["x0"] + w["x1"]) / 2
                dist, f = min((abs(cx - ax), f) for ax, f in anchors)
                if dist < 9 and f not in total:
                    total[f] = w["text"]
            sides.append({"team": team_name, "players": players, "total": total})
        return {"sides": sides}

    @staticmethod
    def _num(v):
        try:
            return int(v)
        except (TypeError, ValueError):
            return 0

    def to_lines(self, side: dict, team: str) -> list[PlayerLine]:
        out = []
        for p in side["players"]:
            r = p["raw"]
            mins = minutes(r.get("min"))
            if not mins and not any(self._num(r.get(k)) for k in ("pts", "reb", "ast", "fg2a", "fg3a", "fta")):
                continue  # did not play
            n = self._num
            st = {"min": mins, "pts": n(r.get("pts")), "fg2m": n(r.get("fg2m")), "fg2a": n(r.get("fg2a")),
                  "fg3m": n(r.get("fg3m")), "fg3a": n(r.get("fg3a")), "ftm": n(r.get("ftm")), "fta": n(r.get("fta")),
                  "oreb": n(r.get("oreb")), "dreb": n(r.get("dreb")), "reb": n(r.get("reb")), "ast": n(r.get("ast")),
                  "stl": n(r.get("stl")), "blk": n(r.get("blk")), "tov": n(r.get("tov")), "pf": n(r.get("pf"))}
            out.append(PlayerLine(team=team, name=p["name"], number=p["number"], starter=p["starter"], stats=st))
        return out

    # ---------- Gemini fallback ----------
    def gemini_parse(self, path: str) -> dict | None:
        key = os.environ.get("GEMINI_API_KEY", "").strip()
        if not key:
            return None
        import requests
        model = os.environ.get("GEMINI_MODEL", "gemini-2.5-flash")
        prompt = ("This is a Korean basketball box score sheet. Return JSON only: {\"sides\":[{\"team\":str,\"players\":[{\"name\":str,\"number\":str,"
                  "\"starter\":bool,\"min\":\"MM:SS\",\"pts\":int,\"fg2m\":int,\"fg2a\":int,\"fg3m\":int,\"fg3a\":int,\"ftm\":int,\"fta\":int,"
                  "\"oreb\":int,\"dreb\":int,\"reb\":int,\"ast\":int,\"stl\":int,\"blk\":int,\"tov\":int,\"pf\":int}]}]} with the first team first. "
                  "Blank cells are 0. Skip players with 0:00 minutes.")
        body = {"contents": [{"parts": [{"inline_data": {"mime_type": "application/pdf", "data": base64.b64encode(open(path, "rb").read()).decode()}},
                                        {"text": prompt}]}], "generationConfig": {"responseMimeType": "application/json", "temperature": 0}}
        r = requests.post(f"https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent", params={"key": key}, json=body, timeout=120)
        r.raise_for_status()
        j = json.loads(r.json()["candidates"][0]["content"]["parts"][0]["text"])
        return {"sides": [{"team": s["team"], "players": [{"name": p["name"], "number": p.get("number"), "starter": p.get("starter"),
                                                         "raw": {k: v for k, v in p.items() if k not in ("name", "number", "starter")}} for p in s["players"]]}
                          for s in j["sides"]]}

    # ---------- one game ----------
    def collect_game(self, g: dict) -> Match | None:
        mid = f"kssbf-{g['gmid']}"
        if not g.get("_sheet"):
            log_error(self.source, mid, "no game sheet published yet"); return None
        tmpdir = tempfile.mkdtemp(prefix="kssbf_")
        path = os.path.join(tmpdir, "sheet.pdf")
        try:
            r = self.http.get(BASE + g["_sheet"], timeout=60)
            if r.status_code != 200 or not r.content.startswith(b"%PDF"):
                log_error(self.source, mid, f"sheet download failed ({r.status_code})"); return None
            with open(path, "wb") as f:
                f.write(r.content)
            del r
            match, how = None, None
            for how, parser in (("pdfplumber", self.parse_sheet), ("gemini", self.gemini_parse)):
                try:
                    parsed = parser(path)
                except Exception as e:  # noqa: BLE001 — try the next parser
                    log_error(self.source, mid, f"{how} parse error: {e}"[:300]); continue
                if not parsed:
                    continue
                match = self._build(g, parsed)
                errs = check_basketball(match.to_dict())
                if not errs:
                    break
                log_error(self.source, mid, f"{how}: " + "; ".join(errs[:4]))
                match = None
            if match:
                match.players = [p for p in match.players]
                print(f"  kssbf {g['gmid']}: {match.home_team} {match.score['home']}-{match.score['away']} {match.away_team} ✓ ({how})")
            return match
        finally:
            if os.path.exists(path):
                os.remove(path)
            os.rmdir(tmpdir)
            assert not os.path.exists(path), "temp PDF must be gone"

    def _build(self, g: dict, parsed: dict) -> Match:
        home, away = parsed["sides"][0], parsed["sides"][1]
        dt = g["date"].replace(" ", "T") + ":00+09:00" if re.match(r"\d{4}-\d\d-\d\d \d\d:\d\d$", g["date"]) else g["date"]
        periods = []
        for q in ("q1", "q2", "q3", "q4", "ex"):
            h, a = home.get("total", {}).get(q), away.get("total", {}).get(q)
            if h is not None or a is not None:
                periods.append([self._num(h), self._num(a)])
        return Match(sport="basketball", source=self.source, league="hs", season=self.season, match_id=f"kssbf-{g['gmid']}",
                     match_date=dt, home_team=short_school(g["home"]), away_team=short_school(g["away"]),
                     score={"home": g["hs"], "away": g["as"], "periods": periods},
                     competition=g["contest"]["name"], round=g.get("round"), source_page=list_page_url(g["contest"]["ctchk"]),
                     players=self.to_lines(home, "home") + self.to_lines(away, "away"))

    # ---------- incremental run ----------
    def run(self, synced: set[str], max_games: int = 60, only_gmid: str | None = None) -> list[Match]:
        from core.http import STATE
        ff = STATE / "kssbf_failures.json"
        fails = json.loads(ff.read_text()) if ff.exists() else {}
        out = []
        contests = self.contests()
        print(f"  tournaments {self.season}:", ", ".join(c["name"] for c in contests))
        if only_gmid:   # the weekend league holds most games; look there first
            contests.sort(key=lambda c: c["ctchk"] != "H")
        for c in contests:
            for g in self.games(c):
                mid = f"kssbf-{g['gmid']}"
                if only_gmid and g["gmid"] != only_gmid:
                    continue
                if mid in synced or (fails.get(mid, 0) >= 3 and not only_gmid):
                    continue   # synced, or rejected three times (see error_logs/) — stop asking the server
                if len(out) >= max_games:
                    break
                m = self.collect_game(g)
                if m:
                    out.append(m); fails.pop(mid, None)
                else:
                    fails[mid] = fails.get(mid, 0) + 1
                if only_gmid:
                    break
            else:
                continue
            break
        ff.write_text(json.dumps(fails, indent=1))
        return out

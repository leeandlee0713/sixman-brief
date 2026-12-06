"""Publish validated matches and complete season aggregates from official sources."""
from __future__ import annotations
import json, re
from collections import defaultdict
from datetime import datetime, timedelta, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parent
SITE = ROOT.parent
STATE = ROOT / "state"
DISCLAIMER = "본 사이트는 각 연맹·리그의 공식·제휴 사이트가 아니며, 공개된 기록을 바탕으로 독자 가공한 비공식 통계 페이지입니다. 오류 및 삭제 요청 시 즉시 반영합니다."
KST = timezone(timedelta(hours=9))


def _load(p: Path, default):
    return json.loads(p.read_text(encoding="utf-8")) if p.exists() else default


def _dump(p: Path, obj, indent=None) -> bool:
    p.parent.mkdir(parents=True, exist_ok=True)
    new = json.dumps(obj, ensure_ascii=False, indent=indent)
    if p.exists() and p.read_text(encoding="utf-8") == new:
        return False
    temp=p.with_suffix(p.suffix+".tmp")
    temp.write_text(new, encoding="utf-8")
    temp.replace(p)
    return True


class Publisher:
    def __init__(self, data_dir=None, state_dir=None):
        self.data = Path(data_dir) if data_dir else SITE / "data"
        self.synced_file = (Path(state_dir) if state_dir else STATE) / "synced_ids.json"
        self.synced = set(_load(self.synced_file, []))
        self.changed: list[str] = []

    def _rel(self, f: Path) -> str:
        return str(f.relative_to(SITE)) if f.is_relative_to(SITE) else str(f)

    def upsert(self, matches: list[dict]) -> dict[str, list[dict]]:
        by_file = defaultdict(list)
        for m in matches:
            by_file[(m["league"], m["season"])].append(m)
        touched = {}
        for (league, season), ms in by_file.items():
            f = self.data / "matches" / "basketball" / league / f"{season}.json"
            cur = {x["match_id"]: x for x in _load(f, {"matches": []})["matches"]}
            for m in ms:
                cur[m["match_id"]] = m
                self.synced.add(m["match_id"])
            allm = sorted(cur.values(), key=lambda x: x["match_date"])
            if _dump(f, {"league": league, "season": season, "updated": datetime.now(KST).isoformat(timespec="minutes"), "matches": allm}):
                self.changed.append(self._rel(f))
            touched[league] = allm
        return touched

    # ---------- derived files ----------
    @staticmethod
    def _totals(matches: list[dict], team_of, pid_of):
        players, teams = {}, defaultdict(lambda: {"w": 0, "l": 0, "pf": 0, "pa": 0})
        for m in matches:
            h, a = m["score"]["home"], m["score"]["away"]
            for side, mine, opp in (("home", h, a), ("away", a, h)):
                t = team_of(m, side)
                teams[t]["w" if mine > opp else "l"] += 1
                teams[t]["pf"] += mine; teams[t]["pa"] += opp
            for p in m["players"]:
                t = team_of(m, p["team"])
                pid = pid_of(m, p, t)
                s = p["stats"]
                r = players.setdefault(pid, {"id": pid, "n": p["name"], "t": t, "gp": 0, "min": 0.0, "pts": 0, "fgm": 0, "fga": 0, "tpm": 0, "tpa": 0,
                                              "ftm": 0, "fta": 0, "orb": 0, "drb": 0, "reb": 0, "ast": 0, "stl": 0, "blk": 0, "tov": 0, "pf": 0, "_n": {}, "_miss": {}})
                r["gp"] += 1
                if p.get("number"):
                    r["_n"][p["number"]] = r["_n"].get(p["number"], 0) + 1
                pairs = {"min": "min", "pts": "pts", "ftm": "ftm", "fta": "fta", "orb": "oreb", "drb": "dreb", "reb": "reb",
                         "ast": "ast", "stl": "stl", "blk": "blk", "tov": "tov", "pf": "pf", "tpm": "fg3m", "tpa": "fg3a"}
                for dst, src in pairs.items():
                    v = s.get(src)
                    if v is None:
                        r["_miss"][dst] = r["_miss"].get(dst, 0) + 1
                    else:
                        r[dst] = round(r[dst] + v, 2)
                for dst, a2, a3 in (("fgm", "fg2m", "fg3m"), ("fga", "fg2a", "fg3a")):
                    if s.get(a2) is not None and s.get(a3) is not None:
                        r[dst] += s[a2] + s[a3]
                    else:
                        r["_miss"][dst] = r["_miss"].get(dst, 0) + 1
        for r in players.values():
            r["jersey"] = max(r["_n"], key=r["_n"].get) if r["_n"] else None
            for k, n in r.pop("_miss").items():
                if n > 0:
                    r[k] = None          # never reported by this source
            del r["_n"]
            if r["min"] is not None:
                r["min"] = round(r["min"], 1)
        return list(players.values()), teams

    def build_hs(self, matches: list[dict]):
        f = self.data / "hs.json"
        cur = _load(self.data / "hs.json", {})
        players, teams = self._totals(matches, lambda m, side: m["home_team"] if side == "home" else m["away_team"],
                                      lambda m, p, t: f"hs-{t}-{p['name']}")
        # keep the expert prospect board; point it at the new ids
        pros = cur.get("prospects", [])
        for x in pros:
            pid = f"hs-{x['school']}-{x['n']}"
            if any(p["id"] == pid for p in players):
                x["pid"] = pid
        out = {"league": "hs", "season": str(max((m["season"] for m in matches), default="")),
               "source": "한국중고농구연맹 경기 기록지", "updated": datetime.now(KST).isoformat(timespec="minutes"),
               "sourcePage": "http://www.kssbf.or.kr/game/contest.php", "disclaimer": DISCLAIMER,
               "note": (f"한국중고농구연맹 국내대회 남고부 {len(matches)}경기의 공식 기록지에서 숫자만 추출해 합산했습니다. "
                        "선수별 득점 합계가 팀 최종 점수와 맞지 않는 경기는 반영하지 않습니다. 기록지 원본은 저장·게시하지 않습니다."),
               "teams": [{"id": t, "ko": t, **v} for t, v in sorted(teams.items())],
               "players": players, "prospects": pros, "prospectSource": cur.get("prospectSource")}
        if _dump(f, out):
            self.changed.append(self._rel(f))

    def build_domestic(self, league: str, matches: list[dict]):
        from adapters.domestic import ADAPTERS
        f = self.data / f"{league}.json"
        players, teams = self._totals(matches, lambda m, side: m["home_team"] if side == "home" else m["away_team"],
                                      lambda m, p, t: f"{league}-{m['source']}-{p.get('player_id') or p['name']}-{t}")
        out = {"league": league, "season": matches[-1]["season"] if matches else "", "source": ADAPTERS[league].label,
               "sourcePage": ADAPTERS[league].list_page or ADAPTERS[league].page, "coverage": {"complete": True, "games": len(matches)},
               "note": f"공식 출처에서 확인한 종료 경기 {len(matches)}건을 검증해 합산했습니다. 선수 미출전 행은 출전 경기 수에서 제외합니다.",
               "updated": datetime.now(KST).isoformat(timespec="minutes"), "snapshot": False, "disclaimer": DISCLAIMER,
               "teams": [{"id": t, "name": t, **v} for t, v in sorted(teams.items())], "players": players}
        if _dump(f, out):
            self.changed.append(self._rel(f))

    def build_recent(self, league: str, matches: list[dict]):
        rec = []
        for m in sorted(matches, key=lambda x: x["match_date"], reverse=True)[:40]:
            top = {}
            for side in ("home", "away"):
                ps = [p for p in m["players"] if p["team"] == side]
                b = max(ps, key=lambda p: p["stats"].get("pts") or 0) if ps else None
                top[side] = {"name": b["name"], "pts": b["stats"].get("pts"), "reb": b["stats"].get("reb"), "ast": b["stats"].get("ast")} if b else None
            rec.append({"id": m["match_id"], "date": m["match_date"][:16], "competition": m.get("competition"), "round": m.get("round"),
                        "home": m["home_team"], "away": m["away_team"], "hs": m["score"]["home"], "as": m["score"]["away"],
                        "periods": m["score"].get("periods"), "top": top, "source": m["source"]})
        if _dump(self.data / "games" / f"{league}.json", {"league": league, "updated": datetime.now(KST).isoformat(timespec="minutes"),
                                                         "disclaimer": DISCLAIMER, "games": rec}):
            self.changed.append(self._rel(self.data / "games" / f"{league}.json"))

    def publish(self, matches: list[dict], domestic_reports=None) -> list[str]:
        reports=domestic_reports or {}
        touched=self.upsert(matches) if matches else {}
        # Keep retained archives on the same public-listing provenance contract after an adapter update.
        if reports:
            from adapters.domestic import ADAPTERS
            for league,report in reports.items():
                archive=self.data / 'matches' / 'basketball' / league / (report['season']+'.json')
                if not archive.exists():continue
                payload=_load(archive,{})
                source_page=ADAPTERS[league].list_page or ADAPTERS[league].page
                for m in payload['matches']:
                    m['source_page']=source_page
                    names=report.get('teamNames',{}).get(m['match_id'])
                    if names:m['home_team'],m['away_team']=names
                    if league=='eu_gbl':
                        for p in m['players']:p['name']=re.sub(r'^#\d+\s*','',p['name']).strip()
                if _dump(archive,payload):
                    self.changed.append(self._rel(archive))
                    touched[league]=payload['matches']
        for league in touched:
            allm=[]
            for f in (self.data / "matches" / "basketball" / league).glob("*.json"):
                allm += _load(f,{"matches":[]})["matches"]
            if league.startswith("eu_"):
                season=reports.get(league,{}).get("season")
                allm=[m for m in allm if m["season"]==season]
            self.build_recent(league,allm)
            if league=="hs":self.build_hs(allm)
        if reports:
            status=_load(self.data / "status.json",{"sources":{}})
            for league,report in reports.items():
                ids=set(report["matchIds"])
                complete=bool(ids) and report["ok"] and not report["errors"] and ids<=self.synced and report["scope"]=="season"
                f=self.data / f"{league}.json"
                if complete:
                    archive=self.data / "matches" / "basketball" / league / (report["season"]+".json")
                    games=_load(archive,{"matches":[]})["matches"]
                    # Also require the archived records, not only the ID ledger.
                    complete=ids<={m["match_id"] for m in games}
                    if complete and (league in touched or _load(f,{}).get("snapshot",True)):
                        self.build_domestic(league,games)
                previous=_load(f,{})
                status.setdefault("sources",{})[league]={
                    "ok":report["ok"] and not report["errors"], "mode":"official" if complete else "initial_sync" if previous.get("snapshot",True) else "retained",
                    "at":previous.get("updated"), "checkedAt":datetime.now(KST).isoformat(timespec="minutes"),
                    "players":len(previous.get("players",[])), "finished":len(ids), "validated":len(ids & self.synced),
                    "errors":report["errors"], "note":"공식 종료 경기 검증 완료" if complete else "기존 시즌 기록 유지 · 공식 경기 수집/검증 중"}
            from adapters.domestic import SNAPSHOTS
            for league,reason in SNAPSHOTS.items():
                previous=_load(self.data / f"{league}.json",{})
                status.setdefault("sources",{})[league]={"ok":bool(previous),"mode":"snapshot","at":previous.get("updated"),
                                                        "note":"자동 갱신 제외(스냅샷) · "+reason}
            if _dump(self.data / "status.json",status,indent=1):self.changed.append(self._rel(self.data / "status.json"))
        if matches:
            _dump(self.synced_file,sorted(self.synced),indent=0)
        return self.changed

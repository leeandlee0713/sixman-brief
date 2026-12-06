"""European basketball adapter.

1) EuroLeague (E) / EuroCup (U) — the euroleague-api package (wrapper of the official live API).
2) Domestic leagues (ACB, BSL, GBL, LBA, LNB, BBL, ABA, LKL, Israel, VTB) — API-Basketball (API-Sports),
   key in API_BASKETBALL_KEY, daily budget enforced by core.http.Quota. Without a key the adapter runs on
   tests/fixtures/api_basketball/*.json (mock mode) and must never publish to the live site.
No HTML scraping of bot-protected sites.
"""
from __future__ import annotations
import json, os, random, time
from pathlib import Path

from core.http import Polite, Quota, STATE
from core.schema import Match, PlayerLine, minutes

ROOT = Path(__file__).resolve().parents[1]
FIX = ROOT / "tests" / "fixtures" / "api_basketball"

# site league key → (search term, country) for API-Basketball /leagues lookup
DOMESTIC = {
    "eu_acb": ("ACB", "Spain"), "eu_bsl": ("Super Ligi", "Turkey"), "eu_gbl": ("A1", "Greece"),
    "eu_lba": ("Lega A", "Italy"), "eu_lnb": ("LNB", "France"), "eu_bbl": ("BBL", "Germany"),
    "eu_aba": ("ABA League", None), "eu_lkl": ("LKL", "Lithuania"), "eu_isr": ("Super League", "Israel"),
    "eu_vtb": ("VTB United League", None),
}


def _name(raw: str) -> str:
    """'MOTLEY, JOHNATHAN' → 'Johnathan Motley'"""
    raw = str(raw or "").strip()
    if "," in raw:
        last, first = [x.strip() for x in raw.split(",", 1)]
        raw = f"{first} {last}"
    return " ".join(w.capitalize() if w.isupper() else w for w in raw.split())


def _sleep():
    time.sleep(random.uniform(2.0, 3.0))


def _i(v):
    try:
        return int(float(v))
    except (TypeError, ValueError):
        return None


# ───────────────────────── EuroLeague / EuroCup ─────────────────────────
class EuroLeagueAPI:
    def __init__(self, comp: str = "E", season: int = 2026):
        from euroleague_api.boxscore_data import BoxScoreData
        from euroleague_api.game_stats import GameStats
        self.comp, self.season = comp, season
        self.box, self.games_api = BoxScoreData(comp), GameStats(comp)
        self.league = "el" if comp == "E" else "ec"
        self.source = "euroleague" if comp == "E" else "eurocup"

    def played_games(self) -> list[dict]:
        df = self.box.get_gamecodes_season(self.season)
        rows = df.to_dict("records")
        out = []
        for r in rows:
            played = r.get("played", r.get("Played"))
            if played in (False, "false", 0):
                continue
            code = r.get("gameCode", r.get("Gamecode", r.get("gamecode")))
            if code is None:
                continue
            out.append({"code": int(code), "row": r})
        return out

    def collect(self, game: dict) -> Match:
        code = game["code"]
        rep = self.games_api.get_game_report(season=self.season, game_code=code).to_dict("records")
        r = {**game["row"], **(rep[0] if rep else {})}     # game report carries clubs and final score
        time.sleep(random.uniform(2.0, 3.0))
        df = self.box.get_players_boxscore_stats(self.season, code)
        recs = df.to_dict("records")
        home_code = r.get("local.club.code") or r.get("homeCode")
        players = []
        for x in recs:
            pid = str(x.get("Player_ID", "")).strip()
            if pid.lower() in ("team", "total", "") or str(x.get("Player", "")).lower() in ("team", "total"):
                continue
            is_home = x.get("Home")
            side = "home" if (is_home in (1, True, "1") if is_home is not None else x.get("Team") == home_code) else "away"
            fg2m, fg2a = _i(x.get("FieldGoalsMade2")), _i(x.get("FieldGoalsAttempted2"))
            fg3m, fg3a = _i(x.get("FieldGoalsMade3")), _i(x.get("FieldGoalsAttempted3"))
            st = {"min": minutes(x.get("Minutes")), "pts": _i(x.get("Points")), "fg2m": fg2m, "fg2a": fg2a, "fg3m": fg3m, "fg3a": fg3a,
                  "ftm": _i(x.get("FreeThrowsMade")), "fta": _i(x.get("FreeThrowsAttempted")),
                  "oreb": _i(x.get("OffensiveRebounds")), "dreb": _i(x.get("DefensiveRebounds")), "reb": _i(x.get("TotalRebounds")),
                  "ast": _i(x.get("Assistances")), "stl": _i(x.get("Steals")), "blk": _i(x.get("BlocksFavour")),
                  "tov": _i(x.get("Turnovers")), "pf": _i(x.get("FoulsCommited"))}
            if not st["min"] and not st["pts"]:
                continue
            players.append(PlayerLine(team=side, name=_name(x.get("Player")), number=str(x.get("Dorsal") or "") or None,
                                      starter=bool(x.get("IsStarter")) if x.get("IsStarter") is not None else None,
                                      player_id=pid.lstrip("P"), stats=st))
        return Match(sport="basketball", source=self.source, league=self.league, season=f"{self.season}-{str(self.season + 1)[2:]}",
                     match_id=f"{self.source}-{self.season}-{code}", match_date=r.get("utcDate") or r.get("date") or "",
                     home_team=r.get("local.club.name") or "", away_team=r.get("road.club.name") or "",
                     score={"home": _i(r.get("local.score")), "away": _i(r.get("road.score")), "periods": []},
                     competition="EuroLeague" if self.comp == "E" else "EuroCup", round=str(r.get("Round") or r.get("round") or ""),
                     source_page="https://www.euroleaguebasketball.net/", players=players)

    def run(self, synced: set[str], max_games: int = 40) -> list[Match]:
        out = []
        for g in self.played_games():
            mid = f"{self.source}-{self.season}-{g['code']}"
            if mid in synced:
                continue
            if len(out) >= max_games:
                break
            _sleep()
            try:
                out.append(self.collect(g))
            except Exception as e:  # noqa: BLE001
                from core.validator import log_error
                log_error(self.source, mid, f"collect error: {e}"[:300])
        return out


# ───────────────────────── API-Basketball (domestic leagues) ─────────────────────────
class APIBasketball:
    BASE = "https://v1.basketball.api-sports.io"

    def __init__(self, season: str = "2026-2027", daily_limit: int = 95, mock: bool | None = None):
        self.key = os.environ.get("API_BASKETBALL_KEY", "").strip()
        self.mock = (not self.key) if mock is None else mock
        self.season = season
        self.http = Polite(headers={"x-apisports-key": self.key}) if not self.mock else None
        self.quota = Quota("api_basketball", daily_limit) if not self.mock else None
        self.ids_file = STATE / "api_basketball_leagues.json"

    def _get(self, path: str, params: dict, cache_hours=0) -> dict:
        if self.mock:
            name = path.strip("/").replace("/", "_") + "_" + "_".join(f"{k}-{v}" for k, v in sorted(params.items())) + ".json"
            f = FIX / name
            return json.loads(f.read_text()) if f.exists() else {"response": []}
        self.quota.spend()
        r = self.http.get(self.BASE + path, params=params, cache_hours=cache_hours)
        j = r.json()
        if j.get("errors"):
            raise RuntimeError(f"API-Basketball error: {j['errors']}")
        return j

    def league_id(self, key: str) -> int | None:
        ids = json.loads(self.ids_file.read_text()) if self.ids_file.exists() else {}
        if key in ids:
            return ids[key]
        term, country = DOMESTIC[key]
        params = {"search": term}
        if country:
            params["country"] = country
        res = self._get("/leagues", params, cache_hours=24 * 30).get("response", [])
        hit = next((x for x in res if x.get("type", "League") == "League"), res[0] if res else None)
        if hit and not self.mock:
            ids[key] = hit["id"]
            STATE.mkdir(exist_ok=True)
            self.ids_file.write_text(json.dumps(ids, indent=1))
        return hit["id"] if hit else None

    def finished_games(self, key: str) -> list[dict]:
        lid = self.league_id(key)
        if not lid:
            return []
        res = self._get("/games", {"league": lid, "season": self.season}, cache_hours=6).get("response", [])
        return [g for g in res if (g.get("status") or {}).get("short") in ("FT", "AOT")]

    def collect(self, key: str, g: dict) -> Match:
        res = self._get("/games/statistics/players", {"id": g["id"]}).get("response", [])
        home_id = g["teams"]["home"]["id"]
        players = []
        for x in res:
            fg, fga = _i((x.get("field_goals") or {}).get("total")), _i((x.get("field_goals") or {}).get("attempts"))
            t3, t3a = _i((x.get("threepoint_goals") or {}).get("total")), _i((x.get("threepoint_goals") or {}).get("attempts"))
            st = {"min": minutes(x.get("minutes")), "pts": _i(x.get("points")),
                  "fg2m": fg - t3 if fg is not None and t3 is not None else None, "fg2a": fga - t3a if fga is not None and t3a is not None else None,
                  "fg3m": t3, "fg3a": t3a, "ftm": _i((x.get("freethrows_goals") or {}).get("total")), "fta": _i((x.get("freethrows_goals") or {}).get("attempts")),
                  "oreb": None, "dreb": None, "reb": _i((x.get("rebounds") or {}).get("total")), "ast": _i(x.get("assists")),
                  "stl": None, "blk": None, "tov": None, "pf": None}
            if not st["min"] and not st["pts"]:
                continue
            players.append(PlayerLine(team="home" if x["team"]["id"] == home_id else "away", name=x["player"]["name"],
                                      player_id=str(x["player"]["id"]), stats=st))
        sh, sa = g["scores"]["home"], g["scores"]["away"]
        periods = [[_i(sh.get(f"quarter_{q}")) or 0, _i(sa.get(f"quarter_{q}")) or 0] for q in (1, 2, 3, 4)]
        if sh.get("over_time") or sa.get("over_time"):
            periods.append([_i(sh.get("over_time")) or 0, _i(sa.get("over_time")) or 0])
        return Match(sport="basketball", source="api_basketball", league=key, season=self.season.replace("-20", "-"),
                     match_id=f"apibb-{g['id']}", match_date=g.get("date", ""), home_team=g["teams"]["home"]["name"],
                     away_team=g["teams"]["away"]["name"], score={"home": _i(sh.get("total")), "away": _i(sa.get("total")), "periods": periods},
                     competition=(g.get("league") or {}).get("name"), round=g.get("week"), source_page="https://www.api-basketball.com/",
                     players=players)

    def run(self, synced: set[str], leagues=None, max_games: int = 40) -> list[Match]:
        out = []
        for key in leagues or DOMESTIC:
            try:
                games = self.finished_games(key)
            except RuntimeError as e:
                print("  api-basketball:", e); break
            for g in games:
                mid = f"apibb-{g['id']}"
                if mid in synced or len(out) >= max_games:
                    continue
                if self.quota and self.quota.left < 2:
                    print("  api-basketball: daily budget left < 2, stopping"); return out
                try:
                    out.append(self.collect(key, g))
                except Exception as e:  # noqa: BLE001
                    from core.validator import log_error
                    log_error("api_basketball", mid, f"collect error: {e}"[:300])
        return out

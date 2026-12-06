"""EuroLeague and EuroCup official live API adapter."""
from __future__ import annotations
import random, time

from core.schema import Match, PlayerLine, minutes


def _name(raw: str) -> str:
    """'MOTLEY, JOHNATHAN' → 'Johnathan Motley'"""
    raw = str(raw or "").strip()
    if "," in raw:
        last, first = [x.strip() for x in raw.split(",", 1)]
        raw = f"{first} {last}"
    return " ".join(w.title() if w.isupper() else w for w in raw.split())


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

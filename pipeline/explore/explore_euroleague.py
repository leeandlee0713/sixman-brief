"""EuroLeague / EuroCup exploration with the euroleague-api package (official live API wrapper)."""
import inspect
import pandas as pd
from common import polite_sleep, hr
from euroleague_api.boxscore_data import BoxScoreData
from euroleague_api.game_stats import GameStats

pd.set_option("display.width", 200); pd.set_option("display.max_columns", 40)
for comp in ["E", "U"]:
    hr(f"{'EuroLeague' if comp == 'E' else 'EuroCup'} — season 2026, game 1")
    try:
        gs = GameStats(comp)
        rep = gs.get_game_report(season=2026, game_code=1)
        print("game report columns:", list(rep.columns)[:40]); print(rep.head(1).T.head(30))
    except Exception as e: print("game report error:", e)
    polite_sleep()
    try:
        box = BoxScoreData(comp).get_player_boxscore_stats_data(season=2026, gamecode=1)
        print("\nplayer boxscore columns:", list(box.columns)); print(box.head(5))
        pts = box.groupby("Team")["Points"].sum() if "Points" in box and "Team" in box else None
        print("\nsum of player points by team:", pts.to_dict() if pts is not None else "(columns differ)")
    except Exception as e: print("boxscore error:", e)
    polite_sleep()
hr("available methods")
for cls in (BoxScoreData, GameStats):
    print(cls.__name__, [m for m, _ in inspect.getmembers(cls, inspect.isfunction) if not m.startswith("_")])

"""Basketball sync pipeline: collect → validate → publish.

  python run_pipeline.py --source all
  python run_pipeline.py --source kssbf --gmid 10627        # one game (end-to-end test)
  python run_pipeline.py --source euro_basketball --mock    # API-Basketball fixtures, writes to out_mock/
"""
from __future__ import annotations
import argparse, json, os, sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))


def load_env(path: Path):
    """Minimal .env loader (KEY=value lines). Real environment variables win."""
    if not path.exists():
        return
    for line in path.read_text(encoding="utf-8").splitlines():
        line = line.strip()
        if line and not line.startswith("#") and "=" in line:
            k, v = line.split("=", 1)
            os.environ.setdefault(k.strip(), v.strip().strip('"').strip("'"))


load_env(Path(__file__).resolve().parent / ".env")
from core.validator import validate          # noqa: E402
from publisher import Publisher              # noqa: E402


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--source", choices=["all", "kssbf", "euro_basketball", "euroleague", "api_basketball"], default="all")
    ap.add_argument("--max-games", type=int, default=60)
    ap.add_argument("--gmid", help="KSSBF game id to sync (test)")
    ap.add_argument("--el-game", type=int, help="EuroLeague game code to sync (test)")
    ap.add_argument("--season", default=None)
    ap.add_argument("--mock", action="store_true", help="API-Basketball from fixtures; output to out_mock/")
    a = ap.parse_args()

    if a.mock:
        os.environ["PIPELINE_MOCK"] = "1"
    pub = Publisher(mock=a.mock)
    collected, ok = [], []
    want = lambda s: a.source in ("all", s) or (a.source == "euro_basketball" and s in ("euroleague", "api_basketball"))

    if want("kssbf") and not a.mock:
        from adapters.kssbf_basketball import KSSBF
        print("▶ KSSBF")
        collected += KSSBF(season=a.season).run(pub.synced, max_games=a.max_games, only_gmid=a.gmid)
    if want("euroleague") and not a.mock:
        from adapters.euro_basketball import EuroLeagueAPI
        for comp in ("E", "U"):
            print("▶ EuroLeague" if comp == "E" else "▶ EuroCup")
            api = EuroLeagueAPI(comp)
            if a.el_game:
                if comp == "E":
                    g = next(g for g in api.played_games() if g["code"] == a.el_game)
                    collected.append(api.collect(g))
                continue
            collected += api.run(pub.synced, max_games=a.max_games)
    if want("api_basketball"):
        from adapters.euro_basketball import APIBasketball
        ab = APIBasketball(mock=a.mock or None)
        print("▶ API-Basketball", "(mock fixtures)" if ab.mock else "")
        if ab.mock and not a.mock:
            print("  no API_BASKETBALL_KEY → skipped on the live run (use --mock to test the mapping)")
        else:
            collected += ab.run(pub.synced, max_games=a.max_games)

    for m in collected:
        d = m.to_dict()
        if validate(d):
            ok.append(d)
    changed = pub.publish(ok)
    summary = {"collected": len(collected), "validated": len(ok), "rejected": len(collected) - len(ok), "changed": changed}
    print("\n" + json.dumps(summary, ensure_ascii=False, indent=1))
    Path(__file__).with_name("last_run.json").write_text(json.dumps(summary, ensure_ascii=False, indent=1))


if __name__ == "__main__":
    main()

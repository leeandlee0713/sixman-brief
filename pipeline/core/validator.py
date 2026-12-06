"""Cross-checks before anything reaches the site. Failures go to error_logs/ (source, match id, reason only)."""
from __future__ import annotations
import json, math
from datetime import datetime, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
LOGS = ROOT / "error_logs"
REQUIRED = ("sport", "source", "league", "season", "match_id", "match_date", "home_team", "away_team", "score")


def log_error(source: str, match_id: str, reason: str):
    LOGS.mkdir(exist_ok=True)
    now = datetime.now(timezone.utc)
    with open(LOGS / f"{now:%Y-%m}.jsonl", "a", encoding="utf-8") as f:
        f.write(json.dumps({"at": now.isoformat(timespec="seconds"), "source": source,
                            "match_id": match_id, "reason": reason}, ensure_ascii=False) + "\n")


def check_basketball(m: dict) -> list[str]:
    errs = [f"missing field: {k}" for k in REQUIRED if m.get(k) in (None, "", {})]
    sc = m.get("score") or {}
    if not isinstance(sc.get("home"), int) or not isinstance(sc.get("away"), int):
        errs.append("score is not two integers")
    if isinstance(sc.get("home"), int) and isinstance(sc.get("away"), int):
        if sc["home"] <= 0 or sc["away"] <= 0 or sc["home"] == sc["away"]:
            errs.append("invalid final basketball score")
    players = m.get("players") or []
    seen=set()
    for p in players:
        if p.get("team") not in ("home","away") or not p.get("name"):
            errs.append("invalid player identity/side")
        key=(p.get("team"),p.get("player_id") or p.get("name"))
        if key in seen:errs.append("duplicate player line")
        seen.add(key)
        stats=p.get("stats") or {}
        if not isinstance(stats.get("pts"),int):errs.append("missing player points")
        for k,v in stats.items():
            if v is not None and (not isinstance(v,(int,float)) or not math.isfinite(v) or v < 0 or (k!="min" and int(v)!=v)):
                errs.append("invalid nonnegative stat: "+k)
    if errs:return errs
    if not players:
        errs.append("no player lines")
    for side in ("home", "away"):
        lines = [p for p in players if p["team"] == side]
        if not lines:
            errs.append(f"no {side} players"); continue
        total = sum(int(p["stats"].get("pts") or 0) for p in lines)
        if isinstance(sc.get(side), int) and total != sc[side]:
            errs.append(f"{side} player points {total} != team score {sc[side]}")
        for p in lines:
            s = p["stats"]
            if all(s.get(k) is not None for k in ("fg2m", "fg3m", "ftm")):
                calc = 2 * s["fg2m"] + 3 * s["fg3m"] + s["ftm"]
                if calc != s.get("pts"):
                    errs.append(f"{p['name']}: 2*2PM+3*3PM+FTM={calc} != PTS {s.get('pts')}")
            for mk, ak in (("fg2m", "fg2a"), ("fg3m", "fg3a"), ("ftm", "fta")):
                if s.get(mk) is not None and s.get(ak) is not None and s[mk] > s[ak]:
                    errs.append(f"{p['name']}: {mk} > {ak}")
            if all(s.get(k) is not None for k in ("oreb", "dreb", "reb")) and s["oreb"] + s["dreb"] != s["reb"]:
                errs.append(f"{p['name']}: OR+DR != REB")
    periods = sc.get("periods") or []
    if periods and (len(periods)<4 or any(not isinstance(x,list) or len(x)!=2 or any(not isinstance(v,int) or v<0 for v in x) for x in periods)):
        errs.append("invalid period scores")
    elif periods:
        for i, side in enumerate(("home", "away")):
            if isinstance(sc.get(side), int) and sum(x[i] for x in periods) != sc[side]:
                errs.append(f"{side} period sum != final score")
    return errs


def validate(m: dict) -> bool:
    try:
        errs = check_basketball(m) if m.get("sport") == "basketball" else ["unsupported sport"]
    except (ValueError,TypeError,KeyError):
        errs = ["malformed match record"]
    if errs:
        log_error(m.get("source", "?"), m.get("match_id", "?"), "; ".join(errs[:6]))
        return False
    return True

"""Standard match schema shared by every source. Facts only: no images, logos or article text."""
from __future__ import annotations
from dataclasses import dataclass, field, asdict
from typing import Literal, Optional

BASKETBALL_KEYS = ("min", "pts", "fg2m", "fg2a", "fg3m", "fg3a", "ftm", "fta",
                   "oreb", "dreb", "reb", "ast", "stl", "blk", "tov", "pf")


@dataclass
class PlayerLine:
    team: Literal["home", "away"]
    name: str
    number: Optional[str] = None
    starter: Optional[bool] = None
    player_id: Optional[str] = None          # source's own id when it has one
    stats: dict = field(default_factory=dict)  # basketball: BASKETBALL_KEYS ("min" in decimal minutes)


@dataclass
class Match:
    sport: Literal["basketball"]
    source: str                 # kssbf | euroleague | eurocup | lba | lkl | vtb | acb | gbl | aba | isr
    league: str                 # site league key: hs | el | ec | eu_acb ...
    season: str                 # "2026" (KSSBF) or "2026-27"
    match_id: str               # globally unique: "<source>-<id>"
    match_date: str             # ISO 8601 with offset
    home_team: str
    away_team: str
    score: dict                 # {"home": int, "away": int, "periods": [[h, a], ...]}
    competition: Optional[str] = None
    round: Optional[str] = None
    source_page: Optional[str] = None   # public listing page only (never a file download link)
    players: list = field(default_factory=list)

    def to_dict(self) -> dict:
        d = asdict(self)
        d["players"] = [p if isinstance(p, dict) else asdict(p) for p in self.players]
        return d


def minutes(v) -> Optional[float]:
    """'30:52' → 30.87, 35 → 35.0, 'PT34M12S' → 34.2"""
    if v is None or v == "":
        return None
    if isinstance(v, (int, float)):
        return round(float(v), 2)
    s = str(v).strip()
    if s.startswith("PT"):
        import re
        m = re.match(r"PT(?:(\d+)M)?(?:(\d+)S)?", s)
        return round(int(m.group(1) or 0) + int(m.group(2) or 0) / 60, 2) if m else None
    if ":" in s:
        a, b = s.split(":")[:2]
        try:
            return round(int(a) + int(b) / 60, 2)
        except ValueError:
            return None
    try:
        return round(float(s), 2)
    except ValueError:
        return None

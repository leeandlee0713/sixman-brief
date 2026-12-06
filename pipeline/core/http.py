"""Polite HTTP: 2-3 s random delay between requests, robots.txt check, response cache, daily quota."""
from __future__ import annotations
import hashlib, json, os, random, time
from datetime import datetime, timezone
from pathlib import Path
from urllib import robotparser
from urllib.parse import urlparse
import requests

ROOT = Path(__file__).resolve().parents[1]
CACHE = ROOT / "cache"            # git-ignored
STATE = ROOT / "state"
UA = "SixmanBrief-stats/1.0 (+https://leeandlee0713.github.io/sixman-brief/)"


class Polite:
    def __init__(self, min_delay=2.0, max_delay=3.0, headers=None):
        self.s = requests.Session()
        self.s.headers.update({"User-Agent": UA, "Accept-Language": "ko-KR,ko;q=0.9,en;q=0.8", **(headers or {})})
        self.min_delay, self.max_delay = min_delay, max_delay
        self._last = 0.0
        self._robots: dict[str, robotparser.RobotFileParser | None] = {}

    def _wait(self):
        gap = random.uniform(self.min_delay, self.max_delay)
        dt = time.time() - self._last
        if dt < gap:
            time.sleep(gap - dt)
        self._last = time.time()

    def allowed(self, url: str) -> bool:
        host = "{0.scheme}://{0.netloc}".format(urlparse(url))
        if host not in self._robots:
            rp = robotparser.RobotFileParser()
            try:
                self._wait()
                r = self.s.get(host + "/robots.txt", timeout=20)
                if r.status_code == 200:
                    rp.parse(r.text.splitlines())
                    self._robots[host] = rp
                else:                      # 404 etc. → no published rules
                    self._robots[host] = None
            except requests.RequestException:
                self._robots[host] = None
        rp = self._robots[host]
        return True if rp is None else rp.can_fetch(UA, url)

    def get(self, url, *, params=None, check_robots=False, cache_hours=0, **kw) -> requests.Response:
        if check_robots and not self.allowed(url):
            raise PermissionError(f"robots.txt disallows {url}")
        key = None
        if cache_hours:
            key = hashlib.sha1(json.dumps([url, params], sort_keys=True).encode()).hexdigest()
            f = CACHE / f"{key}.json"
            if f.exists() and time.time() - f.stat().st_mtime < cache_hours * 3600:
                r = requests.Response(); r.status_code = 200; r._content = f.read_bytes(); r.encoding = "utf-8"
                return r
        self._wait()
        r = self.s.get(url, params=params, timeout=kw.pop("timeout", 40), **kw)
        if key and r.ok:
            CACHE.mkdir(exist_ok=True)
            (CACHE / f"{key}.json").write_bytes(r.content)
        return r


class Quota:
    """Per-provider daily call budget persisted in state/quota.json (UTC day)."""
    def __init__(self, provider: str, daily_limit: int):
        self.provider, self.limit = provider, daily_limit
        self.file = STATE / "quota.json"
        self.data = json.loads(self.file.read_text()) if self.file.exists() else {}
        today = datetime.now(timezone.utc).strftime("%Y-%m-%d")
        rec = self.data.get(provider, {})
        if rec.get("day") != today:
            rec = {"day": today, "used": 0}
        self.data[provider] = rec

    @property
    def left(self) -> int:
        return self.limit - self.data[self.provider]["used"]

    def spend(self, n=1):
        if self.left < n:
            raise RuntimeError(f"{self.provider}: daily quota reached ({self.limit})")
        self.data[self.provider]["used"] += n
        STATE.mkdir(exist_ok=True)
        self.file.write_text(json.dumps(self.data, indent=1))

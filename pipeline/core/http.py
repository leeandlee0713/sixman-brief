"""Polite HTTP: 2-3 s random delay between requests, robots.txt check, response cache."""
from __future__ import annotations
import hashlib, json, random, time
from pathlib import Path
from urllib import robotparser
from urllib.parse import urlparse, urljoin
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
                    if r.headers.get("cf-mitigated") or "<html" in r.text.lower():
                        raise PermissionError(f"robots.txt is not a rules file at {host}")
                    rp.parse(r.text.splitlines())
                    self._robots[host] = rp
                elif r.status_code in (404, 410):  # no published rules
                    self._robots[host] = None
                else:
                    raise PermissionError(f"robots.txt unavailable: HTTP {r.status_code} at {host}")
            except requests.RequestException:
                raise PermissionError(f"robots.txt could not be checked at {host}") from None
        rp = self._robots[host]
        return True if rp is None else rp.can_fetch(UA, url)

    def get(self, url, *, params=None, check_robots=False, cache_hours=0, **kw) -> requests.Response:
        target = requests.Request("GET", url, params=params).prepare().url
        if check_robots and not self.allowed(target):
            raise PermissionError(f"robots.txt disallows {target}")
        key = None
        if cache_hours:
            key = hashlib.sha1(json.dumps([url, params], sort_keys=True).encode()).hexdigest()
            f = CACHE / f"{key}.json"
            if f.exists() and time.time() - f.stat().st_mtime < cache_hours * 3600:
                r = requests.Response(); r.status_code = 200; r._content = f.read_bytes(); r.encoding = "utf-8"
                return r
        self._wait()
        timeout=kw.pop("timeout",40)
        if check_robots:
            kw.pop("allow_redirects",None)
            for _ in range(6):
                r=self.s.get(target,timeout=timeout,allow_redirects=False,**kw)
                if r.status_code not in (301,302,303,307,308):break
                target=urljoin(target,r.headers["Location"])
                if not self.allowed(target):raise PermissionError(f"robots.txt disallows redirect {target}")
                self._wait()
            else:raise requests.TooManyRedirects("too many redirects")
        else:
            r=self.s.get(url,params=params,timeout=timeout,**kw)
        if key and r.ok:
            CACHE.mkdir(exist_ok=True)
            (CACHE / f"{key}.json").write_bytes(r.content)
        return r

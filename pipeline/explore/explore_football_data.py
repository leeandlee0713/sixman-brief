"""football-data.org v4 exploration. Works without a key for the competition list; matches need FOOTBALL_DATA_KEY."""
import json, os
import requests
from common import polite_sleep, hr

KEY = os.environ.get("FOOTBALL_DATA_KEY", "").strip()
H = {"X-Auth-Token": KEY} if KEY else {}
B = "https://api.football-data.org/v4"
def show(path, params=None, n=1500):
    r = requests.get(B + path, headers=H, params=params, timeout=30)
    print("GET", path, params or "", "→", r.status_code, "| remaining:", r.headers.get("X-Requests-Available-Minute"), "| reset:", r.headers.get("X-RequestCounter-Reset"))
    try: j = r.json()
    except Exception: print(r.text[:300]); return None
    print(json.dumps(j, ensure_ascii=False)[:n]); return j

hr("key present: " + ("yes" if KEY else "no (structure-only run)"))
hr("1. competitions (free tier list)")
j = show("/competitions", n=800)
if j: print("\ncodes:", [(c["code"], c["name"]) for c in j.get("competitions", [])][:20])
polite_sleep()
hr("2. PL finished matches (needs key)")
m = show("/competitions/PL/matches", {"status": "FINISHED", "limit": 1}, n=2500)
polite_sleep()
if m and m.get("matches"):
    mid = m["matches"][-1]["id"]
    hr(f"3. single match {mid} (goals/bookings detail level)")
    show(f"/matches/{mid}", n=3000)

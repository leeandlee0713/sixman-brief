"""Shared helpers for exploration scripts: polite delay, standard headers."""
import random, time
UA = "SixmanBrief-research/0.1 (+https://leeandlee0713.github.io/sixman-brief/)"
HEADERS = {"User-Agent": UA, "Accept-Language": "ko-KR,ko;q=0.9,en;q=0.8"}

def polite_sleep():
    time.sleep(random.uniform(2.0, 3.0))

def hr(title):
    print("\n" + "=" * 70 + f"\n{title}\n" + "=" * 70, flush=True)

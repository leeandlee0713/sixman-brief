"""KSSBF exploration: robots.txt, contest list HTML, one game sheet PDF layout.
The PDF goes to a temp dir, is parsed for text only, then deleted in `finally`. Nothing is saved or committed."""
import os, re, sys, tempfile
import requests, pdfplumber
from bs4 import BeautifulSoup
from common import HEADERS, polite_sleep, hr

BASE = "http://www.kssbf.or.kr"
s = requests.Session(); s.headers.update(HEADERS)

hr("1. robots.txt")
r = s.get(BASE + "/robots.txt", timeout=20)
print("status", r.status_code, "| body:", r.text[:300].replace("\n", " ") if r.ok else "(none → no crawl rules published)")
polite_sleep()

hr("2. Contest list page (남고부, tmchk=A)")
r = s.get(BASE + "/game/contest.php", params={"ctchk": "H", "bmode": "list", "tmchk": "A"}, timeout=20)
print("status", r.status_code, "len", len(r.text), "encoding", r.encoding, "→ apparent", r.apparent_encoding)
r.encoding = r.apparent_encoding or "utf-8"
soup = BeautifulSoup(r.text, "html.parser")
contests = {}
for a in soup.select("a[href*='ctid']"):
    m = re.search(r"ctid=(\d+)", a["href"])
    if m and a.get_text(strip=True): contests.setdefault(m.group(1), a.get_text(strip=True))
print("contest links (ctid → label):", list(contests.items())[:20])
rows = [tr for tr in soup.select("table tr") if tr.find("td")]
print("rows on page:", len(rows))
games = []
for tr in rows:
    tds = tr.find_all("td")
    txt = [td.get_text(" ", strip=True) for td in tds]
    view = tr.select_one("a[href*='gmid']"); pdf = tr.select_one("a[href*='recfile_download']")
    games.append({"cells": txt, "gmid": re.search(r"gmid=(\d+)", view["href"]).group(1) if view else None,
                  "ctid": re.search(r"ctid=(\d+)", view["href"]).group(1) if view else None,
                  "has_pdf": bool(pdf), "pdf_href": pdf["href"] if pdf else None})
for g in games[:3]: print({k: v for k, v in g.items() if k != "pdf_href"})
print("pagination links:", [a.get_text(strip=True) for a in soup.select("a[href*='page']")][:10])
polite_sleep()

hr("3. Game view page (bmode=view) — what HTML offers without the PDF")
g = next((g for g in games if g["gmid"]), None)
if g:
    r = s.get(BASE + "/game/contest.php", params={"ctchk": "H", "bmode": "view", "ctid": g["ctid"], "gmid": g["gmid"]}, timeout=20)
    r.encoding = r.apparent_encoding or "utf-8"
    for i, t in enumerate(BeautifulSoup(r.text, "html.parser").select("table")):
        print(f"table {i}:", [" | ".join(c.get_text(" ", strip=True) for c in tr.find_all(["th", "td"])) for tr in t.select("tr")][:5])
    polite_sleep()

hr("4. One game sheet PDF → text layout (temp file, deleted right after)")
g = next((g for g in games if g["has_pdf"]), None)
if not g:
    print("no PDF link found"); sys.exit(0)
tmpdir = tempfile.mkdtemp(prefix="kssbf_")
path = os.path.join(tmpdir, "sheet.pdf")
try:
    r = s.get(BASE + g["pdf_href"], timeout=60)
    print("status", r.status_code, "content-type", r.headers.get("content-type"), "bytes", len(r.content))
    with open(path, "wb") as f: f.write(r.content)
    with pdfplumber.open(path) as pdf:
        print("pages", len(pdf.pages))
        for pi, page in enumerate(pdf.pages[:2]):
            text = page.extract_text() or ""
            print(f"\n--- page {pi + 1} text (first 2500 chars) ---\n{text[:2500]}")
            tables = page.extract_tables()
            print(f"\n--- page {pi + 1}: {len(tables)} tables ---")
            for ti, t in enumerate(tables[:4]):
                print(f"table {ti}: {len(t)} rows × {len(t[0]) if t else 0} cols")
                for row in t[:6]: print("   ", row)
            if not text.strip(): print("(no text layer → scanned image; would need OCR/Vision fallback)")
finally:
    if os.path.exists(path): os.remove(path)
    os.rmdir(tmpdir)
    print("\nPDF deleted:", not os.path.exists(path))

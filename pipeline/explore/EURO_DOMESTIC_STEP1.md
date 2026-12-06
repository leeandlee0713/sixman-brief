# 유럽 10개 국내리그 — 1단계 탐색 결과 (2026-12-06, GitHub Actions 미국 IP)

근거 실행: explore-sources #3, #4 (`which=euro`, `pipeline/explore/explore_euro_domestic.py`)

| 리그 | 분류 | 공식 출처 (Actions 응답) | 비고 |
|---|---|---|---|
| LBA (이탈리아) | B-JSON | legabasket.it/api/championships/get-championships-calendar-by-id (200), …/get-championships-matches-scores-by-id?id= (200, 선수별 pun·t2·t3·tl·rimbalzi·ass, quarters) | robots 허용 |
| LKL (리투아니아) | B-JSON | lkl.lt/api/livestream/boxscore/{id} (200, gameStatistics.quarter_scores + boxscore), 일정 lkl.lt/tvarkarastis (200) | 과거 403 → 이번 2회 모두 200. 차단 재발 시 자동 C 처리 |
| VTB | B-JSON | org.infobasket.su/Comp/GetCalendar/?comps=55613&format=json (200, 110경기/종료 64), /Widget/GameBoxScore/{id}?format=json (200) | 리그 공식 통계 공급자 Infobasket (vtb-league.com이 직접 호출) |
| ACB (스페인) | B-HTML | live.acb.com/partidos/{slug}-{id}/estadisticas (200, 서버 렌더링 표) | api2.acb.com 은 401(키 필요) → 사용 안 함 |
| GBL (그리스) | B-HTML | esake.gr/el/action/EsakeResults (200), EsakegameView?idgame=&mode=3 (200) | |
| ABA (아드리아틱) | B-HTML | aba-liga.com/calendar/ (200), /match/{n}/{season}/{round}/Boxscore/… (200) | |
| 이스라엘 위너리그 | B-JSON 일정 + HTML 박스 | basket.co.il/pbp/json/games_all.json (200), game-zone.asp?GameId= (200, 서버 렌더링 표) | |
| BSL (튀르키예) | C | tbf.org.tr 403 Cloudflare 챌린지 | 우회 금지 → 스냅샷 유지 |
| LNB (프랑스) | C | lnb.fr 403 | 스냅샷 유지 |
| BBL (독일) | C | 사이트 200이나 박스스코어 데이터 미노출, api.basketball-bundesliga.de 401 + robots 금지 | 스냅샷 유지 |
| FIBA LiveStats | A 없음 | 루트 404(정상), 위 10개 리그 중 공개 페이지에서 경기 ID를 확인한 리그 없음 | |

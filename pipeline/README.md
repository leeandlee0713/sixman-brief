# 농구 기록 동기화 파이프라인

공식 기록 수집 → 경기별 검증 → JSON 반영. `sync-basketball`은 매일 **03:43 KST**에 고교농구만 갱신합니다. 기본 실행과 `--source all`도 고교농구만 처리합니다. 유로리그·유로컵은 `euroleague`, 유럽 국내 리그는 `euro_domestic`, 두 그룹 모두는 `euro_basketball`을 수동으로 지정한 경우에만 수집합니다.

| 대상 | 코드 | 출처 |
|---|---|---|
| 한국중고농구연맹 남고부 | `adapters/kssbf_basketball.py` | 공식 기록지 PDF: 숫자 추출 후 finally에서 즉시 삭제 |
| 유로리그·유로컵 | `adapters/euro_basketball.py` | 공식 라이브 API |
| LBA·LKL·VTB | `adapters/domestic.py`의 LBA·LKL·VTB | 공식 JSON (VTB는 공식 통계 공급자 Infobasket) |
| ACB·GBL·ABA·이스라엘 | 같은 파일의 ACB·GBL·ABA·Israel | 공식 HTML/서버 내장 JSON. 이스라엘 일정은 JSON |
| BSL·LNB·BBL | 수집 대상에서 제외 | 기존 스냅샷 유지, 자동 갱신 제외 표시 |

## 실행

```bash
pip install -r pipeline/requirements.txt
python -m unittest discover -s pipeline/tests -v
python pipeline/run_pipeline.py --source euro_domestic --max-games 1 --dry-run
python pipeline/run_pipeline.py --source euro_domestic --max-games 100
python pipeline/run_pipeline.py --source euro_domestic --leagues eu_lba,eu_vtb
python pipeline/run_pipeline.py --source all
```

`--dry-run`은 실데이터를 수집·검증하되 사이트 파일과 수집 완료 ID는 변경하지 않습니다. 실행 요약 및 오류 로그는 남깁니다. 한 리그의 실패는 다른 리그의 정상 수집을 중단하지 않습니다. 검증 오류·차단이 있으면 종료 코드는 1이며, 워크플로는 정상 기록을 커밋한 뒤 실패를 표시합니다.

## 운영 규칙

- 키 없는 공식 출처만 이용합니다. 고교 PDF 해석의 선택적 Gemini 폴백만 `GEMINI_API_KEY`를 사용합니다.
- 유럽 국내 리그의 모든 네트워크 요청 간 2~3초 지연. robots.txt 확인 후 요청하며 리디렉션 목적지도 확인합니다. robots 404/410은 규칙 파일 없음, 401/403/429/5xx·통신 실패는 수집 보류입니다. 차단·인증·챌린지를 우회하지 않습니다.
- 502/503/504는 챌린지가 아닌 경우에만 한 번 지연 재시도합니다. 같은 출처에서 3회 연속 실패하면 해당 리그의 남은 요청을 중단합니다. 완료 ID는 다시 수집하지 않습니다. `--max-games`는 리그별 **시도 횟수** 제한입니다.
- 공식 시즌 식별자는 현재 **2026-27**로 고정 검증되어 있습니다. 다음 시즌에는 식별자와 스키마를 재확인해야 합니다. 지원하지 않는 시즌으로 자동 전환하지 않습니다.
- LKL의 KMT, 이스라엘 위너컵·슈퍼컵을 제외합니다. 종료 여부·시즌·경기 ID를 검증합니다. 이스라엘의 `isLive`는 종료 경기에서도 1이므로 당일 경기를 보류하고, 그리스도 당일 경기를 보류합니다. 두 출처 모두 4쿼터 이상과 팀 출전시간 합계(정규시간 200분, 연장당 25분)를 확인합니다.
- 선수 득점 합=팀 점수, 2×2점+3×3점+자유투=득점, 성공≤시도, 공격+수비 리바운드=총 리바운드, 쿼터합=최종 점수를 검사합니다. 음수·비정수 횟수·중복 선수·점수 누락도 거절합니다. 제공되지 않는 쿼터는 빈 목록이며 만들지 않습니다.
- 미출전 선수를 GP에서 제외합니다. 한 경기라도 특정 항목이 누락되면 시즌 해당 합계를 미상으로 표시합니다.
- 경기·시즌을 분리해 저장합니다. 수집 도중 스냅샷을 부분 시즌 합계로 교체하지 않습니다. 발견한 종료 경기 전체의 검증이 완료되어야 시즌 집계를 교체합니다. 실패하면 이전 집계를 유지합니다.
- 이미지·로고·기사 본문을 저장하지 않습니다. 회귀 테스트에는 공식 응답에서 추린 경기·선수·숫자만 포함합니다. PDF 원본은 저장소·사이트에 남기지 않습니다.

검증된 경기: `data/matches/basketball/eu_*/2026-27.json`
최근 경기: `data/games/eu_*.json`
시즌 집계: `data/eu_*.json`
수집 상태: `data/status.json`, `pipeline/state/synced_ids.json`
오류: `pipeline/error_logs/YYYY-MM.jsonl` (소스·경기 ID·원인만)

자동 커밋 뒤에는 Pages 빌드를 명시적으로 요청한다. `GITHUB_TOKEN`으로 푸시한 커밋만으로는 Pages 빌드가 시작되지 않기 때문이다. `pages: write`는 이 저장소의 기존 사이트 빌드 요청에만 사용하며 별도 키나 외부 서비스는 필요하지 않다. 검증 브랜치와 `--dry-run`에서는 배포하지 않는다.

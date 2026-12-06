# 농구 기록 동기화 파이프라인

수집(어댑터) → 검증(core/validator) → 반영(publisher) 순서로 동작합니다. 매일 03:43(KST)에 `sync-basketball` 워크플로가 실행되고, 데이터가 바뀌면 커밋·푸시해 GitHub Pages가 자동 재배포됩니다.

| 소스 | 어댑터 | 방식 | 키 |
|---|---|---|---|
| 한국중고농구연맹(남고부) | `adapters/kssbf_basketball.py` | 대회 목록 HTML → 기록지 PDF(/tmp) → pdfplumber 단어 좌표 파싱 → **finally에서 즉시 삭제** | 없음 (읽기 실패 시 `GEMINI_API_KEY`로 Gemini 폴백) |
| 유로리그·유로컵 | `adapters/euro_basketball.py` `EuroLeagueAPI` | `euroleague-api` 패키지 (공식 라이브 API) | 없음 |
| 유럽 10개 국내 리그 | `adapters/euro_basketball.py` `APIBasketball` | API-Basketball REST, 일일 95회 한도·6시간 캐시 | `API_BASKETBALL_KEY` (없으면 목업만) |

## 지키는 원칙
- 기록지 PDF는 임시 폴더에서 숫자만 읽고 `try…finally`로 지웁니다. 워크플로 마지막에 PDF가 하나라도 남아 있으면 실패 처리합니다. 사이트·저장소에는 `recfile_download` 링크도 남기지 않고, 공식 대회 목록 페이지만 출처로 연결합니다.
- 봇 차단(Cloudflare 등)이 걸린 사이트는 수집하지 않습니다. 유럽 리그는 공식·공개 API만 씁니다.
- 모든 요청 사이 2~3초 랜덤 지연, robots.txt 확인(KSSBF는 robots.txt 없음), `state/synced_ids.json`으로 이미 반영한 경기는 건너뜁니다.
- 로고·사진·기사 본문은 수집하지 않습니다. 경기 일시·대회·팀·선수·스코어·박스스코어 숫자만 저장합니다.
- 선수 득점 합 ≠ 팀 점수, 쿼터 합 ≠ 최종 점수, 2×2점+3×3점+자유투 ≠ 득점, 성공 > 시도, 공격+수비 리바운드 ≠ 리바운드인 경기는 반영하지 않고 `error_logs/YYYY-MM.jsonl`에 소스·경기 ID·원인만 남깁니다.

## 실행
```bash
pip install -r pipeline/requirements.txt
cp pipeline/.env.example pipeline/.env      # 키 입력 (커밋 금지)
python pipeline/run_pipeline.py --source all
python pipeline/run_pipeline.py --source kssbf --gmid 10627      # 한 경기만
python pipeline/run_pipeline.py --source euroleague --el-game 1
python pipeline/run_pipeline.py --source api_basketball --mock   # 목업 → pipeline/out_mock/
```
KSSBF는 2026년 12월 현재 해외(GitHub 미국 서버)에서도 접속됩니다. 해외 접속이 막히면 국내 PC에서 위 명령을 실행한 뒤 `git add data pipeline/state pipeline/error_logs && git commit && git push` 하면 같은 결과가 사이트에 반영됩니다.

## API 키 등록 (GitHub)
저장소 Settings → Secrets and variables → Actions → New repository secret: `API_BASKETBALL_KEY`, `GEMINI_API_KEY`.

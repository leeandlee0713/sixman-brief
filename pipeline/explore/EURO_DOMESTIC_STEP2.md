# 유럽 국내 리그 공식 수집 — 2단계 구현

2026-12-06. 기존 1단계 보고서와 GitHub Actions 로그를 확인하고 공식 응답을 다시 대조했다.

## 탐색 정정

- robots.txt 404/410은 “파일 없음”이다. 명시적 허용 규칙을 확인했다는 뜻이 아니다. 403·429·5xx와 통신 오류는 수집을 보류한다.
- LBA `quarters`는 필터 이름이다. 점수로 사용하지 않는다. VTB 표본의 `ScoreByPeriods`도 null이므로 없는 쿼터 점수는 만들지 않는다.
- ABA 1번 경기의 기존 탐색 URL은 미래 경기였다. 종료된 경기 15번(81–87)의 실제 선수 기록으로 파서를 검증했다.
- 이스라엘 기존 표본 26634는 위너컵이다. 리그 표본 26646(120–93)을 사용한다. 일정의 `game_type=5`만 수집한다.
- ACB는 HTML 내부 서버 렌더링 데이터에 선수·경기 ID가 있다. 키가 필요한 api2 호스트를 호출하지 않고, `/es/liga/calendario`의 전체 일정과 경기 통계 HTML을 사용한다.
- LKL 결과 페이지의 LKL 구역만 순회하며 같은 페이지의 KMT 컵은 제외한다.

## 구현

`adapters/domestic.py`에 리그별 어댑터 7개. 공통 HTTP 지연·robots 확인·차단 중단, 시즌 ID와 경기 종료 검증, 표준 스키마 정규화. 기존 유료 API 코드·키 참조·목업 데이터를 제거했다.

매일 03:43 KST 동기화에 연결했다. 리그별 장애 격리, 수집 ID 중복 방지, 득점·슛·리바운드·쿼터 검증, 안전한 증분 기록을 적용했다. 시즌 전체 종료 경기 수집 전에는 기존 시즌 집계를 유지한다. 매시간 갱신 작업은 유럽 국내 데이터·수집 상태를 덮어쓰지 않는다.

BSL·LNB·BBL은 자동 갱신 제외 스냅샷으로 표시한다. 다음 시즌 ID를 자동 추측하지 않는다. 저장되는 `source_page`는 공식 경기 목록으로 한정하고, 공식 집계에는 기존 RealGM 신상 값을 섞지 않는다. 유럽 국내용 RealGM 수집 함수도 제거했다.

## 로컬 검증

- 공식 표본 7개에서 선수 득점·슛·리바운드·제공된 쿼터 합계 통과.
- 26개 회귀 테스트 통과. 실제 공식 숫자 표본, 종료/대회 제외, 차단 중단, 중복 방지, 검증 오류, 부분 수집 시 스냅샷 보존, 누락 통계와 집계 전환을 검사.
- 모든 사이트 화면 렌더링 검사 통과.
- 시즌 목록: LBA 73, LKL 58, VTB 64, ACB 84, GBL 61, ABA 85, 이스라엘 50 (조사 시점 기준 총 475경기).
- 최신 경기 1개씩 시험 수집: 6개 통과, ABA 503 일시 오류 1건. 해당 오류에 대해 지연 후 한 번만 재시도하는 처리 추가.

GitHub Actions 실제 실행 결과는 후속 검증 후 아래에 기록한다.

## 자동 배포 연결

기존 일일·매시간 워크플로는 봇 커밋만 수행하고 있었다. GitHub 공식 문서상 `GITHUB_TOKEN` 커밋은 Pages 빌드를 유발하지 않는다. 두 워크플로의 main 실행에만 `POST /repos/{owner}/{repo}/pages/builds` 단계를 추가했다. 별도 비밀키 없이 현재 저장소의 Pages 쓰기 권한만 사용한다.

- https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site
- https://docs.github.com/en/rest/pages/pages#request-a-github-pages-build

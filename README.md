# IRON & INK — 1930

1930년 대전략 게임의 **지도·시나리오·프로빈스 건설 기반**입니다. 로컬 브라우저에서 실행합니다.

- 소스 저장소: [khmn0603hial/WorldConqueror](https://github.com/khmn0603hial/WorldConqueror)
- 온라인 게임: [GitHub Pages](https://khmn0603hial.github.io/WorldConqueror/)
- 현재 지도: 73개 선택 국가 · 684개 주 · 5,110개 프로빈스 · 도시 352곳

## 웹 배포

`main` 브랜치에 push하면 GitHub Actions가 테스트와 공간 데이터 검증을 수행하고 GitHub Pages에 배포합니다. 저장소의 **Actions → Deploy WorldConqueror**에서 진행 상태를 확인합니다. 배포 경로와 명령은 [DEPLOYMENT.md](DEPLOYMENT.md)에 정리했습니다.

`npm run build:pages`는 `/WorldConqueror/` 경로용 파일을 `dist-pages/`에 생성합니다. 로컬 실행 파일을 위한 `dist/`는 별도로 유지합니다.

## 실행

이 폴더의 `게임 실행.cmd`를 더블클릭하면 서버가 시작되고 브라우저가 열립니다. 자동으로 열리지 않으면 **http://127.0.0.1:1930** 으로 접속합니다. Node.js 22.12 이상이 필요합니다. 현재 작업 폴더에는 실행용 `dist/`가 생성되어 있습니다.

소스에서 다시 준비할 때:

```powershell
npm ci
npm run build
npm start
```

개발 중 변경을 바로 확인하려면 `npm run dev`를 사용합니다. 같은 포트의 서버를 동시에 실행하지 마세요. `index.html`을 직접 더블클릭하는 방식은 지도 JSON 로딩 때문에 지원하지 않습니다.

## 이번 단계에 포함한 기능

- 국가 색상이 있는 세계 전체 벡터 지도. 확대·축소·이동, 정보 패널 숨기기.
- 1930년 국경 자료를 바탕으로 보정한 국가 및 식민지 소속.
- 73개 플레이 가능한 국가. 국가 검색·대륙 필터·지도 클릭으로 선택.
- 국가 확정 후 나머지 모든 플레이 가능한 국가는 적국으로 분류.
- 강대국(미·영·프·소·독·일) 본토 세분화와 국가별 15개 이상의 도시. 알자스와 로렌·모젤 별도 주.
- 일반 국가 본토 3개 주: 수도 주 4개 프로빈스·도시 3개, 나머지 주 3개 프로빈스·도시 없음.
- 덴마크·노르웨이·스웨덴·핀란드 본토 5개 주: 수도 주 6개 프로빈스·도시 6개, 나머지 주 3개 프로빈스·도시 1개. 아이슬란드는 1개 주·2개 프로빈스.
- 중국 황허·양쯔 유역 전략권 각각 10개 주·주당 6개 프로빈스, 나머지 성 전략권 주당 4개 프로빈스와 성도급 도시.
- 북아프리카 제외 아프리카 및 소련 카자흐·시베리아·북극해: 수도·육상 국경 주는 유지하고, 같은 소유국·코어의 내륙 주를 쌍으로 통합해 주당 2개 프로빈스. 통합 가능한 내륙 주만 절반(홀수는 올림)이므로 전체 주 수가 반드시 절반이 되지는 않음.
- 수도 프로빈스에 실제 수도명, 도시·소유국·통제국·코어·육상 인접 관계 연결.
- 강 349개 선형 피처와 산맥 222개 영역, 산·강/도시/지명 표시 전환.
- 국가·주·프로빈스·코어 지도 모드. 워커 타일 렌더링과 CSS 카메라 이동, 상세 클릭 판정과 선택 오버레이 분리로 끊김 완화.
- 12종 프로빈스 건설 카탈로그, 슬롯/기반시설 제한, 청사진 연속 배치, 순서 변경/환불, 6시간 건설 틱.
- 기반시설 피해로 초과 공장 LIFO 철거, 철강 회수, 실업률·건설력 연동 및 경보.
- 로컬 브라우저에 선택 국가와 건설 진행 저장 및 이어서 보기.

**전투, 부대, 일반 경제, 외교 행동, 항복 계산, 3D 연출은 미구현입니다.** 건설 전용 시계는 1930-01-01부터 진행됩니다. 자원 매장 자료가 없는 현재 지도에서는 제련소 건설을 제한합니다. 건설 초기값·효과·연동 범위는 [CONSTRUCTION.md](CONSTRUCTION.md)에 있습니다. 적국 표시는 사용자가 요청한 초기 관계이며 실제 1930년 외교 관계를 뜻하지 않습니다.

주 경계는 게임용으로 생성한 전략 구획입니다. 실제 1930년 행정구역 경계가 아닙니다. 국경의 정밀도와 일부 시대 보정에는 한계가 있습니다. [DATA_SOURCES.md](DATA_SOURCES.md)에 근거·보정·남은 고증을 기록했습니다.

## 조작

| 동작 | 방법 |
| --- | --- |
| 국가 선택 | 왼쪽 목록 또는 지도 클릭 후 오른쪽 `이 국가로 시작` |
| 지도 이동 | 드래그 / 방향키 |
| 확대·축소 | 휠 / +·− / 두 손가락 확대 |
| 세계 전체 | 지구본 버튼 / Home |
| 지도 모드 | 아래 도구 모음 / 숫자 1–4 |
| 주·프로빈스 정보 | 국가 확정 후 지도 또는 주 목록 클릭 |
| 도시 위치 | 도시 목록 클릭 |
| 검색 | 검색창 / `/` |
| 건설 | 건설 탭 → 청사진 → 자국 프로빈스 클릭 (Esc로 배치 종료) |
| 건설 시간 | 상단 재생/정지 또는 +6시간 |
| 국가 재선택 | 왼쪽 `국가 변경` |

강대국·북유럽 및 일반 국가 수도 주의 3개 도시·중국 성도에는 인구 100만 제한을 적용하지 않습니다. 인구가 확인되지 않은 도시는 인구 수치를 표시하지 않습니다. 아이슬란드는 도시 인구 예외에 포함되지 않지만 수도 프로빈스 이름은 레이캬비크입니다. 항복 계산은 후속 단계입니다.

## 검증

```powershell
npm run check:architecture
npm run check:format
npm test
npm run build
npm run map:check
# 별도 창에서 npm start 실행 후:
npm run test:browser
npm run test:construction
npm run test:performance
```

공간 검증에는 `.venv`의 Python과 Shapely가 필요합니다. 브라우저 검증은 설치된 Chrome 또는 Edge를 사용합니다. 스크린샷은 `test-results/`에 저장합니다. `npm run test:performance`는 별도 실행 중인 로컬 서버를 대상으로 이동 성능을 측정합니다. 측정 조건과 결과는 [PERFORMANCE.md](PERFORMANCE.md)에 있습니다.

**0.4에서는 사용자 요청으로 지도 구획을 갱신했습니다.** 아래 기본 생성기는 0.3 기반 지도입니다. 이를 실행한 뒤 `python scripts/upgrade_geography.py`와 `python scripts/build_construction_profiles.py`를 순서대로 실행해야 0.4 구획이 됩니다. 업그레이드는 중복 적용을 거부합니다.

```powershell
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r scripts/requirements.txt
npm run map:build
npm run map:check
npm run build
```

지도 생성은 고정 시드로 결정론적으로 실행되며, 실행 중 외부 지도 API를 호출하지 않습니다. 생성 결과 `public/world.json`을 체크인 대상으로 관리합니다. Vite와 TypeScript만으로 화면을 구성하고 서버·DB·계정은 필요하지 않습니다.

## 파일 구성

| 경로 | 역할 |
| --- | --- |
| `data/scenario.json` | 국가 이름·색·수도 좌표, 도시와 주요 전략 구획 기준점 |
| `data/layout_rules.json` | 국가 분류·본토 주 수·도시·수도명·중국 성도 설정 |
| `scripts/scenario_layout.py` | 주 생성, 수도·국경 보호, 내륙 통합, 도시·지형 생성 |
| `data/province_rules.json` | 강대국 본토에 남겨 둔 사막 등 기존 밀도 예외 |
| `data/sources/` | 다운로드한 원본 지도 및 라이선스 |
| `scripts/build_world.py` | 시대 보정, 주/프로빈스 생성, 도시 배치, 인접 그래프 |
| `public/world.json` | 브라우저가 읽는 완성된 지도 데이터 |
| `src/types/` | 지도·국가 선택·건설 공용 타입 |
| `src/data/buildings.ts` | 건물 카탈로그 및 밸런스 |
| `src/engine/` | 화면과 독립적인 상태 전이·검증·계산 |
| `src/store/` | 상태 구독·건설 시계·저장 연결 |
| `src/render/` | 카메라·입력·선택·워커 타일 지도 |
| `src/ui/`, `src/styles/` | 기능별 UI와 스타일 |
| `src/main.ts`, `src/app.ts` | 데이터 로딩과 기능 연결 |
| `public/construction-profiles.json` | 기존 지도에 연결되는 해안 프로빈스 ID |
| `tests/`, `scripts/validate_world.py` | 게임 상태와 공간 데이터 검증 |

지도 원본 및 파생 지도 데이터에는 Historical Basemaps의 GPL-3.0 라이선스가 적용됩니다. 원본 라이선스 전문과 재생성 소스를 포함했습니다.

자세한 코드 탐색 경로와 확장 원칙은 [ARCHITECTURE.md](ARCHITECTURE.md)에 정리했습니다.

## 0.4 원통형 지도 및 시간

- 동서 3청크 반복, 극지 클램프, 복제 지도 클릭의 원본 ID 유지. 드래그 중 휠 확대 기준점 갱신.
- 지형 모드에서 프로빈스에 맞춘 산악 분포, 기본 모드에서는 확대 시 강 표시.
- 실제로 육지를 관통하는 강줄기로 1,298개 추가 분할. 작은 섬 38개 주는 2개 프로빈스 유지. 큰 섬/수도/도시 과밀 섬은 유지.
- 폴란드·이탈리아 역사 지역과 주데텐란트를 게임용 근사 전략 구획으로 구현. 정확한 역사 행정/민족 경계가 아님.
- 시간 속도 1/2/3/4/5는 각각 1/3/6/24/48시간/초. 건설은 누적 6시간마다 처리. IC 배분 0–100%.
- 도시 352개의 ID·이름·좌표 보존. 구획 ID가 변경돼 0.3의 건설 저장은 새 지도에 적용하지 않음. 국가 선택은 유지.
- 부대·공군·해군은 아직 미구현. `src/utils/mapWrap.ts`와 `src/engine/navigation.ts`는 이동/사거리/벡터 연동용 순수 함수를 제공. 현재 투영 단위는 경도 1도이며 MAP_WIDTH=360, km가 아님.

검사: `npm run test:wrap`, `npm run test:browser`, `npm run test:construction`, `npm run test:performance`.

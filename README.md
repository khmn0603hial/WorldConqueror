# IRON & INK — 1930

1930년 대전략 게임의 **지도와 시나리오 데이터 기반**입니다. 로컬 브라우저에서 실행합니다.

- 소스 저장소: [khmn0603hial/WorldConqueror](https://github.com/khmn0603hial/WorldConqueror)
- 온라인 게임: [GitHub Pages](https://khmn0603hial.github.io/WorldConqueror/)
- 현재 지도: 73개 선택 국가 · 584개 주 · 3,558개 프로빈스 · 대도시 37곳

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
- 일반 주는 10개, 아프리카·호주·캐나다·남미·시베리아·인도·인도차이나·인도네시아 및 지정 사막 지역의 주는 3개 프로빈스. 소유국·통제국·코어·인접 프로빈스 데이터.
- 1930년 전후 인구 100만 이상 도시권 37곳. 각 도시는 한 코어 주의 한 프로빈스에 연결.
- 국가·주·프로빈스·코어 지도 모드, 도시·지명 표시 전환.
- 로컬 브라우저에 선택 국가 저장 및 이어서 보기.

**전투, 부대, 경제, 외교 행동, 시간 진행, 항복 계산은 구현하지 않았습니다.** 날짜는 1930-01-01로 고정되어 있습니다. 적국 표시는 사용자가 요청한 초기 관계이며 실제 1930년 외교 관계를 뜻하지 않습니다.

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
| 국가 재선택 | 왼쪽 `국가 변경` |

도시가 없는 국가도 선택할 수 있습니다. 인구 기준에 맞지 않는 수도를 임의의 대도시로 추가하지 않습니다. 도시가 0개인 국가의 향후 항복 규칙은 아직 정의하지 않았습니다.

## 검증

```powershell
npm test
npm run build
npm run map:check
# 별도 창에서 npm run dev 실행 후:
npm run test:browser
```

공간 검증에는 `.venv`의 Python과 Shapely가 필요합니다. 브라우저 검증은 설치된 Chrome 또는 Edge를 사용합니다. 스크린샷은 `test-results/`에 저장합니다.

지도 재생성:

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
| `data/province_rules.json` | 지역별 3개/10개 분할 정책과 사막·시베리아의 근사 영역 |
| `data/sources/` | 다운로드한 원본 지도 및 라이선스 |
| `scripts/build_world.py` | 시대 보정, 주/프로빈스 생성, 도시 배치, 인접 그래프 |
| `public/world.json` | 브라우저가 읽는 완성된 지도 데이터 |
| `src/types.ts` | 국가·주·프로빈스·도시·GameState 모델 |
| `src/game.ts` | 순수 함수로 수행하는 국가 선택 및 저장 복원 |
| `src/map.ts` | Canvas 지도, 선택 판정, 카메라, 표시 모드 |
| `src/main.ts` | 한국어 UI와 입력 처리 |
| `src/style.css` | 작전실 스타일 및 반응형 화면 |
| `tests/`, `scripts/validate_world.py` | 게임 상태와 공간 데이터 검증 |

지도 원본 및 파생 지도 데이터에는 Historical Basemaps의 GPL-3.0 라이선스가 적용됩니다. 원본 라이선스 전문과 재생성 소스를 포함했습니다.

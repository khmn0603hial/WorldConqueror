# 구현 범위와 확장 규칙

## 현재 단계

TypeScript + Vite + Canvas 2D의 로컬 브라우저 게임이다. React/Zustand/Three.js는 사용하지 않는다. 국가 선택·지도 탐색에 프로빈스 건설과 6시간 건설 시계를 추가했다. 전투·점령·항복·3D·일반 경제 시뮬레이션은 미구현이다. 기존 `GameState.systems`는 이전 저장과 호환되는 시나리오 설정이고, 실제 건설 진행은 별도 `ConstructionState.tick`이 담당한다.

## 작업할 파일 찾기

| 목적 | 파일/폴더 |
| --- | --- |
| 시작·데이터 로딩 | `src/main.ts` |
| 화면 상태와 기능 연결 | `src/app.ts` |
| 읽기 전용 지도 모델 | `src/types/world.ts` |
| 국가 선택 모델 / 순수 전이 | `src/types/game.ts`, `src/engine/scenario.ts` |
| 국가/도시/주 조회 및 통계 캐시 | `src/engine/world-index.ts` |
| 건설 상태 타입 / 건물 수치 | `src/types/construction.ts`, `src/data/buildings.ts` |
| 슬롯·건설 조건 | `src/engine/construction/rules.ts` |
| 대기열 / 틱 / 철거 | `src/engine/construction/queue.ts`, `tick.ts`, `damage.ts` |
| 자원·무역 순수 계산 / 초기 배치 / 복원 | `src/engine/resources.ts`, `resource-routes.ts`, `resource-setup.ts`, `resource-persistence.ts` |
| 자원 UI / 지도 / 계산 캐시 | `src/ui/resources-dossier.ts`, `resource-market.ts`, `src/render/resource-overlay.ts`, `src/store/resource-cache.ts` |
| 외부 연동 출력 / 저장 검증 | `src/engine/construction/effects.ts`, `persistence.ts` |
| UI 구독·타이머·저장 연결 | `src/store/construction-store.ts` |
| 지도 카메라·입력·클릭 판정 | `src/render/camera.ts`, `input.ts`, `picker.ts` |
| 지도 타일 관리·백그라운드 렌더링 | `src/render/surface.ts`, `tile-layer.ts`, `worker.ts` |
| 지형·지명·도시 그리기 | `src/render/scene.ts`, `terrain.ts`, `labels.ts` |
| UI 기능별 템플릿·입력 | `src/ui/` |
| 기능별 스타일·반응형 | `src/styles/`; `src/style.css`는 import 목록 |

`src/game.ts`, `src/map.ts`, `src/types.ts`는 기존 import를 위한 작은 재수출 파일이다. 모든 `src/` TS/CSS 파일은 읽기 쉬운 상태로 300줄 이하이며 공용 타입 파일은 150줄 이하로 검사한다. 건설 세부 규칙은 [CONSTRUCTION.md](CONSTRUCTION.md), 측정 방법과 결과는 [PERFORMANCE.md](PERFORMANCE.md)를 참고한다. 새 건물 수치는 타입과 카탈로그만, 철거 규칙은 타입/카탈로그와 damage.ts만 읽고 수정할 수 있다.


## 데이터 경계

- `World`: 읽기 전용 시나리오 정의. 국가, 주, 프로빈스, 도시, 강·산맥, 지오메트리.
- `GameState`: 직렬화 가능한 진행 상태. 선택 국가, 초기 관계, 날짜, 활성 시스템.
- `ConstructionState`: 별도 프로빈스 건설 상태, 국가 건설 합계, 대기열, 이벤트, 6시간 틱. 기존 World 객체에 필드를 쓰지 않는다.
- 지도 카메라, 호버, 선택된 프로빈스, 검색 문자열은 UI 상태다. 시뮬레이션 상태와 섞지 않는다.
- `chooseCountry`는 입력을 변경하지 않고 새 상태를 반환한다. UI는 이 함수의 결과를 표시한다.
- 저장 복원은 국가 ID를 검증하고 관계를 재구성한다. 저장 파일의 시스템 활성화 값이나 임의 관계를 신뢰하지 않는다.

## 지도 불변 조건

1. 각 주는 `provinceDensity.count`에 기록된 실제 개수의 서로 다른 프로빈스를 가지며 최소 2개다. 초기 2·3·4·6·10개 규칙 이후 강 분할·월경지 보정으로 실제 개수가 달라질 수 있다. UI는 `provinceIds.length`로 실제 개수를 표시한다.
2. 프로빈스는 정확히 하나의 주에 속하며, 주 영역을 빠짐없이 채운다. 양의 면적으로 겹치지 않는다.
3. 모든 ID 참조는 존재한다. 소유국과 통제국을 별도 필드로 유지한다.
4. 코어는 `coreCountryIds`로 별도 관리한다. 소유권 변경이 코어를 자동 변경해서는 안 된다.
5. 도시는 정확히 한 프로빈스에 속한다. 지도상의 도시 좌표는 그 프로빈스 안에 있고, 주는 해당 국가의 코어다.
6. 인접 관계는 공유 경계 길이가 양수인 육상 인접만 저장한다. 모서리 접촉과 바다 건너 연결은 인접으로 만들지 않는다. 도서 지역의 고립 노드는 유효하다.
7. 국가 선택 시 한 국가만 PLAYER이고, 나머지 플레이 가능한 국가는 모두 ENEMY다.
8. `playable: false`인 지역 코어 항목은 독립적으로 선택할 국가가 아니다. 식민지의 본토 코어 오인정을 막는 참조 항목이다.

## 공간 처리

국경은 GeoJSON으로 저장한다. 원본의 중복 면적은 작은 영역 우선으로 제거한다. 주는 주요 지역 기준점·도시 좌표·고정 난수 시드로 생성한 Voronoi 셀을 국경 안으로 자른다. 수도 주의 도시 여러 개는 별도 기준점을 사용한 셀을 같은 주로 합쳐 유지한다. 주 안에서는 도시마다 실제 위치의 프로빈스 기준점을 두고 지정 개수만큼 분할한다. 실제 행정구역과 구분해 `boundaryBasis: generated-strategic`를 기록한다.

주 수와 도시 배치는 `data/layout_rules.json`, 생성 로직은 `scripts/scenario_layout.py`에서 관리한다. 최신 국가/수도 규칙은 README에 있다. 기존 `data/province_rules.json`의 사막 예외는 강대국 본토와 해외 영토의 기본 프로빈스 밀도에 보조 적용한다. 식민지는 원래 지역 코어를 유지하며 본토 주 수에 합산하지 않는다.

내륙 간소화는 먼저 기본 주를 만든 뒤 적용한다. 다른 소유국과 공유하는 육상 경계와 수도를 기준으로 보호할 주를 찾는다. 해안은 국경 주 조건에 포함하지 않는다. 남은 대상 주를 소유국/코어별로 가까운 쌍끼리 합치고 홀수 마지막 주는 하나로 유지해 각각 2개 프로빈스를 부여한다. 북아프리카 제외 범위와 소련 지역 마스크는 Natural Earth의 현대 지리 마스크이므로 정밀 1930년 지역 경계는 아니다. `metadata.interiorReduction`에 전후 대상 개수를 기록한다.

도시의 `coordinate`는 실제 위치의 근사 좌표이고 `mapCoordinate`는 단순화된 해안 안 좌표다. 이번 자료의 일부 해안 수도(웰링턴 등)는 0.1도를 넘는 차이가 있어 검증 상한은 0.2도다. 인구 예외 도시의 `populationMinimum`은 null이며 인구를 만들어 넣지 않는다. `capitalName`, `State.isCapital`, `Province.isCapital`로 도시 마커가 없는 아이슬란드에서도 수도 프로빈스를 식별한다.

중국 유역 전략권은 실제 강줄기 주위 1.5도 범위를 나라 안으로 잘라 만든 게임용 근사 영역이다. 정확한 수문학적 유역이 아니다. 남은 성 전략권도 성도급 기준점의 Voronoi 구획이며 실제 성 경계는 아니다. 두 유역을 먼저 제외하고 나머지를 분할해 중복과 틈을 막는다.

강과 산맥의 Path2D를 최초 로딩 시 만들고, 산맥은 영역 음영과 산 기호, 강은 확대 수준별 선으로 표시한다. 지형은 읽기 전용 표시 데이터다. 이동·전투 판정은 하지 않는다.

지도 입력은 requestAnimationFrame으로 합친다. 카메라 이동은 이미 그려진 타일 레이어의 CSS 변환을 갱신한다. 새로 드러나는 구역은 Web Worker의 OffscreenCanvas에서 512px 타일로 그려 전송한다. 가장자리 80px는 선·라벨 잘림을 줄이는 여유 영역이다. CPU 래스터 옵션(`willReadFrequently`)으로 메인 화면과 GPU 자원을 경쟁하는 대형 전체 화면 재그리기를 피한다. 타일 DPR은 1이며 선택 오버레이 DPR은 최대 1.5다.

타일 확대 단계는 2의 거듭제곱으로 양자화하고, 상세 타일이 준비되기 전에는 이전 레이어를 변환해 유지한다. 현재 화면과 주변 한 타일만 요청하고, 화면 밖 캐시는 레이어당 48개를 기준으로 정리한다. 화면 자체가 더 넓어 필요한 타일이 48개보다 많을 때는 보이는 타일을 보존한다. 지연 도착한 결과는 해당 레이어가 살아 있을 때만 쓰며 나머지 비트맵은 해제한다. 워커를 지원하지 않으면 작은 타일을 메인 스레드에서 순차 생성하는 폴백을 쓴다.

국가·모드·지형 표시 변경은 타일을 갱신한다. 주/프로빈스 선택과 호버는 별도 오버레이에서만 갱신한다. 선택이 없는 빈 오버레이는 이동마다 다시 업로드하지 않는다. 건설 틱은 건설 UI에만 알리고 지도 타일을 무효화하지 않는다. 10도 공간 격자와 상세 원본 경계로 클릭을 판정하며, 도시 클릭은 인접한 도시 마커를 우선한다. 국가 조회/통계는 한 번 만든 인덱스를 재사용한다.

국경 LOD와 타일은 표시만 간소화한다. 도시 위치, 주/프로빈스 경계 원본, 코어, 인접 관계는 `public/world.json`의 바이트 단위 보존 테스트로 보호한다. 이번 최적화에서 지도 생성기를 실행하지 않았다.

지도는 경위도 등거리 원통 투영이며 고위도 면적이 왜곡된다.

## 다음 단계에서의 항복 규칙

사용자 설명은 코어 주의 도시 집합을 전체 100%로 삼고 적에게 넘어간 코어 도시 비율이 100%가 되면 항복하는 구조다. 현재 코어·도시·통제국 연결만 준비하고 계산 함수와 점령 행동은 구현하지 않았다. 도시별 가중치, 코어 도시가 없는 국가, 코어 중복 도시, 원소유국과 통제국의 변화 규칙을 정한 뒤 별도 시스템으로 구현한다.

일반 게임 틱과 전투를 추가할 때 렌더링 루프와 분리하고, 순수 상태 전이와 재현 가능한 난수로 확장한다. 원작의 이미지·지도·코드를 사용하지 않는다.

## 0.4에서 변경된 규칙

최신 요청에 따라 지도 바이트 보존 제한은 해제됐다. 업그레이드 생성기 `scripts/upgrade_geography.py`는 0.3 지도를 입력으로 하며 멱등성 플래그로 중복 분할을 차단한다. 도시의 ID/이름/좌표와 국가 경계/소유·코어는 보존하고 도시의 주/프로빈스 연결만 재계산한다. 해안 프로필과 검토된 지도 해시를 함께 갱신한다.

표시 투영 폭은 360단위다. `mapWrap.ts`의 normalizeX / getShortestDeltaX / getWrappedDistance를 사용한다. 거리 단위는 투영 도수이며 지구상 km가 아니다. `navigation.ts`는 프로빈스 거리/작전 반경/이동 벡터를 제공한다. 아직 구현되지 않은 유닛/항공단/해역 시스템의 기존 로직은 없으므로 교체를 했다고 간주하지 않는다. 실제 육상 인접은 반경 거리가 아니라 공유 경계로 계산하며 날짜변경선 양쪽 도형을 ±360 이동해 연결한다.

`WorldChunk`는 동일 지오메트리를 -360/0/+360으로 표시만 복제한다. 선택도 같은 오프셋으로 그리며 클릭 좌표만 정규화해 원본 ID를 반환한다. 카메라 중심 X와 이동량을 modulo snap하고 드래그 시작점 대신 직전 입력과의 차이를 사용한다. 카메라 viewport가 남북 범위를 벗어나지 않도록 최소 확대와 극지 클램프를 적용한다.

시간은 1–5단계(1/3/6/24/48시간/초), 건설 틱은 계속 6시간이다. 시간은 탭 숨김 시 정지하고 숨겨진 동안을 따라잡지 않는다. 단위 시간 누적과 속도/IC 배분은 건설 저장에 포함한다. 부대·전투·역사 이벤트 실행기는 아직 없다.

## 0.5 모듈

`ui/finder.ts`: 오른쪽 하단 주/도시 검색. `ui/province-card.ts`와 `construction-tooltip.ts`: 왼쪽/호버의 동일한 실제 비율 파이·슬롯·예약 표시. `ui/icon-hints.ts`, `sound.ts`, `panel-scroll.ts`: 아이콘 설명/클릭음/휠.

`render/supply-marker.ts`: 별도 보급 아이콘 충돌 회피. `engine/construction/demolition.ts`: 수동 철거. `queue.ts`의 enqueueMaxBuild: Shift 최대 예약. UI 없이 검증 가능하다.

`scripts/audit_river_boundaries.py`는 읽기 전용 연결 강 선분 검증이며 누락 시 실패한다. `repair_river_boundaries.py`는 검토된 0.4.1 입력을 한 번 보정한다. 반복 노딩에 따른 ID 충돌을 방지하고 기존 ID는 도시 포함 조각 또는 가장 큰 조각에 유지한다. 모든 기존 ID·도시를 보존한다. 해안 프로필의 previousWorldSha256이 명시한 이전 저장만 검증 후 새 키로 승계하며 임의의 모든 과거 저장을 읽지 않는다.

## 0.5.1 건설 진행 작업

ConstructionJob의 선택적 operation='build'|'demolish'와 targetId로 기존 저장을 유지하며 철거를 지원한다. demolition-queue.ts가 소유권/중복/대상을 검증하고 tick.ts가 진행시킨 뒤 demolition.ts의 실제 제거 함수를 호출한다. rules.ts는 철거를 예약 건설량에서 제외한다. 대상이 먼저 없어지면 cancelBuild로 제거한다.

ui/scroll-rails.ts는 native scrollTop에 연결된 접근 가능한 커스텀 손잡이를 제공하며 DOM 교체 시 연결을 해제한다. ui/button-feedback.ts와 construction-book.css가 버튼의 일시적 눌림과 지속 선택 상태를 구분한다. 지리 데이터와 지도 타일 무효화에는 영향을 주지 않는다.

0.6: factory-economy.ts가 실제 민간공장 배치·틱별 공장 배정·작업 속도를 담당한다. 새 경제 모드는 factoryEconomyVersion=1이며 고정 국가 IC가 없다. 이전 headless 상태는 호환 경로로만 유지하고 브라우저 저장은 한 번 실제 공장 모드로 승계한다. 배정은 틱 시작 스냅샷이며 같은 공장을 중복 사용하지 않는다.

0.7.1은 같은 육지 위의 월경지 구획을 정리한다. 기존 프로빈스 ID·도시 좌표·국제 국경은 고정하고, 주 소속은 새 연결 관계를 따라 재구성한다. 자연 도서는 연결성 검사에서 별도 육지로 취급한다. 작은 프로빈스의 면적 확장은 강 네트워크가 나눈 같은 쪽 면으로 제한한다. 검토 기준은 data/topology-review.json, 관련 일회성 도구는 scripts/repair_map_topology.py다.

0.8의 소도시는 public/minor-cities.json을 src/engine/settlements.ts에서 원본 정치 지도에 합친다. 원본 주요 도시와 국제 국경을 재생성하지 않는다. 클릭 판정과 렌더러는 city-visibility.ts의 같은 확대 기준을 사용한다. 인구 합계는 country ownership 기준이며 소도시권에 농촌 인구를 포함한다. 국가별 산업 수치는 data/nation-industry.ts, 초기 배치는 engine/construction/initial-industry.ts, 통합된 지도 ID의 저장 승계는 map-migration.ts에 분리했다.

자원·화폐·무역의 단위와 연결 입력은 [RESOURCES.md](RESOURCES.md)에 정리한다. 자원 진행은 ConstructionState.resources에 저장되며 월드 지오메트리와 분리한다.

1936·1939 시작 상태는 `node scripts/build-scenarios.mjs`로 생성한다. 동일한 1930년 시작 상태에서 플레이어 없이 6시간 틱을 계속 진행해 연도별 JSON을 `public/scenarios/`에 기록한다. 맵 해시가 일치하면 시작 화면에서 그 상태를 불러오며, 준비된 상태가 없는 빌드에서는 별도 워커에서 같은 틱을 계산한다. 실제 게임의 자동 시계도 세계 계산을 워커에 위임하며, 진행 중 플레이어 명령으로 상태가 바뀌면 해당 계산을 버리고 새 상태에서 다시 시작한다.

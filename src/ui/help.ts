import { domesticHelp } from './domestic-help';
import { icon } from './icons';
export const helpDialog =
  () => `<dialog id="info-dialog"><form method="dialog"><button class="icon-button close-dialog" aria-label="안내 닫기">${icon('close')}</button></form>${domesticHelp()}<span class="eyebrow">FIELD MANUAL</span><h2>${icon('book')} 지도를 읽는 방법</h2>
      <p>국가를 선택하고 <strong>이 국가로 시작</strong>을 누르면 플레이어 국가가 확정됩니다. 그 외 모든 국가는 적국으로 분류됩니다.</p>
      <div class="help-grid"><div><b>지도 조작</b><p>드래그 또는 방향키로 이동<br>휠 · + / − 키로 확대·축소<br>Home 키로 세계 전체 보기<br>1–4 키로 지도 모드 전환</p></div><div><b>구축 범위</b><p>국가 · 주 · 코어 · 프로빈스 · 도시<br>강 경계 분할 · 작은 섬 2개 구획<br>1930년 1월 1일 시작<br>프로빈스 건설 · 세계 시간 1–5단계<br>전투 · 항복 · 3D 미구현</p></div></div>
      <h3>${icon('city')} 프로빈스 건설</h3>
      <p>건설 탭에서 청사진을 선택하고 자국 프로빈스를 클릭하세요. Esc로 배치를 종료합니다. 상단 재생 버튼으로 건설이 진행됩니다. 기반시설이 파괴되면 슬롯을 초과한 최근 공장부터 철거됩니다. 제련소는 자원 매장이 확인된 프로빈스에 건설합니다.</p>
      <h3>${icon('globe')} 역사 자료와 시나리오 설정</h3>
      <p>국경은 <a href="https://github.com/aourednik/historical-basemaps" target="_blank" rel="noreferrer">André Ourednik의 Historical Basemaps</a> 1930년 자료를 바탕으로 소련·중국·식민지 소속과 아일랜드 분리 등을 보정했습니다. 자르·하타이와 일부 국경은 근사치이며 정밀 고증이 남아 있습니다.</p>
      <p><strong>주 경계는 게임용 전략 구획</strong>입니다. 실제 1930년 행정구역을 재현한 경계가 아닙니다. 코어는 본토 및 지역별 귀속을 별도로 정한 초기 설정이며, 식민지는 본국 코어에서 구분했습니다.</p>
      <p>강대국 6개국은 도시를 최소 15개, 북유럽 4개국은 수도 주에 6개·나머지 본토 주에 1개씩 배치했습니다. 기존 주요 도시에 소도시권을 추가했고, 소도시는 1200% 이상 확대할 때 표시됩니다. 소도시권 인구에는 주변 농촌을 포함해 1930년 소유 영토 전체(식민지 포함)의 기준 인구에 맞춰 배분했습니다. 개별 소도시의 실제 인구조사 수치를 뜻하지 않습니다.</p><p>Based on free data from <a href="https://www.gapminder.org/data/" target="_blank" rel="noreferrer">Gapminder.org</a>, CC-BY. 역사적 경계와 작은 속령의 배분은 시나리오 근사치입니다.</p>
      <p>강은 기본 지도에서 확대 시 표시하고 산맥은 지형 모드에서 표시합니다. 강줄기 분할과 프로빈스 경계에 맞춘 산악 분포는 Natural Earth 위치 자료를 바탕으로 합니다. 산맥 범위와 중국의 황허·양쯔 유역 전략권 경계는 근사치입니다. 아프리카(북아프리카 제외)와 소련 카자흐·시베리아·북극해의 내륙 주는 통합하고 2개 프로빈스로 줄이며, 수도·육상 국경 주는 유지합니다.</p>
      <p class="muted">지도 원본 및 파생 지도 데이터: GPL-3.0. 세부 보정 내역과 한계는 저장소의 <a href="https://github.com/khmn0603hial/WorldConqueror/blob/main/DATA_SOURCES.md" target="_blank" rel="noreferrer">DATA_SOURCES.md</a>에서 확인할 수 있습니다.</p>
    </dialog>`;

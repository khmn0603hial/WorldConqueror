import { resourceLens } from './resource-lens';
import { constructionCatalog } from './construction-catalog';
import { scrollRail } from './scroll-rails';
import { timeTelegraph } from './time-telegraph';
import { $ } from './dom';
import { icon } from './icons';
import { helpDialog } from './help';
export function mountShell() {
  $('#app').innerHTML = `
    <header class="topbar">
      <a href="#" class="wordmark" aria-label="IRON & INK 전체 세계지도"><span class="sr-only">IRON & INK</span></a>
      <button id="nation-medallion" aria-label="선택 국가 국기"></button><div id="national-status" aria-label="국가 현황"></div>
      <div id="top-alerts" aria-label="작전 알림" hidden></div>
      <button id="open-help" aria-label="내정 도움말">${icon('help')}</button><div class="date-box"><b id="game-date">1930 · 01 · 01</b></div>
      ${timeTelegraph()}
    </header>
    <main class="workspace">
      <details class="left-feature-rail"><summary><span class="tabs-open-label">☰ 탭 열기</span><span class="tabs-close-label">× 탭 닫기</span></summary><nav class="feature-tabs feature-menu" aria-label="왼쪽 기능 탭"><button id="open-territories" aria-label="영토 탐색">${icon('globe')}</button><button id="open-construction" aria-label="건설 모드" aria-pressed="false" disabled>${icon('city')}</button><button id="open-resources" aria-label="자원과 무역" title="자원과 무역" aria-pressed="false" disabled>${icon('resources')}</button><button data-tab="economy" title="경제" aria-label="경제">${icon('currency')}</button><button data-tab="diplomacy" title="외교" aria-label="외교">⚑</button><button data-tab="factions" title="세력" aria-label="세력">⚐</button><button data-tab="occupation" title="점령지" aria-label="점령지">◒</button><button data-tab="army" title="사단" aria-label="사단">⚔</button><button data-tab="focus" title="국가중점" aria-label="국가중점">${icon('target')}</button><button data-tab="research" aria-label="연구" title="연구">${icon('research')}</button><button data-tab="production" title="생산" aria-label="생산">${icon('lever')}</button><button data-tab="warehouse" aria-label="비축물" title="비축물">${icon('warehouse')}</button><button data-tab="events" title="이벤트 기록" aria-label="이벤트 기록">${icon('book')}</button><button data-tab="characters" aria-label="인물" title="인물">${icon('person')}</button><button data-tab="politics" aria-label="정치" title="정치">${icon('flag')}</button></nav></details>
      <canvas id="world-map" aria-label="1930년 세계지도. 휠 버튼 드래그로 이동, 휠 회전으로 확대. 국가 및 주는 목록에서도 선택할 수 있습니다." tabindex="0"></canvas>
      <div id="map-season-tint" aria-hidden="true"></div>
      <aside class="left-panel panel" aria-label="국가 및 영토 탐색">
        <div id="left-heading"></div>
        <div id="left-tools"></div>
        <div class="scroll-region shared-panel-scroll"><div id="left-content" class="rail-viewport"><div id="dossier" class="left-inspector"></div><div id="territory-list" class="scroll-list"></div></div>${scrollRail('left-content', '패널 스크롤')}</div>
        <div id="left-footer"></div>
      </aside>
      ${constructionCatalog()}
      <section id="scenario-launch" aria-label="게임 시작"></section>
      <div class="map-controls">
        <details id="territory-finder" hidden><summary aria-label="주·도시 검색">${icon('search')}<span>주 · 도시</span></summary><button id="close-finder" class="finder-close" aria-label="검색창 닫기" title="검색창 닫기">${icon('close')}</button><label><input id="territory-search" type="search" aria-label="주·도시 검색어" placeholder="주 · 도시 검색"></label><div id="finder-results"></div></details>
      <div class="map-toolbar panel" aria-label="지도 표시 모드">
        <div class="lens-buttons" role="group" aria-label="지도 모드">
          <button data-lens="political" aria-pressed="true">${icon('flag')}<span>국가</span><kbd>1</kbd></button>
          <button data-lens="states" aria-pressed="false">${icon('layers')}<span>주</span><kbd>2</kbd></button>
          <button data-lens="provinces" aria-pressed="false">${icon('globe')}<span>프로빈스</span><kbd>3</kbd></button>
          <button data-lens="terrain" aria-pressed="false">${icon('compass')}<span>지형</span></button><button data-lens="factions" aria-pressed="false">⚐<span>세력</span></button><button data-lens="cores" aria-pressed="false">${icon('target')}<span>코어</span><kbd>4</kbd></button>
        </div>
        <span class="divider"></span>
        <span id="map-zoom-value" class="zoom-value" role="meter" aria-label="지도 확대율" aria-valuemax="10000" aria-valuenow="100">100%</span>
        ${resourceLens()}
        <button data-supply-map aria-pressed="false" title="보급 지도" aria-label="보급 지도">▣ <span>보급</span></button>
        <button class="toggle-button" id="toggle-terrain" aria-pressed="true">${icon('layers')}<span>강</span></button>
        <button class="toggle-button" id="toggle-cities" aria-pressed="true">${icon('city')}<span>도시</span></button>
      </div>
      </div>
      <div id="newspaper-windows" aria-label="신문 기사" hidden></div>
      <div id="tooltip" class="map-tooltip" hidden></div>
      <div id="placement-status" hidden></div>
      <div id="news-ticker" class="news-ticker" role="log" aria-live="polite" hidden></div>
      <div id="toast" role="status" hidden></div>
    </main>
    <section id="research-map" role="dialog" aria-labelledby="research-map-title" hidden>
      <header><h2 id="research-map-title">${icon('research')} 기술 연구 계통도</h2><button data-research-close aria-label="계통도 닫기">${icon('close')}</button></header>
      <nav class="research-tabs" aria-label="연구 분야">
        <button data-research-view="equipment">병기 개발</button>
        <button data-research-view="science">과학·산업</button>
      </nav>
      <nav id="research-branches" class="research-tabs" aria-label="연구 세부 분야"></nav>
      <div id="research-tree" class="research-tree" role="region" aria-label="드래그로 연구 계통도 탐색" tabindex="0"></div>
    </section>
    <form id="bot-console" hidden><label>치트 명령 <input aria-label="치트 명령" placeholder="tag GER" autocomplete="off"></label><output></output></form>
    ${helpDialog()}
    <div class="sr-only" aria-live="polite" id="selection-announcement"></div>`;
}

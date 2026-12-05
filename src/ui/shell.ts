import type { World } from '../types';
import type { WorldIndex } from '../engine/world-index';
import { $ } from './dom';
import { icon, number } from './icons';
import { helpDialog } from './help';
export function mountShell(world: World, index: WorldIndex) {
  const playable = index.playable;
  $('#app').innerHTML = `
    <header class="topbar">
      <a href="#" class="wordmark" aria-label="IRON & INK 전체 세계지도">${icon('compass')}<span>IRON <em>&</em> INK<small>대전략의 시작</small></span></a>
      <div class="scenario-name"><span class="eyebrow">WORLD ATLAS</span><span>새로운 시대의 문턱</span></div>
      <div class="date-box"><span class="eyebrow">세계 시각</span><b id="game-date">1930 · 01 · 01</b></div>
      <div class="clock-controls"><button id="toggle-clock" disabled aria-label="건설 시간 재생">▶ 재생</button><button id="tick-once" disabled>+6시간</button><select id="time-speed" aria-label="시간 속도"><option value="1">1단계 · 1시간/초</option><option value="2">2단계 · 3시간/초</option><option value="3" selected>3단계 · 6시간/초</option><option value="4">4단계 · 24시간/초</option><option value="5">5단계 · 48시간/초</option></select></div>
      <button class="icon-button" id="help" aria-label="조작 방법과 데이터 안내">${icon('help')}</button>
    </header>
    <main class="workspace">
      <nav class="feature-tabs left-feature-rail" aria-label="왼쪽 기능 아이콘"><button id="open-territories" aria-label="영토 탐색">${icon('globe')}</button><button id="open-construction" aria-label="건설 모드" aria-pressed="false" disabled>${icon('city')}</button><button id="change-scenario" aria-label="국가 변경" title="국가 변경">${icon('flag')}</button></nav>
      <details id="territory-finder" hidden><summary aria-label="주·도시 검색">${icon('search')}<span>주 · 도시</span></summary><label><input id="territory-search" type="search" aria-label="주·도시 검색어" placeholder="주 · 도시 검색"></label><div id="finder-results"></div></details>
      <canvas id="world-map" aria-label="1930년 세계지도. 드래그로 이동, 휠로 확대. 국가 및 주는 목록에서도 선택할 수 있습니다." tabindex="0"></canvas>
      <div class="atlas-caption"><span class="eyebrow">THE WORLD, 1930</span><span id="map-caption">국가의 경계 위에, 당신의 이야기를.</span></div>
      <aside class="left-panel panel" aria-label="국가 및 영토 탐색">
        <div id="left-heading"></div>
        <div id="left-tools"></div>
        <div id="dossier" class="left-inspector"></div><div id="territory-list" class="scroll-list"></div>
        <div id="left-footer"></div>
      </aside>
      <section id="scenario-launch" aria-label="게임 시작"></section>
      <div class="map-actions">
        <button class="icon-button" id="zoom-in" aria-label="지도 확대">+</button>
        <button class="icon-button" id="zoom-out" aria-label="지도 축소">−</button>
        <span class="zoom-value" id="zoom-value">100%</span>
        <span class="divider"></span>
        <button class="icon-button" id="world-fit" aria-label="세계 전체 보기" title="세계 전체 보기 (Home)">${icon('globe')}</button>
        <button class="icon-button" id="country-focus" aria-label="선택 국가로 이동" title="선택 국가로 이동">${icon('target')}</button>
        <button class="icon-button" id="toggle-panels" aria-label="정보 패널 숨기기" aria-pressed="false" title="정보 패널 숨기기">${icon('panels')}</button>
      </div>
      <div class="map-toolbar panel" aria-label="지도 표시 모드">
        <span class="toolbar-label">지도 모드</span>
        <div class="lens-buttons" role="group" aria-label="지도 모드">
          <button data-lens="political" aria-pressed="true">${icon('flag')}<span>국가</span><kbd>1</kbd></button>
          <button data-lens="states" aria-pressed="false">${icon('layers')}<span>주</span><kbd>2</kbd></button>
          <button data-lens="provinces" aria-pressed="false">${icon('globe')}<span>프로빈스</span><kbd>3</kbd></button>
          <button data-lens="terrain" aria-pressed="false">지형</button><button data-lens="cores" aria-pressed="false">${icon('target')}<span>코어</span><kbd>4</kbd></button>
        </div>
        <span class="divider"></span>
        <button class="toggle-button" id="toggle-terrain" aria-pressed="true">${icon('layers')}<span>강</span></button>
        <button class="toggle-button" id="toggle-cities" aria-pressed="true">${icon('city')}<span>도시</span></button>
        <button class="toggle-button" id="toggle-labels" aria-pressed="true"><b>Aa</b><span>지명</span></button>
      </div>
      <div class="map-legend" id="map-legend"></div>
      <div id="tooltip" class="map-tooltip" hidden></div>
      <div id="placement-status" hidden></div>
      <div id="news-ticker" class="news-ticker" role="log" aria-live="polite" hidden></div>
      <div id="toast" role="status" hidden></div>
    </main>
    <footer class="statusbar"><span class="version">IRON & INK <b>0.6.1</b></span><span>${number(playable.length)} 국가 <i>·</i> ${number(world.states.length)} 주 <i>·</i> ${number(world.provinces.length)} 프로빈스 <i>·</i> ${world.cities.length} 도시</span><span class="controls-hint">드래그 이동 <i>·</i> 휠 확대 <i>·</i> 클릭 선택</span><button id="sources">지도 자료 안내 ${icon('book')}</button></footer>
    ${helpDialog()}
    <div class="sr-only" aria-live="polite" id="selection-announcement"></div>`;
}

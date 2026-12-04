import './style.css';
import type { Country, GameState, Lens, Province, State, World } from './types';
import { chooseCountry, countryStats, createGame, restoreGame } from './game';
import { WorldMap } from './map';

const $ = <T extends HTMLElement = HTMLElement>(selector:string) => document.querySelector<T>(selector)!;
const icons:Record<string,string>={
 compass:'<path d="m12 2 3 7 7 3-7 3-3 7-3-7-7-3 7-3Z"/><circle cx="12" cy="12" r="2"/>',
 search:'<circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 5 5"/>',
 globe:'<circle cx="12" cy="12" r="9"/><ellipse cx="12" cy="12" rx="4" ry="9"/><path d="M3 12h18M5 7h14M5 17h14"/>',
 layers:'<path d="m12 3 10 6-10 6L2 9Zm-9 11 9 5 9-5M3 18l9 5 9-5"/>',
 city:'<path d="M3 21V9h6V3h7v10h5v8ZM6 12v2m0 3v1m6-12v2m0 3v2m0 3v2m7-2v2"/>',
 target:'<circle cx="12" cy="12" r="7"/><circle cx="12" cy="12" r="2"/><path d="M12 1v4m0 14v4M1 12h4m14 0h4"/>',
 flag:'<path d="M5 22V3m0 1c5-4 9 4 15 0v10c-6 4-10-4-15 0"/>',
 help:'<circle cx="12" cy="12" r="9"/><path d="M9 9a3 3 0 0 1 6 0c0 2-3 2-3 4m0 3v1"/>',
 close:'<path d="m6 6 12 12M6 18 18 6"/>',
 pause:'<path d="M8 5v14M16 5v14"/>',
 book:'<path d="M12 5c-3-2-6-2-10-1v16c4-1 7-1 10 1 3-2 6-2 10-1V4c-4-1-7-1-10 1Zm0 0v16"/>',
 chevron:'<path d="m6 9 6 6 6-6"/>',
  panels:'<rect x="3" y="4" width="18" height="16" rx="1"/><path d="M8 4v16m8-16v16"/>',
};
const icon=(name:string)=>`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${icons[name]??icons.compass}</svg>`;
const number=(value:number)=>value.toLocaleString('ko-KR');
const escape=(s:string)=>s.replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]!));
const KEY='iron-and-ink:scenario:v1';

async function boot(){
  const response=await fetch(`${import.meta.env?.BASE_URL??'./'}world.json`);
  if(!response.ok)throw new Error(`지도 데이터를 불러오지 못했습니다 (${response.status}).`);
  const world=await response.json() as World;
  let game:GameState=createGame(),candidate='GER',selectedState:State|null=null,selectedProvince:Province|null=null;
  let lens:Lens='political',showCities=true,showLabels=true,showTerrain=true,search='',region='전체',tab='states';
  let saved:GameState|null=null;
  try {const raw=localStorage.getItem(KEY);if(raw)saved=restoreGame(raw,world);}catch{/* Corrupt or unavailable storage does not block the atlas. */}
  const countries=new Map(world.countries.map(c=>[c.id,c]));
  const states=new Map(world.states.map(s=>[s.id,s]));
  const provinces=new Map(world.provinces.map(p=>[p.id,p]));
  const playable=world.countries.filter(c=>c.playable);
  const priority=['GER','GBR','FRA','SOV','USA','JPN','CHN','ITA'];
  playable.sort((a,b)=>{const ai=priority.indexOf(a.id),bi=priority.indexOf(b.id);return (ai<0?99:ai)-(bi<0?99:bi)||a.name.localeCompare(b.name,'ko');});
  $('#app').innerHTML=`
    <header class="topbar">
      <a href="#" class="wordmark" aria-label="IRON & INK 전체 세계지도">${icon('compass')}<span>IRON <em>&</em> INK<small>대전략의 시작</small></span></a>
      <div class="scenario-name"><span class="eyebrow">WORLD ATLAS</span><span>새로운 시대의 문턱</span></div>
      <div class="date-box"><span class="eyebrow">시나리오 시작일</span><b>1930 <i>·</i> 01 <i>·</i> 01</b></div>
      <div class="paused">${icon('pause')}<span>시간 정지<small>지도 구축 단계</small></span></div>
      <button class="icon-button" id="help" aria-label="조작 방법과 데이터 안내">${icon('help')}</button>
    </header>
    <main class="workspace">
      <canvas id="world-map" aria-label="1930년 세계지도. 드래그로 이동, 휠로 확대. 국가 및 주는 목록에서도 선택할 수 있습니다." tabindex="0"></canvas>
      <div class="atlas-caption"><span class="eyebrow">THE WORLD, 1930</span><span id="map-caption">국가의 경계 위에, 당신의 이야기를.</span></div>
      <aside class="left-panel panel" aria-label="국가 및 영토 탐색">
        <div id="left-heading"></div>
        <div id="left-tools"></div>
        <div id="territory-list" class="scroll-list"></div>
        <div id="left-footer"></div>
      </aside>
      <aside class="right-panel panel" aria-label="선택 정보"><div id="dossier"></div></aside>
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
          <button data-lens="cores" aria-pressed="false">${icon('target')}<span>코어</span><kbd>4</kbd></button>
        </div>
        <span class="divider"></span>
        <button class="toggle-button" id="toggle-terrain" aria-pressed="true">${icon('layers')}<span>산·강</span></button>
        <button class="toggle-button" id="toggle-cities" aria-pressed="true">${icon('city')}<span>도시</span></button>
        <button class="toggle-button" id="toggle-labels" aria-pressed="true"><b>Aa</b><span>지명</span></button>
      </div>
      <div class="map-legend" id="map-legend"></div>
      <div id="tooltip" class="map-tooltip" hidden></div>
      <div id="toast" role="status" hidden></div>
    </main>
    <footer class="statusbar"><span class="version">FOUNDATION <b>0.2</b></span><span>${number(playable.length)} 국가 <i>·</i> ${number(world.states.length)} 주 <i>·</i> ${number(world.provinces.length)} 프로빈스 <i>·</i> ${world.cities.length} 도시</span><span class="controls-hint">드래그 이동 <i>·</i> 휠 확대 <i>·</i> 클릭 선택</span><button id="sources">지도 자료 안내 ${icon('book')}</button></footer>
    <dialog id="info-dialog"><form method="dialog"><button class="icon-button close-dialog" aria-label="안내 닫기">${icon('close')}</button></form><span class="eyebrow">FIELD MANUAL</span><h2>지도를 읽는 방법</h2>
      <p>국가를 선택하고 <strong>이 국가로 시작</strong>을 누르면 플레이어 국가가 확정됩니다. 그 외 모든 국가는 적국으로 분류됩니다.</p>
      <div class="help-grid"><div><b>지도 조작</b><p>드래그 또는 방향키로 이동<br>휠 · + / − 키로 확대·축소<br>Home 키로 세계 전체 보기<br>1–4 키로 지도 모드 전환</p></div><div><b>구축 범위</b><p>국가 · 주 · 코어 · 프로빈스 · 도시<br>지역별 2·3·4·6·10개 프로빈스<br>1930년 1월 1일 고정<br>전투 · 경제 · 항복 계산 미구현</p></div></div>
      <h3>역사 자료와 시나리오 설정</h3>
      <p>국경은 <a href="https://github.com/aourednik/historical-basemaps" target="_blank" rel="noreferrer">André Ourednik의 Historical Basemaps</a> 1930년 자료를 바탕으로 소련·중국·식민지 소속과 아일랜드 분리 등을 보정했습니다. 자르·하타이와 일부 국경은 근사치이며 정밀 고증이 남아 있습니다.</p>
      <p><strong>주 경계는 게임용 전략 구획</strong>입니다. 실제 1930년 행정구역을 재현한 경계가 아닙니다. 코어는 본토 및 지역별 귀속을 별도로 정한 초기 설정이며, 식민지는 본국 코어에서 구분했습니다.</p>
      <p>강대국 6개국은 도시를 최소 15개, 북유럽 4개국은 수도 주에 6개·나머지 본토 주에 1개씩 배치했습니다. 일반 국가는 수도 주에만 3개, 중국은 성도급 도시를 배치합니다. 이 도시들은 인구 100만 제한의 예외이며, 확인되지 않은 인구 수치는 표시하지 않습니다.</p>
      <p>강·산맥은 Natural Earth의 실제 위치 자료를 사용합니다. 산맥 범위와 중국의 황허·양쯔 유역 전략권 경계는 근사치입니다. 아프리카(북아프리카 제외)와 소련 카자흐·시베리아·북극해의 내륙 주는 통합하고 2개 프로빈스로 줄이며, 수도·육상 국경 주는 유지합니다.</p>
      <p class="muted">지도 원본 및 파생 지도 데이터: GPL-3.0. 세부 보정 내역과 한계는 저장소의 <a href="https://github.com/khmn0603hial/WorldConqueror/blob/main/DATA_SOURCES.md" target="_blank" rel="noreferrer">DATA_SOURCES.md</a>에서 확인할 수 있습니다.</p>
    </dialog>
    <div class="sr-only" aria-live="polite" id="selection-announcement"></div>`;

  const map=new WorldMap($('#world-map'),world);
  const playing=()=>game.phase==='atlas';
  const flag=(c:Country,large=false)=>`<span class="country-flag ${large?'large':''} flag-${c.id}" style="--country:${c.color}"><span>${c.id}</span></span>`;
  const badge=(c:Country)=>!playing()?'':`<span class="relation ${game.relations[c.id]==='PLAYER'?'friendly':'enemy'}">${game.relations[c.id]==='PLAYER'?'플레이어':'적국'}</span>`;
  const updateMap=()=>{map.update({countryId:candidate,playerId:game.playerCountryId,stateId:selectedState?.id??null,provinceId:selectedProvince?.id??null,lens,cities:showCities,labels:showLabels,terrain:showTerrain});$('#map-legend').innerHTML=lens==='cores'?'<span class="key core"></span>선택 국가의 코어 주 <span class="key other"></span>그 외 영역':'<span class="key city"></span>도시 <span class="key border"></span>국가 경계 <span class="key river"></span>강 <span class="key mountain"></span>산맥';};
  let toastTimer=0;
  function toast(message:string){$('#toast').textContent=message;$('#toast').hidden=false;window.clearTimeout(toastTimer);toastTimer=window.setTimeout(()=>$('#toast').hidden=true,4000);}
  function setLens(next:Lens){lens=next;document.querySelectorAll<HTMLElement>('[data-lens]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.lens===lens)));updateMap();if(next==='cores')toast(`${countries.get(game.playerCountryId??candidate)!.name}의 코어 주를 표시합니다.`);}

  function renderLeft(){
    const country=countries.get(game.playerCountryId??candidate)!;
    $('#left-heading').innerHTML=playing()?`<div class="panel-heading"><span class="eyebrow">YOUR NATION</span><button class="text-button" id="change-country">국가 변경</button></div><div class="player-name">${flag(country)}<div><h1>${country.name}</h1><span class="muted">플레이어 국가</span></div></div>`:`<span class="eyebrow">A WORLD OF POSSIBILITIES</span><h1>당신의 국가를<br>선택하세요<span class="gold">.</span></h1><p class="intro">1930년, 변화의 기로에 선 세계.<br>어느 국가의 지도를 펼치겠습니까?</p>`;
    $('#left-tools').innerHTML=playing()?`<div class="tabs" role="tablist" aria-label="내 국가 탐색"><button role="tab" data-tab="states" aria-selected="${tab==='states'}">주 목록 <span>${country.ownedStateIds.length}</span></button><button role="tab" data-tab="cities" aria-selected="${tab==='cities'}">도시 <span>${countryStats(world,country.id).cities.length}</span></button></div><label class="search-box">${icon('search')}<input id="search" type="search" placeholder="${tab==='states'?'주 이름 검색':'도시 이름 검색'}" aria-label="영토 검색" value="${escape(search)}"></label>`:`<label class="search-box">${icon('search')}<input id="search" type="search" placeholder="국가 검색…" aria-label="국가 검색" value="${escape(search)}"><kbd>/</kbd></label><div class="list-caption"><span>플레이 가능한 국가</span><label class="region-filter"><select id="region" aria-label="대륙별 국가 필터">${['전체','유럽','아시아','아메리카','아프리카','오세아니아'].map(r=>`<option ${region===r?'selected':''}>${r}</option>`).join('')}</select>${icon('chevron')}</label></div>`;
    $('#left-footer').innerHTML=playing()?`<div class="stage-note">${icon('pause')}<p>세계지도를 둘러보세요.<small>전투와 시간 진행은 다음 단계입니다.</small></p></div>`:`<div class="selection-hint">${icon('globe')}지도 위의 국가를 직접 선택할 수도 있습니다.</div>${saved?`<button class="resume-button" id="resume">${countries.get(saved.playerCountryId!)!.name} 이어서 보기</button>`:''}`;
    $('#search').addEventListener('input',e=>{search=(e.target as HTMLInputElement).value;renderList();});
    $('#region')?.addEventListener('change',e=>{region=(e.target as HTMLSelectElement).value;renderList();});
    $('#change-country')?.addEventListener('click',()=>{game=createGame();search='';selectedState=null;selectedProvince=null;renderLeft();renderDossier();updateMap();$('#map-caption').textContent='국가의 경계 위에, 당신의 이야기를.';});
    $('#resume')?.addEventListener('click',()=>{if(saved){game=saved;candidate=game.playerCountryId!;search='';selectedState=null;selectedProvince=null;renderLeft();renderDossier();map.focusCountry(candidate);updateMap();$('#map-caption').textContent='당신의 국가와 세계의 경계를 살펴보세요.';}});
    document.querySelectorAll<HTMLElement>('[data-tab]').forEach(b=>b.addEventListener('click',()=>{tab=b.dataset.tab!;search='';renderLeft();}));
    renderList();
  }

  function renderList(){
    const list=$('#territory-list'),query=search.trim().toLocaleLowerCase();
    if(!playing()){
      const matches=playable.filter(c=>(region==='전체'||c.region===region)&&`${c.name} ${c.fullName} ${c.id}`.toLocaleLowerCase().includes(query));
      list.innerHTML=matches.length?matches.map(c=>`<button class="country-row ${c.id===candidate?'selected':''}" data-country="${c.id}" aria-pressed="${c.id===candidate}">${flag(c)}<span class="country-text"><b>${c.name}</b><small>${c.region} <i>·</i> ${c.ownedStateIds.length}개 주</small></span><span class="row-mark">${c.id===candidate?'✓':c.id}</span></button>`).join(''):'<div class="empty-state">검색 결과가 없습니다.<br><small>다른 국가명 또는 국가 코드를 입력하세요.</small></div>';
      list.querySelectorAll<HTMLElement>('[data-country]').forEach(b=>b.addEventListener('click',()=>{candidate=b.dataset.country!;selectedState=null;selectedProvince=null;renderList();renderDossier();map.focusCountry(candidate);updateMap();}));
    }else if(tab==='states'){
      const matches=world.states.filter(s=>s.ownerId===game.playerCountryId&&s.name.toLocaleLowerCase().includes(query));
      list.innerHTML=matches.length?matches.map(s=>`<button class="state-row ${s.id===selectedState?.id?'selected':''}" data-state="${s.id}"><span class="state-icon">${icon('layers')}</span><span><b>${s.name}</b><small>${s.coreCountryIds.includes(game.playerCountryId!)?'코어 주':'비코어 영토'} <i>·</i> ${s.provinceIds.length} 프로빈스</small></span>${s.cityIds.length?`<span class="city-indicator">${icon('city')}</span>`:''}</button>`).join(''):'<div class="empty-state">일치하는 주가 없습니다.</div>';
      list.querySelectorAll<HTMLElement>('[data-state]').forEach(b=>b.addEventListener('click',()=>{inspect(states.get(b.dataset.state!)!,null);map.focusState(b.dataset.state!);}));
    }else{
      const matches=world.cities.filter(c=>c.ownerId===game.playerCountryId&&c.name.includes(query));
      list.innerHTML=matches.length?matches.map(c=>`<button class="state-row" data-city="${c.id}"><span class="state-icon">${icon('city')}</span><span><b>${c.name}</b><small>${c.capital?'수도':c.populationMinimum?'100만 이상 도시권':'시나리오 도시'}</small></span></button>`).join(''):'<div class="empty-state">해당하는 도시가 없습니다.<br><small>도시 배치 규칙에 따라 표시합니다.</small></div>';
      list.querySelectorAll<HTMLElement>('[data-city]').forEach(b=>b.addEventListener('click',()=>focusCity(b.dataset.city!)));
    }
  }

  function focusCity(id:string){const city=world.cities.find(c=>c.id===id)!;inspect(states.get(city.stateId)!,provinces.get(city.provinceId)!);map.focusPoint(city.mapCoordinate,18);}
  function inspect(state:State,province:Province|null){selectedState=state;selectedProvince=province;if(!playing())candidate=state.ownerId;renderDossier();renderList();updateMap();$('#selection-announcement').textContent=`${countries.get(state.ownerId)!.name}, ${state.name}${province?', '+province.name:''}`;}

  function renderDossier(){
    const country=countries.get(selectedState?.ownerId??candidate)!,stats=countryStats(world,country.id);
    if(selectedState){
      const s=selectedState,p=selectedProvince,city=p?.cityId?world.cities.find(c=>c.id===p.cityId):null;
      $('#dossier').innerHTML=`<div class="dossier-top"><span class="eyebrow">TERRITORY DOSSIER</span><button class="icon-button small" id="clear-state" aria-label="주 정보 닫기">${icon('close')}</button></div><div class="dossier-country">${flag(country)}<div><b>${country.name}</b>${badge(country)}</div></div><h2 class="state-title">${s.name}</h2><div class="rule"></div><dl class="facts"><div><dt>소유국</dt><dd>${country.name}</dd></div><div><dt>통제국</dt><dd>${countries.get(s.controllerId)!.name}</dd></div><div><dt>코어 국가·지역</dt><dd>${s.coreCountryIds.map(id=>countries.get(id)!.name).join(' · ')}</dd></div><div><dt>주 내부 프로빈스</dt><dd>${s.provinceIds.length}개</dd></div><div><dt>지역 구분</dt><dd>${s.provinceDensity.label}${s.isCapital?' · 수도주':s.isFrontier?' · 국경주':''}</dd></div></dl><div class="section-label"><span>프로빈스</span><span>클릭하여 선택</span></div><div class="province-grid">${s.provinceIds.map((id,i)=>`<button data-province="${id}" class="${id===p?.id?'active':''}" aria-pressed="${id===p?.id}"><span>${String(i+1).padStart(2,'0')}</span>${provinces.get(id)!.cityId?icon('city'):'<span class="province-dash">—</span>'}</button>`).join('')}</div>${p?`<div class="province-detail"><span class="eyebrow">PROVINCE ${s.provinceIds.indexOf(p.id)+1}</span><h3>${p.name}</h3><p>${city?(city.capital?'수도':city.populationMinimum?'인구 100만 이상 · 도시권 기준':'인구 제한 예외 · 시나리오 도시'):`육상 인접 프로빈스 ${p.neighborIds.length}개`}</p>${city?'<span class="core-tag">도시가 속한 코어 주</span>':''}</div>`:`<p class="subtle-hint">이 주는 ${s.provinceIds.length}개의 프로빈스로 이루어집니다.</p>`}<button class="secondary full" id="focus-state">${icon('target')}이 주로 이동</button><p class="data-footnote">전략 구획 · 실제 행정 경계 아님</p>`;
      $('#clear-state').addEventListener('click',()=>{selectedState=null;selectedProvince=null;renderDossier();renderList();updateMap();});
      $('#focus-state').addEventListener('click',()=>map.focusState(s.id));
      document.querySelectorAll<HTMLElement>('[data-province]').forEach(b=>b.addEventListener('click',()=>{selectedProvince=provinces.get(b.dataset.province!)!;renderDossier();updateMap();}));
      return;
    }
    $('#dossier').innerHTML=`<div class="dossier-top"><span class="eyebrow">${playing()?'NATION DOSSIER':'SELECTED NATION'}</span><span class="document-code">${country.id} / 1930</span></div>${flag(country,true)}<div class="country-title"><h2>${country.name}</h2>${badge(country)}</div><p class="full-name">${country.fullName}</p><div class="rule"></div><div class="stats-grid"><div><b>${stats.states}</b><span>보유 주</span></div><div><b>${number(stats.provinces)}</b><span>프로빈스</span></div><div><b>${stats.cores}</b><span>코어 주</span></div><div><b>${stats.cities.length}</b><span>도시</span></div></div><div class="section-label"><span>${icon('city')}주요 도시</span></div><div class="city-list">${stats.cities.length?stats.cities.map(c=>`<button data-city="${c.id}"><span>${c.name}</span><span class="city-dot"></span></button>`).join(''):'<p class="muted">해당 규모의 도시가 없습니다.</p>'}</div><div class="briefing"><span class="eyebrow">SCENARIO RULE</span><p>${playing()?`플레이어: <strong>${countries.get(game.playerCountryId!)!.name}</strong><br>나머지 ${playable.length-1}개국은 모두 적국입니다.`:'선택한 국가는 플레이어 국가가 됩니다.<br>나머지 국가는 모두 적국으로 설정됩니다.'}</p></div>${playing()?`<button class="secondary full" id="focus-nation">${icon('target')}국가 영역으로 이동</button>`:`<button class="primary full" id="start-country">${icon('flag')}이 국가로 시작</button>`}<p class="data-footnote">${playing()?'시간 진행 · 전투 · 항복 계산 미구현':'국가 선택과 지도 탐색이 가능한 초기 버전'}</p>`;
    document.querySelectorAll<HTMLElement>('#dossier [data-city]').forEach(b=>b.addEventListener('click',()=>focusCity(b.dataset.city!)));
    $('#focus-nation')?.addEventListener('click',()=>map.focusCountry(candidate));
    $('#start-country')?.addEventListener('click',()=>{
      game=chooseCountry(game,world,candidate);saved=game;search='';selectedState=null;selectedProvince=null;
      try{localStorage.setItem(KEY,JSON.stringify(game));toast(`${country.name} 선택을 저장했습니다. 나머지 ${playable.length-1}개국은 적국입니다.`);}catch{toast(`${country.name}으로 시작합니다. 이 브라우저에서는 선택을 저장할 수 없습니다.`);}
      renderLeft();renderDossier();updateMap();map.focusCountry(candidate);$('#map-caption').textContent='당신의 국가와 세계의 경계를 살펴보세요.';
    });
  }

  map.onPick=(state,province)=>{if(!playing()){candidate=state.ownerId;selectedState=null;selectedProvince=null;renderList();renderDossier();updateMap();}else inspect(state,province);};
  let tooltipKey='';
  map.onHover=(state,province,x,y)=>{const tooltip=$('#tooltip');if(!state){tooltip.hidden=true;return;}tooltip.hidden=false;const key=`${state.id}|${province?.id}|${lens}|${game.phase}|${game.playerCountryId}`;if(key!==tooltipKey){tooltipKey=key;tooltip.innerHTML=`<b>${state.name}</b><span>${countries.get(state.ownerId)!.name}${playing()?` · ${game.relations[state.ownerId]==='PLAYER'?'플레이어':'적국'}`:''}</span><small>${lens==='provinces'&&province?`프로빈스 ${state.provinceIds.indexOf(province.id)+1} / ${state.provinceIds.length}`:`${state.provinceIds.length} 프로빈스 · ${state.cityIds.length} 도시`}</small>`;}tooltip.style.left=`${Math.min(x+18,$('.workspace').clientWidth-225)}px`;tooltip.style.top=`${Math.min(y+18,$('.workspace').clientHeight-100)}px`;};
  map.onCamera=zoom=>$('#zoom-value').textContent=`${Math.round(zoom*100)}%`;
  $('#zoom-in').addEventListener('click',()=>map.zoom(1.3));$('#zoom-out').addEventListener('click',()=>map.zoom(1/1.3));
  $('#world-fit').addEventListener('click',()=>map.fitWorld());$('#country-focus').addEventListener('click',()=>map.focusCountry(game.playerCountryId??candidate));
  $('#toggle-panels').addEventListener('click',()=>{const hidden=$('.workspace').classList.toggle('panels-hidden');$('#toggle-panels').setAttribute('aria-pressed',String(hidden));$('#toggle-panels').setAttribute('aria-label',hidden?'정보 패널 보이기':'정보 패널 숨기기');});
  $('.wordmark').addEventListener('click',e=>{e.preventDefault();map.fitWorld();});
  document.querySelectorAll<HTMLElement>('[data-lens]').forEach(b=>b.addEventListener('click',()=>setLens(b.dataset.lens as Lens)));
  $('#toggle-cities').addEventListener('click',()=>{showCities=!showCities;$('#toggle-cities').setAttribute('aria-pressed',String(showCities));updateMap();});
  $('#toggle-terrain').addEventListener('click',()=>{showTerrain=!showTerrain;$('#toggle-terrain').setAttribute('aria-pressed',String(showTerrain));updateMap();});
  $('#toggle-labels').addEventListener('click',()=>{showLabels=!showLabels;$('#toggle-labels').setAttribute('aria-pressed',String(showLabels));updateMap();});
  $('#help').onclick=$('#sources').onclick=()=>$<HTMLDialogElement>('#info-dialog').showModal();
  document.addEventListener('keydown',e=>{
    if($('#info-dialog').hasAttribute('open') || ['INPUT','SELECT','TEXTAREA'].includes((e.target as HTMLElement).tagName))return;
    if(['1','2','3','4'].includes(e.key))setLens((['political','states','provinces','cores'] as Lens[])[Number(e.key)-1]);
    if(e.key==='Home'){e.preventDefault();map.fitWorld();}
    if(e.key==='+')map.zoom(1.3);if(e.key==='-')map.zoom(1/1.3);
    if(e.key==='/'){e.preventDefault();$('#search').focus();}
    if(e.key.startsWith('Arrow')){e.preventDefault();map.pan(e.key==='ArrowLeft'?70:e.key==='ArrowRight'?-70:0,e.key==='ArrowUp'?70:e.key==='ArrowDown'?-70:0);}
    if(e.key==='Escape'){selectedState=null;selectedProvince=null;renderDossier();updateMap();}
  });
  renderLeft();renderDossier();updateMap();
}

boot().catch(error=>{console.error(error);$('#app').innerHTML=`<div class="error-screen"><h1>지도를 열지 못했습니다.</h1><p>${escape(String(error.message))}</p><p>프로젝트 폴더에서 <code>npm run dev</code>로 실행하거나 게임 실행 파일을 사용하세요.</p><button onclick="location.reload()">다시 시도</button></div>`;});

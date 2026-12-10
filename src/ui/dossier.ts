import { regionAuthority } from '../engine/region-authority';
import { cityPopulationDescription } from '../engine/city-population';
import { supplyMonth, supplySeason } from '../engine/supply-terrain';
import { averageSupply } from '../engine/supply';
import type { UiContext } from './context';
import { isFeatureTab, playing } from './context';
import { flag, badge } from './nation';
import { icon, escape } from './icons';
import { $ } from './dom';
import { refreshProvinceConstruction } from './province-construction';
import { historicalCountryName } from '../engine/german-focus-bonuses';

export function renderDossier(ctx: UiContext) {
  const featureOpen = playing(ctx) && isFeatureTab(ctx.ui.tab);
  document.querySelector<HTMLElement>('.left-panel')!.hidden =
    playing(ctx) && !ctx.ui.stateId && !featureOpen;
  if (featureOpen) {
    $('#dossier').innerHTML = '';
    $('#dossier').hidden = true;
    return;
  }
  if (!ctx.ui.stateId) {
    $('#dossier').innerHTML = '';
    $('#dossier').hidden = true;
    return;
  }
  $('#dossier').hidden = ctx.ui.tab === 'construction';
  const { ui, index } = ctx,
    state = index.states.get(ui.stateId!)!;
  const province = ui.provinceId ? index.provinces.get(ui.provinceId)! : null;
  const city = province?.cityId ? index.cities.get(province.cityId) : null;
  const addedCores = ctx.construction.state.army?.focusCores;
  const cores = new Set([
    ...state.coreCountryIds,
    ...state.provinceIds.map((id) => addedCores?.[id]).filter((id): id is string => !!id),
  ]);
  $('#dossier').innerHTML = `
    <div class="dossier-top"><span class="eyebrow">지역 정보</span>
      <button class="icon-button small" id="clear-state" aria-label="주 정보 닫기">${icon('close')}</button>
    </div>
    <div class="dossier-country" data-region-holder></div>
    <h2 class="state-title">${escape(state.name)}</h2>${city ? `<p class="selected-city-population">${icon('city')}<b>${escape(city.name)}</b> · ${cityPopulationDescription(city.id)}</p>` : ''}<div class="rule"></div>
    <dl class="facts">
      <div><dt>소유국</dt><dd data-region-owners></dd></div>
      <div><dt>통제국</dt><dd data-region-controllers></dd></div>
      <div><dt>코어 국가·지역</dt><dd>${[...cores].map((id) => escape(index.countries.get(id)?.name ?? id)).join(' · ')}</dd></div>
      <div><dt>주 내부 프로빈스</dt><dd>${state.provinceIds.length}개</dd></div>
      <div><dt>지역 구분</dt><dd>${state.provinceDensity.label}${state.isCapital ? ' · 수도주' : state.isFrontier ? ' · 국경주' : ''}</dd></div>
      <div><dt>계절</dt><dd data-dossier-season></dd></div>
      <div><dt>계절로 감소</dt><dd data-dossier-supply="season"></dd></div>
      <div><dt>지형으로 감소</dt><dd data-dossier-supply="terrain"></dd></div>
      <div><dt>최종 보급량 · 주 평균</dt><dd><b data-dossier-supply="final"></b></dd></div>
    </dl>
    <div class="section-label"><span>프로빈스</span><span>클릭하여 선택</span></div>
    <div class="province-grid">${state.provinceIds
      .map(
        (id, i) => `
      <button data-province="${id}" class="${id === province?.id ? 'active' : ''}" aria-pressed="${id === province?.id}">
        <span>${String(i + 1).padStart(2, '0')}</span>${index.provinces.get(id)!.cityId ? icon('city') : '<span class="province-dash">—</span>'}
      </button>`,
      )
      .join('')}
    </div>
    ${
      province
        ? `<div class="province-detail"><span class="eyebrow">PROVINCE ${state.provinceIds.indexOf(province.id) + 1}</span>
      <h3>${escape(province.name)}</h3><p>${
        city
          ? city.capital
            ? '수도'
            : city.populationMinimum
              ? '도시'
              : '도시'
          : `육상 인접 프로빈스 ${province.neighborIds.length}개`
      }</p>
      ${city ? '<span class="core-tag">도시가 속한 코어 주</span>' : ''}</div><div id="province-construction"></div>`
        : `<p class="subtle-hint">이 주는 ${state.provinceIds.length}개의 프로빈스로 이루어집니다.</p>`
    }
    <button class="secondary full" id="focus-state">${icon('target')}이 주로 이동</button>`;
  refreshProvinceConstruction(ctx);
  refreshDossierSupply(ctx);
}

export function refreshDossierSupply(ctx: UiContext) {
  const id = ctx.ui.stateId;
  const field = id && document.querySelector<HTMLElement>('[data-dossier-season]');
  if (!field) return;
  const region = ctx.index.states.get(id)!;
  const store = ctx.construction;
  const { name, factor } = supplySeason(region.center[1], supplyMonth(store.state.tick));
  const supply = averageSupply(store.state, store.context, region.provinceIds);
  const update = (node: HTMLElement, value: string) => {
    if (node.textContent !== value) node.textContent = value;
  };
  const { owners, controllers } = regionAuthority(region, store.state.army, ctx.ui.provinceId);
  const nationName = (id: string) =>
    historicalCountryName(store.state, id, ctx.index.countries.get(id)?.name ?? id);
  const format = (rows: [string, number][]) =>
    rows
      .map(([nation, count]) => nationName(nation) + (rows.length > 1 ? ` (${count})` : ''))
      .join(' · ');
  update($('[data-region-owners]'), format(owners));
  update($('[data-region-controllers]'), format(controllers));
  const holder = ctx.index.countries.get(controllers[0]?.[0] ?? region.controllerId)!;
  const header = $('[data-region-holder]');
  const holderName = nationName(holder.id);
  if (header.dataset.country !== holder.id + ':' + holderName) {
    header.dataset.country = holder.id + ':' + holderName;
    header.innerHTML =
      flag(holder, false, store.state) + `<div><b>${escape(holderName)}</b>${badge(ctx, holder)}</div>`;
  }
  const percent = (n: number) => Math.round(n * 10) / 10;
  update(field, `${name} · 기본 보급 ${percent(factor * 100)}%`);
  for (const key of ['season', 'terrain'] as const) {
    const loss = percent(supply[key]);
    update($(`[data-dossier-supply="${key}"]`), supply.connected ? `${loss ? '−' : ''}${loss}%p` : '—');
  }
  update(
    $('[data-dossier-supply="final"]'),
    supply.connected ? `${percent(supply.final)}%` : '0% · 보급 연결 없음',
  );
}

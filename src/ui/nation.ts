import { FLAG_BACKGROUNDS } from '../data/flag-backgrounds';
import type { Country } from '../types';
import type { UiContext } from './context';
import { playing } from './context';
import { icon, number, escape } from './icons';

export const flag = (country: Country, large = false) => `
  <span class="country-flag ${large ? 'large' : ''} flag-${country.id}" style="--country:${country.color};${FLAG_BACKGROUNDS[country.id] ? `background:${FLAG_BACKGROUNDS[country.id]}` : ''}">
    <span>${country.id}</span>
  </span>`;
export const badge = (ctx: UiContext, country: Country) =>
  !playing(ctx)
    ? ''
    : `
  <span class="relation ${ctx.ui.game.relations[country.id] === 'PLAYER' ? 'friendly' : 'enemy'}">
    ${ctx.ui.game.relations[country.id] === 'PLAYER' ? '플레이어' : '적국'}
  </span>`;

export function nationDossier(ctx: UiContext) {
  const country = ctx.index.countries.get(ctx.ui.candidate)!;
  const stats = ctx.index.stats.get(country.id)!;
  return `
    <div class="dossier-top"><span class="eyebrow">${playing(ctx) ? 'NATION DOSSIER' : 'SELECTED NATION'}</span>
      <span class="document-code">${country.id} / 1930</span></div>
    ${flag(country, true)}
    <div class="country-title"><h2>${country.name}</h2>${badge(ctx, country)}</div>
    <p class="full-name">${country.fullName}</p><div class="rule"></div>
    <div class="stats-grid">
      <div><b>${stats.states}</b><span>보유 주</span></div>
      <div><b>${number(stats.provinces)}</b><span>프로빈스</span></div>
      <div><b>${stats.cores}</b><span>코어 주</span></div>
      <div><b>${stats.cities.length}</b><span>도시</span></div>
    </div>
    <div class="section-label"><span>${icon('city')}주요 도시</span></div>
    <div class="city-list">${
      stats.cities
        .map(
          (city) => `
      <button data-city="${city.id}"><span>${escape(city.name)}</span><span class="city-dot"></span></button>
    `,
        )
        .join('') || '<p class="muted">도시가 없습니다.</p>'
    }</div>
    <div class="briefing"><span class="eyebrow">SCENARIO RULE</span>
      <p>${
        playing(ctx)
          ? `플레이어: <strong>${ctx.index.countries.get(ctx.ui.game.playerCountryId!)!.name}</strong><br>
      나머지 ${ctx.index.playable.length - 1}개국은 모두 적국입니다.`
          : '선택한 국가는 플레이어 국가가 됩니다.<br>나머지 국가는 모두 적국으로 설정됩니다.'
      }</p>
    </div>
    ${
      playing(ctx)
        ? `<button class="secondary full" id="focus-nation">${icon('target')}국가 영역으로 이동</button>`
        : `<button class="primary full" id="start-country">${icon('flag')}이 국가로 시작</button>`
    }
    <p class="data-footnote">프로빈스 건설 · 지도 탐색 · 전투 및 항복 계산 미구현</p>`;
}

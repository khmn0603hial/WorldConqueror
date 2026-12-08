import { GAME_HOURS_PER_SECOND } from '../data/time-rates';
import { refreshTopAlerts } from './top-alerts';
import { refreshNewspaper } from './political-events';
import { refreshOffice } from './office-dossiers';
import { refreshResourcesDossier } from './resources-dossier';
import { TELEGRAPH_STEP_ANGLE } from './time-telegraph';
import { refreshNationalStatus } from './national-status';
import type { UiContext } from './context';
import { BUILDING_CATALOG } from '../data/buildings';
import { $ } from './dom';
import { escape } from './icons';
import { refreshProvinceConstruction } from './province-construction';
import { refreshConstructionPanel } from './construction-panel';
import { refreshDossierSeason } from './dossier';

let tickerTimer = 0;
let placementTimer = 0;
let lastSession = -1;
let lastNation: string | null = null;
const seasons = [
  'winter',
  'winter',
  'spring',
  'spring',
  'spring',
  'summer',
  'summer',
  'summer',
  'autumn',
  'autumn',
  'autumn',
  'winter',
];

export function refreshConstructionHud(ctx: UiContext) {
  const store = ctx.construction;
  const id = store.nationId;
  const workspace = $('.workspace');
  const month = new Date(Date.UTC(1930, 0, 1) + store.state.tick * 21_600_000).getUTCMonth();
  const season = id ? seasons[month] : '';
  if (workspace.dataset.season !== season) workspace.dataset.season = season;
  refreshNationalStatus(ctx);
  refreshTopAlerts(ctx);
  refreshResourcesDossier(ctx);
  refreshOffice(ctx);
  refreshNewspaper(ctx);
  document
    .querySelectorAll<HTMLElement>('[data-time-speed]')
    .forEach((b) => b.setAttribute('aria-pressed', String(Number(b.dataset.timeSpeed) === store.speed)));
  document
    .querySelector<HTMLElement>('.time-telegraph')!
    .style.setProperty('--lever-angle', `${(store.speed - 3) * TELEGRAPH_STEP_ANGLE}deg`);
  const speedInput = $<HTMLInputElement>('#time-speed');
  speedInput.disabled = !store.nationId || store.peacePaused;
  speedInput.setAttribute(
    'aria-valuetext',
    `${store.speed}단계 · ${GAME_HOURS_PER_SECOND[store.speed]}시간/초`,
  );
  $<HTMLInputElement>('#time-speed').value = String(store.speed);
  $<HTMLButtonElement>('#toggle-clock').disabled = !store.nationId || store.peacePaused;
  $('#toggle-clock').dataset.paused = String(!store.running);
  $('#toggle-clock').textContent = store.running ? 'Ⅱ' : '▶';
  $('#toggle-clock').setAttribute(
    'aria-label',
    store.peacePaused ? '강화 협정 진행 중' : store.running ? '건설 시간 정지' : '건설 시간 재생',
  );
  const status = $('#placement-status');
  const ticker = $('#news-ticker');
  const event = [...store.state.events].reverse().find((e) => e.nationId === store.nationId);
  if (lastSession !== store.session || lastNation !== store.nationId || !store.nationId) {
    lastSession = store.session;
    lastNation = store.nationId;
    clearTimeout(tickerTimer);
    clearTimeout(placementTimer);
    ticker.hidden = true;
    ticker.dataset.event = String(event?.id ?? '');
    status.dataset.type = 'none';
    status.hidden = true;
  }
  if (!store.placement) status.hidden = true;
  workspace.classList.toggle('placing', !!store.placement);
  if (status.dataset.type !== (store.placement ?? 'none')) {
    status.dataset.type = store.placement ?? 'none';
    clearTimeout(placementTimer);
    status.hidden = !store.placement;
    if (store.placement)
      placementTimer = window.setTimeout(() => {
        status.hidden = true;
      }, 4000);
    status.innerHTML = store.placement
      ? `<b>${BUILDING_CATALOG[store.placement].name}</b> · 자국 프로빈스를 클릭해 연속 예약 <button data-cancel-placement>배치 종료 · Esc</button>`
      : '';
  }
  if (event && ticker.dataset.event !== String(event.id)) {
    ticker.dataset.event = String(event.id);
    ticker.hidden = false;
    clearTimeout(tickerTimer);
    tickerTimer = window.setTimeout(() => {
      ticker.hidden = true;
    }, 5000);
    ticker.classList.toggle('alert', event.type === 'DEMOLITION' || event.type === 'DAMAGE');
    ticker.innerHTML = escape(event.text);
  }
  refreshConstructionPanel(ctx);
  refreshProvinceConstruction(ctx);
  refreshDossierSeason(ctx);
}

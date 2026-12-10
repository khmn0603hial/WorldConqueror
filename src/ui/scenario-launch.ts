import type { AtlasApp } from '../app';
import { eliminated } from '../engine/diplomacy';
import { scenarioYears } from '../store/scenario-simulation';
import type { UiContext } from './context';
import { renderLaunch } from './sidebar';

export function launchYears(ui: UiContext['ui']) {
  const year = ui.scenarioYear ?? 1930;
  const running = ui.scenarioProgress !== undefined;
  const years = scenarioYears
    .map(
      (option) =>
        `<button data-scenario-year="${option}" aria-pressed="${year === option}" ${running ? 'disabled' : ''}>${option}년</button>`,
    )
    .join('');
  return `<div class="scenario-years" role="group" aria-label="시작 연도">${years}</div>`;
}

export function chooseScenario(app: AtlasApp, value: string) {
  const { ui } = app.ctx;
  const year = scenarioYears.find((option) => option.toString() === value);
  if (year && ui.scenarioProgress === undefined) ui.scenarioYear = year;
  renderLaunch(app.ctx);
}

export async function startScenario(app: AtlasApp) {
  const { ui, construction } = app.ctx;
  const year = ui.scenarioYear ?? 1930;
  if (ui.scenarioProgress !== undefined) return;
  if (year === 1930) {
    app.start();
    return;
  }
  ui.scenarioProgress = 0;
  renderLaunch(app.ctx);
  try {
    const snapshot = await construction.loadScenario(year, (percent) => {
      ui.scenarioProgress = percent;
      const message = document.querySelector('#scenario-progress');
      if (message) message.textContent = `AI 진행 결과 준비 중 · ${percent}%`;
    });
    if (eliminated(snapshot, construction.context, ui.candidate)) {
      app.toast(`${year}년 AI 시나리오에서 이 국가는 멸망했습니다. 다른 국가를 선택하세요.`);
    } else app.start(false, snapshot);
  } catch {
    app.toast('AI 시나리오를 준비하지 못했습니다. 다시 시도하세요.');
  } finally {
    ui.scenarioProgress = undefined;
    renderLaunch(app.ctx);
  }
}

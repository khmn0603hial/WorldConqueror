import { RESOURCE_TYPES, RESOURCE_VISUALS } from '../data/resources';
import type { ResourceType } from '../types/resources';
import type { AtlasApp } from '../app';
import { icon } from './icons';
import { disableSupplyOverlay } from './supply';

export const resourceLens = () => `<div class="resource-lens" hidden>
  <button id="resource-lens-button" aria-expanded="false" aria-controls="resource-lens-list">${icon('resources')}<span>자원</span></button>
  <div id="resource-lens-list" class="panel" aria-label="지도 자원 종류" hidden>
    ${RESOURCE_TYPES.map((key) => `<button data-map-resource="${key}">${icon(key.toLowerCase())}<span>${RESOURCE_VISUALS[key].name}</span></button>`).join('')}
  </div></div>`;

export function syncResourceLens(app: AtlasApp) {
  const { ui, construction } = app.ctx;
  const root = document.querySelector<HTMLElement>('.resource-lens')!;
  root.hidden = !construction.nationId;
  root.classList.toggle('resource-lens-active', ui.resourceMap);
  for (const button of root.querySelectorAll<HTMLButtonElement>('[data-map-resource]'))
    button.setAttribute(
      'aria-pressed',
      String(ui.resourceMap && button.dataset.mapResource === ui.resourceType),
    );
}

export function bindResourceLens(app: AtlasApp) {
  const button = document.querySelector<HTMLButtonElement>('#resource-lens-button')!;
  const list = document.querySelector<HTMLElement>('#resource-lens-list')!;
  button.addEventListener('click', () => {
    list.hidden = !list.hidden;
    button.setAttribute('aria-expanded', String(!list.hidden));
  });
  list.addEventListener('click', (event) => {
    const type = (event.target as Element).closest<HTMLButtonElement>('[data-map-resource]')?.dataset
      .mapResource as ResourceType | undefined;
    if (!type) return;
    disableSupplyOverlay(app);
    app.ctx.ui.resourceType = type;
    app.ctx.ui.resourceMap = true;
    app.ctx.ui.constructionMap = false;
    app.ctx.ui.civicMap = false;
    app.ctx.construction.setPlacement(null);
    app.resourceOverlay.invalidate();
    syncResourceLens(app);
  });
  document.addEventListener('pointerdown', (event) => {
    if ((event.target as Element).closest('.resource-lens')) return;
    list.hidden = true;
    button.setAttribute('aria-expanded', 'false');
  });
}

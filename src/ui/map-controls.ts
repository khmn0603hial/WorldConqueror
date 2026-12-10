import type { AtlasApp } from '../app';
import type { Lens } from '../types';
import { $ } from './dom';
export function bindMapControls(app: AtlasApp) {
  const { map, ctx } = app;
  const zoomValue = $('#map-zoom-value');
  map.onCamera = (zoom) => {
    const percent = Math.round(zoom * 100);
    zoomValue.textContent = `${percent}%`;
    zoomValue.setAttribute('aria-valuenow', String(percent));
    zoomValue.setAttribute('aria-valuetext', `${percent}%`);
  };
  map.onCamera(map.zoomLevel);
  $('.wordmark').onclick = (event) => {
    event.preventDefault();
    map.fitWorld();
  };
  document.querySelectorAll<HTMLElement>('[data-lens]').forEach((button) => {
    button.onclick = () => app.setLens(button.dataset.lens as Lens);
  });
  for (const key of ['cities', 'terrain'] as const) {
    $(`#toggle-${key}`).onclick = () => {
      ctx.ui[key] = !ctx.ui[key];
      $(`#toggle-${key}`).setAttribute('aria-pressed', String(ctx.ui[key]));
      app.updateMap();
    };
  }
  document.addEventListener('keydown', (event) => {
    if (
      $('#info-dialog').hasAttribute('open') ||
      ['INPUT', 'SELECT', 'TEXTAREA'].includes((event.target as HTMLElement).tagName)
    )
      return;
    if (['1', '2', '3', '4'].includes(event.key)) {
      app.setLens((['political', 'states', 'provinces', 'cores'] as Lens[])[Number(event.key) - 1]);
    }
    if (event.key === 'Home') {
      event.preventDefault();
      map.fitWorld();
    }
    if (event.key === '+') map.zoom(1.3);
    if (event.key === '-') map.zoom(1 / 1.3);
    if (event.key === '/') {
      event.preventDefault();
      const finder = document.querySelector<HTMLDetailsElement>('#territory-finder')!;
      if (!finder.hidden) {
        finder.open = true;
        $('#territory-search').focus();
      } else $('#search')?.focus();
    }
    if (event.key.startsWith('Arrow') && (event.target as HTMLElement).tagName !== 'BUTTON') {
      event.preventDefault();
      map.pan(
        event.key === 'ArrowLeft' ? 70 : event.key === 'ArrowRight' ? -70 : 0,
        event.key === 'ArrowUp' ? 70 : event.key === 'ArrowDown' ? -70 : 0,
      );
    }
    if (event.key === 'Escape') {
      if (ctx.construction.placement) ctx.construction.setPlacement(null);
      else app.clearState();
    }
  });
}

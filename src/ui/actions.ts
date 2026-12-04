import type { AtlasApp } from '../app';
import type { BuildingType } from '../types/construction';
import type { UiState } from './context';
import { renderList } from './sidebar';
export function bindActions(app: AtlasApp) {
  const { ctx } = app,
    store = ctx.construction;
  document.addEventListener('input', (event) => {
    const target = event.target as HTMLInputElement;
    if (target.id === 'ic-allocation') {
      store.allocation = Number(target.value);
      document.querySelector('#allocation-value')!.textContent = `${store.allocation}%`;
    }
    if (target.id === 'search') {
      ctx.ui.search = target.value;
      renderList(ctx);
    }
  });
  document.addEventListener('change', (event) => {
    const target = event.target as HTMLSelectElement;
    if (target.id === 'time-speed') store.setSpeed(Number(target.value));
    if (target.id === 'region') {
      ctx.ui.region = target.value;
      renderList(ctx);
    }
  });
  document.addEventListener('click', (event) => {
    const button = (event.target as Element).closest<HTMLButtonElement>('button');
    if (!button || button.disabled) return;
    const data = button.dataset;
    if (data.country) app.selectCountry(data.country);
    if (data.state) {
      app.inspect(data.state, null);
      app.map.focusState(data.state);
    }
    if (data.province) app.inspect(ctx.index.provinces.get(data.province)!.stateId, data.province);
    if (data.city) app.focusCity(data.city);
    if (data.tab) app.setTab(data.tab as UiState['tab']);
    if (data.provinceFocus) app.focusProvince(data.provinceFocus);
    if (data.build) ctx.ui.constructionMap = true;
    if (data.build)
      store.setPlacement(store.placement === data.build ? null : (data.build as BuildingType));
    if ('cancelPlacement' in data) store.setPlacement(null);
    if ('openConstruction' in data) app.setTab('construction');
    if (data.placeHere && store.placement) {
      const result = store.enqueue(data.placeHere, store.placement);
      app.toast(
        result.ok ? '건설을 예약했습니다. 다른 프로빈스에도 계속 배치할 수 있습니다.' : result.reason!,
      );
    }
    if (data.upgrade) {
      const result = store.enqueue(data.upgrade, 'INFRASTRUCTURE');
      app.toast(result.ok ? '기반시설 증설을 예약했습니다.' : result.reason!);
    }
    if (data.damage) store.damage(data.damage);
    if (data.queueUp) store.move(data.queueUp, -1);
    if (data.queueDown) store.move(data.queueDown, 1);
    if (data.queueCancel) store.cancel(data.queueCancel);
    switch (button.id) {
      case 'open-construction':
        app.setTab('construction');
        break;
      case 'open-territories':
        app.setTab('states');
        break;
      case 'start-country':
        app.start();
        break;
      case 'resume':
        app.start(true);
        break;
      case 'change-country':
        app.changeCountry();
        break;
      case 'clear-state':
        app.clearState();
        break;
      case 'focus-state':
        if (ctx.ui.stateId) app.map.focusState(ctx.ui.stateId);
        break;
      case 'focus-nation':
        app.map.focusCountry(ctx.ui.candidate);
        break;
      case 'toggle-clock':
        store.toggle();
        break;
      case 'tick-once':
        store.tick();
        break;
    }
  });
}

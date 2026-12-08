import type { AtlasApp } from '../app';
import { network, portLevel, supplyAccess } from '../engine/railway';
import { seaSupplyEditor, setSeaSupplyRoute } from '../engine/sea-supply';
import { escape } from './icons';

export function bindSeaSupply(app: AtlasApp) {
  const { ui, construction: store } = app.ctx;
  const map = document.querySelector<HTMLCanvasElement>('#world-map')!;
  const dialog = document.createElement('dialog');
  dialog.className = 'battle-detail sea-supply-editor';
  dialog.setAttribute('aria-label', '해상 보급선');
  document.body.append(dialog);
  let key = '';
  let start: [number, number] | undefined;
  map.addEventListener('pointerdown', (event) => {
    start = event.button === 0 ? [event.clientX, event.clientY] : undefined;
  });
  map.addEventListener(
    'pointerup',
    (event) => {
      const anchor = start;
      start = undefined;
      if (
        !ui.supplyMap ||
        ui.railStops ||
        !store.nationId ||
        !anchor ||
        Math.hypot(event.clientX - anchor[0], event.clientY - anchor[1]) > 5
      )
        return;
      const r = map.getBoundingClientRect();
      const x = event.clientX - r.left,
        y = event.clientY - r.top;
      let nearest = 9;
      let chosen: NonNullable<typeof ui.seaSupplyHits>[number] | undefined;
      for (const line of ui.seaSupplyHits ?? []) {
        const dx = line.endX - line.x,
          dy = line.endY - line.y;
        const t = Math.max(
          0,
          Math.min(1, ((x - line.x) * dx + (y - line.y) * dy) / (dx * dx + dy * dy || 1)),
        );
        const distance = Math.hypot(x - line.x - t * dx, y - line.y - t * dy);
        if (distance < nearest) {
          nearest = distance;
          chosen = line;
        }
      }
      if (!chosen) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      const nation = store.nationId;
      const net = network(store.state, store.context);
      const ports = Object.values(store.state.provinces)
        .map((p) => p.id)
        .filter(
          (id) => portLevel(store.state, id) > 0 && supplyAccess(store.state, store.context, nation, id),
        );
      const name = (id: string) => {
        const p = store.context.profiles.get(id);
        return p?.portName ?? p?.name ?? id;
      };
      const options = (ids: string[], id: string) =>
        [...ids]
          .sort((a, b) => name(a).localeCompare(name(b), 'ko'))
          .map(
            (k) =>
              `<option value="${escape(k)}" ${id === k ? 'selected' : ''}>${escape(name(k))}</option>`,
          )
          .join('');
      const from = seaSupplyEditor(store.state, store.context, nation, net).departures(ports);
      key = chosen.key;
      dialog.innerHTML = `<header><b>⚓ 해상 보급선</b><button type="button" data-close-sea aria-label="닫기">×</button></header>
      <form><label>출항항 <select name="from">${options(from, chosen.from)}</select></label>
      <label>도착항 <select name="to">${options(ports, chosen.to)}</select></label>
      <div><button type="submit" ${from.length ? '' : 'disabled'}>항로 변경</button>
      ${net.seaOrders?.[nation]?.[key] ? '<button type="button" data-auto-sea>자동 선택으로 복귀</button>' : ''}</div></form>`;
      if (!dialog.open) dialog.show();
    },
    true,
  );
  function save(from: string, to: string, reset = false) {
    if (!store.nationId) return;
    const next = setSeaSupplyRoute(
      store.state,
      store.context,
      store.nationId,
      key,
      reset ? null : { from, to },
    );
    if (next === store.state) {
      app.toast('수도와 연결된 본국 출항항과 통제 중인 다른 도착항을 선택하세요.');
      return;
    }
    store.editGovernment(() => next, 'automatic');
    dialog.close();
  }
  dialog.addEventListener('submit', (event) => {
    event.preventDefault();
    const form = new FormData(event.target as HTMLFormElement);
    save(String(form.get('from')), String(form.get('to')));
  });
  dialog.addEventListener('click', (event) => {
    if ((event.target as Element).closest('[data-close-sea]')) dialog.close();
    if ((event.target as Element).closest('[data-auto-sea]')) save('', '', true);
  });
}

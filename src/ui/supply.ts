import { setConstructionCatalog } from './construction-catalog';
import type { AtlasApp } from '../app';
import type { UiContext } from './context';
import { isSupplyHub, queueRail, supplyAccess } from '../engine/railway';
import { escape } from './icons';
import { updateMarkup } from './update-markup';
import { bindSeaSupply } from './sea-supply';
export function railPanel(ctx: UiContext) {
  const stops = ctx.ui.railStops;
  const label = (id: string) => escape(ctx.index.provinces.get(id)?.name ?? id);
  return `${stops ? `<p>도시·보급허브 클릭 · Shift+클릭으로 경유지 추가</p><ol>${stops.map((id) => `<li>${label(id)}</li>`).join('')}</ol><div class="rail-selection-actions"><button class="rail-confirm" data-submit-rail ${stops.length < 2 ? 'disabled' : ''}>▰ 경로 건설</button><button data-cancel-rail>취소</button></div>` : ''}`;
}
export function disableSupplyOverlay(app: AtlasApp) {
  const { ui } = app.ctx;
  if (!ui.supplyMap && !ui.railStops) return;
  Object.assign(ui, { supplyMap: false, railStops: undefined, railShift: false });
  document.querySelector<HTMLDialogElement>('.sea-supply-editor[open]')?.close();
  document.querySelector('[data-supply-map]')?.setAttribute('aria-pressed', 'false');
  refreshRail(app.ctx);
  app.constructionOverlay.invalidate();
}
export function refreshRail(ctx: UiContext) {
  const target = document.querySelector<HTMLElement>('#rail-panel');
  if (target) {
    target.hidden = !ctx.ui.railStops;
    updateMarkup(target, railPanel(ctx));
  }
}
export function bindSupply(app: AtlasApp) {
  bindSeaSupply(app);
  const { ui, construction: s } = app.ctx;
  function redraw() {
    document.querySelector('[data-supply-map]')?.setAttribute('aria-pressed', String(!!ui.supplyMap));
    refreshRail(app.ctx);
    app.constructionOverlay.invalidate();
  }
  function cancel() {
    ui.railStops = undefined;
    ui.railShift = false;
    redraw();
  }
  ui.railPick = (id, shift) => {
    if (!ui.railStops || ui.tab !== 'construction' || !s.nationId) return false;
    const p = s.context.profiles.get(id);
    if (
      !p ||
      !supplyAccess(s.state, s.context, s.nationId, id) ||
      (!shift && !p.victoryPoints && !isSupplyHub(s.state, p))
    ) {
      app.toast('빗금 친 도시·보급허브를 선택하세요. 일반 프로빈스는 Shift+클릭으로 추가합니다.');
      return true;
    }
    if (ui.railStops.includes(id)) ui.railStops = ui.railStops.filter((x) => x !== id);
    else ui.railStops = [...ui.railStops, id];
    redraw();
    return true;
  };
  document.addEventListener('click', (event) => {
    const d = (event.target as Element).closest('button')?.dataset;
    if (!d || !s.nationId) return;
    if ('supplyMap' in d) {
      if (ui.supplyMap) {
        disableSupplyOverlay(app);
        return;
      }
      Object.assign(ui, {
        supplyMap: true,
        resourceMap: false,
        civicMap: false,
        constructionMap: false,
        armyPlacement: false,
      });
      s.setPlacement(null);
      app.resourceOverlay.invalidate();
      app.updateMap();
      redraw();
    }
    if ('startRail' in d) {
      setConstructionCatalog(false);
      s.setPlacement(null);
      ui.railStops = [];
      ui.supplyMap = true;
      redraw();
    }
    if ('cancelRail' in d) cancel();
    if ('submitRail' in d && ui.railStops) {
      const next = queueRail(s.state, s.context, s.nationId, ui.railStops);
      if (next === s.state) {
        app.toast('철도로 연결할 수 있는 아군·통행 허가 경로가 없습니다.');
        return;
      }
      cancel();
      s.editGovernment(() => next, 'automatic');
    }
  });
  for (const event of ['keydown', 'keyup'] as const)
    document.addEventListener(
      event,
      (e) => {
        if (e.key === 'Shift' && ui.railStops && ui.railShift !== e.shiftKey) {
          ui.railShift = e.shiftKey;
          redraw();
        }
        if (e.key === 'Escape' && ui.railStops) {
          e.preventDefault();
          e.stopImmediatePropagation();
          cancel();
        }
      },
      true,
    );
  window.addEventListener('blur', () => {
    if (ui.railShift) {
      ui.railShift = false;
      redraw();
    }
  });
}

import '../styles/rail-planning.css';

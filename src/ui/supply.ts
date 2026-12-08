import type { AtlasApp } from '../app';
import type { UiContext } from './context';
import { network, majorHub, queueRail, railPlan, territory } from '../engine/railway';
import { escape } from './icons';
import { updateMarkup } from './update-markup';
export function railPanel(ctx: UiContext) {
  const n = ctx.construction.nationId;
  const stops = ctx.ui.railStops;
  const label = (id: string) => escape(ctx.index.provinces.get(id)?.name ?? id);
  return `<button data-start-rail>▰ 철도 건설</button>${stops ? `<p>도시 클릭 · Shift+클릭으로 경유지 추가</p><ol>${stops.map((id) => `<li>${label(id)}</li>`).join('')}</ol><button data-submit-rail ${stops.length < 2 ? 'disabled' : ''}>경로 건설</button><button data-cancel-rail>취소</button>` : ''}
 ${(ctx.construction.state.supply?.jobs ?? [])
   .filter((j) => j.nation === n)
   .map(
     (j) =>
       `<p>▰ 철도 <progress max="${j.total}" value="${j.total - j.remaining}"></progress> ${Math.floor(100 * (1 - j.remaining / j.total))}%</p>`,
   )
   .join('')}`;
}
export function refreshRail(ctx: UiContext) {
  const target = document.querySelector('#rail-panel');
  if (target) updateMarkup(target, railPanel(ctx));
}
export function bindSupply(app: AtlasApp) {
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
    if (!p || territory(s.state, s.context, id) !== s.nationId || (!shift && !p.victoryPoints)) {
      app.toast('빗금 친 도시를 선택하세요. 일반 프로빈스는 Shift+클릭으로 추가합니다.');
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
      ui.supplyMap = !ui.supplyMap;
      (event.target as Element).closest('button')!.setAttribute('aria-pressed', String(ui.supplyMap));
      redraw();
    }
    if ('startRail' in d) {
      s.setPlacement(null);
      ui.railStops = [];
      ui.supplyMap = true;
      redraw();
    }
    if ('cancelRail' in d) cancel();
    if ('submitRail' in d && ui.railStops) {
      const next = queueRail(s.state, s.context, s.nationId, ui.railStops);
      if (next === s.state) {
        app.toast('철도로 연결할 수 있는 자국 경로가 없습니다.');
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

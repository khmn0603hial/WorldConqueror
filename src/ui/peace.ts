import type { AtlasApp } from '../app';
import { finishPeace, occupiedDemands } from '../engine/peace';
import { escape } from './icons';
import { updateMarkup } from './update-markup';
export function bindPeace(app: AtlasApp) {
  const store = app.ctx.construction,
    panel = document.createElement('dialog'),
    demands = new Set<string>();
  panel.className = 'battle-detail peace-panel';
  document.body.append(panel);
  let loser = '';
  function draw() {
    const accord = store.state.army?.peace?.find(
      (p) =>
        p.winner === store.nationId ||
        p.loser === store.nationId ||
        p.subjects?.includes(store.nationId ?? ''),
    );
    if (!accord) {
      panel.close();
      loser = '';
      demands.clear();
      delete app.ctx.ui.peacePreview;
      return;
    }
    if (loser !== accord.loser) {
      loser = accord.loser;
      demands.clear();
      if (accord.winner !== store.nationId)
        for (const id of occupiedDemands(store.state, store.context, loser, accord.winner))
          demands.add(id);
    }
    const can = accord.winner === store.nationId,
      states = app.ctx.world.states.filter(
        (s) => s.ownerId === loser || accord.subjects?.includes(s.ownerId),
      );
    app.ctx.ui.peacePreview = {
      loser,
      winner: accord.winner,
      subjects: accord.subjects,
      demands: [...demands],
    };
    const name = (id: string) => escape(app.ctx.index.countries.get(id)?.name ?? id);
    updateMarkup(
      panel,
      `<h2>강화 협정</h2><p>승전국 ${name(accord.winner)} · 패전국 ${[loser, ...(accord.subjects ?? [])].map(name).join(' · ')}</p><div class="peace-states">${states.map((s) => `<button data-demand="${s.id}" aria-pressed="${demands.has(s.id)}" ${can ? '' : 'disabled'}>${escape(s.name)}</button>`).join('')}</div><p>영토 요구 ${demands.size}개 주</p><ul>${states
        .filter((s) => demands.has(s.id))
        .map((s) => `<li>${escape(s.name)}</li>`)
        .join('')}</ul><button data-finish-peace>협정 종료</button>`,
    );
    if (!panel.open) panel.show();
  }
  function toggle(id: string) {
    if (
      store.state.army?.peace?.find((p) => p.loser === loser)?.winner !== store.nationId ||
      ![loser, ...(app.ctx.ui.peacePreview?.subjects ?? [])].includes(
        app.ctx.index.states.get(id)?.ownerId ?? '',
      )
    )
      return false;
    if (demands.has(id)) demands.delete(id);
    else demands.add(id);
    draw();
    app.constructionOverlay.invalidate();
    return true;
  }
  app.ctx.ui.peacePick = toggle;
  panel.onclick = (e) => {
    const d = (e.target as Element).closest('button')?.dataset;
    if (!d) return;
    if (d.demand) toggle(d.demand);
    if ('finishPeace' in d) {
      store.editGovernment((s) => finishPeace(s, store.context, loser, [...demands]), 'automatic');
      app.constructionOverlay.invalidate();
    }
  };
  store.subscribe(() => {
    draw();
    if (loser) app.constructionOverlay.invalidate();
  });
}

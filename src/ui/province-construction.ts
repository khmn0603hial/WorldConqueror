import type { UiContext } from './context';
import { $ } from './dom';
import { provinceCard } from './province-card';
export function refreshProvinceConstruction(ctx: UiContext) {
  const root = $('#province-construction'),
    id = ctx.ui.provinceId;
  if (!root || !id || !ctx.construction.nationId) return;
  const store = ctx.construction;
  const key = JSON.stringify([
    id,
    store.state.provinces[id],
    store.state.nextId,
    store.placement,
    store.nationId,
  ]);
  if (root.dataset.key === key) return;
  root.dataset.key = key;
  root.innerHTML = provinceCard(ctx, id);
}

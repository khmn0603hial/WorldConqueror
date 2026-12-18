import type { AtlasApp } from '../app';
import {
  adjustLineFactories,
  moveLineDown,
  productionPlan,
  removeProductionLine,
  retoolLine,
} from '../engine/production';
import { getScienceModifiers } from '../engine/science-tech';
import { feeCost } from '../engine/treasury';
import { currentModel } from './production-models';
import { factoryGridCapacity } from './production-grid';

export function handleProductionLine(app: AtlasApp, data: DOMStringMap) {
  const store = app.ctx.construction;
  if (!store.nationId) return;
  const nation = store.nationId,
    id = Number(data.line);
  const updated = store.editProduction((state) => {
    if (data.op === 'remove') return removeProductionLine(state, nation, id);
    if (data.op === 'down') return moveLineDown(state, nation, id);
    if (data.op === 'upgrade') {
      const line = state.lines.find((entry) => entry.id === id && entry.nationId === nation);
      return line
        ? retoolLine(
            state,
            nation,
            id,
            line.equipmentType,
            currentModel(store.state, nation, line.equipmentType),
            0.3 + (getScienceModifiers(store.state, nation).efficiencyRetentionBonus ?? 0),
          )
        : state;
    }
    const plan = productionPlan(nation, store.resourceGame, state);
    const line = state.lines.find((entry) => entry.id === id && entry.nationId === nation);
    if (!line) return state;
    const target = Number(data.factoryTarget);
    const delta =
      data.op === 'factory-total' &&
      Number.isInteger(target) &&
      target >= 1 &&
      target <= factoryGridCapacity
        ? target - (line.requestedFactories ?? line.assignedFactories)
        : data.op === 'plus'
          ? 1
          : data.op === 'minus'
            ? -1
            : 0;
    if (!delta) return state;
    return adjustLineFactories(
      state,
      nation,
      id,
      delta,
      line.equipmentType === 'CONVOY'
        ? plan.yards.length - plan.usedYards
        : plan.factories.length - plan.used,
    );
  });
  if (!updated && data.op === 'upgrade') app.toast('화폐 부족');
  else if (!updated)
    app.toast(
      `공장 추가 배정에 화폐 ${feeCost(store.state, nation, 'assignment').toFixed(1)}이 필요합니다.`,
    );
}

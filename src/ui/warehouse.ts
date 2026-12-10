import { deployedEquipment } from '../engine/reinforcement';
import { EQUIPMENT } from '../types/production';
import { escape, icon } from './icons';
import { currentModel, inventoryByModel, modelLabel } from './production-models';
import type { UiContext } from './context';

const amount = new Intl.NumberFormat('ko-KR', { maximumFractionDigits: 1 });

export function warehouseCards(ctx: UiContext, nation: string, showDeployed = false) {
  const { state } = ctx.construction;
  const deployed = showDeployed ? deployedEquipment(state, nation) : undefined;
  const cards = EQUIPMENT.flatMap((type) => {
    const inventory = new Map(
      inventoryByModel(state.production, nation, type).map(({ level, count }) => [level, count]),
    );
    const latest = currentModel(state, nation, type);
    const levels = new Set([latest, ...inventory.keys()]);
    if (deployed)
      for (const model of deployed.keys()) {
        const [category, level] = model.split(':');
        if (category === type) levels.add(Number(level));
      }
    return [...levels]
      .sort((a, b) => b - a)
      .map((level) => {
        const stock =
          type === 'CONVOY'
            ? (state.resources?.nations[nation]?.convoys ?? 0)
            : (inventory.get(level) ?? 0);
        const supplied = type === 'CONVOY' ? '—' : amount.format(deployed?.get(`${type}:${level}`) ?? 0);
        const totals = showDeployed
          ? `<dl class="warehouse-balances"><div><dt>저장고 잔량</dt><dd>${amount.format(stock)}</dd></div><div><dt>사단 지급량</dt><dd>${supplied}</dd></div></dl>`
          : `<strong>${amount.format(stock)}</strong>`;
        return `<article><span>${icon('resources')} ${escape(modelLabel(nation, type, level))}</span>${totals}</article>`;
      });
  });
  return `<div class="equipment-cards${showDeployed ? ' warehouse-cards' : ''}">${cards.join('')}</div>`;
}

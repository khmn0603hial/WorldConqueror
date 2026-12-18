import type { ProductionLine } from '../types/production';
import { icon } from './icons';

export const factoryGridCapacity = 15;

export function factoryGrid(line: ProductionLine, available: number) {
  const naval = line.equipmentType === 'CONVOY';
  const label = naval ? '조선소' : '군수공장';
  const cells = Array.from({ length: factoryGridCapacity }, (_, index) => {
    const count = index + 1;
    const active = count <= line.assignedFactories;
    const requested = count <= (line.requestedFactories ?? line.assignedFactories);
    const status = active
      ? 'active'
      : requested
        ? 'waiting'
        : count > line.assignedFactories + available
          ? 'unavailable'
          : 'free';
    const hint =
      status === 'waiting' ? ' · 배정 대기' : status === 'unavailable' ? ' · 대기 예약 가능' : '';
    return `<button type="button" data-line="${line.id}" data-op="factory-total" data-factory-target="${count}" data-factory-status="${status}" aria-pressed="${requested}" aria-label="${label} ${count}개 배정${hint}" title="${label} ${count}개 배정${hint}">${icon(naval ? 'anchor' : 'city')}</button>`;
  });
  return `<div class="production-factory-grid" role="group" aria-label="${label} 배정">${cells.join('')}</div>`;
}

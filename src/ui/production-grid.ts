import type { ProductionLine } from '../types/production';
import { icon } from './icons';

export const factoryGridCapacity = 15;

export function factoryGrid(line: ProductionLine, available: number) {
  const naval = line.equipmentType === 'CONVOY';
  const label = naval ? '조선소' : '군수공장';
  const cells = Array.from({ length: factoryGridCapacity }, (_, index) => {
    const count = index + 1;
    const selected = count <= line.assignedFactories;
    return `<button type="button" data-line="${line.id}" data-op="factory-total" data-factory-target="${count}" aria-pressed="${selected}" aria-label="${label} ${count}개 배정" title="${label} ${count}개 배정" ${count > line.assignedFactories + available ? 'disabled' : ''}>${icon(naval ? 'anchor' : 'city')}</button>`;
  });
  return `<div class="production-factory-grid" role="group" aria-label="${label} 배정">${cells.join('')}</div>`;
}

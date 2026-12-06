import type { UiContext } from './context';
import type { Province } from '../types/world';
import { getEquipmentBaseStats } from '../engine/equipment-models';
import { escape } from './icons';
import './battle-detail.css';

function outline(province: Province, center: number) {
  const geometry = province.geometry;
  const polygons = geometry.type === 'Polygon' ? [geometry.coordinates] : geometry.coordinates;
  return polygons
    .flatMap((polygon) =>
      polygon.map(
        (ring) =>
          ring
            .map(([x, y], i) => `${i ? 'L' : 'M'}${center + ((x - center + 540) % 360) - 180} ${-y}`)
            .join(' ') + 'Z',
      ),
    )
    .join(' ');
}

export function battleDetail(ctx: UiContext, id: string, fort: number) {
  const site = ctx.index.provinces.get(id);
  if (!site || site.controllerId === ctx.construction.nationId) return '';
  const neighbors = site.neighborIds.flatMap((key) => ctx.index.provinces.get(key) ?? []);
  const [x, y] = site.center;
  const width = Math.max(0.1, Math.min(180, site.bounds[2] - site.bounds[0])) * 1.8;
  const height = Math.max(0.1, site.bounds[3] - site.bounds[1]) * 1.8;
  const basic = getEquipmentBaseStats('INFANTRY_EQ', 1);
  const rows = [
    ['방어력', basic.defense * (1 + fort * 0.12), 10],
    ['내구도', 100, 100],
    ['돌파력', basic.breakthrough, 10],
    ['공격력', basic.attack, 10],
  ] as const;
  const panel = `battle-${ctx.ui.tab}-${site.id}`;
  return `<button class="secondary full" popovertarget="${panel}">전투 세부지도</button><section popover id="${panel}" class="battle-detail"><header><b>${escape(site.name)} · 전투 세부지도</b><button popovertarget="${panel}" popovertargetaction="hide" aria-label="닫기">×</button></header>
  <svg role="img" aria-label="대상 프로빈스와 인접 지역" viewBox="${x - width / 2} ${-y - height / 2} ${width} ${height}">${[...neighbors, site].map((p) => `<path d="${outline(p, x)}" fill="${p.id === id ? '#b7775c' : p.controllerId === ctx.construction.nationId ? '#69876b' : '#8b8976'}" fill-rule="evenodd" stroke="#e0d6bb" stroke-width="1" vector-effect="non-scaling-stroke"/>`).join('')}</svg>
  <h3>${escape(ctx.index.countries.get(site.controllerId)?.name ?? site.controllerId)} · 방어측</h3><p>모의 교전 · 완편 기본 보병 · 요새 Lv.${fort}</p>
  ${rows.map(([label, value, max]) => `<label>${label}<progress max="${max}" value="${value}"></progress><b>${Number(value.toFixed(1))}${label === '내구도' ? '%' : ''}</b></label>`).join('')}</section>`;
}

import { recruitmentPanel, chosenFormation, bindDesigner, troopNames as names } from './recruitment';
import { enqueueTraining } from '../engine/recruitment';
import type { Formation } from '../types/formation';
import { bindWarReport } from './war-report';
import { movementGraphics, bubblePlacement } from './movement-graphics';
import { engagementMap } from './engagement-map';
import { surrender } from '../engine/combat-geography';
import { bindCommand } from './army-command';
import type { AtlasApp } from '../app';
import type { UiContext } from './context';
import { battlefield } from '../engine/army';
import { manualOrder } from '../engine/manual-movement';
import { escape } from './icons';
import { updateMarkup } from './update-markup';
import './battle-detail.css';

type Command = { formation: Formation } | { unit: number };
let command: Command | undefined;
export function armyPanel(ctx: UiContext, n: string) {
  const units = ctx.construction.state.army?.corps.filter((u) => u.nation === n) ?? [];
  return `<h2>⚔ 사단 · 군단 편성</h2>${ctx.construction.state.resources?.nations[n]?.atWarWith.length ? `<p>전쟁 중 · ${ctx.construction.state.resources.nations[n].atWarWith.map((id) => escape(ctx.index.countries.get(id)?.name ?? id)).join(', ')}</p>` : ''}${recruitmentPanel(ctx, n)}<h3>야전 사단 ${units.length}</h3>
  ${units.map((u) => `<p><b>제${u.id} ${escape(u.formation?.name ?? names[u.type] + '사단')}</b> · ${escape(ctx.index.provinces.get(u.location)?.name ?? '')}<br>조직 ${Math.round(u.org)} · 장비 ${Math.round(u.strength)}% · ${u.support.map((t) => names[t]).join(' / ')} <button data-units="${u.id}">선택</button> <button data-order="${u.id}" ${u.target ? 'disabled' : ''}>${u.target ? '교전 중' : '이동 · 공격'}</button></p>`).join('')}`;
}
export function armyPick(app: AtlasApp, id?: string) {
  if (!command || app.ctx.ui.tab !== 'army') return false;
  if (!id) {
    app.toast('확대해서 프로빈스를 선택하세요.');
    return true;
  }
  const st = app.ctx.construction,
    n = st.nationId!,
    cmd = command;
  const next =
    'unit' in cmd
      ? manualOrder(st.state, st.context, n, new Set([cmd.unit]), id, false)
      : enqueueTraining(st.state, st.context, n, id, cmd.formation);
  if (next === st.state) {
    app.toast('집결지는 아군 지역, 이동 목표는 육로로 연결된 지역을 선택하세요.');
    return true;
  }
  command = undefined;
  app.ctx.ui.armyPlacement = false;
  st.editGovernment(() => next, 'automatic');
  return true;
}
export function bindArmy(app: AtlasApp) {
  const store = app.ctx.construction,
    canvas = document.querySelector<HTMLCanvasElement>('#world-map')!;
  const markers = document.createElement('div');
  markers.className = 'army-markers';
  canvas.after(markers);
  bindWarReport(app);
  bindDesigner(app);
  const commandView = bindCommand(app, markers);
  const detail = document.createElement('dialog');
  detail.className = 'battle-detail';
  document.body.append(detail);
  let selected = '',
    zoom = 1;
  function draw() {
    const a = store.state.army,
      n = store.nationId;
    if (!a || !n) {
      markers.innerHTML = '';
      detail.close();
      return;
    }
    const targets = new Set(a.corps.flatMap((u) => (u.target ? [u.target] : [])));
    const location = (id: string) => {
      const p = app.ctx.index.provinces.get(id)!;
      const [x, y] = app.map.screenPoint(p.center);
      return `left:${x + canvas.offsetLeft}px;top:${y + canvas.offsetTop}px`;
    };
    const parts: string[] = [movementGraphics(app, canvas)];
    if (zoom >= 2) {
      const stacks = new Map<string, typeof a.corps>();
      for (const u of a.corps) {
        const key = [
          u.location,
          u.nation,
          u.type,
          u.modelKey ?? '',
          commandView.parts.get(u.id) ?? 0,
        ].join('|');
        const group = stacks.get(key) ?? [];
        group.push(u);
        stacks.set(key, group);
      }
      const rows = new Map<string, number>();
      for (const group of stacks.values()) {
        const id = group[0].location,
          row = rows.get(id) ?? 0;
        rows.set(id, row + 1);
        const u = group[0],
          color = app.ctx.index.countries.get(u.nation)?.color ?? '#aaa';
        parts.push(
          `<button class="corps-counter" data-location="${id}" ${u.nation === n ? `data-units="${group.map((unit) => unit.id).join(',')}"` : 'disabled'} style="${location(id)};margin-top:-${row * (zoom >= 10 ? 43 : 33)}px;border-top-color:${color}" title="${escape(u.formation?.name ?? names[u.type] + '사단')}"> ${{ infantry: '⊠', armor: '⬭', motor: '⊡', mountain: '△' }[u.type]} ${group.length}${zoom >= 10 ? ` <small>${escape(u.formation?.name ?? names[u.type] + '사단')}</small>` : ''} <i class="unit-meter org"><i style="width:${group.reduce((v, u) => v + u.org, 0) / group.length}%"></i></i><i class="unit-meter hp" title="내구도 · 편제 대비 장비 충족률 ${Math.round(group.reduce((v, u) => v + u.strength, 0) / group.length)}%"><i style="width:${group.reduce((v, u) => v + u.strength, 0) / group.length}%"></i></i></button>`,
        );
      }
    }
    for (const id of targets) {
      const b = battlefield(store.state, store.context, id);
      if (!b.left.units.length || ![...b.left.units, ...b.right.units].some((u) => u.nation === n))
        continue;
      const chance = b.right.units[0]?.nation === n ? b.chance : 100 - b.chance;
      parts.push(
        `<button class="war-bubble" style="${bubblePlacement(app, canvas, id, b.right.units)};background:${chance > 55 ? '#34704c' : chance < 45 ? '#9e413a' : '#927322'}" data-battle="${id}" aria-label="교전 상세 · 아군 우세도 ${chance}%">${chance}%</button>`,
      );
      if (detail.open && selected === id) {
        const column = (title: string, side: typeof b.left) =>
          `<section><h3>${title}</h3>${(
            [
              ['방어력', side.defense],
              ['내구도 · 장비', side.strength / Math.max(1, side.units.length)],
              ['돌파력', side.breakthrough],
              [
                '공격력',
                side.soft * (1 - (side === b.left ? b.right : b.left).hardness) +
                  side.hard * (side === b.left ? b.right : b.left).hardness,
              ],
            ] as const
          )
            .map(
              ([label, v]) =>
                `<label>${label}<progress max="${label === '내구도 · 장비' ? 100 : Math.max(100, b.left.strength, b.right.strength, b.left.defense, b.right.defense, b.left.breakthrough, b.right.breakthrough, b.left.soft, b.right.soft, b.left.hard, b.right.hard)}" value="${v}"></progress>${Math.round(v)}${label === '내구도 · 장비' ? '%' : ''}</label>`,
            )
            .join(
              '',
            )}${side.units.map((u) => `<p>제${u.id} ${names[u.type]}군단 · 조직 ${Math.round(u.org)} / 장비 ${Math.round(u.strength)}%</p>`).join('')}</section>`;
        const p = app.ctx.index.provinces.get(id)!;
        updateMarkup(
          detail,
          `<header><b>${escape(p.name)} · 교전</b><button data-close-battle>×</button></header><div class="battle-balance" aria-label="방어 우세 ${100 - b.chance}% · 공격 우세 ${b.chance}%"><span style="flex:${100 - b.chance}">방어 ${100 - b.chance}%</span><span style="flex:${b.chance}">공격 ${b.chance}%</span></div>${engagementMap(app.ctx, p, new Set(b.right.units.map((u) => u.location)))}<p>방어국 항복도 ${surrender(a, store.context, b.left.units[0]?.nation ?? p.ownerId)}% · 아군 우세도 ${chance}% · 밀도 한계 ${b.capacity} · ${{ NORMAL: '보통', FROZEN: '동결', MUD: '진창', SCORCHED: '초토화' }[b.environment]}</p><div class="battle-columns">${column('방어', b.left)}${column('공격', b.right)}</div>`,
        );
      }
    }
    updateMarkup(markers, parts.join(''));
    commandView.refresh();
    if (detail.open && !targets.has(selected)) detail.close();
  }
  const before = app.map.onViewport;
  app.map.onViewport = (frame) => {
    before(frame);
    zoom = frame.k / frame.baseScale;
    draw();
  };
  store.subscribe(draw);
  document.addEventListener('click', (e) => {
    const button = (e.target as Element).closest('button');
    if (!button) return;
    if (button.hasAttribute('data-recruit')) {
      command = { formation: chosenFormation(app.ctx) };
      app.ctx.ui.armyPlacement = true;
      app.constructionOverlay.invalidate();
      app.toast('빗금으로 표시된 아군 프로빈스를 클릭하세요.');
    } else if (button.dataset.order) {
      app.ctx.ui.armyPlacement = false;
      app.constructionOverlay.invalidate();
      command = { unit: Number(button.dataset.order) };
      app.toast('목표 프로빈스를 클릭하세요.');
    } else if (button.dataset.battle) {
      selected = button.dataset.battle;
      if (!detail.open) detail.show();
      draw();
    } else if (button.hasAttribute('data-close-battle')) detail.close();
    else if (button.dataset.tab !== 'army' && command) {
      command = undefined;
      app.ctx.ui.armyPlacement = false;
      app.constructionOverlay.invalidate();
    }
  });
}
import '../styles/army-controls.css';

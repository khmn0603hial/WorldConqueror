import { corpsColor } from './corps-color';
import { unitStock } from '../engine/supply';
import type { CameraFrame } from '../render/types';
import { canObserveDivision } from '../engine/division-intelligence';
import type { Corps } from '../types/army';
import {
  recruitmentPanel,
  chosenFormation,
  bindDesigner,
  divisionEmblems,
  troopNames as names,
} from './recruitment';
import { enqueueTraining } from '../engine/recruitment';
import type { Formation } from '../types/formation';
import { bindWarReport } from './war-report';
import { movementGraphics, bubblePlacement } from './movement-graphics';
import { engagementMap } from './engagement-map';
import { cityLoss } from '../engine/peace';
import { bindCommand } from './army-command';
import type { AtlasApp } from '../app';
import type { UiContext } from './context';
import { battlefield } from '../engine/army';
import { bindMarchCounters } from './march-counters';
import { groupDivisionCounters } from '../render/division-counter-groups';
import { divisionCounterScale, mapDetail } from '../render/map-detail';
import { refreshOffice } from './office-dossiers';
import { escape } from './icons';
import { updateMarkup } from './update-markup';
import './battle-detail.css';

let command: Formation | undefined;
export function armyPanel(ctx: UiContext, n: string) {
  return `<h2>⚔ 사단 · 모병</h2>${recruitmentPanel(ctx, n)}`;
}
function cancelPlacement(app: AtlasApp) {
  command = undefined;
  app.ctx.ui.armyPlacement = false;
  app.constructionOverlay.invalidate();
  refreshOffice(app.ctx);
}
export function armyPick(app: AtlasApp, id?: string) {
  if (!command || !app.ctx.ui.armyPlacement || app.ctx.ui.tab !== 'army') return false;
  if (!id) {
    app.toast('확대해서 프로빈스를 선택하세요.');
    return true;
  }
  const st = app.ctx.construction;
  const next = enqueueTraining(st.state, st.context, st.nationId!, id, command);
  if (next === st.state) {
    app.toast('빗금으로 표시된 자국 핵심 주의 프로빈스를 선택하세요.');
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
  const animateMarches = bindMarchCounters(app, markers);
  bindWarReport(app);
  bindDesigner(app);
  const commandView = bindCommand(app, markers, draw);
  const detail = document.createElement('dialog');
  detail.className = 'battle-detail';
  document.body.append(detail);
  let selected = '',
    zoom = 1;
  let viewport: CameraFrame | undefined;
  let lastMarkers = '';
  function draw() {
    const a = store.state.army,
      n = store.nationId;
    if (!a || !n) {
      if (lastMarkers) {
        markers.replaceChildren();
        lastMarkers = '';
      }
      detail.close();
      return;
    }
    const targets = new Set(a.corps.flatMap((u) => (u.target ? [u.target] : [])));
    const points = new Map<string, [number, number]>();
    const pointAt = (id: string) => {
      let point = points.get(id);
      if (!point) {
        point = app.map.screenPoint(app.ctx.index.provinces.get(id)!.center);
        points.set(id, point);
      }
      return point;
    };
    const left = canvas.offsetLeft,
      top = canvas.offsetTop;
    const position = (x: number, y: number) => `left:${x + left}px;top:${y + top}px;`;
    const visible = new Map<string, boolean>();
    const canSee = (id: string) => {
      const known = visible.get(id);
      if (known !== undefined) return known;
      const province = app.ctx.index.provinces.get(id);
      if (!province || !viewport) return false;
      const [x, y] = pointAt(id);
      const result = x >= -64 && x <= viewport.width + 64 && y >= -64 && y <= viewport.height + 220;
      visible.set(id, result);
      return result;
    };
    commandView.drawPlan();
    const level = mapDetail(zoom);
    const scale = divisionCounterScale(zoom);
    const observe = (u: Corps, location = u.location) =>
      canObserveDivision(store.state, store.context, n, u, location);
    const moving: typeof a.corps = [];
    const parts: string[] = [level >= 2 ? movementGraphics(app, canvas) : ''];
    const zoomPercent = Math.round(zoom * 100);
    const atCity = (id: string) => (app.ctx.index.provinces.get(id)?.cityId ? 'city-counter' : '');
    const visibleUnits =
      zoomPercent > 220 ? a.corps.filter((unit) => canSee(unit.location) && observe(unit)) : [];
    if (zoomPercent < 2426) {
      for (const cluster of groupDivisionCounters(visibleUnits, pointAt, n)) {
        const { units, x, y, mixed } = cluster;
        const u = units[0],
          count = units.length;
        const color = app.ctx.index.countries.get(u.nation)?.color ?? '#aaa';
        const hostile = store.state.resources?.nations[n]?.atWarWith.includes(u.nation);
        parts.push(
          `<button class="corps-counter compact-counter ${atCity(u.location)} ${hostile ? 'hostile-counter' : ''}" data-location="${u.location}" ${u.nation === n ? `data-units="${units.map((unit) => unit.id).join(',')}"` : 'disabled'} style="${position(x / count, y / count)};border-top-color:${color}" aria-label="${count}개 사단">${divisionEmblems[mixed ? 'mixed' : u.type]} <b>${count}</b></button>`,
        );
      }
    } else {
      const stacks = new Map<string, typeof a.corps>();
      for (const u of visibleUnits) {
        const step = u.march?.path[0];
        const key =
          u.nation !== n
            ? [u.location, u.nation, u.type].join('|')
            : [
                u.location,
                u.nation,
                u.type,
                level >= 2 ? (u.group ?? 0) : 0,
                level >= 3 ? (u.formation?.id ?? '') : '',
                level >= 3 ? (u.modelKey ?? '') : '',
                level >= 2 && step && observe(u, step) ? step : '',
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
        const destination = u.march?.path[0];
        const march =
          u.nation === n && level >= 2 && destination && !u.target && observe(u, destination)
            ? u.id
            : null;
        if (march !== null) moving.push(u);
        parts.push(
          `<button class="corps-counter ${atCity(id)} ${store.state.resources?.nations[n]?.atWarWith.includes(u.nation) ? 'hostile-counter' : ''}" data-location="${id}" ${march === null ? '' : `data-march="${march}"`} ${u.nation === n ? `data-units="${group.map((unit) => unit.id).join(',')}"` : 'disabled'} style="${position(...pointAt(id))};margin-top:-${row * (level >= 3 ? 47 : 37) * scale}px;--counter-scale:${scale};border-top-color:${color}" title="${escape((u.nation === n ? u.formation?.name : undefined) ?? names[u.type] + '사단')}">${u.nation === n && u.group ? `<span style="display:inline-block;width:7px;height:7px;background:${corpsColor(u.group)}"></span>` : ''} ${divisionEmblems[u.type]} ${group.length}${level >= 3 ? ` <small>${escape((u.nation === n ? u.formation?.name : undefined) ?? names[u.type] + '사단')}</small>` : ''} <i class="unit-meter org"><i style="width:${group.reduce((v, u) => v + u.org, 0) / group.length}%"></i></i><i class="unit-meter hp" title="내구도 · 편제 대비 장비 충족률 ${Math.round(group.reduce((v, u) => v + u.strength, 0) / group.length)}%"><i style="width:${group.reduce((v, u) => v + u.strength, 0) / group.length}%"></i></i><i class="unit-meter logistics" title="보급 ${Math.round(group.reduce((v, u) => v + unitStock(store.state, store.context, u), 0) / group.length)}%"><i style="width:${group.reduce((v, u) => v + unitStock(store.state, store.context, u), 0) / group.length}%"></i></i></button>`,
        );
      }
    }
    for (const id of level >= 2 ? targets : detail.open ? [selected] : []) {
      if (!canSee(id) && !(detail.open && selected === id)) continue;
      const b = battlefield(store.state, store.context, id);
      if (!b.left.units.length || ![...b.left.units, ...b.right.units].some((u) => u.nation === n))
        continue;
      const chance = b.right.units[0]?.nation === n ? b.chance : 100 - b.chance;
      const observedAttackers = b.right.units.filter((unit) => observe(unit));
      parts.push(
        `<button class="war-bubble" style="${bubblePlacement(app, canvas, id, observedAttackers)};background:${chance > 55 ? '#34704c' : chance < 45 ? '#9e413a' : '#927322'}" data-battle="${id}" aria-label="교전 상세 · 아군 우세도 ${chance}%">${chance}%</button>`,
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
            .join('')}${side.units
            .filter((unit) => observe(unit))
            .map(
              (u) =>
                `<p>제${u.id} ${names[u.type]}군단 · 조직 ${Math.round(u.org)} / 장비 ${Math.round(u.strength)}%</p>`,
            )
            .join('')}</section>`;
        const p = app.ctx.index.provinces.get(id)!;
        updateMarkup(
          detail,
          `<header><b>${escape(p.name)} · 교전</b><button data-close-battle>×</button></header><div class="battle-balance" aria-label="방어 우세 ${100 - b.chance}% · 공격 우세 ${b.chance}%"><span style="flex:${100 - b.chance}">방어 ${100 - b.chance}%</span><span style="flex:${b.chance}">공격 ${b.chance}%</span></div>${engagementMap(app.ctx, p, new Set(observedAttackers.map((u) => u.location)))}<p>방어국 항복도 ${cityLoss(store.state, store.context, b.left.units[0]?.nation ?? p.ownerId).percent}% · 아군 우세도 ${chance}% · 밀도 한계 ${b.capacity} · ${{ NORMAL: '보통', FROZEN: '동결', MUD: '진창', SCORCHED: '초토화' }[b.environment]}</p><div class="battle-columns">${column('방어', b.left)}${column('공격', b.right)}</div>`,
        );
      }
    }
    const markup = parts.join('');
    if (markup !== lastMarkers) {
      lastMarkers = markup;
      updateMarkup(markers, markup);
      commandView.refresh();
    }
    animateMarches(moving, viewport?.k ?? 0);
    if (detail.open && !targets.has(selected)) detail.close();
  }
  const before = app.map.onViewport;
  app.map.onViewport = (frame) => {
    before(frame);
    if (
      viewport &&
      Object.keys(frame).every(
        (k) => frame[k as keyof CameraFrame] === viewport![k as keyof CameraFrame],
      )
    )
      return;
    viewport = frame;
    zoom = frame.k / frame.baseScale;
    draw();
  };
  store.subscribe(draw);
  canvas.addEventListener('contextmenu', () => {
    if (app.ctx.ui.armyPlacement) cancelPlacement(app);
  });
  document.addEventListener('click', (e) => {
    const button = (e.target as Element).closest('button');
    if (!button) return;
    if (button.hasAttribute('data-recruit')) {
      command = chosenFormation(app.ctx, Number(button.dataset.recruit));
      if (!command) return;
      app.ctx.ui.armyPlacement = true;
      app.constructionOverlay.invalidate();
      refreshOffice(app.ctx);
    } else if (button.hasAttribute('data-cancel-deployment')) {
      cancelPlacement(app);
    } else if (button.dataset.battle) {
      selected = button.dataset.battle;
      if (!detail.open) detail.show();
      draw();
    } else if (button.hasAttribute('data-close-battle')) detail.close();
  });
  document.addEventListener(
    'keydown',
    (event) => {
      if (event.key === 'Escape' && app.ctx.ui.armyPlacement) {
        event.preventDefault();
        event.stopImmediatePropagation();
        cancelPlacement(app);
      }
    },
    true,
  );
}
import '../styles/army-controls.css';

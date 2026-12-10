import { corpsColor } from './corps-color';
import { unitStock } from '../engine/supply';
import { openTerritoryDiplomacy } from './diplomacy';
import { disbandDivisions } from '../engine/disband';
import { changeDivisionFormation } from '../engine/formation-change';
import { escape } from './icons';
import type { AtlasApp } from '../app';
import { manualOrder } from '../engine/manual-movement';
import { bindDivisionFormationInfo } from './division-formation-info';
import { updateMarkup } from './update-markup';

export function bindManualInput(
  app: AtlasApp,
  markers: HTMLElement,
  selected: Set<number>,
  refresh: () => void,
  redrawCounters: () => void,
) {
  const store = app.ctx.construction,
    canvas = document.querySelector<HTMLCanvasElement>('#world-map')!;
  const list = document.createElement('aside'),
    box = document.createElement('div'),
    decision = document.createElement('dialog');
  list.className = 'selected-divisions';
  box.className = 'division-rubberband';
  list.hidden = box.hidden = true;
  markers.after(list, box);
  decision.className = 'battle-detail division-decision';
  document.body.append(decision);
  const showFormation = bindDivisionFormationInfo();
  let afterDecision: (() => void) | undefined;
  decision.addEventListener('close', () => {
    const apply = afterDecision;
    afterDecision = undefined;
    if (decision.returnValue === 'yes') apply?.();
  });
  function showDecision(title: string, message: string, apply?: () => void) {
    afterDecision = apply;
    decision.returnValue = '';
    decision.setAttribute('aria-label', title);
    decision.innerHTML = `<form method="dialog"><h2>${escape(title)}</h2><p>${escape(message)}</p>
      <div>${apply ? '<button value="no" autofocus>취소</button><button value="yes">삭제</button>' : '<button value="no" autofocus>확인</button>'}</div></form>`;
    if (!decision.open) decision.showModal();
  }
  const parts = new Map<number, number>();
  let serial = 0,
    session = '',
    drag: { x: number; y: number; button: number } | undefined,
    ignoreMenu = false;
  function resetParts() {
    parts.clear();
    redrawCounters();
  }
  function clearSelection() {
    if (!selected.size && !parts.size) return;
    selected.clear();
    resetParts();
    refresh();
  }
  document.addEventListener(
    'click',
    (event) => {
      if ((event.target as Element).closest('.left-feature-rail button,[data-tab]')) clearSelection();
    },
    true,
  );
  function sync() {
    const key = store.nationId + '-' + store.session;
    if (session !== key) {
      session = key;
      selected.clear();
      parts.clear();
    }
    const units =
      store.state.army?.corps.filter((u) => u.nation === store.nationId && selected.has(u.id)) ?? [];
    for (const id of selected) if (!units.some((u) => u.id === id)) selected.delete(id);
    list.hidden = !units.length;
    const forms = store.state.army?.formations?.[store.nationId ?? ''] ?? [];
    if (units.length)
      updateMarkup(
        list,
        `<header><b>선택 사단 · ${units.length}</b><button data-disband-selected title="선택 사단 해산 · 남은 장비와 인력 반환">삭제</button></header>
        ${forms.length ? `<select data-change-formation aria-label="선택 사단의 편제 변경" title="부족한 장비와 인력을 비축고 및 징집 인력에서 충당"><option value="">편제 변경</option>${forms.map((form) => `<option value="${form.id}">${escape(form.name)}</option>`).join('')}</select>` : ''}
        ${units.map((u) => `<button data-units="${u.id}" title="${escape(u.formation?.name ?? '보병사단')} · 우클릭으로 편제 정보">${u.group ? `<span style="color:${corpsColor(u.group)}">■</span> ` : ''}제${u.id}사단 <small>조직 ${Math.round(u.org)} · 장비 ${Math.round(u.strength)}% · 인력 ${Math.round(u.personnel ?? 100)}% · 보급 ${Math.round(unitStock(store.state, store.context, u))}%</small></button>`).join('')}`,
      );
  }
  list.addEventListener('contextmenu', (event) => {
    const row = (event.target as Element).closest<HTMLButtonElement>('[data-units]');
    if (!row) return;
    event.preventDefault();
    event.stopPropagation();
    const unit = store.state.army?.corps.find(
      (u) => u.nation === store.nationId && u.id === Number(row.dataset.units),
    );
    if (unit) showFormation(unit);
  });
  list.addEventListener('change', (event) => {
    const select = (event.target as Element).closest<HTMLSelectElement>('[data-change-formation]');
    if (!select?.value || !store.nationId) return;
    const id = Number(select.value);
    select.value = '';
    const result = changeDivisionFormation(store.state, store.context, store.nationId, selected, id);
    if (result.reason) {
      showDecision('편제 변경 실패', result.reason);
      return;
    }
    store.editGovernment(() => result.state, 'automatic');
    resetParts();
  });
  list.addEventListener('click', (e) => {
    if (!(e.target as Element).closest('[data-disband-selected]') || !store.nationId) return;
    const n = store.nationId,
      ids = new Set(selected);
    const session = store.session;
    showDecision(
      '사단을 삭제할까요?',
      `선택한 사단 ${ids.size}개를 해산합니다. 남은 장비와 인력은 국가에 반환됩니다.`,
      () => {
        if (store.nationId !== n || store.session !== session) return;
        store.editGovernment((s) => disbandDivisions(s, n, ids), 'automatic');
        resetParts();
      },
    );
  });
  window.addEventListener('keydown', (e) => {
    if (
      e.code !== 'KeyS' ||
      e.ctrlKey ||
      e.altKey ||
      e.metaKey ||
      e.repeat ||
      e.isComposing ||
      document.querySelector('dialog:modal') ||
      (e.target as Element)?.closest('input,textarea,select,[contenteditable=true]') ||
      selected.size < 2
    )
      return;
    e.preventDefault();
    const ids = [...selected].sort((a, b) => a - b),
      half = Math.floor(ids.length / 2);
    selected.clear();
    for (let i = 0; i < ids.length; i++) {
      if (i % half === 0) serial++;
      parts.set(ids[i], serial);
      if (i < half) selected.add(ids[i]);
    }
    redrawCounters();
    refresh();
  });
  function isMap(e: Event) {
    return e.target instanceof Element && (e.target === canvas || !!e.target.closest('.army-markers'));
  }
  document.addEventListener('pointerdown', (e) => {
    if (!isMap(e) || ![0, 2].includes(e.button)) return;
    drag = { x: e.clientX, y: e.clientY, button: e.button };
    ignoreMenu = false;
  });
  window.addEventListener('pointermove', (e) => {
    if (!drag || Math.hypot(e.clientX - drag.x, e.clientY - drag.y) < 6) return;
    box.hidden = false;
    Object.assign(box.style, {
      left: Math.min(e.clientX, drag.x) + 'px',
      top: Math.min(e.clientY, drag.y) + 'px',
      width: Math.abs(e.clientX - drag.x) + 'px',
      height: Math.abs(e.clientY - drag.y) + 'px',
    });
  });
  document.addEventListener(
    'contextmenu',
    (e) => {
      if (isMap(e) && (selected.size || drag || ignoreMenu)) {
        e.preventDefault();
        e.stopImmediatePropagation();
      }
    },
    true,
  );
  window.addEventListener('pointercancel', () => {
    drag = undefined;
    box.hidden = true;
  });
  window.addEventListener('pointerup', (e) => {
    const start = drag;
    if (!start || e.button !== start.button) return;
    drag = undefined;
    box.hidden = true;
    if (Math.hypot(e.clientX - start.x, e.clientY - start.y) >= 6) {
      if (!e.shiftKey) selected.clear();
      for (const el of markers.querySelectorAll<HTMLElement>('[data-units]')) {
        const r = el.getBoundingClientRect();
        if (
          r.right >= Math.min(start.x, e.clientX) &&
          r.left <= Math.max(start.x, e.clientX) &&
          r.bottom >= Math.min(start.y, e.clientY) &&
          r.top <= Math.max(start.y, e.clientY)
        )
          for (const id of el.dataset.units!.split(',')) selected.add(Number(id));
      }
      ignoreMenu = true;
      refresh();
      return;
    }
    if (e.button === 0) {
      if (e.target === canvas) clearSelection();
      return;
    }
    ignoreMenu = true;
    const r = canvas.getBoundingClientRect();
    const marker = (e.target as HTMLElement).closest<HTMLElement>('[data-location],[data-battle]');
    const dest =
      marker?.dataset.location ??
      marker?.dataset.battle ??
      app.map.provinceAt(e.clientX - r.left, e.clientY - r.top)?.id;
    if (!selected.size || !store.nationId) {
      app.basicMap();
      if (dest) openTerritoryDiplomacy(app, dest, false);
      return;
    }
    if (!dest) return;
    const next = manualOrder(store.state, store.context, store.nationId, selected, dest, e.shiftKey);
    if (next === store.state) {
      if (!e.shiftKey && openTerritoryDiplomacy(app, dest, true)) return;
      app.toast('이동 가능한 육로가 없습니다.');
      return;
    }
    store.editGovernment(() => next, 'automatic');
  });
  return { sync, parts, resetParts };
}

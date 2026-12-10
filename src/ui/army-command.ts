import { operationStances } from '../engine/operation-stance';
import { editCorpsPlan } from '../engine/front-plans';
import type { OperationStance } from '../types/army';
import { bindFrontEditor } from './front-editor';
import { escape } from './icons';
import { corpsColor } from './corps-color';
import { mergeCorps, orderedCorpsCards } from '../engine/army-groups';
import { bindManualInput } from './manual-input';
import type { AtlasApp } from '../app';
import { updateMarkup } from './update-markup';
import type { Commander } from '../types/army';
import { bindCommandCardOrder } from './command-card-order';
export function bindCommand(app: AtlasApp, markers: HTMLElement, redrawCounters: () => void) {
  const store = app.ctx.construction,
    selected = new Set<number>();
  const bar = document.createElement('aside'),
    picker = document.createElement('dialog');
  bar.className = 'command-bar';
  picker.className = 'battle-detail commander-picker';
  markers.after(bar);
  bindCommandCardOrder(bar, store);
  document.body.append(picker);
  let activeGroup = 0;
  const editor = bindFrontEditor(app, () => activeGroup, draw, selected);
  let group = 0;
  function draw() {
    const army = store.state.army,
      n = store.nationId;
    bar.hidden = !n;
    const groups = orderedCorpsCards(army, n);
    const ready = (army?.corps ?? []).filter((u) => u.nation === n && selected.has(u.id)).length;
    const focused = groups.find((g) => g.id === activeGroup);
    updateMarkup(
      bar,
      `${
        focused
          ? `<div class="command-missions"><b>${escape(focused.name ?? '제' + focused.id + '군단')}</b>${[
              ['rename', '이름 변경'],
              ['front', '전선 배치'],
              ['assign', '전선 배정'],
              ['trace', '점선 그리기'],
              ['fallback', '후퇴선'],
              ['advance', '진격선'],
              ['offensive', '공세선'],
              ['execute', '작전 실행'],
              ['delete', '작전 삭제'],
            ]
              .map(
                ([id, label]) =>
                  `<button aria-pressed="${id === 'execute' ? !!focused.plan?.running : id === editor.mode()}" data-plan="${id}" ${!focused.plan && !['front', 'trace', 'fallback', 'rename', 'assign'].includes(id) && !(id === 'delete' && focused.fallback?.length) ? 'disabled' : ''}>${id === 'execute' && focused.plan?.running ? (store.state.resources?.nations[n!]?.atWarWith.includes(focused.plan.opponent) ? '작전 실행 중' : '개전 대기') : label}</button>`,
              )
              .join('')}${
              focused.plan
                ? `<select aria-label="작전 태세" data-operation-stance>${Object.entries(
                    operationStances,
                  )
                    .map(
                      ([id, label]) =>
                        `<option value="${id}" ${id === (focused.plan!.stance ?? 'active') ? 'selected' : ''}>${label}</option>`,
                    )
                    .join('')}</select>`
                : ''
            }${editor.mode() ? '<button data-plan="cancel" aria-label="작전 편집 취소" title="편집 취소 (X)">편집 취소</button>' : ''}<button data-plan="close" title="군단 메뉴 닫기" aria-label="군단 메뉴 닫기">×</button></div>`
          : ''
      }<div class="command-cards">${groups.map((g) => `<div class="command-card" data-corps-card="${g.id}"><button draggable="true" style="background:${corpsColor(g.id)};color:white" data-focus-command="${g.id}" title="제${g.id}군단 · 드래그하여 순서 변경" aria-pressed="${activeGroup === g.id}">${g.leader ? '♟' : '＋'}</button><button class="general-edit" data-commander="${g.id}" title="장군 임명·교체">${g.leader ? '↻' : '♟＋'}</button><b>${army!.corps.filter((u) => u.group === g.id).length}</b></div>`).join('')}<button class="command-new" data-form-group title="선택한 사단으로 군단 편성" ${ready ? '' : 'disabled'}>＋</button></div>`,
    );
    const active = groups.find((g) => g.id === group);
    if (!picker.open || !active) return;
    const roster = (army?.generals ?? []).filter(
      (l) => l.nation === n && (!groups.some((g) => g.leader === l.id) || active.leader === l.id),
    );
    updateMarkup(
      picker,
      `<header><b>제${group}군단 · 장군 임명</b><button data-close-command aria-label="닫기">×</button></header>${roster.map((l) => `<p><button data-general="${l.id}">♟ ${escape(l.stats.name ?? '장군 ' + l.id)} · Lv.${l.stats.level ?? 1} · 공격 ${l.stats.attack} / 방어 ${l.stats.defense} / 기동 ${l.stats.maneuver} / 보급 ${l.stats.logistics}${l.id === active.leader ? ' · 임명됨' : ''}</button></p>`).join('')}<button data-hire-general>＋ 새 장군 모집</button>`,
    );
  }
  function select(node: HTMLElement) {
    for (const id of (node.dataset.units ?? '').split(',').filter(Boolean)) selected.add(Number(id));
  }
  function refresh() {
    manual.sync();
    for (const node of markers.querySelectorAll<HTMLElement>('[data-units]'))
      node.setAttribute(
        'aria-pressed',
        String((node.dataset.units ?? '').split(',').some((id) => selected.has(Number(id)))),
      );
    draw();
  }
  bar.addEventListener('change', (event) => {
    const input = event.target as HTMLSelectElement;
    if (!input.matches('[data-operation-stance]') || !Object.hasOwn(operationStances, input.value))
      return;
    store.editGovernment((s) => {
      const group = s.army?.groups?.find((g) => g.id === activeGroup && g.nation === store.nationId);
      return group?.plan
        ? editCorpsPlan(s, group.id, { plan: { ...group.plan, stance: input.value as OperationStance } })
        : s;
    }, 'automatic');
  });
  const manual = bindManualInput(app, markers, selected, refresh, redrawCounters);
  document.addEventListener('click', (e) => {
    const b = (e.target as Element).closest('button');
    if (!b || !store.nationId) return;
    const d = b.dataset;
    if (d.focusCommand) {
      activeGroup = Number(d.focusCommand);
      editor.reset();
      selected.clear();
      for (const u of store.state.army?.corps ?? [])
        if (u.group === activeGroup && u.nation === store.nationId) selected.add(u.id);
      refresh();
      return;
    }
    if (d.plan === 'close') {
      activeGroup = 0;
      selected.clear();
      manual.resetParts();
      editor.reset();
      refresh();
      return;
    }
    if (d.plan) {
      editor.command(d.plan);
      refresh();
      return;
    }
    if (d.units) {
      if (!b.closest('.army-markers') || !d.units.split(',').some((id) => manual.parts.has(Number(id))))
        manual.resetParts();
      if (!e.shiftKey) selected.clear();
      select(b);
      refresh();
      return;
    }
    if (d.commander) {
      group = Number(d.commander);
      if (!picker.open) picker.show();
      draw();
      return;
    }
    if ('closeCommand' in d) {
      picker.close();
      return;
    }
    if (!('formGroup' in d || 'hireGeneral' in d || d.general)) return;
    const n = store.nationId;
    store.editGovernment((s) => {
      if (!s.army) return s;
      const army = structuredClone(s.army);
      army.groups ??= [];
      army.generals ??= [];
      if ('formGroup' in d) {
        const units = army.corps.filter((u) => u.nation === n && selected.has(u.id));
        if (!units.length) return s;
        const id = army.next++;
        army.groups.push({ id, nation: n });
        for (const u of units) u.group = id;
        army.groups = army.groups.filter((g) => army.corps.some((u) => u.group === g.id));
        selected.clear();
      } else {
        const active = army.groups.find((g) => g.id === group && g.nation === n);
        if (!active) return s;
        if ('hireGeneral' in d) {
          const roll = () => 1 + Math.floor(Math.random() * 10);
          const stats: Commander = {
            level: n === 'GER' ? 10 : 1 + Math.floor(Math.random() * 7),
            attack: roll(),
            defense: roll(),
            maneuver: roll(),
            logistics: roll(),
            loyalty: 80,
            faction: '정규군',
            traits: [],
            victories: 0,
          };
          army.generals.push({ id: army.next++, nation: n, stats });
        } else {
          const leader = army.generals.find((l) => l.id === Number(d.general) && l.nation === n);
          if (!leader || army.groups.some((g) => g !== active && g.leader === leader.id)) return s;
          active.leader = leader.id;
          picker.close();
        }
      }
      return { ...s, army };
    }, 'automatic');
    refresh();
  });
  bar.addEventListener('contextmenu', (event) => {
    const button = (event.target as Element)
      .closest('.command-card')
      ?.querySelector<HTMLButtonElement>('[data-focus-command]');
    const target = Number(button?.dataset.focusCommand);
    if (!target) return;
    event.preventDefault();
    event.stopPropagation();
    const n = store.nationId,
      army = store.state.army;
    if (!activeGroup || !n || !army) return;
    const merged = mergeCorps(army, n, activeGroup, target);
    if (merged === army) return;
    activeGroup = target;
    picker.close();
    selected.clear();
    for (const division of merged.corps)
      if (division.nation === n && division.group === activeGroup) selected.add(division.id);
    store.editGovernment((s) => ({ ...s, army: merged }), 'automatic');
  });
  store.subscribe(refresh);
  refresh();
  return { refresh, drawPlan: editor.draw, parts: manual.parts };
}

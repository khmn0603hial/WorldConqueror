import type { AtlasApp } from '../app';
import { order, controller } from '../engine/army';
import { updateMarkup } from './update-markup';
import type { Commander } from '../types/army';
export function bindCommand(app: AtlasApp, markers: HTMLElement) {
  const store = app.ctx.construction,
    selected = new Set<number>();
  const bar = document.createElement('aside'),
    picker = document.createElement('dialog');
  bar.className = 'command-bar';
  picker.className = 'battle-detail commander-picker';
  markers.after(bar);
  document.body.append(picker);
  let activeGroup = 0;
  let mission: string | undefined;
  let group = 0,
    from: [number, number] | undefined;
  function draw() {
    const army = store.state.army,
      n = store.nationId;
    bar.hidden = !n;
    const groups = (army?.groups ?? []).filter((g) => g.nation === n);
    const ready = (army?.corps ?? []).filter((u) => u.nation === n && selected.has(u.id)).length;
    const focused = groups.find((g) => g.id === activeGroup);
    updateMarkup(
      bar,
      `${focused ? `<div class="command-missions"><b>제${focused.id}군단${focused.leader ? ` · 장군 ${focused.leader}` : ''}</b>${['전선 배정', '공세선', '후퇴선'].map((m) => `<button data-mission="${m}" aria-pressed="${mission === m}">${m}</button>`).join('')}</div>` : ''}<div class="command-cards">${groups.map((g) => `<div class="command-card"><button data-focus-command="${g.id}" title="제${g.id}군단" aria-pressed="${activeGroup === g.id}">${g.leader ? '♟' : '＋'}</button><button class="general-edit" data-commander="${g.id}" title="장군 임명·교체">${g.leader ? '↻' : '♟＋'}</button><b>${army!.corps.filter((u) => u.group === g.id).length}</b></div>`).join('')}<button class="command-new" data-form-group title="선택한 사단으로 군단 편성" ${ready ? '' : 'disabled'}>＋</button></div>`,
    );
    const active = groups.find((g) => g.id === group);
    if (!picker.open || !active) return;
    const roster = (army?.generals ?? []).filter(
      (l) => l.nation === n && (!groups.some((g) => g.leader === l.id) || active.leader === l.id),
    );
    updateMarkup(
      picker,
      `<header><b>제${group}군단 · 장군 임명</b><button data-close-command aria-label="닫기">×</button></header>${roster.map((l) => `<p><button data-general="${l.id}">♟ 장군 ${l.id} · 공격 ${l.stats.attack} / 방어 ${l.stats.defense} / 기동 ${l.stats.maneuver} / 보급 ${l.stats.logistics}${l.id === active.leader ? ' · 임명됨' : ''}</button></p>`).join('')}<button data-hire-general>＋ 새 장군 모집</button>`,
    );
  }
  function select(node: HTMLElement) {
    for (const id of (node.dataset.units ?? '').split(',').filter(Boolean)) selected.add(Number(id));
  }
  function refresh() {
    for (const node of markers.querySelectorAll<HTMLElement>('[data-units]'))
      node.setAttribute(
        'aria-pressed',
        String((node.dataset.units ?? '').split(',').some((id) => selected.has(Number(id)))),
      );
    draw();
  }
  app.ctx.ui.armyMissionPick = (id) => {
    if (!mission) return false;
    const n = store.nationId,
      mode = mission;
    if (!n || !store.state.army) return false;
    const friendly = controller(store.state.army, store.context, id) === n;
    if (friendly === (mode === '공세선')) {
      app.toast(mode === '공세선' ? '적군 지역을 선택하세요.' : '아군 지역을 선택하세요.');
      return true;
    }
    let next = store.state;
    for (const u of store.state.army.corps)
      if (u.group === activeGroup) next = order(next, store.context, n, u.id, id);
    if (next === store.state) {
      app.toast('군단에 인접한 프로빈스를 선택하세요.');
      return true;
    }
    mission = undefined;
    store.editGovernment(() => next, 'automatic');
    return true;
  };
  const canvas = document.querySelector('#world-map')!;
  canvas.addEventListener('pointerdown', (e) => {
    const p = e as PointerEvent;
    if (p.button === 0) from = [p.clientX, p.clientY];
  });
  window.addEventListener('pointerup', (e) => {
    if (!from) return;
    const [x, y] = from;
    from = undefined;
    if (Math.hypot(e.clientX - x, e.clientY - y) < 8) return;
    if (!e.shiftKey) selected.clear();
    for (const node of markers.querySelectorAll<HTMLElement>('[data-units]')) {
      const r = node.getBoundingClientRect();
      if (
        r.left <= Math.max(x, e.clientX) &&
        r.right >= Math.min(x, e.clientX) &&
        r.top <= Math.max(y, e.clientY) &&
        r.bottom >= Math.min(y, e.clientY)
      )
        select(node);
    }
    refresh();
  });
  document.addEventListener('click', (e) => {
    const b = (e.target as Element).closest('button');
    if (!b || !store.nationId) return;
    const d = b.dataset;
    if (d.focusCommand) {
      activeGroup = Number(d.focusCommand);
      mission = undefined;
      selected.clear();
      for (const u of store.state.army?.corps ?? [])
        if (u.group === activeGroup && u.nation === store.nationId) selected.add(u.id);
      if (!store.state.army?.groups?.find((g) => g.id === activeGroup)?.leader) {
        group = activeGroup;
        if (!picker.open) picker.show();
      }
      refresh();
      return;
    }
    if (d.mission) {
      mission = d.mission;
      app.toast('인접한 목표 프로빈스를 클릭하세요.');
      refresh();
      return;
    }
    if (d.units) {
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
  store.subscribe(refresh);
  refresh();
  return refresh;
}

import { overlords } from '../data/subjects';
import type { AtlasApp } from '../app';
import type { UiContext } from './context';
import { declareWar, eliminated } from '../engine/diplomacy';
import { escape } from './icons';
export function diplomacyPanel(ctx: UiContext, n: string) {
  const store = ctx.construction,
    me = store.state.resources?.nations[n];
  const name = (id: string) => escape(ctx.index.countries.get(id)?.name ?? id);
  const subjects = Object.entries(overlords)
    .filter(
      ([child, parent]) =>
        parent === n && !eliminated(store.state, store.context, child) && ctx.index.countries.has(child),
    )
    .map(([child]) => name(child));
  const parent = overlords[n];
  const options = ctx.world.countries
    .filter(
      (c) =>
        c.id !== n &&
        store.state.resources?.nations[c.id] &&
        !eliminated(store.state, store.context, c.id),
    )
    .sort((a, b) => a.name.localeCompare(b.name, 'ko'));
  return `<h2>⚑ 외교</h2>${parent ? `<p>종주국 · ${name(parent)}</p>` : ''}${subjects.length ? `<p>종속국 · ${subjects.join(' · ')}</p>` : ''}<p>현재 교전국 ${me?.atWarWith.map((id) => escape(ctx.index.countries.get(id)?.name ?? id)).join(' · ') || '없음'}</p><label>대상국 <select id="diplomacy-country">${options.map((c) => `<option value="${c.id}">${escape(c.name)}${me?.atWarWith.includes(c.id) ? ' (교전 중)' : ''}</option>`).join('')}</select></label> <button data-declare-war ${options.length ? '' : 'disabled'}>선전포고</button>`;
}
export function bindDiplomacy(app: AtlasApp) {
  const store = app.ctx.construction,
    over = document.createElement('dialog');
  over.className = 'battle-detail';
  over.innerHTML =
    '<h2>게임 오버</h2><p>강화 협정으로 모든 영토를 잃었습니다.</p><button>국가 선택으로</button>';
  document.body.append(over);
  over.querySelector('button')!.onclick = () => location.reload();
  over.addEventListener('cancel', (e) => e.preventDefault());
  store.subscribe(() => {
    if (!store.nationId || !eliminated(store.state, store.context, store.nationId) || over.open) return;
    over.showModal();
    store.pause(false);
  });
  document.addEventListener('click', (e) => {
    const btn = (e.target as Element).closest('[data-declare-war]'),
      n = store.nationId;
    const target = document.querySelector<HTMLSelectElement>('#diplomacy-country')?.value;
    if (!btn || !n || !target) return;
    const next = declareWar(store.state, store.context, n, target);
    if (next === store.state) {
      app.toast('이 국가에는 선전포고할 수 없습니다.');
      return;
    }
    store.editGovernment(() => next, 'automatic');
    app.toast('선전포고했습니다.');
  });
}

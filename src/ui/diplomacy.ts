import { historicalCountryName } from '../engine/german-focus-bonuses';
import { subjectRelations, subjectName, subjectParent } from '../data/subjects';
import { colonialPanel } from './colonial';
import { setColonialLaw } from '../engine/occupation';
import type { AtlasApp } from '../app';
import type { UiContext } from './context';
import { declareWar, eliminated, warDeclarationBlock } from '../engine/diplomacy';
import { escape, icon } from './icons';
import { flag } from './nation';
import { nationEffects } from './nation-effects';
import { manageFaction, factionLeader } from '../engine/factions';
import { updateMarkup } from './update-markup';
import '../styles/diplomacy.css';

export function refreshDiplomacy(ctx: UiContext, root: HTMLElement, n: string) {
  const store = ctx.construction,
    me = store.state.resources?.nations[n];
  const name = (id: string) =>
    escape(
      subjectName(
        id,
        (id) => historicalCountryName(store.state, id, ctx.index.countries.get(id)?.name ?? id),
        store.state.army,
      ),
    );
  const subjects = Object.entries(subjectRelations(store.state.army))
    .filter(
      ([child, parent]) =>
        parent === n && !eliminated(store.state, store.context, child) && ctx.index.countries.has(child),
    )
    .map(([child]) => name(child));
  const parent = subjectParent(n, store.state.army);
  const options = ctx.world.countries
    .filter(
      (c) =>
        c.id !== n &&
        store.state.resources?.nations[c.id] &&
        !eliminated(store.state, store.context, c.id),
    )
    .sort((a, b) => a.name.localeCompare(b.name, 'ko'));
  const target = options.find((country) => country.id === ctx.ui.diplomacyCountry);
  const block = target && warDeclarationBlock(store.state, store.context, n, target.id);
  const leader = factionLeader(store.state, n);
  updateMarkup(
    root,
    `<h2>${icon('flag')} ${ctx.ui.tab === 'factions' ? '세력' : '외교'}</h2>
    ${parent ? `<p>종주국 · ${name(parent)}</p>` : ''}${subjects.length ? `<p>종속국 · ${subjects.join(' · ')}</p>` : ''}
    <p>현재 교전국 ${me?.atWarWith.map(name).join(' · ') || '없음'}</p>
    ${ctx.ui.tab === 'factions' ? `<section><h3>세력</h3>${leader ? `<p>종주국 ${name(leader)} · ${store.state.army!.factions![leader].map(name).join(' · ')}</p>` : ''}<button data-faction="${!leader ? 'create' : leader === n ? 'dissolve' : 'leave'}">${!leader ? '세력 창설' : leader === n ? '세력 해체' : '세력 탈퇴'}</button>${target && leader === n && !factionLeader(store.state, target.id) ? '<button data-faction="invite">선택 국가 초대</button>' : ''}</section>` : ''}
    ${ctx.ui.tab === 'diplomacy' ? colonialPanel(ctx, n) : ''}
    <label>상대국 <select id="diplomacy-country"><option value="">국가 선택</option>${options.map((c) => `<option value="${c.id}">${name(c.id)}${me?.atWarWith.includes(c.id) ? ' (교전 중)' : ''}</option>`).join('')}</select></label>
    ${
      target && ctx.ui.tab !== 'factions'
        ? `<section class="diplomacy-target" aria-label="상대국 정보">
      <header>${flag(target, true)}<h3>${name(target.id)}</h3></header>
      ${nationEffects(ctx, target.id)}
      <button data-declare-war="${target.id}" ${block ? 'disabled' : ''}>⚔ 선전포고</button>
      ${block ? `<p>${escape(block)}</p>` : ''}
    </section>`
        : ''
    }`,
  );
  const select = root.querySelector<HTMLSelectElement>('#diplomacy-country')!;
  const value = target?.id ?? '';
  if (select.value !== value) select.value = value;
}

export function openTerritoryDiplomacy(app: AtlasApp, id: string, withSelectedUnits: boolean) {
  const { construction: store, ui, index } = app.ctx;
  const n = store.nationId;
  const target = store.state.army?.control[id] ?? index.provinces.get(id)?.controllerId;
  if (!n || !target || n === target || store.peacePaused || !index.countries.has(target)) return false;
  const resources = store.state.resources?.nations;
  if (!resources?.[target] || eliminated(store.state, store.context, target)) return false;
  if (
    withSelectedUnits &&
    (resources[n]?.atWarWith.includes(target) || resources[n]?.transitAllies.includes(target))
  )
    return false;
  ui.diplomacyCountry = target;
  app.setTab('diplomacy');
  return true;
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
  let session = store.session;
  store.subscribe(() => {
    if (session !== store.session) {
      session = store.session;
      app.ctx.ui.diplomacyCountry = undefined;
    }
    if (!store.nationId || !eliminated(store.state, store.context, store.nationId) || over.open) return;
    over.showModal();
    store.pause(false);
  });
  document.addEventListener('change', (event) => {
    const select = event.target as HTMLSelectElement;
    if (select.matches('[data-colonial-law]') && store.nationId) {
      store.editGovernment((s) => setColonialLaw(s, store.nationId!, select.value), 'automatic');
      const root = select.closest<HTMLElement>('#office-dossier');
      if (root) refreshDiplomacy(app.ctx, root, store.nationId);
      return;
    }
    if (select.id !== 'diplomacy-country' || !store.nationId) return;
    app.ctx.ui.diplomacyCountry = select.value || undefined;
    const root = select.closest<HTMLElement>('#office-dossier');
    if (root) refreshDiplomacy(app.ctx, root, store.nationId);
  });
  document.addEventListener('click', (e) => {
    const action = (e.target as Element).closest<HTMLElement>('[data-faction]')?.dataset.faction;
    if (action && store.nationId) {
      const next = manageFaction(store.state, store.nationId, action, app.ctx.ui.diplomacyCountry);
      if (next === store.state) app.toast('세력 가입 조건을 충족하지 않습니다.');
      else store.editGovernment(() => next, 'automatic');
      return;
    }
    const btn = (e.target as Element).closest<HTMLButtonElement>('[data-declare-war]'),
      n = store.nationId;
    const target = btn?.dataset.declareWar;
    if (!btn || !n || !target) return;
    const next = declareWar(store.state, store.context, n, target);
    if (next === store.state) {
      app.toast(warDeclarationBlock(store.state, store.context, n, target) ?? '선전포고할 수 없습니다.');
      return;
    }
    store.editGovernment(() => next, 'automatic');
    app.toast('선전포고했습니다.');
  });
}

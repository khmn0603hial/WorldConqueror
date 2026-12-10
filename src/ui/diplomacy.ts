import { historicalCountryName } from '../engine/german-focus-bonuses';
import { subjectRelations, subjectName, subjectParent } from '../data/subjects';
import { colonialPanel } from './colonial';
import { setColonialLaw } from '../engine/occupation';
import type { AtlasApp } from '../app';
import type { UiContext } from './context';
import { declareWar, eliminated, warDeclarationBlock, warTargetBlock } from '../engine/diplomacy';
import { breakGermanSovietPact } from '../engine/partition-pacts';
import { hasWarJustification } from '../engine/war-justifications';
import { bindActionConfirmation } from './confirm-action';
import { proposeBill } from '../engine/politics';
import { billPrice } from '../engine/treasury';
import type { BillProposal } from '../types/politics';
import { escape, icon } from './icons';
import { flag } from './nation';
import { nationEffects } from './nation-effects';
import { manageFaction, factionLeader, factionName, sameFaction } from '../engine/factions';
import { guaranteesIndependence, setIndependenceGuarantee } from '../engine/guarantees';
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
  const government = store.state.politics?.[n];
  const bill = government?.bill;
  const approved = !!target && hasWarJustification(store.state, n, target.id);
  const pending = bill?.category === 'foreign' && bill.targetNation === target?.id;
  const justificationBlock =
    target &&
    (warTargetBlock(store.state, store.context, n, target.id) ??
      (bill ? '다른 법안이 심의 중입니다.' : undefined));
  const leader = factionLeader(store.state, n);
  const axis = !!store.state.germanFocus?.completed.includes('axis-charter');
  const bloc = (id: string) => factionName(id, name(id), axis);
  const enemies = options.filter((country) => me?.atWarWith.includes(country.id));
  const protectedCountries = options.filter((country) =>
    guaranteesIndependence(store.state, n, country.id),
  );
  const protection = !!target && guaranteesIndependence(store.state, n, target.id);
  const protectors = target
    ? options.filter((country) => guaranteesIndependence(store.state, country.id, target.id))
    : [];
  const flags = (items: typeof options) =>
    items
      .map(
        (country) =>
          `<button data-diplomacy-target="${country.id}" title="${name(country.id)}">${flag(country, false, store.state)}<span>${name(country.id)}</span></button>`,
      )
      .join('');
  const targetLeader = target && factionLeader(store.state, target.id);
  updateMarkup(
    root,
    `<h2>${icon('flag')} ${ctx.ui.tab === 'factions' ? '세력' : '외교'}</h2>
    ${parent ? `<p>종주국 · ${name(parent)}</p>` : ''}${subjects.length ? `<p>종속국 · ${subjects.join(' · ')}</p>` : ''}
    <section><h3>교전국</h3><div class="diplomacy-flags">${flags(enemies) || '없음'}</div></section>
    ${ctx.ui.tab === 'factions' ? `<section><h3>세력</h3>${leader ? `<p>${bloc(leader)} · 종주국 ${name(leader)} · ${store.state.army!.factions![leader].map(name).join(' · ')}</p>` : ''}<button data-faction="${!leader ? 'create' : leader === n ? 'dissolve' : 'leave'}">${!leader ? '세력 창설' : leader === n ? '세력 해체' : '세력 탈퇴'}</button>${target && leader === n && !factionLeader(store.state, target.id) ? '<button data-faction="invite">선택 국가 초대</button>' : ''}</section>` : ''}
    ${ctx.ui.tab === 'diplomacy' ? `<section><h3>독립보장 국가</h3><div class="diplomacy-flags">${flags(protectedCountries) || '없음'}</div></section>${colonialPanel(ctx, n)}` : ''}
    <label>상대국 <select id="diplomacy-country"><option value="">국가 선택</option>${options.map((c) => `<option value="${c.id}">${name(c.id)}${me?.atWarWith.includes(c.id) ? ' (교전 중)' : ''}</option>`).join('')}</select></label>
    ${
      target && ctx.ui.tab !== 'factions'
        ? `<section class="diplomacy-target" aria-label="상대국 정보">
      <header>${flag(target, true, store.state)}<h3>${name(target.id)}</h3></header>
      <p>${me?.atWarWith.includes(target.id) ? '교전 중' : leader && targetLeader === leader ? '같은 세력' : protection ? '독립보장 중' : me?.transitAllies.includes(target.id) ? '우호국' : '중립'}${targetLeader ? ` · ${bloc(targetLeader)}` : ''}</p>
      ${protectors.length || protection ? `<p>독립보장 제공국</p><div class="diplomacy-flags">${protection ? `<span>${flag(ctx.index.countries.get(n)!, false, store.state)} ${name(n)}</span>` : ''}${flags(protectors)}</div>` : ''}
      ${nationEffects(ctx, target.id)}
      ${store.state.germanFocus?.pact && [n, target.id].includes('GER') && [n, target.id].includes('SOV') ? '<button data-break-pact>독소 불가침 조약 파기</button>' : ''}
      <button data-guarantee="${target.id}" aria-pressed="${protection}" ${me?.atWarWith.includes(target.id) ? 'disabled' : ''}>${protection ? '독립보장 철회' : '독립보장'}</button>
      <button data-justify-war="${target.id}" ${approved || pending || justificationBlock ? 'disabled' : ''} title="${escape(justificationBlock ?? '승인된 전쟁명분으로 이 국가에 선전포고할 수 있습니다.')}">${approved ? '전쟁명분 승인됨' : pending ? '전쟁명분 심의 중' : '전쟁명분 생성'}</button>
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
    (resources[n]?.atWarWith.includes(target) ||
      resources[n]?.transitAllies.includes(target) ||
      sameFaction(store.state, n, target))
  )
    return false;
  ui.diplomacyCountry = target;
  app.setTab('diplomacy');
  return true;
}
export function bindDiplomacy(app: AtlasApp) {
  const store = app.ctx.construction,
    over = document.createElement('dialog');
  const confirm = bindActionConfirmation(store);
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
    if (
      (e.target as Element).closest('[data-break-pact]') &&
      ['GER', 'SOV'].includes(store.nationId ?? '')
    ) {
      confirm(
        '독소 불가침 조약 파기',
        '조약을 파기하면 상대국을 상대로 전쟁명분을 만들 수 있습니다.',
        false,
        () => store.editGovernment(breakGermanSovietPact, 'automatic'),
      );
      return;
    }
    const links = (e.target as Element).closest<HTMLElement>(
      '[data-diplomacy-target], [data-guarantee]',
    );
    const actor = store.nationId;
    if (links && actor) {
      const nextTarget = links.dataset.diplomacyTarget;
      const guaranteed = links.dataset.guarantee;
      if (nextTarget) {
        app.ctx.ui.diplomacyCountry = nextTarget;
        const root = links.closest<HTMLElement>('#office-dossier');
        if (root) refreshDiplomacy(app.ctx, root, actor);
      }
      if (guaranteed && !eliminated(store.state, store.context, guaranteed))
        store.editGovernment(
          (s) =>
            setIndependenceGuarantee(
              s,
              actor,
              guaranteed,
              !guaranteesIndependence(s, actor, guaranteed),
            ),
          'automatic',
        );
      return;
    }
    const action = (e.target as Element).closest<HTMLElement>('[data-faction]')?.dataset.faction;
    if (action && store.nationId) {
      const next = manageFaction(store.state, store.nationId, action, app.ctx.ui.diplomacyCountry);
      if (next === store.state) app.toast('세력 가입 조건을 충족하지 않습니다.');
      else store.editGovernment(() => next, 'automatic');
      return;
    }
    const btn = (e.target as Element).closest<HTMLButtonElement>(
        '[data-declare-war], [data-justify-war]',
      ),
      n = store.nationId;
    const target = btn?.dataset.declareWar ?? btn?.dataset.justifyWar;
    if (!btn || !n || !target) return;
    if (btn.dataset.justifyWar) {
      const proposal: BillProposal = {
        category: 'foreign',
        law: 'WAR_JUSTIFICATION',
        targetNation: target,
      };
      const cost = billPrice(store.state, n, proposal);
      const name = app.ctx.index.countries.get(target)?.name ?? target;
      const immediate = store.state.politics?.[n]?.parliamentAbolished;
      confirm(
        '전쟁명분을 생성하시겠습니까?',
        `${name} · ${immediate ? '즉시 승인' : '의회 심의 7일'} · 승인 비용 ¤${cost.toFixed(1)}`,
        true,
        () => {
          if (warTargetBlock(store.state, store.context, n, target)) return;
          const next = proposeBill(store.state, n, proposal);
          if (next === store.state)
            app.toast('전쟁명분을 상정할 수 없습니다. 국고와 계류 안건을 확인하세요.');
          else {
            store.editGovernment(() => next, 'event');
            app.toast(immediate ? '전쟁명분을 확보했습니다.' : '전쟁명분을 의회에 상정했습니다.');
          }
        },
      );
      return;
    }
    const next = declareWar(store.state, store.context, n, target);
    if (next === store.state) {
      app.toast(warDeclarationBlock(store.state, store.context, n, target) ?? '선전포고할 수 없습니다.');
      return;
    }
    store.editGovernment(() => next, 'automatic');
    app.toast('선전포고했습니다.');
  });
}

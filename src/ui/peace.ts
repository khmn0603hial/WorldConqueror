import { flag } from './nation';
import { subjectParent } from '../data/subjects';
import type { AtlasApp } from '../app';
import { finishPeace, occupiedDemands } from '../engine/peace';
import { escape } from './icons';
import { updateMarkup } from './update-markup';
import { automateConference, currentDelegate, negotiate } from '../engine/conference';
export function bindPeace(app: AtlasApp) {
  const store = app.ctx.construction,
    panel = document.createElement('dialog'),
    demands = new Set<string>();
  panel.className = 'battle-detail peace-panel';
  document.body.append(panel);
  let loser = '';
  const current = () => store.state.army?.peace?.find((p) => p.loser === loser);
  function eligiblePuppet(nation: string) {
    const seen = new Set<string>();
    for (
      let id: string | undefined = nation;
      id && !seen.has(id);
      id = subjectParent(id, store.state.army)
    ) {
      if (id === loser) return false;
      seen.add(id);
    }
    return true;
  }
  function puppetDemand() {
    store.editGovernment((s) => {
      const army = s.army,
        accord = current(),
        nation = store.nationId;
      if (
        !army ||
        !accord ||
        !nation ||
        accord.puppet ||
        nation === accord.loser ||
        !eligiblePuppet(nation)
      )
        return s;
      const v = accord.conference;
      if (
        v
          ? currentDelegate(v) !== nation ||
            v.dispute ||
            v.satisfied.includes(nation) ||
            v.points[nation] < 1
          : accord.winner !== nation
      )
        return s;
      const seat = (store.context.politicalStates ?? []).find(
        (r) =>
          r.ownerId === loser &&
          !v?.claims[r.id] &&
          !demands.has(r.id) &&
          r.provinceIds.some((id) => !army.annexed?.[id]),
      );
      if (!seat) return s;
      const conference =
        v &&
        automateConference(
          negotiate(v, nation, 'puppet'),
          s,
          store.context,
          [loser, ...(accord.subjects ?? [])],
          nation,
          seat.id,
        );
      return {
        ...s,
        army: {
          ...army,
          peace: army.peace!.map((p) =>
            p === accord ? { ...p, puppet: nation, puppetSeat: seat.id, conference } : p,
          ),
        },
      };
    }, 'automatic');
  }
  function draw() {
    const accord = store.state.army?.peace?.find(
      (p) =>
        p.winner === store.nationId ||
        p.loser === store.nationId ||
        p.conference?.order.includes(store.nationId ?? '') ||
        p.subjects?.includes(store.nationId ?? ''),
    );
    if (!accord) {
      panel.close();
      loser = '';
      demands.clear();
      delete app.ctx.ui.peacePreview;
      return;
    }
    if (loser !== accord.loser) {
      loser = accord.loser;
      demands.clear();
      if (accord.winner !== store.nationId)
        for (const id of occupiedDemands(store.state, store.context, loser, accord.winner))
          demands.add(id);
    }
    const can = accord.winner === store.nationId,
      states = app.ctx.world.states.filter(
        (s) => s.ownerId === loser || accord.subjects?.includes(s.ownerId),
      );
    app.ctx.ui.peacePreview = {
      loser,
      winner: accord.winner,
      subjects: accord.subjects,
      demands: [...demands],
    };
    const name = (id: string) => escape(app.ctx.index.countries.get(id)?.name ?? id);
    const puppet = (allowed: boolean) =>
      accord.puppet
        ? `<p>${name(accord.puppet)} · ${name(loser)} 종속국화 요구</p>`
        : allowed
          ? `<button data-puppet-peace>${name(loser)} 종속국화${accord.conference ? ' · 1점' : ''}</button>`
          : '';
    if (accord.conference) {
      const v = accord.conference,
        active = currentDelegate(v),
        done = v.satisfied.length === v.order.length;
      const mine = active === store.nationId && !done;
      app.ctx.ui.peacePreview.demands = Object.keys(v.claims);
      app.ctx.ui.peacePreview.claims = v.claims;
      updateMarkup(
        panel,
        `<h2>강화 협정 · ${v.turn + 1}턴</h2><p>승전국 ${v.order.map((id) => name(id) + ' ' + v.points[id] + '점' + (v.satisfied.includes(id) ? ' ✅' : '')).join(' · ')}</p><p>패전국 ${[loser, ...(accord.subjects ?? [])].map(name).join(' · ')}</p>${puppet(mine && !v.dispute && v.points[active] > 0)}${done ? '<button data-conference="end">협정 종료</button>' : v.dispute ? `<h3>영토 협상 · ${escape(app.ctx.index.states.get(v.dispute.region)?.name ?? '')}</h3><p>${name(v.dispute.high)} · ${v.dispute.bid}점</p><button data-conference="bid" ${!mine || v.points[active] <= v.dispute.bid ? 'disabled' : ''}>입찰 ${v.dispute.bid + 1}점</button><button data-conference="yield" ${!mine ? 'disabled' : ''}>포기</button>` : `<p>${name(active)} 요구 차례</p><div class="peace-states">${states.map((r) => `<button data-demand="${r.id}" ${!mine || r.id === accord.puppetSeat || v.claims[r.id] === active ? 'disabled' : ''}>${escape(r.name)} · ${v.claims[r.id] ? flag(app.ctx.index.countries.get(v.claims[r.id])!) + name(v.claims[r.id]) + (mine && v.claims[r.id] !== active ? ' · 재요구 1점' : ' 요구') : r.id === accord.puppetSeat ? '종속국 잔류' : '1점'}</button>`).join('')}</div><button data-conference="pass" ${mine ? '' : 'disabled'}>턴 넘기기</button><button data-conference="satisfied" ${mine ? '' : 'disabled'}>만족</button>`}`,
      );
      if (!panel.open) panel.show();
      return;
    }
    updateMarkup(
      panel,
      `<h2>강화 협정</h2><p>승전국 ${name(accord.winner)} · 패전국 ${[loser, ...(accord.subjects ?? [])].map(name).join(' · ')}</p>${puppet(can)}<div class="peace-states">${states.map((s) => `<button data-demand="${s.id}" aria-pressed="${demands.has(s.id)}" ${can && s.id !== accord.puppetSeat ? '' : 'disabled'}>${escape(s.name)}</button>`).join('')}</div><p>영토 요구 ${demands.size}개 주</p><ul>${states
        .filter((s) => demands.has(s.id))
        .map((s) => `<li>${flag(app.ctx.index.countries.get(accord.winner)!)} ${escape(s.name)}</li>`)
        .join('')}</ul><button data-finish-peace>협정 종료</button>`,
    );
    if (!panel.open) panel.show();
  }
  function toggle(id: string) {
    const accord = store.state.army?.peace?.find((p) => p.loser === loser);
    if (accord?.puppetSeat === id) return true;
    if (accord?.conference) {
      if (![loser, ...(accord.subjects ?? [])].includes(app.ctx.index.states.get(id)?.ownerId ?? ''))
        return false;
      step('claim', id);
      return true;
    }
    if (
      store.state.army?.peace?.find((p) => p.loser === loser)?.winner !== store.nationId ||
      ![loser, ...(app.ctx.ui.peacePreview?.subjects ?? [])].includes(
        app.ctx.index.states.get(id)?.ownerId ?? '',
      )
    )
      return false;
    if (demands.has(id)) demands.delete(id);
    else demands.add(id);
    draw();
    app.constructionOverlay.invalidate();
    return true;
  }
  app.ctx.ui.peacePick = toggle;
  function step(action: string, id = '') {
    store.editGovernment((s) => {
      const army = s.army,
        accord = army?.peace?.find((p) => p.loser === loser),
        v = accord?.conference;
      if (!army || !accord || !v || !store.nationId) return s;
      if (action === 'end')
        return v.satisfied.length === v.order.length
          ? finishPeace(s, store.context, loser, Object.keys(v.claims), store.nationId)
          : s;
      const changed = negotiate(v, store.nationId, action, id);
      if (changed === v) return s;
      const conference = automateConference(
        changed,
        s,
        store.context,
        [loser, ...(accord.subjects ?? [])],
        store.nationId,
        accord.puppetSeat,
      );
      return {
        ...s,
        army: { ...army, peace: army.peace!.map((p) => (p === accord ? { ...p, conference } : p)) },
      };
    }, 'automatic');
    app.constructionOverlay.invalidate();
  }
  panel.onclick = (e) => {
    const d = (e.target as Element).closest('button')?.dataset;
    if (!d) return;
    if ('puppetPeace' in d) {
      puppetDemand();
      return;
    }
    if (d.conference) {
      step(d.conference);
      return;
    }
    if (d.demand) toggle(d.demand);
    if ('finishPeace' in d) {
      store.editGovernment(
        (s) => finishPeace(s, store.context, loser, [...demands], store.nationId),
        'automatic',
      );
      app.constructionOverlay.invalidate();
    }
  };
  store.subscribe(() => {
    draw();
    if (loser) app.constructionOverlay.invalidate();
  });
}

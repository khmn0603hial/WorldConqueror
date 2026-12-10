import { peaceProvinceIds } from '../engine/peace-regions';
import { flag } from './nation';
import type { AtlasApp } from '../app';
import { finishPeace, occupiedDemands } from '../engine/peace';
import { escape } from './icons';
import { updateMarkup } from './update-markup';
import { automateConference, createConference, currentDelegate, negotiate } from '../engine/conference';
export function bindPeace(app: AtlasApp) {
  const store = app.ctx.construction,
    panel = document.createElement('dialog'),
    demands = new Set<string>();
  panel.className = 'battle-detail peace-panel';
  document.body.append(panel);
  let loser = '';
  let mode: 'claim' | 'puppet-claim' = 'claim';
  const conferenceFor = (
    s: typeof store.state,
    accord: NonNullable<NonNullable<typeof s.army>['peace']>[number],
  ) =>
    accord.conference ??
    (accord.winner === store.nationId && !accord.puppet
      ? createConference(s, store.context, [accord.winner], [accord.loser, ...(accord.subjects ?? [])])
      : undefined);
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
      mode = 'claim';
      loser = accord.loser;
      demands.clear();
      if (accord.winner !== store.nationId)
        for (const id of occupiedDemands(store.state, store.context, loser, accord.winner))
          demands.add(id);
    }
    const can = accord.winner === store.nationId,
      states = app.ctx.world.states.filter(
        (region) => peaceProvinceIds(store.state, region, [loser, ...(accord.subjects ?? [])]).length,
      );
    app.ctx.ui.peacePreview = {
      loser,
      winner: accord.winner,
      subjects: accord.subjects,
      demands: [...demands],
    };
    const name = (id: string) => escape(app.ctx.index.countries.get(id)?.name ?? id);
    const puppet = accord.puppet
      ? `<p>${name(accord.puppet)} · ${name(loser)} 종속국화 요구
        ${accord.puppet === store.nationId ? '<button data-cancel-legacy-puppet>요구 취소</button>' : ''}</p>`
      : '';
    const v = conferenceFor(store.state, accord);
    if (v) {
      const active = currentDelegate(v);
      const done = v.satisfied.length === v.order.length;
      const mine = active === store.nationId && !done;
      const nation = store.nationId;
      const dispute = v.dispute;
      const choosing = mine && !dispute && v.points[active] >= 1;
      app.ctx.ui.peacePreview.demands = [
        ...Object.keys(v.claims),
        ...(accord.puppetSeat ? [accord.puppetSeat] : []),
      ];
      app.ctx.ui.peacePreview.claims = v.claims;
      app.ctx.ui.peacePreview.puppetClaims = {
        ...v.puppetClaims,
        ...(accord.puppetSeat ? { [accord.puppetSeat]: true } : {}),
      };
      const stateRows = states
        .map((r) => {
          const claimant = v.claims[r.id];
          const own = !!nation && claimant === nation;
          const frozen = r.id === accord.puppetSeat || dispute?.region === r.id;
          const country = claimant && app.ctx.index.countries.get(claimant);
          const demandType = v.puppetClaims?.[r.id] ? '괴뢰국화' : '합병';
          const label = claimant
            ? `${country ? flag(country) : ''}${name(claimant)} · ${demandType}`
            : r.id === accord.puppetSeat
              ? '종속국 잔류'
              : '1점';
          return `<button data-demand="${r.id}" ${frozen || !(own || choosing) ? 'disabled' : ''}>${escape(r.name)} · ${label}${own && !frozen ? ' · 요구 취소' : claimant && !frozen && choosing ? ' · 재요구' : ''}</button>`;
        })
        .join('');
      const bidding = dispute
        ? `<h3>영토 협상 · ${escape(app.ctx.index.states.get(dispute.region)?.name ?? '')}</h3>
          <p>${name(dispute.high)} · ${dispute.puppetBidders?.[dispute.high] ? '괴뢰국화' : '합병'} · ${dispute.bid}점</p>
          <button data-conference="bid" ${!mine || v.points[active] <= dispute.bid ? 'disabled' : ''}>입찰 ${dispute.bid + 1}점</button>
          <button data-conference="yield" ${!mine ? 'disabled' : ''}>포기</button>`
        : done
          ? '<button data-conference="end">협정 종료</button>'
          : `<p>${name(active)} 요구 차례</p><button data-peace-mode="claim" aria-pressed="${mode === 'claim'}" ${choosing ? '' : 'disabled'}>합병 · 1점/주</button>
            <button data-peace-mode="puppet-claim" aria-pressed="${mode === 'puppet-claim'}" ${choosing ? '' : 'disabled'}>괴뢰국화 · 1점/주</button>
            <button data-conference="pass" ${mine ? '' : 'disabled'}>턴 넘기기</button>
            <button data-conference="satisfied" ${mine ? '' : 'disabled'}>만족</button>`;
      updateMarkup(
        panel,
        `<h2>강화 협정 · ${v.turn + 1}턴</h2>
        <p>승전국 ${v.order.map((id) => name(id) + ' ' + v.points[id] + '점' + (v.satisfied.includes(id) ? ' ✅' : '')).join(' · ')}</p>
        <p>패전국 ${[loser, ...(accord.subjects ?? [])].map(name).join(' · ')}</p>
        ${puppet}${bidding}<div class="peace-states">${stateRows}</div>`,
      );
      if (!panel.open) panel.show();
      return;
    }
    updateMarkup(
      panel,
      `<h2>강화 협정</h2><p>승전국 ${name(accord.winner)} · 패전국 ${[loser, ...(accord.subjects ?? [])].map(name).join(' · ')}</p>${puppet}<div class="peace-states">${states.map((s) => `<button data-demand="${s.id}" aria-pressed="${demands.has(s.id)}" ${can && s.id !== accord.puppetSeat ? '' : 'disabled'}>${escape(s.name)}</button>`).join('')}</div><p>영토 요구 ${demands.size}개 주</p><ul>${states
        .filter((s) => demands.has(s.id))
        .map((s) => `<li>${flag(app.ctx.index.countries.get(accord.winner)!)} ${escape(s.name)}</li>`)
        .join('')}</ul><button data-finish-peace>협정 종료</button>`,
    );
    if (!panel.open) panel.show();
  }
  function toggle(id: string) {
    const accord = store.state.army?.peace?.find((p) => p.loser === loser);
    const region = app.ctx.index.states.get(id);
    if (
      !accord ||
      !region ||
      !peaceProvinceIds(store.state, region, [loser, ...(accord.subjects ?? [])]).length
    )
      return false;
    if (accord.puppetSeat === id) return true;
    const conference = conferenceFor(store.state, accord);
    if (conference) {
      step(conference.claims[id] === store.nationId ? 'cancel' : mode, id);
      return true;
    }
    if (accord.winner !== store.nationId) return false;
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
        v = accord && conferenceFor(s, accord);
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
    if (d.peaceMode === 'claim' || d.peaceMode === 'puppet-claim') {
      mode = d.peaceMode;
      draw();
      return;
    }
    if (d.conference) {
      step(d.conference);
      return;
    }
    if ('cancelLegacyPuppet' in d) {
      store.editGovernment((s) => {
        const army = s.army;
        const nation = store.nationId;
        if (!army?.peace || !nation) return s;
        const peace = army.peace.map((accord) => {
          if (accord.loser !== loser || accord.puppet !== nation) return accord;
          const conference = accord.conference && structuredClone(accord.conference);
          if (conference) {
            if (conference.satisfied.length === conference.order.length) {
              const steps = conference.order.length;
              const seat = conference.order.indexOf(nation);
              conference.turn += (seat - (conference.turn % steps) + steps) % steps;
            }
            conference.points[nation]++;
            conference.satisfied = conference.satisfied.filter((id) => id !== nation);
          }
          return { ...accord, puppet: undefined, puppetSeat: undefined, conference };
        });
        return { ...s, army: { ...army, peace } };
      }, 'automatic');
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

import { nationalLeader, germanFascistCabinet } from '../engine/national-leader';
import {
  characters,
  ideologyEffects,
  personIdeologyGrowth,
  roleEffects,
  roleIcons,
  roleLabels,
} from '../data/characters';
import { appointPerson } from '../engine/characters';
import { stateIndustry } from '../engine/economy';
import type { State } from '../types/world';
import type { AtlasApp } from '../app';
import type { UiContext } from './context';
import { escape, icon } from './icons';
import { portrait } from './person-portrait';

const leaderPhoto = new URL('../assets/leader-portrait.jpg', import.meta.url).href;
export const ideologyLabels = ['공산주의자', '민주주의자', '왕당파', '파시스트'];

export function characterDossier(ctx: UiContext, id: string) {
  const state = ctx.construction.state;
  const assignments = state.politics?.[id]?.appointments ?? [];
  const roster = characters(id, germanFascistCabinet(state, id));
  const appointment = ctx.ui.characterView === 'appointment';
  const selected = roster.find((person) => person.id === ctx.ui.personPlacement);
  return `<div class="leader-portrait"><img class="person-portrait" src="${leaderPhoto}" width="216" height="288" alt="가상 지도자 상징 사진"><div><b>${nationalLeader(state, id)}</b><small>지도자 · 상징 사진</small></div></div>
    <nav class="character-tabs" aria-label="인물 창">
      <button data-character-view="roster" aria-pressed="${!appointment}" aria-controls="character-view">${icon('book')} 인물 명부</button>
      <button data-character-view="appointment" aria-pressed="${appointment}" aria-controls="character-view">${icon('person')} 임명</button>
    </nav>
    ${appointment && !selected ? '<p>인물을 고른 뒤 지도에서 배치할 주를 선택하세요.</p>' : ''}
    ${selected ? `<p role="status"><b>${selected.name}</b> · 지도에서 보라색 빗금이 표시된 주를 선택하세요. <button data-person-cancel>취소</button></p>` : ''}
    <section id="character-view" aria-label="${appointment ? '인물 임명' : '인물 명부'}">${roster
      .map((person) => {
        const assignment = assignments.find((entry) => entry.id === person.id);
        if (assignment?.dead) return '';
        const region = assignment?.stateId ? ctx.index.states.get(assignment.stateId) : undefined;
        const intel =
          region && person.role === 'spy'
            ? ` · 시설 ${stateIndustry(state, region.provinceIds)}개 · 소요 ${(state.politics?.[region.controllerId]?.regional?.[region.id]?.risk ?? 10).toFixed(1)}%`
            : '';
        const ideology = `${ideologyEffects[person.ideology]} +${personIdeologyGrowth(person.role).toFixed(2)}`;
        const effect =
          person.title === '건축가'
            ? `${roleEffects[person.role]} · 건설 속도 +5%`
            : roleEffects[person.role];
        const hint = `${effect}\n${ideology}\n${region ? `${region.name}에 배치됨` : '배치하면 적용'}`;
        const expanded = ctx.ui.personEffects === person.id;
        const effectId = `character-effect-${person.id}`;
        return `<article class="character-card">${portrait(person.appearance, person.role)}
      <div><header tabindex="0" data-hint="${escape(hint)}">${icon(roleIcons[person.role])}<b>${person.name}</b></header>
      <small>${person.title ?? roleLabels[person.role]} · ${ideologyLabels[person.ideology]}</small>
      <p>${region ? escape(region.name) + intel : '미배치'}</p>
      <button data-person-effects="${person.id}" aria-label="${person.name} 효과 보기" aria-expanded="${expanded}" aria-controls="${effectId}" data-hint="${escape(hint)}">${icon('help')} 효과 보기</button>
      <div id="${effectId}" class="character-effects" ${expanded ? '' : 'hidden'}><p>${effect}</p><p>${ideology}</p><small>${region ? escape(region.name) + '에 배치됨' : '배치하면 적용'}</small></div>
      <button data-person-place="${person.id}" aria-pressed="${selected?.id === person.id}">${region ? '재배치' : '배치할 주 선택'}</button>
      ${!appointment && region ? `<button data-person-remove="${person.id}">해임</button>` : ''}</div></article>`;
      })
      .join('')}</section>`;
}
export function handleCharacterButton(app: AtlasApp, data: DOMStringMap) {
  const { ui, construction } = app.ctx;
  const id = construction.nationId;
  if (!id) return false;
  if (data.characterView === 'roster' || data.characterView === 'appointment') {
    ui.characterView = data.characterView;
    ui.personPlacement = undefined;
    app.render();
    return true;
  }
  if (data.personEffects !== undefined) {
    const person = Number(data.personEffects);
    ui.personEffects = ui.personEffects === person ? undefined : person;
    app.render();
    return true;
  }
  if (data.personPlace !== undefined || 'personCancel' in data) {
    ui.personPlacement = data.personPlace === undefined ? undefined : Number(data.personPlace);
    app.render();
    return true;
  }
  if (data.personRemove !== undefined) {
    construction.editGovernment((s) => appointPerson(s, id, Number(data.personRemove)));
    return true;
  }
  return false;
}
export function placeSelectedPerson(app: AtlasApp, region: State) {
  const { ui, construction } = app.ctx;
  const id = construction.nationId;
  if (!id || ui.tab !== 'characters' || ui.personPlacement === undefined) return false;
  const next = appointPerson(construction.state, id, ui.personPlacement, region);
  if (next === construction.state) {
    app.toast('이 인물은 해당 주에 배치할 수 없습니다.');
    return true;
  }
  const person = characters(id, germanFascistCabinet(construction.state, id)).find(
    (entry) => entry.id === ui.personPlacement,
  )!;
  ui.personPlacement = undefined;
  construction.editGovernment(() => next);
  app.toast(`${person.name} · ${region.name}에 배치했습니다.`);
  app.updateMap();
  return true;
}

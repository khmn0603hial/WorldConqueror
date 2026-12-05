import { characters, ideologyEffects, roleEffects, roleIcons, roleLabels } from '../data/characters';
import { appointPerson } from '../engine/characters';
import { stateIndustry } from '../engine/economy';
import type { State } from '../types/world';
import type { AtlasApp } from '../app';
import type { UiContext } from './context';
import { escape, icon } from './icons';
import { portrait } from './person-portrait';

const leaderPhoto = new URL('../assets/leader-portrait.jpg', import.meta.url).href;
const leaders: Record<string, string> = {
  USA: '허버트 후버',
  GBR: '램지 맥도널드',
  FRA: '앙드레 타르디외',
  GER: '파울 폰 힌덴부르크',
  ITA: '베니토 무솔리니',
  JPN: '하마구치 오사치',
  SOV: '이오시프 스탈린',
};
export const ideologyLabels = ['공산주의자', '민주주의자', '왕당파', '파시스트'];

export function characterDossier(ctx: UiContext, id: string) {
  const state = ctx.construction.state;
  const assignments = state.politics?.[id]?.appointments ?? [];
  const roster = characters(id);
  const selected = roster.find((person) => person.id === ctx.ui.personPlacement);
  return `<div class="leader-portrait"><img class="person-portrait" src="${leaderPhoto}" width="216" height="288" alt="가상 지도자 상징 사진"><div><b>${leaders[id] ?? '국가 지도자'}</b><small>지도자 · 상징 사진</small></div></div>
    ${selected ? `<p role="status"><b>${selected.name}</b> · 지도에서 ${selected.role === 'spy' ? '' : '자국 '}주를 선택하세요. <button data-person-cancel>취소</button></p>` : ''}
    <section aria-label="임명 가능한 인물">${roster
      .map((person) => {
        const assignment = assignments.find((entry) => entry.id === person.id);
        if (assignment?.dead) return '';
        const region = assignment?.stateId ? ctx.index.states.get(assignment.stateId) : undefined;
        const intel =
          region && person.role === 'spy'
            ? ` · 시설 ${stateIndustry(state, region.provinceIds)}개 · 소요 ${(state.politics?.[region.controllerId]?.regional?.[region.id]?.risk ?? 10).toFixed(1)}%`
            : '';
        const hint = `${roleEffects[person.role]}\n${ideologyEffects[person.ideology]}`;
        return `<article class="character-card">${portrait(person.appearance, person.role)}
      <div><header tabindex="0" data-hint="${escape(hint)}">${icon(roleIcons[person.role])}<b>${person.name}</b></header>
      <small>${roleLabels[person.role]} · ${ideologyLabels[person.ideology]}</small>
      <p>${region ? escape(region.name) + intel : '미배치'}</p>
      <button data-person-place="${person.id}" aria-pressed="${selected?.id === person.id}">${region ? '재배치' : '임명'}</button>
      ${region ? `<button data-person-remove="${person.id}">해임</button>` : ''}</div></article>`;
      })
      .join('')}</section>`;
}
export function handleCharacterButton(app: AtlasApp, data: DOMStringMap) {
  const { ui, construction } = app.ctx;
  const id = construction.nationId;
  if (!id) return false;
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
  ui.personPlacement = undefined;
  construction.editGovernment(() => next);
  app.updateMap();
  return true;
}

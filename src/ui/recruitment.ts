import { scrollRail } from './scroll-rails';
import { inventoryByModel, modelLabel } from './production-models';
import type { EquipmentType } from '../types/production';
import type { AtlasApp } from '../app';
import type { UiContext } from './context';
import {
  basicFormation,
  deployTraining,
  saveFormation,
  equipmentNeeds,
  validMechanized,
} from '../engine/recruitment';
import { divisionSpeedKmh } from '../engine/division-speed';
import { cancelTraining } from '../engine/disband';
import { formationStats } from '../engine/formation-stats';
import { manpowerBalance } from '../engine/manpower';
import { corpsTypes, supports, type CorpsType, type Support } from '../types/army';
import { landWeapons, type LandWeapon, type Formation } from '../types/formation';
import { techLevel } from '../engine/research';
import { getEquipmentDisplayName, weaponLabels } from '../engine/equipment-models';
import { escape } from './icons';
import { updateMarkup } from './update-markup';
export const troopNames = {
  infantry: '보병',
  armor: '기갑',
  mountain: '산악',
  motor: '차량화',
  mechanized: '기계화',
  artillery: '포병',
  engineer: '공병',
  flak: '방공',
  scout: '정찰',
  logistics: '보급',
};
export function recruitmentPanel(ctx: UiContext, n: string) {
  const a = ctx.construction.state.army,
    forms = a?.formations?.[n]?.length ? a.formations[n] : [basicFormation()];
  const personnel = manpowerBalance(ctx.construction.state, ctx.construction.context, n);
  const count = (value: number) => value.toLocaleString('ko-KR');
  return `<p>민간인 <b>${count(personnel.civilian)}</b> · 징집 인력 <b>${count(personnel.available)}</b> · 배정 인력 <b>${count(personnel.inService)}</b></p><h3>편제</h3><div class="formation-catalog"><div id="formation-cards" class="rail-viewport">${forms.map((f) => `<article><button data-design-formation="${f.id}">${escape(f.name)}</button><button data-recruit="${f.id}" ${ctx.ui.armyPlacement ? 'disabled' : ''} aria-label="${escape(f.name)} 훈련">훈련</button></article>`).join('')}</div>${scrollRail('formation-cards', '편제 목록 스크롤')}</div>
  <button data-new-formation>＋ 새 편제</button>${ctx.ui.armyPlacement ? '<button data-cancel-deployment>집결지 선택 취소 · Esc</button>' : ''}<h3>훈련 대기열</h3>
 ${(a?.training ?? [])
   .filter((j) => j.nation === n)
   .map(
     (j) =>
       `<article class="training-job"><b>${escape(j.formation.name)}</b> · ${escape(ctx.index.provinces.get(j.rally)?.name ?? '')}<progress max="100" value="${j.progress}"></progress><small>${j.equipped ? '훈련 ' + Math.floor(j.progress) + '%' : '장비 · 인력 배정 대기'}</small><button data-early="${j.id}" ${j.progress < 30 ? 'disabled' : ''}>조기 배치</button><button data-cancel-training="${j.id}">훈련 취소</button></article>`,
   )
   .join('')}`;
}
export function chosenFormation(ctx: UiContext, id: number) {
  const n = ctx.construction.nationId!;
  return ctx.construction.state.army?.formations?.[n]?.find((f) => f.id === id) ?? basicFormation();
}
export function bindDesigner(app: AtlasApp) {
  const store = app.ctx.construction,
    dialog = document.createElement('dialog');
  dialog.className = 'formation-designer battle-detail';
  document.body.append(dialog);
  let f = basicFormation(),
    nation = '';
  function render() {
    const stats = formationStats(f);
    const options = landWeapons
      .map(
        (type) =>
          `<optgroup label="${weaponLabels[type]}">${Array.from({ length: techLevel(store.state, nation, type) }, (_, i) => `<option value="${type}:${i + 1}">${escape(getEquipmentDisplayName(nation, type, i + 1))} · Lv.${i + 1}</option>`).join('')}</optgroup>`,
      )
      .join('');
    updateMarkup(
      dialog,
      `<header><b>사단 편제 설계</b><button data-design-close aria-label="편제 닫기">×</button></header><label>편제명 <input id="formation-name" maxlength="45" value="${escape(f.name)}"></label><label>병종 <select id="formation-type">${corpsTypes.map((t) => `<option value="${t}" ${t === f.type ? 'selected' : ''}>${troopNames[t]}</option>`).join('')}</select></label>
  <h3>전투 대대 · ${f.line.length}/10</h3><div class="regiments">${landWeapons.map((type) => `<section><b>${weaponLabels[type]}</b>${f.line.map((b, i) => (b.weapon === type ? `<button data-remove-bn="${i}" title="이 대대 제거">${escape(getEquipmentDisplayName(nation, type, b.level))} ×</button>` : '')).join('')}</section>`).join('')}</div><select aria-label="추가할 장비" id="formation-weapon">${options}</select> <button data-add-bn ${f.line.length >= 10 ? 'disabled' : ''}>대대 추가</button>
  <fieldset><legend>지원 대대 · ${f.support.length}/2</legend>${supports.map((t) => `<button aria-pressed="${f.support.includes(t)}" data-design-support="${t}" ${!f.support.includes(t) && f.support.length >= 2 ? 'disabled' : ''}>${troopNames[t]}</button>`).join(' ')}</fieldset>
  <p>대인 공격 ${(stats.soft + (f.support.includes('artillery') ? 5 : 0)).toFixed(1)} · 대전차 ${(stats.hard + (f.support.includes('flak') ? 2 : 0)).toFixed(1)} · 방어 ${stats.defense.toFixed(1)} · 돌파 ${stats.breakthrough.toFixed(1)} · 전장 밀도 ${stats.density}</p>
  ${f.type === 'armor' || f.type === 'mechanized' ? `<p>평지 이동속도 ${divisionSpeedKmh(f.type, f.line).toFixed(1)} km/h</p>` : ''}
  ${!validMechanized(f) ? '<p>기계화 편제에는 보병과 전차 대대가 각각 필요합니다.</p>' : ''}
  <label>기갑 비율 ${Math.round((stats.hardness / 0.8) * 100)}% <progress max=".8" value="${stats.hardness}"></progress></label><p>필요 인력 ${stats.men}</p><h3>장비 소요 · 비축</h3>${[
    ...equipmentNeeds(f),
  ]
    .map(([key, cost]) => {
      const [type, level] = key.split(':');
      const count =
        inventoryByModel(store.state.production, nation, type as EquipmentType).find(
          (row) => row.level === Number(level),
        )?.count ?? 0;
      return `<div class="model-requirement"><span>${escape(modelLabel(nation, type as EquipmentType, Number(level)))}</span><b>${cost} / ${count}</b></div>`;
    })
    .join(
      '',
    )}<button data-design-save ${!f.line.length || !validMechanized(f) ? 'disabled' : ''}>편제 저장</button>${f.id ? '<button data-design-copy>새 편제로 복제</button>' : ''}`,
    );
  }
  dialog.addEventListener('input', (e) => {
    const el = e.target as HTMLInputElement;
    if (el.id === 'formation-name') f.name = el.value;
  });
  dialog.addEventListener('change', (e) => {
    const el = e.target as HTMLSelectElement;
    if (el.id === 'formation-type') {
      f.type = el.value as CorpsType;
      render();
    }
  });
  document.addEventListener('click', (e) => {
    const b = (e.target as Element).closest('button');
    if (!b || !store.nationId) return;
    const d = b.dataset;
    if ('designFormation' in d || 'newFormation' in d) {
      nation = store.nationId;
      f = structuredClone(chosenFormation(app.ctx, Number(d.designFormation ?? 0)));
      if (!f.id) f.name = '새 보병사단';
      render();
      if (!dialog.open) dialog.show();
      return;
    }
    if (d.cancelTraining) {
      store.editGovernment(
        (s) => cancelTraining(s, store.nationId!, Number(d.cancelTraining)),
        'automatic',
      );
      return;
    }
    if (d.early) {
      store.editGovernment(
        (s) => deployTraining(s, store.context, store.nationId!, Number(d.early)),
        'automatic',
      );
      return;
    }
    if (!dialog.contains(b)) return;
    if ('designClose' in d) {
      dialog.close();
      return;
    }
    if ('designSave' in d || 'designCopy' in d) {
      if ('designCopy' in d) {
        f.id = 0;
        f.name += ' (복제)';
      }
      const next = saveFormation(store.state, nation, f);
      if (next === store.state) {
        app.toast('편제명과 전투 대대를 확인하세요.');
        return;
      }
      store.editGovernment(() => next, 'automatic');
      dialog.close();
      return;
    }
    if (d.removeBn !== undefined) f.line.splice(Number(d.removeBn), 1);
    if (d.designSupport) {
      const t = d.designSupport as Support;
      f.support = f.support.includes(t) ? f.support.filter((v) => v !== t) : [...f.support, t];
    }
    if ('addBn' in d) {
      const [weapon, level] = dialog
        .querySelector<HTMLSelectElement>('#formation-weapon')!
        .value.split(':');
      f.line.push({ weapon: weapon as LandWeapon, level: Number(level) });
    }
    render();
  });
  store.subscribe(() => {
    if (dialog.open && store.nationId !== nation) dialog.close();
  });
}

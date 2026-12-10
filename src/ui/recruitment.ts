import { bindActionConfirmation } from './confirm-action';
import { scrollRail } from './scroll-rails';
import { inventoryByModel, modelLabel } from './production-models';
import type { EquipmentType } from '../types/production';
import type { AtlasApp } from '../app';
import type { UiContext } from './context';
import {
  basicFormation,
  canDeployInCore,
  deleteFormation,
  formationInUse,
  deployTraining,
  saveFormation,
  equipmentNeeds,
  motorizationUnlocked,
  repeatTraining,
} from '../engine/recruitment';
import { divisionSpeedKmh } from '../engine/division-speed';
import { cancelTraining } from '../engine/disband';
import { armorShare, formationStats, formationType } from '../engine/formation-stats';
import { manpowerBalance } from '../engine/manpower';
import { supports, type CorpsType, type Support } from '../types/army';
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
  mixed: '혼합',
  artillery: '포병',
  engineer: '공병',
  flak: '방공',
  scout: '정찰',
  logistics: '보급',
};
export const divisionEmblems: Record<CorpsType, string> = {
  infantry: '⊠',
  armor: '⬭',
  motor: '⊡',
  mechanized: '⊞',
  mixed: '◈',
  mountain: '△',
};
function deleteAttributes(ctx: UiContext, nation: string, id: number) {
  return formationInUse(ctx.construction.state, nation, id)
    ? 'disabled title="사단이 사용 중인 편제"'
    : 'title="편제 삭제"';
}

export function recruitmentPanel(ctx: UiContext, n: string) {
  const a = ctx.construction.state.army,
    forms = a?.formations?.[n] ?? [basicFormation()];
  const personnel = manpowerBalance(ctx.construction.state, ctx.construction.context, n);
  const count = (value: number) => value.toLocaleString('ko-KR');
  return `<p>민간인 <b>${count(personnel.civilian)}</b> · 징집 인력 <b>${count(personnel.available)}</b> · 배정 인력 <b>${count(personnel.inService)}</b></p><h3>편제</h3><div class="formation-catalog"><div id="formation-cards" class="rail-viewport">${forms.map((f) => `<article><button data-design-formation="${f.id}" aria-label="${escape(f.name)}"><span aria-hidden="true">${divisionEmblems[formationType(f.type, f.line)]}</span> ${escape(f.name)} <small>· ${divisionSpeedKmh(f.type, f.line).toFixed(1)} km/h</small></button><button data-recruit="${f.id}" ${ctx.ui.armyPlacement ? 'disabled' : ''} aria-label="${escape(f.name)} 훈련">훈련</button>${f.id ? `<button data-remove-formation="${f.id}" aria-label="${escape(f.name)} 삭제" ${deleteAttributes(ctx, n, f.id)}>×</button>` : ''}</article>`).join('')}</div>${scrollRail('formation-cards', '편제 목록 스크롤')}</div>
  <button data-new-formation>＋ 새 편제</button>${ctx.ui.armyPlacement ? '<button data-cancel-deployment>집결지 선택 취소 · Esc</button>' : ''}<h3>훈련 대기열</h3>
 ${(a?.training ?? [])
   .filter((j) => j.nation === n)
   .map((j) => {
     const valid = canDeployInCore(ctx.construction.state, ctx.construction.context, n, j.rally);
     const status = !valid
       ? '집결지 통제 또는 핵심 주 필요'
       : j.equipped
         ? '훈련 ' + Math.floor(j.progress) + '%'
         : '장비 · 인력 배정 대기';
     return `<article class="training-job"><b>${escape(j.formation.name)}</b> · ${escape(ctx.index.provinces.get(j.rally)?.name ?? '')}<progress max="100" value="${j.progress}"></progress><small>${status}</small><button data-repeat-training="${j.id}" ${valid ? '' : 'disabled'} aria-label="이 편제의 훈련 추가" title="같은 편제를 훈련도 0%부터 추가">＋</button><button data-early="${j.id}" ${!valid || j.progress < 30 ? 'disabled' : ''}>조기 배치</button><button data-cancel-training="${j.id}">훈련 취소</button></article>`;
   })
   .join('')}`;
}
export function chosenFormation(ctx: UiContext, id: number) {
  const n = ctx.construction.nationId!;
  return id === 0
    ? basicFormation()
    : ctx.construction.state.army?.formations?.[n]?.find((f) => f.id === id);
}
export function bindDesigner(app: AtlasApp) {
  const store = app.ctx.construction,
    dialog = document.createElement('dialog');
  dialog.className = 'formation-designer battle-detail';
  document.body.append(dialog);
  const confirm = bindActionConfirmation(store);
  const confirmDelete = (name: string, owner: string, id: number) =>
    confirm('편제를 삭제하시겠습니까?', name, false, () => {
      if (formationInUse(store.state, owner, id)) return;
      store.editGovernment((state) => deleteFormation(state, owner, id), 'automatic');
      if (dialog.open) dialog.close();
    });
  let f = basicFormation(),
    nation = '',
    editingId = 0,
    session = -1;
  function render() {
    const type = formationType(f.type, f.line);
    const model = { ...f, type };
    const stats = formationStats(model);
    const options =
      landWeapons
        .map(
          (type) =>
            `<optgroup label="${weaponLabels[type]}">${Array.from({ length: techLevel(store.state, nation, type) }, (_, i) => `<option value="${type}:${i + 1}">${escape(getEquipmentDisplayName(nation, type, i + 1))} · Lv.${i + 1}</option>`).join('')}</optgroup>`,
        )
        .join('') +
      landWeapons
        .filter((type) => motorizationUnlocked(store.state, nation, type))
        .map(
          (type) =>
            `<optgroup label="차량화 ${weaponLabels[type]}">${Array.from({ length: techLevel(store.state, nation, type) }, (_, i) => `<option value="${type}:${i + 1}:motor">차량화 ${weaponLabels[type]} · Lv.${i + 1}</option>`).join('')}</optgroup>`,
        )
        .join('');
    updateMarkup(
      dialog,
      `<header><b><span aria-label="${troopNames[type]} 엠블럼" role="img">${divisionEmblems[type]}</span> 사단 편제 설계</b><button data-design-close aria-label="편제 닫기">×</button></header><label>편제명 <input id="formation-name" maxlength="45" value="${escape(f.name)}"></label><p>병종 <b>${troopNames[type]}</b></p>
  <h3>전투 대대 · ${f.line.length}/10</h3><div class="regiments">${landWeapons.map((type) => `<section><b>${weaponLabels[type]}</b>${f.line.map((b, i) => (b.weapon === type ? `<button data-remove-bn="${i}" title="이 대대 제거">${b.motorized ? '차량화 ' : ''}${escape(getEquipmentDisplayName(nation, type, b.level))} ×</button>` : '')).join('')}</section>`).join('')}</div><select aria-label="추가할 장비" id="formation-weapon">${options}</select> <button data-add-bn ${f.line.length >= 10 ? 'disabled' : ''}>대대 추가</button>
  <fieldset><legend>지원 대대 · ${f.support.length}/2</legend>${supports.map((t) => `<button aria-pressed="${f.support.includes(t)}" data-design-support="${t}" ${!f.support.includes(t) && f.support.length >= 2 ? 'disabled' : ''}>${troopNames[t]}</button>`).join(' ')}</fieldset>
  <p>대인 공격 ${(stats.soft + (f.support.includes('artillery') ? 5 : 0)).toFixed(1)} · 대전차 ${(stats.hard + (f.support.includes('flak') ? 2 : 0)).toFixed(1)} · 방어 ${stats.defense.toFixed(1)} · 돌파 ${stats.breakthrough.toFixed(1)} · 전장 밀도 ${stats.density}</p>
  <p>평지 이동속도 ${divisionSpeedKmh(type, f.line).toFixed(1)} km/h</p>

  <label>전차 대대 비율 ${Math.round(armorShare(f.line) * 100)}% <progress max="1" value="${armorShare(f.line)}"></progress></label><p>필요 인력 ${stats.men}</p><h3>장비 소요 · 비축</h3>${[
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
    )}<button data-design-save ${!f.line.length ? 'disabled' : ''}>편제 저장</button>${editingId ? `<button data-design-copy>새 편제로 복제</button><button data-design-delete ${deleteAttributes(app.ctx, nation, editingId)}>편제 삭제</button>` : ''}
`,
    );
    const input = dialog.querySelector<HTMLInputElement>('#formation-name')!;
    if (input.value !== f.name) input.value = f.name;
  }
  dialog.addEventListener('input', (e) => {
    const el = e.target as HTMLInputElement;
    if (el.id === 'formation-name') f.name = el.value;
  });
  document.addEventListener('click', (e) => {
    const b = (e.target as Element).closest('button');
    if (!b || !store.nationId) return;
    const d = b.dataset;
    if ('designFormation' in d || 'newFormation' in d || 'removeFormation' in d) {
      const form = chosenFormation(app.ctx, Number(d.designFormation ?? d.removeFormation ?? 0));
      if (!form) return;
      nation = store.nationId;
      session = store.session;
      editingId = form.id;
      if ('removeFormation' in d) {
        confirmDelete(form.name, nation, editingId);
        return;
      }
      f = structuredClone(form);
      if (!editingId) f.name = '새 보병사단';
      dialog.replaceChildren();
      render();
      if (!dialog.open) dialog.show();
      return;
    }
    if (d.repeatTraining) {
      store.editGovernment(
        (s) => repeatTraining(s, store.context, store.nationId!, Number(d.repeatTraining)),
        'automatic',
      );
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
    if ('designDelete' in d) {
      if (store.nationId === nation && store.session === session && editingId)
        confirmDelete(f.name, nation, editingId);
      return;
    }
    if ('designSave' in d || 'designCopy' in d) {
      if (store.nationId !== nation || store.session !== session) return;
      const copy = 'designCopy' in d;
      const name = dialog.querySelector<HTMLInputElement>('#formation-name')!.value;
      const next = saveFormation(store.state, nation, {
        ...f,
        id: copy ? 0 : editingId,
        name: copy ? name + ' (복제)' : name,
      });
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
      const [weapon, level, transport] = dialog
        .querySelector<HTMLSelectElement>('#formation-weapon')!
        .value.split(':');
      f.line.push({
        weapon: weapon as LandWeapon,
        level: Number(level),
        ...(transport ? { motorized: true } : {}),
      });
    }
    render();
  });
  store.subscribe(() => {
    if (dialog.open && (store.nationId !== nation || store.session !== session)) dialog.close();
  });
}

import { divisionSpeedKmh } from '../engine/division-speed';
import { weaponLabels, getEquipmentDisplayName } from '../engine/equipment-models';
import { formationStats } from '../engine/formation-stats';
import { basicFormation, equipmentNeeds } from '../engine/recruitment';
import { equipmentOnHand } from '../engine/reinforcement';
import type { Corps } from '../types/army';
import type { WeaponCategory } from '../types/research';
import { escape } from './icons';
import { divisionEmblems, troopNames } from './recruitment';

export function bindDivisionFormationInfo() {
  const dialog = document.createElement('dialog');
  dialog.className = 'formation-designer battle-detail';
  dialog.setAttribute('aria-label', '사단 편제 정보');
  document.body.append(dialog);
  return (unit: Corps) => {
    const form = unit.formation ?? { ...basicFormation(), type: unit.type, support: unit.support };
    const stats = formationStats(form);
    const held = equipmentOnHand(unit);
    dialog.innerHTML = `<form method="dialog">
      <header><b>제${unit.id}사단 · 편제 정보</b><button aria-label="닫기">×</button></header>
      <h2>${divisionEmblems[unit.type]} ${escape(form.name)}</h2>
      <p>${troopNames[unit.type]} · ${divisionSpeedKmh(unit.type, unit.formation?.line).toFixed(1)} km/h · 인력 ${stats.men.toLocaleString('ko-KR')}명</p>
      <p>대인 공격 ${stats.soft.toFixed(1)} · 대전차 ${stats.hard.toFixed(1)} · 방어 ${stats.defense.toFixed(1)} · 돌파 ${stats.breakthrough.toFixed(1)}</p>
      <h3>전투 대대 · ${form.line.length}</h3>
      <ul>${[...new Set(form.line.map((b) => b.weapon))].map((weapon) => `<li>${weaponLabels[weapon]} ${form.line.filter((b) => b.weapon === weapon).length}개</li>`).join('')}</ul>
      <p>지원 대대 · ${form.support.map((t) => troopNames[t]).join(' · ') || '없음'}</p>
      <h3>장비 · 보유 / 필요</h3>
      ${[...equipmentNeeds(form)]
        .map(([id, need]) => {
          const [type, level] = id.split(':') as [WeaponCategory, string];
          return `<div class="model-requirement"><span>${escape(getEquipmentDisplayName(unit.nation, type, Number(level)))}</span><b>${Math.floor(held[id] ?? 0)} / ${need}</b></div>`;
        })
        .join('')}
    </form>`;
    if (!dialog.open) dialog.showModal();
  };
}

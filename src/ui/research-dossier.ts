import { divisionReconRange } from '../engine/division-intelligence';
import { SCIENCE_LABELS, SCIENCE_TREE } from '../data/science-tree';
import {
  getEquipmentBaseStats,
  RESEARCH_WEAPONS,
  tankSpeedKmh,
  weaponLabels,
} from '../engine/equipment-models';
import { getScienceModifiers } from '../engine/science-tech';
import {
  assignResearch,
  cancelResearch,
  gameYear,
  nationResearch,
  projectedRate,
  researchComplete,
  researchLock,
  researchName,
  researchPoints,
  researchDurationDays,
  researchProject,
  weaponProjects,
} from '../engine/research';
import type { ResearchProject } from '../engine/research';
import type { ScienceBranch, ScienceModifiers, WeaponCategory } from '../types/research';
import type { AtlasApp } from '../app';
import type { UiContext } from './context';
import { equipmentSilhouette } from './equipment-silhouette';
import { escape, icon } from './icons';
import { updateMarkup } from './update-markup';
import { researchStarted } from './sound';
import { renderList } from './sidebar';

const motorBranches = {
  MOTOR_INFANTRY: SCIENCE_LABELS.MOTOR_INFANTRY,
  MOTOR_ARTILLERY: SCIENCE_LABELS.MOTOR_ARTILLERY,
};
const motorBranch = (branch: string): branch is keyof typeof motorBranches =>
  Object.hasOwn(motorBranches, branch);
const effectLabels: Record<keyof ScienceModifiers, string> = {
  maxSlotsBonus: '공장 슬롯',
  constructionSpeedBonus: '건설 속도',
  bombingProtection: '시설 폭격 피해 감소',
  efficiencyCapBonus: '생산 효율 상한',
  efficiencyRetentionBonus: '라인 교체 효율 유지',
  factoryOutputBonus: '공장 출력',
  foodOutputBonus: '식량 산출',
  syntheticOutputBonus: '합성 정유소 산출',
  rationUseReduction: '식량 소비 감소',
  radarRangeBonus: '레이더 탐지 범위',
  interceptionBonus: '요격 명중률',
  surpriseBombingProtection: '기습 폭격 피해 감소',
  interceptionPenaltyReduction: '야간·악천후 요격 페널티 상쇄',
  targetingBonus: '대공·해안 포격 명중률',
  bomberInterceptBonus: '폭격기 격추율',
  researchSpeedBonus: '연구 속도',
  encryptionBonus: '암호 방어력',
  decryptionBonus: '해독 속도',
  intelligenceCombatBonus: '해독 우세 전투력',
  atomicPrerequisite: '원자력 선행 기술',
  strategicUnlock: '전략 병기 연구 해금',
};

export function effectHint(effects: Partial<ScienceModifiers>) {
  return (Object.entries(effects) as [keyof ScienceModifiers, number][])
    .map(([key, value]) => {
      if (key === 'radarRangeBonus') return `레이더 탐지 +${value} 프로빈스`;
      if (key === 'atomicPrerequisite' || key === 'strategicUnlock') return effectLabels[key];
      return `${effectLabels[key]} +${Math.round(value * 100)}%`;
    })
    .join('\n');
}

export function researchDossier(ctx: UiContext, nation: string) {
  const { state } = ctx.construction;
  const research = nationResearch(state, nation);
  const year = gameYear(state.tick);
  const bonus = getScienceModifiers(state, nation).researchSpeedBonus ?? 0;
  const slots = research.slots
    .map((slot, i) => {
      const project = slot ? researchProject(slot.id) : undefined;
      if (!project || !slot)
        return `<button data-research-slot="${i}" aria-pressed="${ctx.ui.researchSlot === i}"><b>${i + 1}번 슬롯</b> · + 신규 기술 연구 배정</button>`;
      const target = researchPoints(project);
      const percent = Math.min(100, (slot.progress / target) * 100);
      const days = Math.ceil((target - slot.progress) / projectedRate(project, year, bonus) / 4);
      return `<article class="research-progress" data-research-slot-card="${i}"><div><b>${i + 1}번 · ${escape(researchName(project, nation))}</b><button data-research-cancel="${i}" aria-label="${i + 1}번 연구 취소">×</button></div>
      <div class="striped-progress" role="progressbar" aria-valuenow="${percent.toFixed(1)}" aria-label="연구 진행률"><i style="width:${percent}%"></i><b>${percent.toFixed(1)}%</b></div>
      <small>현 속도 약 ${days.toLocaleString('ko-KR')}일</small></article>`;
    })
    .join('');
  return `<section id="research-slots" aria-label="연구 진행 현황"><h2>${icon('research')} 연구</h2>${slots}<button data-research-open>${icon('research')} 기술 연구 계통도</button></section>`;
}

export function refreshResearchMap(ctx: UiContext) {
  const map = document.querySelector<HTMLElement>('#research-map')!;
  const root = document.querySelector<HTMLElement>('#research-tree')!;
  const nation = ctx.construction.nationId;
  map.hidden = !nation || ctx.ui.tab !== 'research' || !ctx.ui.researchMap;
  if (map.hidden || !nation) return;
  const year = gameYear(ctx.construction.state.tick);
  const research = nationResearch(ctx.construction.state, nation);
  const science = ctx.ui.researchView === 'science';
  const color = ctx.index.countries.get(nation)!.color;
  const scienceBranch = ctx.ui.researchScienceBranch ?? 'CONSTRUCTION_TECH';
  const weaponCategory = ctx.ui.researchWeaponCategory ?? 'INFANTRY_EQ';
  const branch = science ? scienceBranch : weaponCategory;
  for (const button of map.querySelectorAll<HTMLButtonElement>('[data-research-view]'))
    button.setAttribute('aria-pressed', String((button.dataset.researchView === 'science') === science));
  const key = JSON.stringify([
    nation,
    year,
    branch,
    research.completed,
    research.unlockedTechLevel,
    research.slots.map((slot) => slot?.id),
  ]);
  if (root.dataset.researchKey === key) return;
  root.dataset.researchKey = key;
  const labels = science
    ? Object.fromEntries(Object.entries(SCIENCE_LABELS).filter(([id]) => !motorBranch(id)))
    : { ...weaponLabels, ...motorBranches };
  updateMarkup(
    map.querySelector('#research-branches')!,
    Object.entries(labels)
      .map(
        ([id, name]) =>
          `<button data-research-branch="${id}" aria-pressed="${id === branch}">${name}</button>`,
      )
      .join(''),
  );
  const tile = (project: ResearchProject) => {
    const lock = researchLock(research, project);
    const ahead = Math.max(0, project.targetYear - year);
    const done = researchComplete(research, project);
    const active = research.slots.some((slot) => slot?.id === project.id);
    const stats =
      'category' in project ? getEquipmentBaseStats(project.category, project.level) : undefined;
    const title = researchName(project, nation);
    const hint = [
      title,
      stats
        ? `화력 ${stats.attack} · 방어 ${stats.defense} · 돌파 ${stats.breakthrough} · 생산 ${stats.costIC} IC${'category' in project && project.category === 'ARMOR' ? ` · 이동 ${tankSpeedKmh(project.level).toFixed(1)} km/h` : ''}`
        : 'effects' in project
          ? effectHint(project.effects)
          : '',
      'branch' in project && motorBranch(project.branch) ? '차량화 대대 해금 · 평지 10 km/h' : '',
      'category' in project && project.category === 'SUPPORT_EQ'
        ? `사단 탐지 범위 ${divisionReconRange(project.level)}개 프로빈스`
        : '',
      ahead ? `현 연도 기준 기본 연구 속도의 ${(projectedRate(project, year) * 100).toFixed(1)}%` : '',
      lock,
    ]
      .filter(Boolean)
      .join('\n');
    return `<div class="research-node ${ahead ? 'research-ahead' : ''} ${'isBreakthrough' in project && project.isBreakthrough ? 'research-breakthrough' : ''}" data-hint="${escape(hint)}" ${lock ? 'tabindex="0"' : ''}>
      <button data-research-project="${project.id}" ${lock ? 'disabled' : ''}>
        ${'category' in project ? equipmentSilhouette(project.category, project.level, color) : icon('research')}
        <small>${project.targetYear} · ${researchDurationDays(project)}일</small>
        <b>${escape(title)}</b>
        ${active ? '<span class="research-active">연구 중</span>' : done ? '<span class="approved-stamp">연구 완료</span>' : ahead ? `<small class="negative">${ahead}년 앞서감</small>` : ''}
      </button></div>`;
  };
  const title = science
    ? SCIENCE_LABELS[scienceBranch]
    : motorBranch(weaponCategory)
      ? motorBranches[weaponCategory]
      : weaponLabels[weaponCategory];
  const projects = science
    ? SCIENCE_TREE.filter((node) => node.branch === scienceBranch)
    : motorBranch(weaponCategory)
      ? SCIENCE_TREE.filter((node) => node.branch === weaponCategory)
      : weaponProjects.filter((node) => node.category === weaponCategory);
  updateMarkup(
    root,
    `<section class="research-branch"><h3>${title}</h3><div>${projects.map(tile).join('')}</div></section>`,
  );
}

export function closeResearchMap(ctx: UiContext) {
  ctx.ui.researchMap = false;
  ctx.ui.researchSlot = undefined;
  renderList(ctx);
  refreshResearchMap(ctx);
  document.querySelector<HTMLButtonElement>('[data-research-open]')?.focus();
}

export function handleResearchAction(app: AtlasApp, data: DOMStringMap) {
  const { ui, construction } = app.ctx;
  const id = construction.nationId;
  if (!id) return false;
  if ('researchClose' in data) {
    closeResearchMap(app.ctx);
    return true;
  }
  if ('researchOpen' in data || data.researchSlot !== undefined) {
    ui.researchSlot = data.researchSlot === undefined ? undefined : Number(data.researchSlot);
    const saved = nationResearch(construction.state, id);
    const recent = saved.lastAssigned ?? saved.slots.find(Boolean)?.id ?? saved.lastCompleted?.id;
    const project = recent ? researchProject(recent) : undefined;
    if (project && 'category' in project) {
      ui.researchView = 'equipment';
      ui.researchWeaponCategory = project.category;
    } else if (project && motorBranch(project.branch)) {
      ui.researchView = 'equipment';
      ui.researchWeaponCategory = project.branch;
    } else if (project) {
      ui.researchView = 'science';
      ui.researchScienceBranch = project.branch;
    }
    ui.researchMap = true;
    renderList(app.ctx);
    refreshResearchMap(app.ctx);
    document.querySelector<HTMLButtonElement>('[data-research-close]')?.focus();
    return true;
  }
  if (data.researchView === 'equipment' || data.researchView === 'science') {
    ui.researchView = data.researchView;
    refreshResearchMap(app.ctx);
    document.querySelector('#research-tree')?.scrollTo(0, 0);
    return true;
  }
  if (data.researchBranch) {
    const branch = data.researchBranch;
    if (ui.researchView === 'science' && Object.hasOwn(SCIENCE_LABELS, branch))
      ui.researchScienceBranch = branch as ScienceBranch;
    else if (
      ui.researchView !== 'science' &&
      (motorBranch(branch) || RESEARCH_WEAPONS.includes(branch as WeaponCategory))
    )
      ui.researchWeaponCategory = motorBranch(branch) ? branch : (branch as WeaponCategory);
    refreshResearchMap(app.ctx);
    document.querySelector('#research-tree')?.scrollTo(0, 0);
    return true;
  }
  if (data.researchProject) {
    const next = assignResearch(construction.state, id, data.researchProject, ui.researchSlot);
    if (next === construction.state) return true;
    ui.researchSlot = undefined;
    construction.editGovernment(() => next);
    researchStarted();
    return true;
  }
  if (data.researchCancel !== undefined) {
    construction.editGovernment((state) => cancelResearch(state, id, Number(data.researchCancel)));
    return true;
  }
  return false;
}

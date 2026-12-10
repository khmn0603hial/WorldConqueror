import { SCIENCE_TREE } from '../data/science-tree.ts';
import type { ConstructionState } from '../types/construction';
import type { NationalResearch, ScienceTechNode, WeaponCategory } from '../types/research';
import { getEquipmentDisplayName, RESEARCH_WEAPONS, WEAPON_YEARS } from './equipment-models.ts';
import { getScienceModifiers, scienceById } from './science-tech.ts';

export const RESEARCH_SLOTS = 3;
const nationalSlots: Record<string, number> = { GER: 4, GBR: 5, FRA: 4, USA: 6, SOV: 3 };
const blankSlots = (id: string) => Array<null>(nationalSlots[id] ?? RESEARCH_SLOTS).fill(null);
type WeaponProject = {
  id: string;
  category: WeaponCategory;
  level: number;
  baseDays: number;
  targetYear: number;
};
export type ResearchProject = WeaponProject | ScienceTechNode;
export const weaponProjects = RESEARCH_WEAPONS.flatMap((category) =>
  WEAPON_YEARS.map((targetYear, i): WeaponProject => ({
    id: `weapon:${category}:${i + 1}`,
    category,
    level: i + 1,
    targetYear,
    baseDays: 45 + i * 5,
  })),
);
const byId = new Map(weaponProjects.map((node) => [node.id, node]));
export const researchProject = (id: string): ResearchProject | undefined =>
  byId.get(id) ?? scienceById.get(id);
export function researchName(project: ResearchProject, nation: string) {
  return 'category' in project
    ? getEquipmentDisplayName(nation, project.category, project.level) + ` · Lv.${project.level}`
    : project.name;
}
const initial: NationalResearch = { slots: [null, null, null], unlockedTechLevel: {}, completed: [] };
export function nationResearch(state: ConstructionState, id: string): NationalResearch {
  const saved = state.research?.[id] ?? initial;
  const empty = blankSlots(id);
  return saved.slots.length === empty.length
    ? saved
    : { ...saved, slots: empty.map((_, i) => saved.slots[i] ?? null) };
}
export const techLevel = (state: ConstructionState, id: string, category: WeaponCategory) =>
  nationResearch(state, id).unlockedTechLevel[category] ?? 1;
export const gameYear = (tick: number) =>
  new Date(Date.UTC(1930, 0, 1) + tick * 21_600_000).getUTCFullYear();
export const researchDurationDays = (project: ResearchProject) => project.baseDays * 3;
export const researchPoints = (project: ResearchProject) => researchDurationDays(project) * 4;
export const projectedRate = (project: ResearchProject, year: number, bonus = 0) =>
  0.65 ** Math.max(0, project.targetYear - year) * (1 + bonus);
export function researchComplete(research: NationalResearch, project: ResearchProject) {
  return 'category' in project
    ? (research.unlockedTechLevel[project.category] ?? 1) >= project.level
    : research.completed.includes(project.id);
}
export function researchLock(research: NationalResearch, project: ResearchProject) {
  if (researchComplete(research, project)) return '연구 완료';
  if (research.slots.some((slot) => slot?.id === project.id)) return '연구 중';
  if ('category' in project) {
    if (project.level !== (research.unlockedTechLevel[project.category] ?? 1) + 1)
      return '직전 단계 연구 필요';
  } else if (project.prerequisiteId && !research.completed.includes(project.prerequisiteId)) {
    return '선행 기술 연구 필요';
  }
  if (research.slots.every(Boolean)) return '빈 연구 슬롯 없음';
  return '';
}
export function assignResearch(
  state: ConstructionState,
  id: string,
  projectId: string,
  slotIndex?: number,
) {
  const nation = nationResearch(state, id);
  const project = researchProject(projectId);
  if (!project || researchLock(nation, project)) return state;
  const index = slotIndex ?? nation.slots.findIndex((slot) => !slot);
  if (!Number.isInteger(index) || index < 0 || index >= nation.slots.length || nation.slots[index])
    return state;
  const slots = [...nation.slots] as NationalResearch['slots'];
  slots[index] = { id: projectId, progress: 0 };
  return {
    ...state,
    research: { ...state.research, [id]: { ...nation, slots, lastAssigned: projectId } },
  };
}
export function cancelResearch(state: ConstructionState, id: string, index: number) {
  const nation = nationResearch(state, id);
  if (!Number.isInteger(index) || !nation.slots[index]) return state;
  const slots = [...nation.slots] as NationalResearch['slots'];
  slots[index] = null;
  return { ...state, research: { ...state.research, [id]: { ...nation, slots } } };
}
export function processResearchTick(state: ConstructionState) {
  if (!state.research || !Object.values(state.research).some((nation) => nation.slots.some(Boolean)))
    return state;
  const research = { ...state.research };
  const year = gameYear(state.tick);
  for (const [id, nation] of Object.entries(research)) {
    if (!nation.slots.some(Boolean)) continue;
    const next = { ...nation };
    const bonus = getScienceModifiers(state, id).researchSpeedBonus ?? 0;
    next.slots = nation.slots.map((slot) => {
      if (!slot) return null;
      const project = researchProject(slot.id);
      if (!project) return null;
      const progress = slot.progress + projectedRate(project, year, bonus);
      if (progress < researchPoints(project) - 1e-9) return { ...slot, progress };
      if ('category' in project)
        next.unlockedTechLevel = { ...next.unlockedTechLevel, [project.category]: project.level };
      else next.completed = [...next.completed, project.id];
      next.lastCompleted = { id: project.id, tick: state.tick };
      return null;
    }) as NationalResearch['slots'];
    research[id] = next;
  }
  return { ...state, research };
}
export function restoreResearch(raw: ConstructionState['research'], nations: Set<string>, tick: number) {
  const research: NonNullable<ConstructionState['research']> = {};
  for (const id of nations) {
    const saved = raw?.[id];
    if (!saved) continue;
    const nation: NationalResearch = { slots: blankSlots(id), completed: [], unlockedTechLevel: {} };
    for (const key of RESEARCH_WEAPONS) {
      const value = saved.unlockedTechLevel?.[key];
      if (Number.isInteger(value) && value! >= 1 && value! <= 10) nation.unlockedTechLevel[key] = value;
    }
    if (Array.isArray(saved.completed)) {
      const known = new Set(saved.completed);
      for (const node of SCIENCE_TREE)
        if (
          known.has(node.id) &&
          (!node.prerequisiteId || nation.completed.includes(node.prerequisiteId))
        )
          nation.completed.push(node.id);
    }
    if (Array.isArray(saved.slots))
      saved.slots.slice(0, nation.slots.length).forEach((slot, i) => {
        const project = typeof slot?.id === 'string' ? researchProject(slot.id) : undefined;
        if (
          project &&
          slot &&
          !researchLock(nation, project) &&
          Number.isFinite(slot.progress) &&
          slot.progress >= 0 &&
          slot.progress < researchPoints(project)
        )
          nation.slots[i] = { id: slot.id, progress: slot.progress };
      });
    if (typeof saved.lastAssigned === 'string' && researchProject(saved.lastAssigned))
      nation.lastAssigned = saved.lastAssigned;
    const last = saved.lastCompleted;
    const completed = typeof last?.id === 'string' ? researchProject(last.id) : undefined;
    if (
      last &&
      completed &&
      researchComplete(nation, completed) &&
      Number.isSafeInteger(last.tick) &&
      last.tick >= 0 &&
      last.tick <= tick
    )
      nation.lastCompleted = { id: last.id, tick: last.tick };
    research[id] = nation;
  }
  return Object.keys(research).length ? research : undefined;
}

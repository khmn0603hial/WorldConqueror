import { defensiveFocuses, focusById, germanBranches, germanFocuses } from '../data/german-focuses.ts';
import type { ConstructionContext, ConstructionState } from '../types/construction';
import type { GermanFocusState } from '../types/german-focus';
import { gameYear } from './research.ts';
import { cityLoss } from './peace.ts';
import { initialPolitics } from './politics.ts';
import { applyGermanFocus } from './german-focus-effects.ts';
import { germanReport, germanWarFocusBlock, resolveGermanAppeal } from './german-focus-diplomacy.ts';

const empty: GermanFocusState = { completed: [], appeals: [], reports: [] };
export const germanFocus = (s: ConstructionState) => s.germanFocus ?? empty;
const contingent = new Set([
  'danzig',
  'pact',
  'administration',
  'benelux-bypass',
  'barbarossa',
  'labor',
  'minister',
  'total-war',
]);
const chapters = new Map<number, string[]>();
for (const node of germanFocuses) {
  if ((node.branch && node.branch !== 0) || contingent.has(node.id) || defensiveFocuses.has(node.id))
    continue;
  const chapter = chapters.get(node.year) ?? [];
  chapter.push(node.id);
  chapters.set(node.year, chapter);
}
export function previousChapter(year: number) {
  return chapters.get(year === 1934 ? 1932 : year - 1) ?? [];
}
export function germanBranchAvailable(s: ConstructionState) {
  const focus = germanFocus(s);
  return focus.branch === undefined && previousChapter(1934).every((id) => focus.completed.includes(id));
}
export function selectGermanBranch(s: ConstructionState, branch: number) {
  const focus = germanFocus(s);
  if (!germanBranchAvailable(s) || ![0, 1, 2, 3].includes(branch)) return s;
  const politics = s.politics?.GER ?? initialPolitics('GER');
  return {
    ...s,
    germanFocus: { ...focus, branch },
    politics: { ...s.politics, GER: { ...politics, rulingBloc: [3, 1, 0, 2][branch] } },
  };
}
export function germanFocusLock(s: ConstructionState, id: string, c: ConstructionContext) {
  const node = focusById.get(id);
  const f = germanFocus(s);
  const germany = s.resources?.nations.GER;
  if (!node) return '알 수 없는 중점';
  if (f.completed.includes(id)) return '완료';
  if (f.active) return '다른 중점 진행 중';
  if (node.branch !== undefined && f.branch !== node.branch)
    return `${germanBranches[node.branch]} 분기 필요`;
  if (node.prerequisite && !f.completed.includes(node.prerequisite)) return '선행 중점 필요';
  if (
    id !== 'barbarossa' &&
    !f.completed.some((done) => (focusById.get(done)?.year ?? 0) >= node.year) &&
    !(node.year === 1934 && f.branch !== undefined) &&
    previousChapter(node.year).some((prior) => !f.completed.includes(prior))
  )
    return '이전 분기 중점 완료 필요';
  const warBlock = germanWarFocusBlock(s, c, id);
  if (warBlock) return warBlock;
  if (node.year >= 1944) {
    const lost = f.lostSince1944 || cityLoss(s, c, 'GER').percent > 0;
    if (defensiveFocuses.has(id) !== !!lost) return '전황 분기 조건 미충족';
  }
  if (
    id === 'proclamation' &&
    (!f.completed.includes('integration') || (s.politics?.GER?.legitimacy ?? 75) < 50)
  )
    return '대륙 간선 통합 및 정당성 50 필요';
  if (id === 'unbroken' && (s.politics?.GER?.legitimacy ?? 75) < 45) return '정당성 45 필요';
  if (['labor', 'total-war', 'armistice'].includes(id) && !germany?.atWarWith.length)
    return '전쟁 중에만 가능';
  if (id === 'minister' && (f.wasAtWarSince === undefined || s.tick - f.wasAtWarSince < 1460))
    return '연속 교전 1년 필요';
  if (
    id === 'administration' &&
    !germany?.atWarWith.length &&
    !Object.values(s.army?.control ?? {}).includes('GER')
  )
    return '교전 또는 점령지 필요';
  if (id === 'pact' && germany?.atWarWith.includes('SOV')) return '독·소 비전쟁 상태 필요';
  if (id === 'danzig' && !f.completed.includes('czech') && !f.completed.includes('pact'))
    return '체코 병합 최후통첩 또는 독소 의정서 필요';
  return '';
}
export function startGermanFocus(s: ConstructionState, c: ConstructionContext, id: string) {
  const node = focusById.get(id);
  if (!node || germanFocusLock(s, id, c)) return s;
  return { ...s, germanFocus: { ...germanFocus(s), active: { id, finish: s.tick + node.days * 4 } } };
}
export function cancelGermanFocus(s: ConstructionState, id: string) {
  const focus = germanFocus(s);
  if (focus.active?.id !== id) return s;
  return { ...s, germanFocus: { ...focus, active: undefined } };
}
export function advanceGermanFocus(s: ConstructionState, c: ConstructionContext, player: string | null) {
  if (!s.resources?.nations.GER || s.army?.defeated?.includes('GER')) return s;
  const year = gameYear(s.tick);
  const original = germanFocus(s);
  const war = s.resources.nations.GER.atWarWith.length > 0;
  const firstWar = war ? (original.wasAtWarSince ?? s.tick) : undefined;
  const lateFocus = (focusById.get(original.active?.id ?? '')?.year ?? 0) >= 1944;
  const lost =
    original.lostSince1944 || ((lateFocus || year >= 1944) && cityLoss(s, c, 'GER').percent > 0);
  let next =
    firstWar !== original.wasAtWarSince || lost !== !!original.lostSince1944
      ? { ...s, germanFocus: { ...original, wasAtWarSince: firstWar, lostSince1944: lost } }
      : s;
  if (player !== 'GER' && germanFocus(next).branch === undefined) next = selectGermanBranch(next, 0);
  const focus = germanFocus(next);
  if (focus.active && focus.active.finish <= s.tick) {
    const node = focusById.get(focus.active.id);
    next = { ...next, germanFocus: { ...focus, active: undefined } };
    const warBlock = node && germanWarFocusBlock(next, c, node.id);
    if (node && warBlock) next = germanReport(next, node.id, warBlock);
    else if (node && (node.year < 1944 || defensiveFocuses.has(node.id) === !!lost)) {
      next = {
        ...next,
        germanFocus: { ...germanFocus(next), completed: [...focus.completed, node.id] },
      };
      next = applyGermanFocus(next, c, node);
    }
  }
  for (const appeal of germanFocus(next).appeals)
    if (appeal.target !== player) next = resolveGermanAppeal(next, c, appeal.focus, appeal.target);
  if (player !== 'GER' && !germanFocus(next).active && (s.tick % 4 === 0 || !!focus.active)) {
    const candidate =
      germanFocuses.find((node) => node.branch !== undefined && !germanFocusLock(next, node.id, c)) ??
      germanFocuses.find((node) => node.branch === undefined && !germanFocusLock(next, node.id, c));
    if (candidate) next = startGermanFocus(next, c, candidate.id);
  }
  return next;
}
export function restoreGermanFocus(raw: GermanFocusState | undefined, tick: number) {
  if (
    !raw ||
    !Array.isArray(raw.completed) ||
    !Array.isArray(raw.appeals) ||
    !Array.isArray(raw.reports)
  )
    return;
  return {
    branch: [0, 1, 2, 3].includes(raw.branch ?? -1) ? raw.branch : undefined,
    completed: [...new Set(raw.completed.filter((id) => focusById.has(id)))],
    active:
      raw.active &&
      focusById.has(raw.active.id) &&
      Number.isInteger(raw.active.finish) &&
      raw.active.finish >= tick &&
      raw.active.finish <= tick + 400
        ? raw.active
        : undefined,
    appeals: raw.appeals
      .filter((item) => item && typeof item.target === 'string' && focusById.has(item.focus))
      .slice(0, 12),
    reports: raw.reports
      .filter((item) => item && focusById.has(item.focus) && typeof item.text === 'string')
      .slice(-40),
    lostSince1944: raw.lostSince1944 === true,
    pact: raw.pact === true,
    wasAtWarSince:
      Number.isInteger(raw.wasAtWarSince) && raw.wasAtWarSince! <= tick ? raw.wasAtWarSince : undefined,
  };
}

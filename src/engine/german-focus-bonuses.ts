import { focusById } from '../data/german-focuses.ts';
import type { ConstructionState } from '../types/construction';
import type { ScienceModifiers } from '../types/research';
const cache = new WeakMap<string[], Partial<ScienceModifiers>>();
export function germanFocusBonuses(s: ConstructionState, id: string): Partial<ScienceModifiers> {
  const completed = id === 'GER' ? s.germanFocus?.completed : undefined;
  if (!completed?.length) return {};
  const existing = cache.get(completed);
  if (existing) return existing;
  const research = completed.filter((key) => focusById.get(key)?.category === 'research').length;
  const industries = completed.filter((key) => focusById.get(key)?.category === 'industry').length;
  const bonus = {
    researchSpeedBonus: Math.min(0.5, research * 0.045),
    factoryOutputBonus: Math.min(0.25, industries * 0.025),
    efficiencyCapBonus: Math.min(0.15, research * 0.015),
    constructionSpeedBonus: Math.min(0.2, industries * 0.02),
    syntheticOutputBonus: completed.includes('coal') ? 0.15 : 0,
    maxSlotsBonus: completed.includes('refineries') ? 0.15 : 0,
    rationUseReduction: completed.includes('fortify') ? 0.1 : 0,
    bombingProtection: completed.includes('underground') ? 0.15 : 0,
  };
  cache.set(completed, bonus);
  return bonus;
}
export const germanRenamed = (s: ConstructionState) =>
  !!s.germanFocus?.completed.includes('proclamation');
export function historicalCountryName(s: ConstructionState, id: string, fallback: string) {
  return id === 'GER' && germanRenamed(s) ? '대게르만국' : fallback;
}

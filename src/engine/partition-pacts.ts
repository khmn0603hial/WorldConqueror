import type { ConstructionState } from '../types/construction';

const axisPair = (a: string, b: string, nation: string) =>
  (a === 'SOV' && b === nation) || (b === 'SOV' && a === nation);

export function nonAggression(s: ConstructionState, a: string, b: string) {
  if (a !== 'SOV' && b !== 'SOV') return false;
  const europe = s.army?.europe;
  return (
    (axisPair(a, b, 'GER') && s.germanFocus?.pact === true) ||
    (europe?.neutral.length &&
      [...europe.neutral, ...(s.army?.factions?.GBR ?? [])].some(
        (id) => id !== 'POL' && axisPair(a, b, id),
      )) ||
    false
  );
}

export function signPartitionPact(s: ConstructionState) {
  if (!s.army || !s.germanFocus || s.resources?.nations.SOV?.atWarWith.includes('GER')) return s;
  const neutral = (s.army.factions?.GBR ?? ['GBR', 'FRA']).filter(
    (id) => id !== 'POL' && s.resources?.nations[id] && !s.resources.nations.SOV?.atWarWith.includes(id),
  );
  return {
    ...s,
    germanFocus: { ...s.germanFocus, pact: true },
    army: { ...s.army, europe: { ...s.army.europe, neutral } },
  };
}

export function breakGermanSovietPact(s: ConstructionState) {
  return s.germanFocus?.pact ? { ...s, germanFocus: { ...s.germanFocus, pact: false } } : s;
}

export const sovietPolishPair = (a: string, b: string) => axisPair(a, b, 'POL');

export function endWars(s: ConstructionState, nation: string, opponents: readonly string[]) {
  if (!s.resources) return s;
  const nations = { ...s.resources.nations };
  for (const [id, other] of Object.entries(nations)) {
    const wars = id === nation ? opponents : opponents.includes(id) ? [nation] : [];
    if (other.atWarWith.some((enemy) => wars.includes(enemy)))
      nations[id] = { ...other, atWarWith: other.atWarWith.filter((enemy) => !wars.includes(enemy)) };
  }
  return { ...s, resources: { ...s.resources, nations } };
}

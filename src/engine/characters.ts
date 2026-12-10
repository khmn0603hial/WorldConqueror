import { germanFascistCabinet } from './national-leader.ts';
import { initialPolitics } from './politics.ts';
import { characters } from '../data/characters.ts';
import type { Appointment } from '../types/characters';
import type { ConstructionState } from '../types/construction';
import type { State } from '../types/world';
import { announce } from './coalitions.ts';

export function assignedPeople(state: ConstructionState, id: string) {
  const assignments = state.politics?.[id]?.appointments ?? [];
  if (!assignments.length) return [];
  return characters(id, germanFascistCabinet(state, id)).flatMap((person) => {
    const placement = assignments.find((x) => x.id === person.id && !x.dead && x.stateId);
    return placement?.stateId ? [{ ...person, stateId: placement.stateId }] : [];
  });
}
export function canPlaceInState(nation: string, region: State) {
  return region.ownerId === nation && region.controllerId === nation;
}

export function appointPerson(state: ConstructionState, id: string, personId: number, region?: State) {
  const politics = state.politics?.[id] ?? initialPolitics(id);
  const person = characters(id, germanFascistCabinet(state, id)).find((x) => x.id === personId);
  if (!politics || !person || politics.appointments?.some((x) => x.id === personId && x.dead))
    return state;
  if (region && !canPlaceInState(id, region)) return state;
  const remaining = (politics.appointments ?? []).filter((x) => x.id !== personId);
  const appointments = region ? [...remaining, { id: personId, stateId: region.id }] : remaining;
  return { ...state, politics: { ...state.politics, [id]: { ...politics, appointments } } };
}

export function restoreAppointments(
  value: unknown,
  id: string,
  regions: readonly State[],
): Appointment[] {
  if (!Array.isArray(value)) return [];
  const seen = new Set<number>();
  const roster = characters(id, true);
  return value.flatMap<Appointment>((entry) => {
    const p = roster.find((person) => person.id === entry?.id);
    if (!p || seen.has(p.id)) return [];
    seen.add(p.id);
    if (entry.dead === true) return [{ id: p.id, dead: true as const }];
    const region = regions.find((r) => r.id === entry.stateId);
    // Older saves can contain a spy who was already stationed abroad.
    return region && (canPlaceInState(id, region) || p.role === 'spy')
      ? [{ id: p.id, stateId: region.id }]
      : [];
  });
}

export function processAppointmentRisk(state: ConstructionState, id: string, regions: readonly State[]) {
  let politics = state.politics?.[id];
  if (!politics || state.tick % 28 !== 0) return state;
  for (const person of assignedPeople(state, id)) {
    const region = regions.find((r) => r.id === person.stateId);
    if (!region) continue;
    const risk = state.politics?.[region.controllerId]?.regional?.[region.id]?.risk ?? 0;
    const roll = (Math.imul(person.appearance + state.tick, 2654435761) >>> 0) / 2 ** 32;
    if (risk < 85 || roll >= (risk - 80) / 100) continue;
    const appointments = politics.appointments?.map((p) =>
      p.id === person.id ? { id: p.id, dead: true as const } : p,
    );
    politics = announce({ ...politics, appointments }, 'person_lost', state.tick, undefined, undefined, {
      stateId: region.id,
      personId: person.id,
    });
  }
  return { ...state, politics: { ...state.politics, [id]: politics } };
}

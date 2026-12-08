import type { Army } from '../types/army';
export const overlords: Readonly<Record<string, string>> = {
  KGG: 'JPN',
  RAJ: 'GBR',
  CAN: 'GBR',
  AST: 'GBR',
  NZL: 'GBR',
  SAF: 'GBR',
  MON: 'SOV',
  PHI: 'USA',
  VIN: 'FRA',
  ISM: 'ITA',
};
export const subjectRelations = (army?: Army) => ({ ...overlords, ...army?.subjects });
export const subjectParent = (id: string, army?: Army) => army?.subjects?.[id] ?? overlords[id];
export const subjectTrade = (a: string, b: string, army?: Army) =>
  subjectParent(a, army) === b || subjectParent(b, army) === a;
export function subjectName(id: string, lookup: (id: string) => string, army?: Army) {
  const parent = subjectParent(id, army);
  const child = lookup(id);
  const prefix = parent && lookup(parent) + '령 ';
  return prefix && !child.startsWith(prefix) ? prefix + child : child;
}

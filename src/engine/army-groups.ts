import type { Army } from '../types/army';
export function mergeCorps(army: Army, nation: string, sourceId: number, targetId: number) {
  if (sourceId === targetId) return army;
  const source = army.groups?.find((g) => g.id === sourceId && g.nation === nation);
  const target = army.groups?.find((g) => g.id === targetId && g.nation === nation);
  if (!source || !target) return army;
  return {
    ...army,
    groups: army
      .groups!.filter((g) => g.id !== sourceId)
      .map((g) => (g.id === targetId ? { ...g, leader: source.leader } : g)),
    corps: army.corps.map((u) =>
      u.nation === nation && u.group === sourceId ? { ...u, group: targetId } : u,
    ),
  };
}

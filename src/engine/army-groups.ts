import type { Army } from '../types/army';
export function orderedCorpsCards(army: Army | undefined, nation: string | null) {
  if (!army || !nation) return [];
  const groups = (army.groups ?? []).filter((group) => group.nation === nation);
  const order = army.corpsCardOrder?.[nation];
  if (!Array.isArray(order)) return groups;
  const position = new Map(order.map((id, i) => [id, i]));
  return groups.sort(
    (a, b) => (position.get(a.id) ?? order.length) - (position.get(b.id) ?? order.length),
  );
}
export function reorderCorps(
  army: Army,
  nation: string,
  source: number,
  target: number,
  after: boolean,
) {
  if (!army.groups || source === target) return army;
  const order = orderedCorpsCards(army, nation);
  const from = order.findIndex((g) => g.id === source);
  if (from < 0) return army;
  const [moving] = order.splice(from, 1);
  const to = order.findIndex((g) => g.id === target);
  if (to < 0 || from === to + Number(after)) return army;
  order.splice(to + Number(after), 0, moving);
  return {
    ...army,
    corpsCardOrder: { ...army.corpsCardOrder, [nation]: order.map((group) => group.id) },
  };
}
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

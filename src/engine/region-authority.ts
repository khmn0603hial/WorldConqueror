import type { State } from '../types/world';
import type { Army } from '../types/army';

export function regionAuthority(state: State, army?: Army, provinceId?: string | null) {
  const owners = new Map<string, number>();
  const controllers = new Map<string, number>();
  for (const id of provinceId ? [provinceId] : state.provinceIds) {
    const owner = army?.annexed?.[id] ?? state.ownerId;
    const controller = army?.control[id] ?? army?.annexed?.[id] ?? state.controllerId;
    owners.set(owner, (owners.get(owner) ?? 0) + 1);
    controllers.set(controller, (controllers.get(controller) ?? 0) + 1);
  }
  const rank = (counts: Map<string, number>) => [...counts].sort((a, b) => b[1] - a[1]);
  return { owners: rank(owners), controllers: rank(controllers) };
}

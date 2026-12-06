import type { ResourceGameState } from '../types/resources';
import { announce } from './coalitions.ts';
import { initialPolitics } from './politics.ts';
import { exportCapacity } from './resources.ts';

export function stopDepletedImports(game: ResourceGameState) {
  const state = game.construction;
  const stopped = game.resources.deals.filter(
    ({ exporterId, resourceType }) =>
      game.resources.nations[exporterId]?.stockpile[resourceType] === 0 ||
      exportCapacity(exporterId, resourceType, game) <= 0,
  );
  if (!stopped.length) return state;
  const politics = { ...state.politics };
  const ids = new Set(stopped.map(({ id }) => id));
  const reported = new Set<string>();
  for (const { importerId, exporterId, resourceType } of stopped) {
    const key = `${importerId}:${exporterId}:${resourceType}`;
    if (reported.has(key)) continue;
    reported.add(key);
    politics[importerId] = announce(
      politics[importerId] ?? initialPolitics(importerId),
      'import_stopped',
      state.tick,
      undefined,
      undefined,
      { exporterId, resource: resourceType },
    );
  }
  return {
    ...state,
    politics,
    resources: { ...game.resources, deals: game.resources.deals.filter(({ id }) => !ids.has(id)) },
  };
}

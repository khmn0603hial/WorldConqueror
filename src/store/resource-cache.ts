import type { ConstructionContext, ConstructionState } from '../types/construction';
import type { ResourceGameState } from '../types/resources';
import { resourceGame } from '../engine/resource-setup';
import { factoryPools } from '../engine/production';
import { allDomesticResources } from '../engine/resources';
export class ResourceCache {
  private provinces: ConstructionState['provinces'] | null = null;
  private geography: ConstructionContext['resourceGeography'];
  private production: ResourceGameState['production'];
  private annexKey = '';
  private resistanceKey = '';
  private day = -1;
  private scienceKey = '';
  private pools: ResourceGameState['factoryPools'];
  private ports = new Set<string>();
  read(state: ConstructionState, context: ConstructionContext): ResourceGameState {
    const game = resourceGame(state, context);
    const annexKey = JSON.stringify([state.army?.annexed, state.army?.control, state.army?.focusCores]);
    const resistanceKey = JSON.stringify(state.army?.occupation ?? {});
    if (
      this.annexKey !== annexKey ||
      this.provinces !== state.provinces ||
      this.geography !== context.resourceGeography
    ) {
      this.annexKey = annexKey;
      this.provinces = state.provinces;
      this.geography = context.resourceGeography;
      this.day = -1;
      this.pools = undefined;
      this.ports = new Set(
        Object.values(game.provinces)
          .filter((p) => p.coastal && (state.provinces[p.id]?.works.NAVAL_PORT ?? 0) > 0)
          .map((p) => p.controllerId),
      );
    }
    const day = Math.floor(state.tick / 4);
    const scienceKey =
      Object.entries(state.research ?? {})
        .filter(([, value]) => value.completed.length)
        .map(([id, value]) => `${id}:${value.completed.join(',')}`)
        .join('|') + (state.germanFocus?.completed.join(',') ?? '');
    if (day !== this.day || scienceKey !== this.scienceKey || resistanceKey !== this.resistanceKey) {
      if (this.resistanceKey !== resistanceKey) this.pools = undefined;
      this.resistanceKey = resistanceKey;
      this.scienceKey = scienceKey;
      this.day = day;
      this.production = allDomesticResources(game);
    }
    this.pools ??= factoryPools(game);
    return { ...game, production: this.production, ports: this.ports, factoryPools: this.pools };
  }
}

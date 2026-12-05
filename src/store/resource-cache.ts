import type { ConstructionContext, ConstructionState } from '../types/construction';
import type { ResourceGameState } from '../types/resources';
import { resourceGame } from '../engine/resource-setup';
import { allDomesticResources } from '../engine/resources';
export class ResourceCache {
  private provinces: ConstructionState['provinces'] | null = null;
  private geography: ConstructionContext['resourceGeography'];
  private production: ResourceGameState['production'];
  private ports = new Set<string>();
  read(state: ConstructionState, context: ConstructionContext): ResourceGameState {
    const game = resourceGame(state, context);
    if (this.provinces !== state.provinces || this.geography !== context.resourceGeography) {
      this.provinces = state.provinces;
      this.geography = context.resourceGeography;
      this.production = allDomesticResources(game);
      this.ports = new Set(
        Object.values(game.provinces)
          .filter((p) => p.coastal && (state.provinces[p.id]?.works.NAVAL_PORT ?? 0) > 0)
          .map((p) => p.controllerId),
      );
    }
    return { ...game, production: this.production, ports: this.ports };
  }
}

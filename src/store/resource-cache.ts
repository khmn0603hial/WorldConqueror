import type { ConstructionContext, ConstructionState } from '../types/construction';
import type { ResourceGameState } from '../types/resources';
import { resourceGame } from '../engine/resource-setup';
import { allDomesticResources } from '../engine/resources';
export class ResourceCache {
  private provinces: ConstructionState['provinces'] | null = null;
  private geography: ConstructionContext['resourceGeography'];
  private production: ResourceGameState['production'];
  private annexKey = '';
  private day = -1;
  private scienceKey = '';
  private ports = new Set<string>();
  read(state: ConstructionState, context: ConstructionContext): ResourceGameState {
    const game = resourceGame(state, context);
    const annexKey = JSON.stringify(state.army?.annexed ?? {});
    if (
      this.annexKey !== annexKey ||
      this.provinces !== state.provinces ||
      this.geography !== context.resourceGeography
    ) {
      this.annexKey = annexKey;
      this.provinces = state.provinces;
      this.geography = context.resourceGeography;
      this.day = -1;
      this.ports = new Set(
        Object.values(game.provinces)
          .filter((p) => p.coastal && (state.provinces[p.id]?.works.NAVAL_PORT ?? 0) > 0)
          .map((p) => p.controllerId),
      );
    }
    const day = Math.floor(state.tick / 4);
    const scienceKey = Object.entries(state.research ?? {})
      .filter(([, value]) => value.completed.length)
      .map(([id, value]) => `${id}:${value.completed.join(',')}`)
      .join('|');
    if (day !== this.day || scienceKey !== this.scienceKey) {
      this.scienceKey = scienceKey;
      this.day = day;
      this.production = allDomesticResources(game);
    }
    return { ...game, production: this.production, ports: this.ports };
  }
}

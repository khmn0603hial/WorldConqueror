import { germanRegime } from '../engine/german-focus-bonuses';
import type { UiContext } from '../ui/context';
import type { WorldMap } from './world-map';
import { syncPuppetIdentities } from '../ui/puppet-identities';

export function syncPoliticalMap(context: UiContext, map: WorldMap) {
  const army = context.construction.nationId ? context.construction.state.army : undefined;
  syncPuppetIdentities(context, army);
  const territory = { ...army?.annexed, ...army?.control };
  const occupied = Object.entries(army?.control ?? {})
    .filter(([id, holder]) => {
      const province = context.index.provinces.get(id);
      return (
        province &&
        holder !== (army?.annexed?.[id] ?? province.ownerId) &&
        !context.index.states.get(province.stateId)?.coreCountryIds.includes(holder)
      );
    })
    .map(([id]) => id);
  const regime = germanRegime(context.construction.state);
  const colors: Record<string, string> =
    !army || regime === 'republic' ? {} : { GER: regime === 'reich' ? '#42464b' : '#141416' };
  for (const id of Object.keys(army?.puppetCountries ?? {})) {
    const color = context.index.countries.get(id)?.color;
    if (color) colors[id] = color;
  }
  const factions: Record<string, string> = {};
  for (const [leader, members] of Object.entries(army?.factions ?? {})) {
    const color = colors[leader] ?? context.index.countries.get(leader)?.color;
    if (color) for (const nation of new Set([leader, ...members])) factions[nation] = color;
  }
  map.setTerritory(territory, occupied, army?.capitals, colors, factions, army?.focusCores);
}

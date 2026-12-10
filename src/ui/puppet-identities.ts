import type { Army } from '../types/army';
import type { UiContext } from './context';

const installed = new WeakMap<UiContext, { key: string; ids: string[] }>();

export function syncPuppetIdentities(ctx: UiContext, army?: Army) {
  const records = army?.puppetCountries ?? {};
  const key = JSON.stringify(records);
  const previous = installed.get(ctx);
  if (key === previous?.key) return;
  const { world, index } = ctx;
  const removed = new Set(previous?.ids);
  if (removed.size) {
    world.countries = world.countries.filter((country) => !removed.has(country.id));
    for (const id of removed) {
      index.countries.delete(id);
      index.countryStates.delete(id);
      index.countryCities.delete(id);
      index.stats.delete(id);
    }
  }
  const ids: string[] = [];
  for (const [id, { origin, seat }] of Object.entries(records)) {
    const source = index.countries.get(origin);
    const capital = index.provinces.get(seat);
    if (!source || !capital) continue;
    const provinces = world.provinces.filter((p) => army?.focusCores?.[p.id] === id);
    const states = [...new Set(provinces.map((p) => p.stateId))];
    const owned = states.map((stateId) => index.states.get(stateId)!);
    const cities = world.cities.filter((city) => army?.focusCores?.[city.provinceId] === id);
    const country = {
      ...source,
      id,
      playable: false,
      color: `hsl(${(Number(id) * 137.508) % 360} 40% 55%)`,
      capital: capital.center,
      capitalName: capital.name,
      ownedStateIds: states,
      coreStateIds: states,
      geometry: undefined,
    };
    world.countries.push(country);
    index.countries.set(id, country);
    index.countryStates.set(id, owned);
    index.countryCities.set(id, cities);
    index.stats.set(id, {
      states: states.length,
      provinces: provinces.length,
      cores: states.length,
      cities,
      coreCities: cities,
    });
    ids.push(id);
  }
  installed.set(ctx, { key, ids });
}

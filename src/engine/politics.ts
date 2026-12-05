import { historicalSupport } from '../data/historical-support.ts';
import type { Bill, PoliticsState } from '../types/politics';
import type { ConstructionState } from '../types/construction';
import { economyLock, economyLaws, setEconomyLaw } from './economy.ts';
import { TRADE_LAWS } from '../data/resources.ts';
export const parties = ['공산·사회주의', '자유·사민주의', '보수·왕당파', '파시스트'];
export const seats = [15, 35, 35, 15];
export function initialPopularity(id: string): number[] {
  const source = historicalSupport[id] ?? seats;
  const sum = source.reduce((a, b) => a + b, 0);
  return source.map((n) => (100 * n) / sum);
}
export const initialPolitics = (id = ''): PoliticsState => ({
  popularity: initialPopularity(id),
  supportVersion: 1,
  power: 20,
  legitimacy: 75,
  coalition: [],
  militancy: [0, 0, 0, 0],
});
export function partyVotes(p: PoliticsState, b: Bill, war: boolean) {
  const controlled = ['WAR_ECONOMY', 'TOTAL_MOB', 'CLOSED_ECONOMY'].includes(b.law);
  return [
    controlled || p.coalition.includes(0),
    ['CIVILIAN', 'FREE_TRADE'].includes(b.law) || (war && b.law === 'WAR_ECONOMY'),
    ['PARTIAL_MOB', 'LIMITED_EXPORTS'].includes(b.law) || p.coalition.includes(2),
    controlled,
  ];
}
export function calculateBillSupport(p: PoliticsState, war: boolean) {
  if (!p.bill) return 0;
  return Math.min(
    100,
    p.bill.lobby + partyVotes(p, p.bill, war).reduce((sum, yes, i) => sum + (yes ? seats[i] : 0), 0),
  );
}
const put = (s: ConstructionState, id: string, p: PoliticsState): ConstructionState => ({
  ...s,
  politics: { ...s.politics, [id]: p },
});
const war = (s: ConstructionState, id: string) => !!s.resources?.nations[id]?.atWarWith.length;
export function proposeBill(
  s: ConstructionState,
  id: string,
  target:
    | Pick<Extract<Bill, { category: 'economy' }>, 'category' | 'law'>
    | Pick<Extract<Bill, { category: 'trade' }>, 'category' | 'law'>,
) {
  const p = s.politics?.[id] ?? initialPolitics(id);
  if (p.bill) return s;
  if (
    target.category === 'economy' &&
    (!Object.hasOwn(economyLaws, target.law) || economyLock(s, id, target.law))
  )
    return s;
  if (target.category === 'trade' && !Object.hasOwn(TRADE_LAWS, target.law)) return s;
  const proposed = { ...p, result: undefined, bill: { ...target, ticks: 28, lobby: 0 } };
  return p.parliamentAbolished ? finish(s, id, proposed, true) : put(s, id, proposed);
}
function finish(s: ConstructionState, id: string, p: PoliticsState, approved: boolean) {
  const bill = p.bill!;
  let next = s,
    applied = false;
  if (approved && bill.category === 'economy') {
    next = setEconomyLaw(s, id, bill.law);
    applied = next !== s;
  }
  if (approved && bill.category === 'trade' && s.resources?.nations[id]) {
    next = {
      ...s,
      resources: {
        ...s.resources,
        nations: { ...s.resources.nations, [id]: { ...s.resources.nations[id], law: bill.law } },
      },
    };
    applied = true;
  }
  return put(next, id, { ...p, bill: undefined, result: applied ? '법안 통과' : '법안 부결' });
}
export function parliamentAction(s: ConstructionState, id: string, action: string) {
  const p = s.politics?.[id] ?? initialPolitics(id);
  if (action === 'lobby' && p.bill && p.power >= 10)
    return put(s, id, {
      ...p,
      power: p.power - 10,
      bill: { ...p.bill, lobby: Math.min(100, p.bill.lobby + 8) },
    });
  if (action === 'decree' && p.bill)
    return finish(
      s,
      id,
      {
        ...p,
        legitimacy: Math.max(0, p.legitimacy - 15),
        militancy: p.militancy.map((m, i) =>
          Math.min(100, m + (partyVotes(p, p.bill!, war(s, id))[i] ? 0 : 12)),
        ),
      },
      true,
    );
  if (/^coalition[0-3]$/.test(action)) {
    const i = Number(action.slice(-1));
    return put(s, id, {
      ...p,
      coalition: p.coalition.includes(i) ? p.coalition.filter((n) => n !== i) : [...p.coalition, i],
    });
  }
  return s;
}
export function processPoliticsTick(s: ConstructionState, id: string) {
  const p = s.politics?.[id] ?? initialPolitics(id);
  const stress = Math.max(0, (s.nations[id]?.unemployment ?? 0) - 15);
  const popularity = p.popularity ?? seats;
  const shift = Math.min(popularity[1], popularity[2], stress * 0.002);
  const next = {
    ...p,
    power: Math.min(500, p.power + 0.25),
    popularity: popularity.map((v, i) => v + ([0, 3].includes(i) ? shift : -shift)),
  };
  if (!p.bill) return put(s, id, next);
  if (p.bill.ticks <= 1) return finish(s, id, next, calculateBillSupport(p, war(s, id)) >= 51);
  return put(s, id, { ...next, bill: { ...p.bill, ticks: p.bill.ticks - 1 } });
}

export const PARTY_COLORS = ['#b85e52', '#588bb7', '#aea05f', '#686573'];
export function statePoliticalProfile(
  state: ConstructionState,
  controllerId: string,
  provinceIds: readonly string[],
) {
  const popularity = state.politics?.[controllerId]?.popularity ?? initialPopularity(controllerId);
  const unrest =
    provinceIds.reduce((total, id) => total + (state.provinces[id]?.unrestRisk ?? 0), 0) /
    Math.max(1, provinceIds.length);
  const risk = Math.min(100, (state.nations[controllerId]?.unemployment ?? 0) * 2 + unrest * 100);
  return { popularity, risk };
}

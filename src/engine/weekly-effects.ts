import { assignedPeople } from './characters.ts';
import { announce } from './coalitions.ts';
import { initialEconomy } from './economy.ts';
import { chamber, election, scenarioRuling } from './parliament.ts';
import type { ConstructionState } from '../types/construction';
import type { PoliticalEvent } from '../types/political-events';
import type { PoliticsState } from '../types/politics';
import { isWeeklyEvent } from '../types/weekly-events.ts';
import type { WeeklyModifier } from '../types/weekly-events';
import type { EconomyState } from '../types/economy';
import type { ResourceType } from '../types/resources';

const clamp = (n: number) => Math.max(0, Math.min(100, n));

export function eventModifier(
  economy: EconomyState | undefined,
  tick: number,
  key: 'construction' | 'production' | 'shortage' | 'goods',
) {
  return (
    economy?.weeklyModifiers?.reduce(
      (sum, value) => sum + (value.until > tick ? (value[key] ?? 0) : 0),
      0,
    ) ?? 0
  );
}
function popularityShift(p: PoliticsState, party: number, amount: number) {
  const shift = (values: number[]) => {
    const target = clamp(values[party] + amount);
    const others = 100 - values[party];
    return values.map((v, i) =>
      i === party ? target : others > 0 ? (v * (100 - target)) / others : (100 - target) / 3,
    );
  };
  return {
    ...p,
    popularity: shift(p.popularity ?? [15, 35, 35, 15]),
    regional:
      p.regional &&
      Object.fromEntries(
        Object.entries(p.regional).map(([id, info]) => [
          id,
          { ...info, popularity: shift(info.popularity) },
        ]),
      ),
  };
}

export function settleWeeklyEvent(
  state: ConstructionState,
  id: string,
  politics: PoliticsState,
  event: PoliticalEvent,
  accept: boolean,
) {
  const { kind } = event;
  if (!isWeeklyEvent(kind)) return state;
  let p = { ...politics, weekly: { ...politics.weekly } };
  const e = { ...(state.economy?.[id] ?? initialEconomy(id)) };
  const resources = state.resources;
  const current = resources?.nations[id];
  let nation = current;
  const ruler = p.rulingBloc ?? scenarioRuling[id] ?? 1;
  const mod = (days: number, values: Omit<WeeklyModifier, 'kind' | 'until'>) => {
    e.weeklyModifiers = [
      ...(e.weeklyModifiers ?? []).filter((v) => v.until > state.tick && v.kind !== kind),
      { kind, until: state.tick + days * 4, ...values },
    ];
  };
  const legitimacy = (amount: number) => {
    p.legitimacy = clamp(p.legitimacy + amount);
  };
  const support = (party: number, amount: number) => {
    p = { ...popularityShift(p, party, amount), weekly: p.weekly };
  };
  const militancy = (amounts: number[]) => {
    p.militancy = p.militancy.map((v, i) => clamp(v + amounts[i]));
  };
  const spendPower = (amount: number) => {
    p.power = Math.max(0, p.power - amount);
  };
  const stock = (type: ResourceType, amount: number) => {
    if (nation)
      nation = {
        ...nation,
        stockpile: {
          ...nation.stockpile,
          [type]: Math.min(1e9, (nation.stockpile[type] ?? 0) + amount),
        },
      };
  };
  switch (kind) {
    case 'hunger_march':
      if (accept) {
        mod(14, { construction: -0.15 });
        legitimacy(4);
        support(ruler, 2);
      } else {
        legitimacy(-5);
        support(p.militancy[0] >= p.militancy[3] ? 0 : 3, 3);
        militancy([10, 0, 0, 10]);
      }
      break;
    case 'financial_crash':
      e.financialCrisis = undefined;
      e.policies = e.policies.filter((v) => v !== 'DEFICIT_BONDS');
      if (accept) {
        e.inflation = 40;
        e.crashTicks = 120;
        legitimacy(-10);
        support(ruler, -12);
        p.weekly.crashReviewAt = undefined;
      } else {
        e.inflation = 70;
        e.crashTicks = 0;
        mod(14, { goods: 0.1 });
        p.weekly.crashReviewAt = state.tick + 56;
      }
      break;
    case 'depression_recovery':
      if (accept) {
        e.law = 'CIVILIAN';
        support(ruler, 5);
        legitimacy(5);
      }
      break;
    case 'industrial_accident':
      if (accept) {
        mod(14, { construction: -0.1 });
        legitimacy(3);
      } else {
        spendPower(15);
        support(ruler, -2);
        const region = event.crisis?.stateId;
        const info = region ? p.regional?.[region] : undefined;
        if (region && info)
          p.regional = { ...p.regional, [region]: { ...info, risk: clamp(info.risk + 15) } };
      }
      break;
    case 'resource_black_market':
      if (accept) {
        spendPower(20);
        stock(event.crisis?.resource ?? 'STEEL', 150);
        legitimacy(2);
      } else {
        e.inflation = clamp(e.inflation + 5);
        mod(30, { shortage: 0.5, goods: 0.03 });
      }
      break;
    case 'convoy_shortage':
      if (accept) {
        mod(21, { goods: -0.05 });
        legitimacy(-4);
        support(ruler, -3);
      } else {
        mod(21, { construction: -0.1 });
        if (nation) nation = { ...nation, seaEfficiency: Math.min(1, nation.seaEfficiency + 0.3) };
      }
      break;
    case 'coalition_crisis':
      if (accept) {
        mod(30, { goods: 0.05 });
        p.coalition = [...new Set([...p.coalition, ...(p.weekly.coalitionConflict ?? [])])].filter(
          (party) => !chamber(p).banned.includes(party) && party !== p.bill?.party,
        );
      } else {
        p.coalition = [];
        legitimacy(-8);
        p = {
          ...announce({ ...p, parliament: election(p, state.tick) }, 'election', state.tick),
          weekly: p.weekly,
        };
      }
      p.weekly.coalitionConflict = undefined;
      break;
    case 'general_strike':
      if (accept) {
        mod(30, { goods: 0.08 });
        e.workStoppage = undefined;
        p.regional =
          p.regional &&
          Object.fromEntries(
            Object.entries(p.regional).map(([region, v]) => [
              region,
              { ...v, risk: Math.max(0, v.risk - 22) },
            ]),
          );
      } else {
        legitimacy(-6);
        mod(14, { construction: -0.5, production: -0.5 });
        militancy([15, 0, 0, 0]);
      }
      break;
    case 'street_clashes':
      if (accept) {
        spendPower(25);
        militancy([-10, 0, 0, -10]);
        legitimacy(2);
      } else {
        support(3, 4);
        militancy([0, 0, 0, 15]);
        legitimacy(-8);
      }
      break;
    case 'constitutional_crisis':
      if (accept) {
        legitimacy(5);
        p.weekly.decreeLockUntil = state.tick + 240;
      } else {
        legitimacy(-10);
        militancy([0, 1, 2, 3].map((party) => (party === ruler ? 0 : 12)));
      }
      p.weekly.decrees = 0;
      break;
    case 'military_coup': {
      const commander = assignedPeople(state, id).find((person) => person.role === 'military');
      if (accept) {
        p.rulingBloc = commander?.ideology === 3 ? 3 : 2;
        p.parliamentAbolished = true;
        p.legitimacy = 40;
      } else {
        p.appointments = p.appointments?.filter((v) => v.id !== commander?.id);
        legitimacy(-8);
        mod(30, { production: -0.15 });
      }
      break;
    }
    case 'war_bonds':
      if (accept) mod(30, { construction: 0.15, production: 0.15 });
      else {
        stock('STEEL', 250);
        stock('RARE_METALS', 250);
      }
      break;
  }
  return {
    ...state,
    economy: { ...state.economy, [id]: e },
    politics: { ...state.politics, [id]: p },
    resources:
      resources && nation && nation !== current
        ? { ...resources, nations: { ...resources.nations, [id]: nation } }
        : resources,
  };
}

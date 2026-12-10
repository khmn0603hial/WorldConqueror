import { restoreWeeklyMemory } from './weekly-save.ts';
import { isWeeklyEvent } from '../types/weekly-events.ts';
import { RESOURCE_TYPES } from '../data/resources.ts';
import { restoreAppointments } from './characters.ts';
import { TAX_POLICIES } from './tax-policy.ts';
import { restoreEconomyDetails } from './economy-save.ts';
import { ALERT_KINDS, EVENT_LIFETIME, isChoiceEvent, isCrisisEvent } from '../types/political-events.ts';
import { MAX_POLITICAL_POWER } from './parliament.ts';
import { eventState } from './coalitions.ts';
import { CONCESSIONS } from './parliament.ts';
import { initialPopularity } from './politics.ts';
import type { State } from '../types/world';
import type { ConstructionState } from '../types/construction';
import { economyLaws, fiscalPolicies } from './economy.ts';
import { TRADE_LAWS } from '../data/resources.ts';
const valid = (x: number, max: number) => Number.isFinite(x) && x >= 0 && x <= max;
export function restoreGovernment(
  data: ConstructionState,
  state: ConstructionState,
  nations: Set<string>,
  regions: readonly State[] = [],
) {
  for (const id of nations) {
    const e = data.economy?.[id],
      p = data.politics?.[id];
    if (
      e &&
      Object.hasOwn(economyLaws, e.law) &&
      Array.isArray(e.policies) &&
      valid(e.inflation, 100) &&
      valid(e.crashTicks, 120)
    )
      (state.economy ??= {})[id] = {
        ...e,
        ...restoreEconomyDetails(e, state.tick, regions, id),
        policies: [...new Set(e.policies.filter((x) => Object.hasOwn(fiscalPolicies, x)))],
      };
    if (
      !p ||
      !valid(p.power, MAX_POLITICAL_POWER) ||
      !valid(p.legitimacy, 100) ||
      !Array.isArray(p.coalition) ||
      !Array.isArray(p.militancy) ||
      p.militancy.length !== 4 ||
      !p.militancy.every((x) => valid(x, 100))
    )
      continue;
    const b = p.bill;
    const bill =
      b &&
      valid(b.ticks, 28) &&
      valid(b.lobby, 100) &&
      ((b.category === 'trade' && Object.hasOwn(TRADE_LAWS, b.law)) ||
        (b.category === 'tax' && Object.hasOwn(TAX_POLICIES, b.law)) ||
        (b.category === 'economy' && Object.hasOwn(economyLaws, b.law)) ||
        (b.category === 'enabling' && b.law === 'ENABLING_ACT') ||
        (b.category === 'foreign' &&
          b.law === 'WAR_JUSTIFICATION' &&
          b.targetNation !== id &&
          nations.has(b.targetNation)) ||
        (b.category === 'security' &&
          (b.law === 'CONSCRIPTION' ||
            (b.law === 'BAN_PARTY' && Number.isInteger(b.party) && valid(b.party!, 3)))))
        ? {
            ...b,
            lobby: Math.min(15, b.lobby),
            sponsor: Number.isInteger(b.sponsor) && valid(b.sponsor!, 3) ? b.sponsor : undefined,
            rulingVote: typeof b.rulingVote === 'boolean' ? b.rulingVote : undefined,
            voteEvent: Number.isSafeInteger(b.voteEvent) && b.voteEvent! > 0 ? b.voteEvent : undefined,
            civicSupport: Array.isArray(b.civicSupport)
              ? [...new Set(b.civicSupport.filter((i) => Number.isInteger(i) && valid(i, 3)))]
              : undefined,
            concessions: Array.isArray(b.concessions)
              ? b.concessions.filter((k) => Object.hasOwn(CONCESSIONS, k))
              : undefined,
          }
        : undefined;
    const owned = new Set(regions.filter((r) => r.controllerId === id).map((r) => r.id));
    const regional = Object.fromEntries(
      Object.entries(p.regional ?? {}).filter(
        ([key, value]) =>
          owned.has(key) &&
          value &&
          valid(value.risk, 100) &&
          Array.isArray(value.popularity) &&
          value.popularity.length === 4 &&
          value.popularity.every((v) => valid(v, 100)) &&
          Math.abs(value.popularity.reduce((sum, v) => sum + v, 0) - 100) < 0.01 &&
          (value.lastAction === undefined || valid(value.lastAction, state.tick)),
      ),
    );
    const c = p.parliament;
    const parliament =
      c &&
      Array.isArray(c.partySeats) &&
      c.partySeats.length === 4 &&
      c.partySeats.every((n) => Number.isInteger(n) && valid(n, 100)) &&
      Number.isInteger(c.independentSeats) &&
      c.independentSeats >= 5 &&
      c.independentSeats <= 15 &&
      c.partySeats.reduce((a, b) => a + b, 0) + c.independentSeats === 100 &&
      valid(c.nextElection, 1e7)
        ? {
            ...c,
            banned: Array.isArray(c.banned)
              ? [...new Set(c.banned.filter((n) => Number.isInteger(n) && valid(n, 3)))].slice(0, 3)
              : [],
            conscription: c.conscription === true,
            concessions: Object.fromEntries(
              Object.entries(c.concessions ?? {}).filter(
                ([k, v]) => Object.hasOwn(CONCESSIONS, k) && valid(v, state.tick + 120),
              ),
            ),
          }
        : undefined;
    const defaults = eventState({ ...p, events: undefined });
    const raw = p.events;
    const history = Array.isArray(raw?.history)
      ? raw.history
          .slice(-80)
          .filter(
            (e) =>
              e &&
              Number.isSafeInteger(e.id) &&
              e.id > 0 &&
              valid(e.created, state.tick) &&
              valid(e.expires, state.tick + EVENT_LIFETIME) &&
              state.tick - e.created < EVENT_LIFETIME &&
              (isChoiceEvent(e.kind) ||
                [
                  'accepted',
                  'rejected',
                  'withdrawn',
                  'person_lost',
                  'import_stopped',
                  'faction_entry',
                  'poland_partitioned',
                ].includes(e.kind)) &&
              (isChoiceEvent(e.kind) ||
                e.kind === 'faction_entry' ||
                e.kind === 'poland_partitioned' ||
                e.kind === 'person_lost' ||
                e.kind === 'import_stopped' ||
                (Number.isInteger(e.party) && valid(e.party!, 3))) &&
              (!e.status ||
                (isChoiceEvent(e.kind)
                  ? ['yes', 'no'].includes(e.status)
                  : e.status === 'acknowledged')),
          )
          .map((e) => {
            const r = e.refusal;
            const refusal =
              r &&
              Number.isFinite(r.affinity) &&
              Math.abs(r.affinity) <= 5 &&
              Number.isFinite(r.preference) &&
              Math.abs(r.preference) <= 5 &&
              valid(r.legitimacyLoss, 5)
                ? r
                : undefined;
            const crisis =
              isCrisisEvent(e.kind) ||
              e.kind === 'person_lost' ||
              e.kind === 'import_stopped' ||
              isWeeklyEvent(e.kind)
                ? {
                    stateId:
                      typeof e.crisis?.stateId === 'string' &&
                      regions.some(
                        (r) =>
                          r.id === e.crisis!.stateId &&
                          (r.controllerId === id || e.kind === 'person_lost'),
                      )
                        ? e.crisis?.stateId
                        : undefined,
                    exporterId:
                      e.kind === 'import_stopped' && nations.has(e.crisis?.exporterId ?? '')
                        ? e.crisis?.exporterId
                        : undefined,
                    resource: RESOURCE_TYPES.includes(e.crisis?.resource!)
                      ? e.crisis?.resource
                      : undefined,
                    personId:
                      Number.isInteger(e.crisis?.personId) && valid(e.crisis!.personId!, 4)
                        ? e.crisis?.personId
                        : undefined,
                    relief:
                      typeof e.crisis?.relief === 'number' && valid(e.crisis.relief, 1e9)
                        ? e.crisis.relief
                        : undefined,
                  }
                : undefined;
            return {
              ...e,
              automatic: e.automatic === true && !!e.status ? (true as const) : undefined,
              refusal,
              crisis,
              warCall:
                e.kind === 'subject_call' &&
                nations.has(e.warCall?.child ?? '') &&
                nations.has(e.warCall?.opponent ?? '')
                  ? e.warCall
                  : undefined,
            };
          })
      : [];
    const relations =
      Array.isArray(raw?.relations) && raw.relations.length === 6
        ? raw.relations.map((x, i) =>
            Number.isFinite(x) && x >= -5 && x <= 5 ? x : defaults.relations[i],
          )
        : defaults.relations;
    const lastProposal =
      Array.isArray(raw?.lastProposal) && raw.lastProposal.length === 4
        ? raw.lastProposal.map((x) => (valid(x, state.tick) ? x : -999))
        : defaults.lastProposal;
    (state.politics ??= {})[id] = {
      events: raw
        ? {
            history,
            relations,
            lastProposal,
            handledChoices: Array.isArray(raw.handledChoices)
              ? [...new Set(raw.handledChoices.filter(isChoiceEvent))]
              : undefined,
            nextId: Math.max(0, ...history.map((e) => e.id)) + 1,
          }
        : undefined,
      parliament,
      appointments: restoreAppointments(p.appointments, id, regions),
      weekly: restoreWeeklyMemory(p.weekly, state.tick),
      originVersion: p.originVersion === 1 ? 1 : undefined,
      origins:
        Array.isArray(p.origins) && p.origins.length === 4
          ? p.origins.map((origin) => (owned.has(origin) ? origin : ''))
          : undefined,
      regional: Object.keys(regional).length
        ? id === 'SOV' && p.popularity?.[0] === 100
          ? Object.fromEntries(
              Object.entries(regional).map(([key, value]) => [
                key,
                { ...value, popularity: [70, 10, 10, 10] },
              ]),
            )
          : regional
        : undefined,
      rulingBloc:
        typeof p.rulingBloc === 'number' && Number.isInteger(p.rulingBloc) && valid(p.rulingBloc, 3)
          ? p.rulingBloc
          : undefined,
      fascistOrigin: p.fascistOrigin && owned.has(p.fascistOrigin) ? p.fascistOrigin : undefined,
      power: p.power,
      parliamentAbolished: p.parliamentAbolished === true,
      legitimacy: p.legitimacy,
      ignoredAlerts: Array.isArray(p.ignoredAlerts)
        ? p.ignoredAlerts.slice(-80).flatMap((a) =>
            a &&
            ALERT_KINDS.includes(a.kind) &&
            valid(a.tick, state.tick) &&
            (a.resolved !== true || state.tick - a.tick < EVENT_LIFETIME)
              ? [
                  {
                    kind: a.kind,
                    tick: a.tick,
                    resolved: a.resolved === true ? (true as const) : undefined,
                  },
                ]
              : [],
          )
        : undefined,
      aiProposal:
        p.aiProposal &&
        Object.hasOwn(TRADE_LAWS, p.aiProposal.law) &&
        Number.isInteger(p.aiProposal.sponsor) &&
        valid(p.aiProposal.sponsor, 3) &&
        valid(p.aiProposal.created, state.tick) &&
        state.tick - p.aiProposal.created < EVENT_LIFETIME
          ? { law: p.aiProposal.law, sponsor: p.aiProposal.sponsor, created: p.aiProposal.created }
          : undefined,
      coalition: p.coalition.filter((x) => Number.isInteger(x) && valid(x, 3)),
      militancy: p.militancy,
      bill,
      warJustifications: Array.isArray(p.warJustifications)
        ? [...new Set(p.warJustifications.filter((target) => target !== id && nations.has(target)))]
        : undefined,
      result: p.result === '법안 통과' || p.result === '법안 부결' ? p.result : undefined,
      supportVersion: 1,
      popularity:
        (id === 'SOV' && p.popularity?.[0] === 100) ||
        (id === 'USA' && (p.popularity?.[0] || p.popularity?.[3]))
          ? initialPopularity(id)
          : p.supportVersion === 1 &&
              Array.isArray(p.popularity) &&
              p.popularity.length === 4 &&
              p.popularity.every((x) => valid(x, 100))
            ? p.popularity
            : initialPopularity(id),
    };
  }
}

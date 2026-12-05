import { ECONOMY_HISTORY_DAYS, restoreEconomicHistory } from './economy-history.ts';
import { restoreWeeklyModifiers } from './weekly-save.ts';
import { TAX_POLICIES } from './tax-policy.ts';
import { CRISIS_KINDS } from '../types/economy.ts';
import type { EconomyState } from '../types/economy';
import type { State } from '../types/world';

export function restoreEconomyDetails(
  e: EconomyState,
  tick: number,
  regions: readonly State[],
  nation: string,
) {
  const known = (id: string | undefined) =>
    regions.some((region) => region.id === id && region.controllerId === nation);
  const validTick = (value: number | undefined, maximum: number) =>
    typeof value === 'number' && Number.isSafeInteger(value) && value >= 0 && value <= maximum;
  const lastDay = Math.floor(tick / 4);
  const inflationHistory = Array.isArray(e.inflationHistory)
    ? e.inflationHistory
        .slice(-ECONOMY_HISTORY_DAYS)
        .filter(
          (point) =>
            point &&
            validTick(point.day, lastDay) &&
            point.day > lastDay - ECONOMY_HISTORY_DAYS &&
            Number.isFinite(point.rate) &&
            point.rate >= 0 &&
            point.rate <= 100,
        )
        .sort((a, b) => a.day - b.day)
    : [{ day: lastDay, rate: e.inflation }];
  const crises = Object.fromEntries(
    CRISIS_KINDS.flatMap((kind) => {
      const incident = e.crises?.[kind];
      if (
        !incident ||
        !validTick(incident.since, tick) ||
        (kind === 'strike' && !known(incident.stateId))
      )
        return [];
      return [
        [
          kind,
          {
            since: incident.since,
            stateId: kind === 'strike' ? incident.stateId : undefined,
            announced: incident.announced === true ? true : undefined,
          },
        ],
      ];
    }),
  );
  const stop = e.workStoppage;
  return {
    taxLevel: e.taxLevel && Object.hasOwn(TAX_POLICIES, e.taxLevel) ? e.taxLevel : ('STANDARD' as const),
    inflationHistory,
    history: restoreEconomicHistory(e.history, lastDay),
    financialCrisis: e.financialCrisis === true ? (true as const) : undefined,
    weeklyModifiers: restoreWeeklyModifiers(e.weeklyModifiers, tick),
    crises,
    rationingUntil: validTick(e.rationingUntil, tick + 120) ? e.rationingUntil : undefined,
    workStoppage: stop && validTick(stop.until, tick + 56) && known(stop.stateId) ? stop : undefined,
  };
}

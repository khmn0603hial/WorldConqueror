import { WEEKLY_EVENT_KINDS, isWeeklyEvent } from '../types/weekly-events.ts';
import type { WeeklyMemory, WeeklyModifier } from '../types/weekly-events';

export function restoreWeeklyMemory(
  value: WeeklyMemory | undefined,
  tick: number,
): WeeklyMemory | undefined {
  if (!value) return;
  const within = (v: unknown, max: number): v is number =>
    Number.isSafeInteger(v) && Number(v) >= 0 && Number(v) <= max;
  return {
    cooldowns: Object.fromEntries(
      WEEKLY_EVENT_KINDS.flatMap((kind) => {
        const limit = value.cooldowns?.[kind];
        return within(limit, tick + 480) ? [[kind, limit]] : [];
      }),
    ),
    deficitSince: within(value.deficitSince, tick) ? value.deficitSince : undefined,
    warSince: within(value.warSince, tick) ? value.warSince : undefined,
    decrees: within(value.decrees, 1000) ? value.decrees : undefined,
    decreeLockUntil: within(value.decreeLockUntil, tick + 240) ? value.decreeLockUntil : undefined,
    crashReviewAt: within(value.crashReviewAt, tick + 56) ? value.crashReviewAt : undefined,
    coalitionConflict: Array.isArray(value.coalitionConflict)
      ? [...new Set(value.coalitionConflict.filter((v) => within(v, 3)))]
      : undefined,
  };
}

export function restoreWeeklyModifiers(
  value: WeeklyModifier[] | undefined,
  tick: number,
): WeeklyModifier[] {
  if (!Array.isArray(value)) return [];
  const amount = (v: unknown) =>
    typeof v === 'number' && Number.isFinite(v) && Math.abs(v) <= 1 ? v : undefined;
  const seen = new Set<string>();
  return value.flatMap((entry) => {
    if (
      !entry ||
      !isWeeklyEvent(entry.kind) ||
      seen.has(entry.kind) ||
      !Number.isSafeInteger(entry.until) ||
      entry.until <= tick ||
      entry.until > tick + 120
    )
      return [];
    seen.add(entry.kind);
    return [
      {
        kind: entry.kind,
        until: entry.until,
        construction: amount(entry.construction),
        goods: amount(entry.goods),
        production: amount(entry.production),
        shortage: amount(entry.shortage),
      },
    ];
  });
}

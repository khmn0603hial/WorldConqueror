import { resolveGovernmentEvent } from '../engine/politics';
import { eventState } from '../engine/coalitions';
import { isChoiceEvent } from '../types/political-events';
import type { PoliticalEvent } from '../types/political-events';
import { weeklyBriefs } from '../data/weekly-events';
import { isWeeklyEvent } from '../types/weekly-events';
import type { UiContext } from './context';
import { autoAnswer, manualChoices } from './newspaper-auto';

export const autoScheduled = new WeakSet<PoliticalEvent>();
const attempted = new WeakSet<PoliticalEvent>();

export function scheduleAutoAnswers(ctx: UiContext, id: string, events: readonly PoliticalEvent[]) {
  const store = ctx.construction;
  const session = store.session;
  for (const event of events) {
    if (
      event.kind === 'subject_call' ||
      event.status ||
      !isChoiceEvent(event.kind) ||
      attempted.has(event) ||
      manualChoices.has(event)
    )
      continue;
    const politics = store.state.politics?.[id];
    if (
      !politics ||
      (!eventState(politics).handledChoices?.includes(event.kind) &&
        !events.some((entry) => entry.kind === event.kind && entry.id < event.id && !!entry.status))
    )
      continue;
    const answer = autoAnswer(id, event.kind);
    if (!answer || (answer === 'no' && isWeeklyEvent(event.kind) && !weeklyBriefs[event.kind].no))
      continue;
    attempted.add(event);
    autoScheduled.add(event);
    queueMicrotask(() => {
      if (store.session !== session || store.nationId !== id) return;
      autoScheduled.delete(event);
      const politics = store.state.politics?.[id];
      if (!politics || !eventState(politics).history.includes(event)) return;
      const next = resolveGovernmentEvent(store.state, id, event.id, answer, store.context);
      if (next === store.state) store.refresh();
      else {
        const updated = next.politics?.[id];
        if (!updated) return;
        const events = eventState(updated);
        const history = events.history.map((entry) =>
          entry.id === event.id ? { ...entry, automatic: true as const } : entry,
        );
        store.editGovernment(
          () => ({
            ...next,
            politics: { ...next.politics, [id]: { ...updated, events: { ...events, history } } },
          }),
          'automatic',
        );
      }
    });
  }
}

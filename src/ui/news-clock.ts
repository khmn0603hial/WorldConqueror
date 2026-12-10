import type { ConstructionStore } from '../store/construction-store';
import { isChoiceEvent, type PoliticalEvent } from '../types/political-events';
import { autoScheduled } from './auto-resolution';

type NewsPause = { session: number; nation: string | null; paused: boolean; seen: Set<number> };
const clocks = new WeakMap<ConstructionStore, NewsPause>();

function pendingChoices(store: ConstructionStore) {
  const nation = store.nationId;
  return (nation ? (store.state.politics?.[nation]?.events?.history ?? []) : []).filter(
    (event) => !event.status && isChoiceEvent(event.kind),
  );
}

export function updateNewsClock(store: ConstructionStore, events: readonly PoliticalEvent[]) {
  const session = store.session;
  const nation = store.nationId;
  let state = clocks.get(store);
  if (!state || state.session !== session || state.nation !== nation) {
    state = { session, nation, paused: false, seen: new Set() };
    clocks.set(store, state);
  }
  const current = state;
  const active = () =>
    clocks.get(store) === current && store.session === session && store.nationId === nation;
  if (store.running) current.paused = false;
  const pending = events.filter((event) => !event.status && isChoiceEvent(event.kind));
  if (current.paused && !pending.length) {
    current.paused = false;
    queueMicrotask(() => {
      if (active() && !store.running && !document.hidden && !pendingChoices(store).length)
        store.toggle();
    });
  }
  const urgent = pending.filter((event) => !current.seen.has(event.id) && !autoScheduled.has(event));
  const last = urgent.at(-1);
  if (!last) return;
  const ids = new Set(urgent.map((event) => event.id));
  for (const id of ids) current.seen.add(id);
  queueMicrotask(() => {
    if (
      active() &&
      store.running &&
      pendingChoices(store).some((event) => ids.has(event.id) && !autoScheduled.has(event))
    ) {
      current.paused = true;
      store.pause();
    }
  });
  return last;
}

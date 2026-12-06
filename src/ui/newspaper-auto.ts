import { escape } from './icons';
import { eventState } from '../engine/coalitions';
import type { PoliticalEvent } from '../types/political-events';
import type { UiContext } from './context';

export const manualChoices = new WeakSet<PoliticalEvent>();
const preferences = new Map<string, string | null>();
const keyFor = (id: string, kind: PoliticalEvent['kind']) => `iron-and-ink:auto-news:${id}:${kind}`;

function preference(id: string, kind: PoliticalEvent['kind']) {
  const key = keyFor(id, kind);
  if (!preferences.has(key)) {
    try {
      preferences.set(key, localStorage.getItem(key));
    } catch {
      preferences.set(key, null);
    }
  }
  return preferences.get(key) ?? null;
}

export const hasAutoPreference = (id: string, kind: PoliticalEvent['kind']) =>
  preference(id, kind) !== null;

export function autoAnswer(id: string, kind: PoliticalEvent['kind']) {
  const answer = preference(id, kind);
  return answer === 'yes' || answer === 'no' ? answer : undefined;
}

export function bindAutoNews(ctx: UiContext) {
  document.addEventListener('change', (event) => {
    const input = event.target as HTMLSelectElement;
    const id = ctx.construction.nationId;
    const kind = input.dataset.autoNews as PoliticalEvent['kind'] | undefined;
    if (!id || !kind || !['', 'yes', 'no'].includes(input.value)) return;
    const politics = ctx.construction.state.politics?.[id];
    const eventId = Number(input.closest<HTMLElement>('[data-current-event]')?.dataset.currentEvent);
    const current = politics && eventState(politics).history.find((entry) => entry.id === eventId);
    if (current) manualChoices.add(current);
    const key = keyFor(id, kind);
    preferences.set(key, input.value);
    try {
      localStorage.setItem(key, input.value);
    } catch {
      /* Session setting remains available. */
    }
    if (input.closest('#auto-news-settings')) ctx.construction.refresh();
  });
}

export function autoNewsControl(
  id: string,
  kind: PoliticalEvent['kind'],
  yesLabel: string,
  noLabel?: string,
) {
  const current = autoAnswer(id, kind);
  return `<label class="auto-news">앞으로 이 종류는 <select data-auto-news="${kind}">
    <option value="">직접 선택</option>
    <option value="yes" ${current === 'yes' ? 'selected' : ''}>자동 · ${escape(yesLabel)}</option>
    ${noLabel ? `<option value="no" ${current === 'no' ? 'selected' : ''}>자동 · ${escape(noLabel)}</option>` : ''}
  </select></label>`;
}

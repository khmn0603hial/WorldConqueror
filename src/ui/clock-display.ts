import type { ConstructionStore } from '../store/construction-store';
export function formatGameDate(hours: number) {
  const date = new Date(Date.UTC(1930, 0, 1) + hours * 3600_000);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getUTCFullYear()} · ${pad(date.getUTCMonth() + 1)} · ${pad(date.getUTCDate())} ${pad(date.getUTCHours())}:${pad(date.getUTCMinutes())}:${pad(date.getUTCSeconds())}`;
}
export function bindClockDisplay(store: ConstructionStore) {
  const root = document.querySelector<HTMLElement>('#game-date')!;
  let frame = 0;
  const update = () => {
    const text = formatGameDate(store.nationId ? store.displayHours : 0);
    if (root.textContent !== text) root.textContent = text;
    frame = store.running ? requestAnimationFrame(update) : 0;
  };
  store.subscribe(() => {
    if (!frame) update();
  });
  update();
}

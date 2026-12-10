import type { ConstructionStore } from '../store/construction-store';
export function formatGameDate(hours: number) {
  const date = new Date(Date.UTC(1930, 0, 1) + hours * 3600_000);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getUTCFullYear()} · ${pad(date.getUTCMonth() + 1)} · ${pad(date.getUTCDate())} ${pad(date.getUTCHours())}:${pad(date.getUTCMinutes())}:${pad(date.getUTCSeconds())}`;
}
export function bindClockDisplay(store: ConstructionStore, notify: (message: string) => void) {
  store.onClockError = (error) => {
    console.error(error);
    notify('시간 계산에 문제가 생겼습니다. 스페이스바로 다시 시도할 수 있습니다.');
  };
  const root = document.querySelector<HTMLElement>('#game-date')!;
  const time = document.createElement('span');
  time.className = 'clock-time';
  root.after(time);
  let frame = 0;
  const update = () => {
    const text = formatGameDate(store.nationId ? store.displayHours : 0);
    const main = text.slice(0, -9);
    if (root.textContent !== main) root.textContent = main;
    const hoursMinutes = text.slice(-8, -3);
    if (time.textContent !== hoursMinutes) time.textContent = hoursMinutes;
    frame = store.running ? requestAnimationFrame(update) : 0;
  };
  store.subscribe(() => {
    if (!frame) update();
  });
  update();
}

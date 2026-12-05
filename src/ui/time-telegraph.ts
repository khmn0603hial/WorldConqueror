import type { ConstructionStore } from '../store/construction-store';
export const TELEGRAPH_STEP_ANGLE = 37.5;
export const timeTelegraph = () => `<div class="clock-controls telegraph-controls">
  <div class="time-telegraph" role="group" aria-label="시간 속도 전령기">
    <div class="telegraph-scale">${[1, 2, 3, 4, 5].map((n) => `<button data-time-speed="${n}" aria-label="시간 ${n}단계" aria-pressed="${n === 3}">${n}</button>`).join('')}</div>
    <input id="time-speed" type="range" min="1" max="5" step="1" value="3" aria-label="시간 속도 레버 · 왼쪽 느리게 오른쪽 빠르게">
    <span class="telegraph-arm" aria-hidden="true"></span><span class="telegraph-pivot" aria-hidden="true"></span>
  </div><div class="telegraph-play"><button id="toggle-clock" disabled aria-label="건설 시간 재생">▶</button><button id="tick-once" disabled title="6시간 진행">+6h</button></div>
</div>`;

export function telegraphSpeed(dx: number, dy: number) {
  const angle = (Math.atan2(dx, Math.max(0, -dy)) * 180) / Math.PI;
  return Math.max(1, Math.min(5, Math.round(angle / TELEGRAPH_STEP_ANGLE) + 3));
}
export function bindTimeTelegraph(store: ConstructionStore) {
  const dial = document.querySelector<HTMLElement>('.time-telegraph')!;
  let pointer: number | null = null;
  const move = (event: PointerEvent) => {
    const box = dial.getBoundingClientRect();
    store.setSpeed(
      telegraphSpeed(event.clientX - box.left - box.width / 2, event.clientY - box.bottom + 9),
    );
  };
  dial.addEventListener('pointerdown', (event) => {
    if (!store.nationId || event.button !== 0) return;
    pointer = event.pointerId;
    dial.setPointerCapture(pointer);
    event.preventDefault();
    const button = (event.target as Element).closest<HTMLElement>('[data-time-speed]');
    if (button) store.setSpeed(Number(button.dataset.timeSpeed));
    else move(event);
  });
  dial.addEventListener('pointermove', (event) => {
    if (pointer === event.pointerId) move(event);
  });
  const release = (event: PointerEvent) => {
    if (pointer === event.pointerId) pointer = null;
  };
  dial.addEventListener('pointerup', release);
  dial.addEventListener('pointercancel', release);
  dial.addEventListener('lostpointercapture', release);
}

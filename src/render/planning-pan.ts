export function bindPlanningPan(
  surface: HTMLElement,
  pan: (dx: number, dy: number) => void,
  settle: () => void,
  options: AddEventListenerOptions,
) {
  let last: [number, number] | undefined;
  let panning = false;
  function stop() {
    last = undefined;
    if (panning) {
      panning = false;
      settle();
    }
  }
  surface.addEventListener(
    'pointerdown',
    (e) => {
      if (e.pointerType === 'mouse' && e.button !== 1 && (e.target as Element).closest('.front-editor'))
        last = [e.clientX, e.clientY];
    },
    { ...options, capture: true },
  );
  surface.addEventListener(
    'pointermove',
    (e) => {
      if (!last) return;
      const [x, y] = last;
      last = [e.clientX, e.clientY];
      if (e.buttons & 4) {
        panning = true;
        pan(e.clientX - x, e.clientY - y);
      } else if (panning) {
        panning = false;
        settle();
      }
    },
    options,
  );
  window.addEventListener('pointerup', stop, options);
  window.addEventListener('pointercancel', stop, options);
  window.addEventListener('blur', stop, options);
}

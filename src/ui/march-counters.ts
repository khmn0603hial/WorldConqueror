import type { AtlasApp } from '../app';
import type { Corps } from '../types/army';
import { travelTicks } from '../engine/manual-movement';
import { unitSupply } from '../engine/supply';
import { getShortestDeltaX } from '../utils/mapWrap';

export function bindMarchCounters(app: AtlasApp, parent: HTMLElement) {
  const store = app.ctx.construction;
  let animation = 0;
  return (units: readonly Corps[], pixelsPerDegree: number) => {
    cancelAnimationFrame(animation);
    if (!units.length) return;
    const markers = new Map(
      [...parent.querySelectorAll<HTMLElement>('[data-march]')].map((el) => [
        Number(el.dataset.march),
        el,
      ]),
    );
    const moving = units.flatMap((unit) => {
      const destination = unit.march?.path[0];
      if (!destination || unit.target) return [];
      const element = markers.get(unit.id);
      const from = store.context.profiles.get(unit.location)?.center;
      const to = store.context.profiles.get(destination)?.center;
      if (!element || !from || !to) return [];
      const rate = 0.35 + (0.65 * unitSupply(store.state, store.context, unit)) / 100;
      return [
        {
          element,
          progress: unit.march!.elapsed,
          rate,
          duration: travelTicks(store.context, unit, unit.location, destination),
          dx: getShortestDeltaX(from[0], to[0]) * pixelsPerDegree,
          dy: (from[1] - to[1]) * pixelsPerDegree,
        },
      ];
    });
    if (!moving.length) return;
    const tick = store.state.tick;
    function frame() {
      const fraction = Math.max(0, Math.min(1, store.displayHours / 6 - tick));
      for (const marker of moving) {
        const progress = Math.min(1, (marker.progress + fraction * marker.rate) / marker.duration);
        marker.element.style.translate = `${progress * marker.dx}px ${progress * marker.dy}px`;
      }
      if (store.running && !document.hidden) animation = requestAnimationFrame(frame);
    }
    frame();
  };
}

import { bindPlanningPan } from './planning-pan';
import { wheelPixels } from '../utils/wheel';
import type { Coordinate } from '../types';
import type { Camera } from './camera';

export function bindMapInput(
  canvas: HTMLCanvasElement,
  camera: Camera,
  callbacks: {
    move(): void;
    settle(): void;
    pick(x: number, y: number, maximum: boolean): void;
    hover(x: number, y: number): void;
    leave(): void;
  },
) {
  const pointers = new Map<number, Coordinate>();
  let selection: { id: number; x: number; y: number; moved: boolean } | null = null;
  let drag: { x: number; y: number; tx: number; ty: number; distance: number } | null = null;
  let pinch = 0,
    pendingHover = false,
    hover: Coordinate | null = null,
    settleTimer = 0;
  const signal = new AbortController();
  const options = { signal: signal.signal };
  const surface = canvas.parentElement!;
  bindPlanningPan(
    surface,
    (dx, dy) => {
      camera.tx += dx;
      camera.ty += dy;
      camera.clamp();
      callbacks.move();
    },
    callbacks.settle,
    options,
  );
  const onMap = (target: EventTarget | null) =>
    target === canvas || (target instanceof Element && !!target.closest('.front-editor'));
  surface.addEventListener(
    'wheel',
    (e) => {
      if (!onMap(e.target)) return;
      e.preventDefault();
      const rect = canvas.getBoundingClientRect();
      camera.zoom(
        Math.exp(-wheelPixels(e.deltaY, e.deltaMode, 60) * 0.002),
        e.clientX - rect.left,
        e.clientY - rect.top,
      );
      if (drag) {
        drag.tx = camera.tx;
        drag.ty = camera.ty;
        const point = [...pointers.values()][0];
        if (point) {
          drag.x = point[0];
          drag.y = point[1];
        }
      }
      callbacks.move();
      clearTimeout(settleTimer);
      settleTimer = window.setTimeout(callbacks.settle, 140);
    },
    { ...options, passive: false },
  );
  surface.addEventListener(
    'pointerdown',
    (e) => {
      if (!onMap(e.target) || (e.target !== canvas && e.button !== 1)) return;
      if (e.pointerType === 'mouse' && e.button === 0) {
        canvas.setPointerCapture(e.pointerId);
        selection = { id: e.pointerId, x: e.offsetX, y: e.offsetY, moved: false };
        hover = null;
        callbacks.leave();
        return;
      }
      if (e.pointerType === 'mouse' ? e.button !== 1 : e.button !== 0) return;
      e.preventDefault();
      canvas.setPointerCapture(e.pointerId);
      const rect = canvas.getBoundingClientRect();
      pointers.set(e.pointerId, [e.clientX - rect.left, e.clientY - rect.top]);
      hover = null;
      callbacks.leave();
      if (pointers.size === 2) {
        const [a, b] = [...pointers.values()];
        pinch = Math.hypot(a[0] - b[0], a[1] - b[1]);
        drag = null;
      } else
        drag = {
          x: e.clientX - rect.left,
          y: e.clientY - rect.top,
          tx: camera.tx,
          ty: camera.ty,
          distance: 0,
        };
      canvas.classList.add('dragging');
    },
    options,
  );
  canvas.addEventListener(
    'pointermove',
    (e) => {
      if (selection?.id === e.pointerId) {
        selection.moved ||= Math.hypot(e.offsetX - selection.x, e.offsetY - selection.y) >= 6;
        return;
      }
      if (pointers.has(e.pointerId)) pointers.set(e.pointerId, [e.offsetX, e.offsetY]);
      if (pointers.size === 2) {
        const [a, b] = [...pointers.values()],
          distance = Math.hypot(a[0] - b[0], a[1] - b[1]);
        if (pinch) camera.zoom(distance / pinch, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2);
        pinch = distance;
        callbacks.move();
        return;
      }
      if (drag) {
        const dx = e.offsetX - drag.x,
          dy = e.offsetY - drag.y;
        drag.distance += Math.hypot(dx, dy);
        camera.tx += dx;
        camera.ty += dy;
        drag.x = e.offsetX;
        drag.y = e.offsetY;
        camera.clamp();
        callbacks.move();
        return;
      }
      hover = [e.offsetX, e.offsetY];
      if (!pendingHover) {
        pendingHover = true;
        requestAnimationFrame(() => {
          pendingHover = false;
          if (hover && !drag) callbacks.hover(...hover);
        });
      }
    },
    options,
  );
  canvas.addEventListener(
    'auxclick',
    (e) => {
      if (e.button === 1) e.preventDefault();
    },
    options,
  );
  const release = (e: PointerEvent) => {
    if (selection?.id === e.pointerId) {
      if (e.type === 'pointerup' && e.button === 0 && !selection.moved)
        callbacks.pick(e.offsetX, e.offsetY, e.shiftKey);
      selection = null;
      return;
    }
    if (!pointers.has(e.pointerId)) return;
    if (e.type === 'pointerup' && e.button === 0 && drag && drag.distance < 6)
      callbacks.pick(e.offsetX, e.offsetY, e.shiftKey);
    pointers.delete(e.pointerId);
    pinch = 0;
    drag = null;
    if (pointers.size === 1) {
      const [x, y] = [...pointers.values()][0];
      drag = { x, y, tx: camera.tx, ty: camera.ty, distance: 7 };
    } else canvas.classList.remove('dragging');
    callbacks.settle();
  };
  canvas.addEventListener('pointerup', release, options);
  canvas.addEventListener('pointercancel', release, options);
  canvas.addEventListener(
    'pointerleave',
    () => {
      hover = null;
      callbacks.leave();
    },
    options,
  );
  return () => {
    signal.abort();
    clearTimeout(settleTimer);
  };
}

import { wheelPixels } from '../utils/wheel';

function connectRail(rail: HTMLElement, viewport: HTMLElement) {
  const thumb = rail.querySelector<HTMLElement>('.scroll-thumb')!;
  const abort = new AbortController(),
    options = { signal: abort.signal };
  let drag: { y: number; top: number } | null = null;
  const extent = () => Math.max(0, viewport.scrollHeight - viewport.clientHeight);
  const travel = () => Math.max(1, rail.clientHeight - thumb.offsetHeight);
  const update = () => {
    const maximum = extent();
    thumb.style.transform = `translateY(${maximum ? (viewport.scrollTop / maximum) * travel() : 0}px)`;
    rail.setAttribute('aria-valuemax', String(Math.round(maximum)));
    rail.setAttribute('aria-valuenow', String(Math.round(viewport.scrollTop)));
    rail.setAttribute('aria-disabled', String(maximum <= 0));
  };
  rail.addEventListener(
    'pointerdown',
    (event) => {
      if (event.button !== 0 || !extent()) return;
      event.preventDefault();
      event.stopPropagation();
      rail.focus();
      rail.setPointerCapture(event.pointerId);
      if (event.target !== thumb) {
        viewport.scrollTop =
          ((event.clientY - rail.getBoundingClientRect().top - thumb.offsetHeight / 2) / travel()) *
          extent();
      }
      drag = { y: event.clientY, top: viewport.scrollTop };
      rail.classList.add('is-dragging');
      update();
    },
    options,
  );
  rail.addEventListener(
    'pointermove',
    (event) => {
      if (!drag) return;
      viewport.scrollTop = drag.top + ((event.clientY - drag.y) / travel()) * extent();
      update();
    },
    options,
  );
  const release = () => {
    drag = null;
    rail.classList.remove('is-dragging');
  };
  rail.addEventListener('pointerup', release, options);
  rail.addEventListener('pointercancel', release, options);
  rail.addEventListener('lostpointercapture', release, options);
  rail.addEventListener(
    'wheel',
    (event) => {
      event.preventDefault();
      event.stopPropagation();
      viewport.scrollTop += wheelPixels(event.deltaY, event.deltaMode, 36);
      update();
    },
    { ...options, passive: false },
  );
  rail.addEventListener(
    'keydown',
    (event) => {
      const deltas: Record<string, number> = {
        ArrowDown: 28,
        ArrowUp: -28,
        PageDown: viewport.clientHeight * 0.8,
        PageUp: -viewport.clientHeight * 0.8,
      };
      if (event.key in deltas) viewport.scrollTop += deltas[event.key];
      else if (event.key === 'Home') viewport.scrollTop = 0;
      else if (event.key === 'End') viewport.scrollTop = extent();
      else return;
      event.preventDefault();
      event.stopPropagation();
      update();
    },
    options,
  );
  viewport.addEventListener('scroll', update, options);
  const resize = new ResizeObserver(update);
  resize.observe(viewport);
  resize.observe(rail);
  const mutation = new MutationObserver(update);
  mutation.observe(viewport, { childList: true, subtree: true });
  update();
  return () => {
    abort.abort();
    resize.disconnect();
    mutation.disconnect();
  };
}

export function bindScrollRails() {
  const connected = new Map<HTMLElement, () => void>();
  let pending = false;
  const scan = () => {
    pending = false;
    for (const [rail, cleanup] of connected)
      if (!rail.isConnected) {
        cleanup();
        connected.delete(rail);
      }
    document.querySelectorAll<HTMLElement>('[data-scroll-for]').forEach((rail) => {
      if (connected.has(rail)) return;
      const viewport = document.getElementById(rail.dataset.scrollFor!);
      if (viewport) connected.set(rail, connectRail(rail, viewport));
    });
  };
  const observer = new MutationObserver(() => {
    if (!pending) {
      pending = true;
      requestAnimationFrame(scan);
    }
  });
  observer.observe(document.querySelector('#app')!, { childList: true, subtree: true });
  scan();
}
export function scrollRail(id: string, label: string) {
  return `<div class="scroll-rail" data-scroll-for="${id}" role="scrollbar" aria-label="${label}" aria-controls="${id}" aria-orientation="vertical" aria-valuemin="0" aria-valuemax="0" aria-valuenow="0" tabindex="0"><span class="scroll-thumb"></span></div>`;
}

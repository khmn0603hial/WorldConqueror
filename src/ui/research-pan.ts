export function bindResearchPan(viewport: HTMLElement) {
  let start: { id: number; x: number; y: number; left: number; top: number } | undefined;
  let moved = false;
  viewport.addEventListener('pointerdown', (event) => {
    if (event.button !== 0 || event.pointerType === 'touch') return;
    moved = false;
    start = {
      id: event.pointerId,
      x: event.clientX,
      y: event.clientY,
      left: viewport.scrollLeft,
      top: viewport.scrollTop,
    };
  });
  window.addEventListener('pointermove', (event) => {
    if (!start || event.pointerId !== start.id) return;
    const x = event.clientX - start.x,
      y = event.clientY - start.y;
    if (!moved && Math.hypot(x, y) < 5) return;
    if (!moved) viewport.setPointerCapture(start.id);
    moved = true;
    viewport.classList.add('is-panning');
    viewport.scrollLeft = start.left - x;
    viewport.scrollTop = start.top - y;
  });
  const end = () => {
    start = undefined;
    viewport.classList.remove('is-panning');
  };
  window.addEventListener('pointerup', end);
  window.addEventListener('pointercancel', end);
  viewport.addEventListener('lostpointercapture', end);
  viewport.addEventListener(
    'click',
    (event) => {
      if (moved && event.detail) {
        event.preventDefault();
        event.stopPropagation();
      }
      moved = false;
    },
    true,
  );
  viewport.addEventListener('dragstart', (event) => event.preventDefault());
}

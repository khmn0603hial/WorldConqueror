let stack = 0;
export function raiseNewspaper(root: HTMLElement) {
  root.style.zIndex = String(++stack);
}
export function bindNewspaperDrag(root: HTMLElement, offset: number) {
  let x = offset;
  let y = offset;
  root.style.setProperty('--newspaper-x', `${x}px`);
  root.style.setProperty('--newspaper-y', `${y}px`);
  raiseNewspaper(root);
  let drag: { id: number; startX: number; startY: number; x: number; y: number } | undefined;

  const move = (nextX: number, nextY: number) => {
    const title = root.querySelector('.newspaper-masthead');
    if (root.hidden || !title) return;
    const bounds = root.getBoundingClientRect();
    const header = title.getBoundingClientRect();
    const left = bounds.left - x;
    const top = header.top - y;
    // Keep the title reachable when the newspaper is larger than the viewport.
    x = Math.max(
      8 - left,
      Math.min(innerWidth - 8 - Math.min(bounds.width, innerWidth - 16) - left, nextX),
    );
    y = Math.max(8 - top, Math.min(innerHeight - 8 - header.height - top, nextY));
    root.style.setProperty('--newspaper-x', `${x}px`);
    root.style.setProperty('--newspaper-y', `${y}px`);
  };

  root.addEventListener('pointerdown', (event) => {
    if (event.button !== 0) return;
    raiseNewspaper(root);
    if (!(event.target as Element).closest('.newspaper-masthead')) return;
    drag = { id: event.pointerId, startX: event.clientX, startY: event.clientY, x, y };
    root.setPointerCapture(event.pointerId);
    root.classList.add('dragging');
    event.preventDefault();
  });
  root.addEventListener('pointermove', (event) => {
    if (drag?.id !== event.pointerId) return;
    move(drag.x + event.clientX - drag.startX, drag.y + event.clientY - drag.startY);
  });
  root.addEventListener('lostpointercapture', () => {
    drag = undefined;
    root.classList.remove('dragging');
  });
  move(x, y);
}

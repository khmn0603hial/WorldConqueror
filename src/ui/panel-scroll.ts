import { wheelPixels } from '../utils/wheel';
export function bindPanelScroll() {
  document.addEventListener(
    'wheel',
    (event) => {
      let target = (event.target as Element).closest<HTMLElement>('.left-panel');
      if (!target) return;
      let node = event.target as HTMLElement;
      while (node && node !== target.parentElement) {
        if (
          node.scrollHeight > node.clientHeight + 1 &&
          ['auto', 'scroll'].includes(getComputedStyle(node).overflowY)
        ) {
          const delta = wheelPixels(event.deltaY, event.deltaMode, 36);
          // Consume at the boundary, preventing an unexpected jump to an ancestor or the map.
          event.preventDefault();
          node.scrollTop += delta;
          return;
        }
        node = node.parentElement!;
      }
    },
    { passive: false },
  );
}

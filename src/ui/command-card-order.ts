import type { ConstructionStore } from '../store/construction-store';
import { reorderCorps } from '../engine/army-groups';

export function bindCommandCardOrder(bar: HTMLElement, store: ConstructionStore) {
  let drag: { id: number; nation: string; session: number } | undefined;
  let highlight: HTMLElement | undefined;
  const clear = () => {
    highlight?.removeAttribute('data-card-drop');
    highlight = undefined;
  };
  const target = (event: DragEvent) => {
    if (!drag || drag.session !== store.session || drag.nation !== store.nationId) return;
    const card = (event.target as Element).closest<HTMLElement>('[data-corps-card]');
    const id = Number(card?.dataset.corpsCard);
    if (card && id && id !== drag.id)
      return {
        card,
        id,
        after: event.clientX > card.getBoundingClientRect().left + card.offsetWidth / 2,
      };
  };
  bar.addEventListener('dragstart', (event) => {
    const button = (event.target as Element).closest<HTMLElement>('[data-focus-command][draggable]');
    const id = Number(button?.dataset.focusCommand);
    if (!id || !store.nationId || !event.dataTransfer) return;
    drag = { id, nation: store.nationId, session: store.session };
    event.dataTransfer.effectAllowed = 'move';
    event.dataTransfer.setData('text/plain', String(id));
  });
  bar.addEventListener('dragover', (event) => {
    const over = target(event);
    if (!over) return clear();
    event.preventDefault();
    if (event.dataTransfer) event.dataTransfer.dropEffect = 'move';
    if (highlight !== over.card) clear();
    highlight = over.card;
    highlight.dataset.cardDrop = over.after ? 'after' : 'before';
  });
  bar.addEventListener('drop', (event) => {
    const over = target(event);
    const source = drag;
    clear();
    drag = undefined;
    if (!over || !source) return;
    event.preventDefault();
    store.editGovernment((state) => {
      if (!state.army) return state;
      const army = reorderCorps(state.army, source.nation, source.id, over.id, over.after);
      return army === state.army ? state : { ...state, army };
    }, 'automatic');
  });
  bar.addEventListener('dragend', () => {
    clear();
    drag = undefined;
  });
  bar.addEventListener('dragleave', (event) => {
    if (!bar.contains(event.relatedTarget as Node | null)) clear();
  });
}

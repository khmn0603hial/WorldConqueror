import { icon } from './icons';
export function bindIconHints() {
  const hint = document.createElement('div');
  hint.id = 'icon-hint';
  hint.hidden = true;
  hint.setAttribute('role', 'tooltip');
  document.body.append(hint);
  let timer = 0;
  const hide = () => {
    clearTimeout(timer);
    hint.hidden = true;
  };
  const show = (target: Element | null) => {
    const item = target?.closest<HTMLElement>(
      '[data-hint],button[title],.pie-meta [title],.factory-slot[title],.pie-small-legend [title]',
    );
    if (!item) return;
    hide();
    const text = item.dataset.hint ?? item.title;
    if (!text) return;
    item.dataset.hint = text;
    item.removeAttribute('title');
    timer = window.setTimeout(() => {
      hint.replaceChildren();
      const symbol = document.createElement('span');
      symbol.className = 'hint-icon';
      symbol.innerHTML = item.querySelector('svg')?.outerHTML ?? icon(item.dataset.hintIcon ?? 'help');
      const description = document.createElement('span');
      description.textContent = text;
      hint.append(symbol, description);
      hint.hidden = false;
      const r = item.getBoundingClientRect();
      hint.style.left = `${Math.max(8, Math.min(innerWidth - hint.offsetWidth - 8, r.left))}px`;
      hint.style.top = `${Math.max(8, Math.min(innerHeight - hint.offsetHeight - 8, r.bottom + 7))}px`;
    }, 180);
  };
  document.addEventListener('pointerover', (e) => show(e.target as Element));
  document.addEventListener('pointerout', hide);
  document.addEventListener('focusin', (e) => show(e.target as Element));
  document.addEventListener('focusout', hide);
  document.addEventListener('pointerdown', hide);
  document.addEventListener('contextmenu', hide);
  document.addEventListener('wheel', hide, { passive: true });
}

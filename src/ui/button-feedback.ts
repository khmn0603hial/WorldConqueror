import { constructionClick } from './sound';

/** Brief tactile feedback also survives a quick click on ordinary command buttons. */
export function bindButtonFeedback() {
  let active: HTMLButtonElement | null = null,
    timer = 0;
  const clear = () => {
    active?.classList.remove('is-pressed');
    active = null;
  };
  const press = (target: EventTarget | null) => {
    clearTimeout(timer);
    clear();
    const button = (target as Element | null)?.closest<HTMLButtonElement>('button');
    if (!button || button.disabled) return;
    active = button;
    button.classList.add('is-pressed');
  };
  document.addEventListener(
    'click',
    (event) => {
      const button = (event.target as Element | null)?.closest<HTMLButtonElement>('button');
      if (button && !button.disabled) constructionClick();
    },
    true,
  );
  document.addEventListener('pointerdown', (event) => {
    if (event.button === 0) press(event.target);
  });
  document.addEventListener('pointerup', () => {
    timer = window.setTimeout(clear, 130);
  });
  document.addEventListener('pointercancel', clear);
  document.addEventListener('keydown', (event) => {
    if ([' ', 'Enter'].includes(event.key) && !event.repeat) press(event.target);
  });
  document.addEventListener('keyup', (event) => {
    if ([' ', 'Enter'].includes(event.key)) timer = window.setTimeout(clear, 130);
  });
  window.addEventListener('blur', clear);
}

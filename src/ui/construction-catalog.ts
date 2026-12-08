import { icon } from './icons';
import { scrollRail } from './scroll-rails';

export const constructionCatalog = () => `
  <aside id="construction-catalog-popout" class="construction-catalog-box panel" aria-label="건설 종류" hidden>
    <header class="book-section-title">${icon('city')}<b>건설 종류</b><button id="close-building-catalog" aria-label="건설 종류 닫기">${icon('close')}</button></header>
    <button data-start-rail class="rail-construction-button">▰ 철도 건설</button>
    <div class="scroll-region catalog-scroll-region"><div id="building-catalog" class="rail-viewport"></div>${scrollRail('building-catalog', '건물 목록 스크롤')}</div>
  </aside>`;

export function setConstructionCatalog(open: boolean, restoreFocus = false) {
  const panel = document.querySelector<HTMLElement>('.left-panel')!;
  const catalog = document.querySelector<HTMLElement>('#construction-catalog-popout')!;
  const toggle = document.querySelector<HTMLButtonElement>('#toggle-building-catalog');
  if (open && !toggle) return;
  catalog.hidden = !open;
  toggle?.setAttribute('aria-expanded', String(open));
  if (open) catalog.style.setProperty('--binder-right', `${panel.offsetLeft + panel.offsetWidth}px`);
  if (restoreFocus) toggle?.focus();
}

export function bindConstructionCatalog() {
  const panel = document.querySelector<HTMLElement>('.left-panel')!;
  const catalog = document.querySelector<HTMLElement>('#construction-catalog-popout')!;
  document.addEventListener('click', (event) => {
    const button = (event.target as Element).closest('button');
    if (button?.id === 'toggle-building-catalog') setConstructionCatalog(catalog.hidden);
    if (button?.id === 'close-building-catalog') setConstructionCatalog(false, true);
  });
  new ResizeObserver(() => {
    if (!catalog.hidden) setConstructionCatalog(true);
  }).observe(panel);
}

export function animateFeatureTab() {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const panel = document.querySelector<HTMLElement>('#territory-list');
  if (!panel) return;
  for (const effect of panel.getAnimations()) effect.cancel();
  panel.animate(
    [
      { opacity: 0.5, transform: 'translateX(-10px)' },
      { opacity: 1, transform: 'none' },
    ],
    { duration: 180, easing: 'ease-out' },
  );
}

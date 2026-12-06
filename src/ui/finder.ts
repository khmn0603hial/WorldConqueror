import type { UiContext } from './context';
import { escape, icon } from './icons';
import { playing } from './context';
export function renderFinder(ctx: UiContext) {
  const root = document.querySelector<HTMLElement>('#territory-finder')!;
  root.hidden = !playing(ctx);
  const input = root.querySelector<HTMLInputElement>('input');
  if (!input) return;
  const q = input.value.trim().toLocaleLowerCase();
  const nation = ctx.ui.game.playerCountryId;
  const states = (ctx.index.countryStates.get(nation!) ?? []).filter((s) =>
    s.name.toLocaleLowerCase().includes(q),
  );
  const cities = (ctx.index.countryCities.get(nation!) ?? []).filter((c) =>
    `${c.name} ${c.searchAlias ?? ''}`.toLocaleLowerCase().includes(q),
  );
  root.querySelector('#finder-results')!.innerHTML =
    [
      ...states
        .slice(0, 15)
        .map(
          (s) => `<button data-state="${s.id}">${icon('layers')}<span>${escape(s.name)}</span></button>`,
        ),
      ...cities
        .slice(0, 15)
        .map(
          (c) => `<button data-city="${c.id}">${icon('city')}<span>${escape(c.name)}</span></button>`,
        ),
    ].join('') || '<small>검색 결과 없음</small>';
}

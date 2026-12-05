import type { WeaponCategory } from '../types/research';

export function equipmentSilhouette(category: WeaponCategory, level: number, color: string) {
  const step = level - 1;
  const designs: Record<WeaponCategory, string> = {
    INFANTRY_EQ: `<path d="M3 16h${16 + step}l3-3h${8 + step}v2h8v2H23l-4 6h-5l1-5H8l-3 3H2z"/>`,
    ARTILLERY: `<circle cx="18" cy="22" r="5"/><circle cx="32" cy="22" r="5"/><path d="M15 19l5-7 8 2 ${16 + step} -7 1 3-20 10H15z"/>`,
    SUPPORT_EQ: `<rect x="8" y="13" width="${21 + step}" height="13" rx="2"/><path d="M13 13V9h7v4M30 14l${step} -10" stroke="currentColor" stroke-width="2"/><rect x="12" y="17" width="4" height="5" fill="#ead7ab"/>`,
    ARMOR: `<rect x="4" y="18" width="${25 + step}" height="9" rx="4"/><path d="M7 18l5-6h15l4 6zM18 12l2-4h9l3 5h${7 + step}v2H29z"/>`,
    FIGHTER: `<path d="M3 16l${13 + step} -1L27 4h4l-2 11 15 1v2l-15 1 2 11h-4l-${10 + step} -11-13-1z"/>`,
    BOMBER: `<path d="M3 15l15-2 ${7 + step} -9h5l-2 9 15 1v5l-15 1 2 9h-5l-${7 + step} -9-15-2z"/><rect x="28" y="8" width="6" height="17" rx="2"/>`,
  };
  return `<svg viewBox="0 0 55 32" class="research-silhouette" aria-hidden="true" fill="currentColor" style="color:${color}">${designs[category]}</svg>`;
}

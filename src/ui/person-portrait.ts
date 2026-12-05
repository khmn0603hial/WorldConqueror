import type { PersonRole } from '../types/characters';
export function portrait(seed: number, role: PersonRole) {
  const vari = (n: number) => Math.floor(seed / n);
  const jackets = ['#423e53', '#3d5748', '#344a62', '#724c43', '#535044'];
  const skin = ['#d7a67e', '#bf8d6e', '#e6be9b', '#a57659'][vari(3) % 4];
  const hair = ['#302723', '#534030', '#786450', '#26312b'][vari(5) % 4];
  const w = 11 + (seed % 4);
  const hat = role === 'military' ? 2 : vari(7) % 2;
  const specs = vari(11) % 3;
  const beard = vari(13) % 4;
  return `<svg class="person-portrait" viewBox="0 0 64 76" role="img" aria-label="인물 초상">
    <rect width="64" height="76" rx="2" fill="${['#958874', '#849a96', '#ae9a80'][seed % 3]}"/>
    <path d="M5 76v-9q6-12 21-14h12q15 2 21 14v9" fill="${role === 'military' ? '#4c5140' : jackets[seed % jackets.length]}"/>
    <path d="M24 53h16l-8 18z" fill="#e6d8b8"/><path d="M30 57h4l1 10-3 6-3-6z" fill="#6b3229"/>
    <rect x="27" y="43" width="10" height="14" rx="3" fill="${skin}"/>
    <ellipse cx="32" cy="35" rx="${w}" ry="18" fill="${skin}"/>
    <path d="M${32 - w} 33Q12 8 37 17q12 0 9 15l-6-9q-10 4-17 2z" fill="${hair}"/>
    ${hat === 1 ? `<path d="M13 27q7-5 9-17h21l5 13 5 5z" fill="#3c3d35"/><path d="M20 21h27" stroke="#a99162" stroke-width="2"/>` : ''}
    ${hat === 2 ? `<path d="M14 24q14-18 35-8l2 9-8 4H17z" fill="#4c5140"/><path d="M18 23h33" stroke="#b1a474" stroke-width="2"/>` : ''}
    <path d="M24 34h4m8 0h4" stroke="#302723" stroke-width="2" stroke-linecap="round"/>
    ${specs === 1 ? '<path d="M20 30h11v8H20zm13 0h11v8H33zm-2 3h2" fill="none" stroke="#433927"/>' : specs === 2 ? '<circle cx="25" cy="34" r="5" fill="none" stroke="#433927"/><circle cx="39" cy="34" r="5" fill="none" stroke="#433927"/><path d="M30 34h4" stroke="#433927"/>' : ''}
    ${beard === 1 ? `<path d="M24 44q5-7 8-2 5-5 8 2-4 3-8 0-4 2-8 0" fill="${hair}"/>` : beard > 1 ? `<path d="M${32 - w} 40q3 9 11 6 8 3 11-6l-2 8-9 6-9-6z" fill="${hair}"/>` : '<path d="M28 44h8" stroke="#804b3e" stroke-linecap="round"/>'}
    ${hat === 2 ? '<path d="M13 63l8-5m22 0 8 5" stroke="#c0a755" stroke-width="3"/>' : ''}
  </svg>`;
}

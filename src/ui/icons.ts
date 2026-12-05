const icons: Record<string, string> = {
  anchor:
    '<circle cx="12" cy="5" r="2"/><path d="M12 7v14M4 13v2a8 6 0 0 0 16 0v-2M2 15l2-2 2 2m12 0 2-2 2 2M8 9h8"/>',
  resources: '<path d="m12 3 9 5v9l-9 5-9-5V8Zm-9 5 9 5 9-5M12 13v9"/>',
  currency: '<circle cx="12" cy="12" r="9"/><path d="M15 7H9v5h6v5H9m3-12v14"/>',
  steel: '<path d="m3 8 13-4 5 4-13 4Zm0 0v9l5 4 13-4V8M8 12v9"/>',
  oil: '<path d="M12 2C10 7 5 11 5 15a7 7 0 0 0 14 0c0-4-5-8-7-13Z"/>',
  rare_metals: '<path d="m12 2 9 8-9 12-9-12Zm-9 8h18M12 2l-4 8 4 12 4-12Z"/>',
  rations: '<path d="M12 22V3m0 6L6 5v5l6 4 6-4V5Zm0 9-6-4v5l6 3 6-3v-5"/>',
  lever: '<path d="M3 20h18M12 20V9m0 0 6-5"/><circle cx="19" cy="3" r="2"/>',

  speed: '<circle cx="12" cy="12" r="9"/><path d="M12 6v6l4 2"/>',
  compass: '<path d="m12 2 3 7 7 3-7 3-3 7-3-7-7-3 7-3Z"/><circle cx="12" cy="12" r="2"/>',
  search: '<circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 5 5"/>',
  globe:
    '<circle cx="12" cy="12" r="9"/><ellipse cx="12" cy="12" rx="4" ry="9"/><path d="M3 12h18M5 7h14M5 17h14"/>',
  layers: '<path d="m12 3 10 6-10 6L2 9Zm-9 11 9 5 9-5M3 18l9 5 9-5"/>',
  city: '<path d="M3 21V9h6V3h7v10h5v8ZM6 12v2m0 3v1m6-12v2m0 3v2m0 3v2m7-2v2"/>',
  target:
    '<circle cx="12" cy="12" r="7"/><circle cx="12" cy="12" r="2"/><path d="M12 1v4m0 14v4M1 12h4m14 0h4"/>',
  flag: '<path d="M5 22V3m0 1c5-4 9 4 15 0v10c-6 4-10-4-15 0"/>',
  help: '<circle cx="12" cy="12" r="9"/><path d="M9 9a3 3 0 0 1 6 0c0 2-3 2-3 4m0 3v1"/>',
  close: '<path d="m6 6 12 12M6 18 18 6"/>',
  pause: '<path d="M8 5v14M16 5v14"/>',
  research: '<path d="M9 3h6m-5 0v7L4 20q-.5 1 1 1h14q1.5 0 1-1l-6-10V3M7 15h10"/>',
  person: '<circle cx="12" cy="7" r="4"/><path d="M4 22v-3a8 8 0 0 1 16 0v3M3 22h18"/>',
  warehouse: '<path d="M3 21V9l9-6 9 6v12H3Zm4 0V11h10v10M7 15h10M7 18h10"/>',
  book: '<path d="M12 5c-3-2-6-2-10-1v16c4-1 7-1 10 1 3-2 6-2 10-1V4c-4-1-7-1-10 1Zm0 0v16"/>',
  chevron: '<path d="m6 9 6 6 6-6"/>',
  panels: '<rect x="3" y="4" width="18" height="16" rx="1"/><path d="M8 4v16m8-16v16"/>',
};
export const icon = (name: string) =>
  `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${icons[name] ?? icons.compass}</svg>`;
export const number = (value: number) => value.toLocaleString('ko-KR');
export const escape = (s: string) =>
  s.replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!,
  );

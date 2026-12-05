import type { BuildingType } from '../types/construction';
export const BUILDING_VISUALS: Record<BuildingType, { color: string; short: string; path: string }> = {
  CIVILIAN_COMPLEX: {
    color: '#70a77a',
    short: '민간',
    path: 'M3 21V10l6 3V8l6 4V5h5v16ZM6 16h2m3 0h2m3 0h2',
  },
  MILITARY_ARSENAL: {
    color: '#cf7665',
    short: '군수',
    path: 'm4 4 16 16M20 4 4 20M2 6l4-4m12 20 4-4M18 2l4 4M2 18l4 4',
  },
  SHIPYARD: { color: '#6c91a5', short: '조선', path: 'M2 14h20l-4 6H6Zm5 0V6h10v8M12 6V3' },
  FARM: { color: '#789451', short: '농지', path: 'M12 22V3m0 8L5 6v5l7 5 7-5V6Zm0 10-7-5m7 5 7-5' },
  HEAVY_SMELTER: { color: '#91a0aa', short: '제련', path: 'M4 21V10h11v11M7 10V3h4v7m4 5h5v6M7 16h4' },
  SYNTHETIC_PLANT: {
    color: '#659fb9',
    short: '정유',
    path: 'M5 7h14v13H5ZM5 7c0-6 14-6 14 0M8 11h8m-8 4h8',
  },
  POWER_STATION: { color: '#d3bc71', short: '발전', path: 'm14 2-9 12h7l-2 8 9-12h-7Z' },
  SUPPLY_DEPOT: { color: '#b68bc4', short: '보급', path: 'm3 7 9-4 9 4v13H3Zm0 0 9 4 9-4M12 11v9' },
  INFRASTRUCTURE: { color: '#b8b898', short: '기반', path: 'M6 22 9 2m6 0 3 20M12 3v3m0 3v3m0 3v4' },
  FORTIFICATIONS: {
    color: '#9ea890',
    short: '요새',
    path: 'M3 21V9h5v4h8V9h5v12ZM6 9V5h12v4M10 21v-5h4v5',
  },
  FLAK_BATTERY: { color: '#a7b497', short: '대공', path: 'm5 17 13-13m-9 4 7 7M3 21h18M6 21l3-6h6l3 6' },
  AIRBASE: { color: '#89b1c0', short: '비행장', path: 'M12 2v20M3 15l9-6 9 6M7 21l5-4 5 4' },
  RADAR_TOWER: {
    color: '#83ba9b',
    short: '레이더',
    path: 'M12 12 4 4a11 11 0 0 0 16 0ZM12 12v9M7 21h10M15 2l-3 10',
  },
  NAVAL_PORT: {
    color: '#8aa9cb',
    short: '항만',
    path: 'M12 6v15M5 12H2c0 12 20 12 20 0h-3M6 9h12M12 2a2 2 0 1 0 0 4 2 2 0 1 0 0-4',
  },
};
export function buildingIcon(type: BuildingType) {
  return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true"><path d="${BUILDING_VISUALS[type].path}"/></svg>`;
}

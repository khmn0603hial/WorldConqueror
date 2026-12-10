import type { ResourceAmounts, ResourceType, TradeLaw } from '../types/resources';
export const RESOURCE_TYPES: ResourceType[] = ['STEEL', 'OIL', 'RARE_METALS', 'RATIONS'];
export const RESOURCE_VISUALS: Record<ResourceType, { name: string; symbol: string; color: string }> = {
  STEEL: { name: '철강', symbol: '▰', color: '#aebfc8' },
  OIL: { name: '석유', symbol: '◆', color: '#cbb17d' },
  RARE_METALS: { name: '희토류', symbol: '✧', color: '#bca0cc' },
  RATIONS: { name: '식량', symbol: '🌾', color: '#a6c683' },
};
export const TRADE_LAWS: Record<
  TradeLaw,
  { name: string; exportShare: number; construction: number; production: number }
> = {
  FREE_TRADE: { name: '자유 무역', exportShare: 0.5, construction: 0.15, production: 0.1 },
  LIMITED_EXPORTS: { name: '수출 제한', exportShare: 0.25, construction: 0.05, production: 0.05 },
  CLOSED_ECONOMY: { name: '폐쇄 경제', exportShare: 0, construction: 0, production: 0 },
};
export const emptyResources = (): ResourceAmounts => ({ STEEL: 0, OIL: 0, RARE_METALS: 0, RATIONS: 0 });

export const FOOD_IMPORT_MULTIPLIER = 30;
export const TRADE_PRICE = { units: 8, civilianFactories: 2, currencyPerDay: 0.5 };
export const BASE_FOOD_OUTPUT = 4.8;

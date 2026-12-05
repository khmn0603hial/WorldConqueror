import type { EconomyLaw } from './economy';
import type { TradeLaw } from './resources';
export type Bill = ({ category: 'economy'; law: EconomyLaw } | { category: 'trade'; law: TradeLaw }) & {
  ticks: number;
  lobby: number;
};
export interface PoliticsState {
  power: number;
  parliamentAbolished?: boolean;
  legitimacy: number;
  coalition: number[];
  militancy: number[];
  supportVersion?: 1;
  popularity?: number[];
  rulingBloc?: number;
  fascistOrigin?: string;
  origins?: string[];
  originVersion?: 1;
  regional?: Record<string, { popularity: number[]; risk: number; lastAction?: number }>;
  bill?: Bill;
  result?: string;
}

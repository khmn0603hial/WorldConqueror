import type { IgnoredAlert, PoliticalEvents } from './political-events';
import type { ConcessionType, Parliament } from './parliament';
import type { EconomyLaw, TaxLevel } from './economy';
import type { TradeLaw } from './resources';
type BillTarget =
  | { category: 'economy'; law: EconomyLaw }
  | { category: 'trade'; law: TradeLaw }
  | { category: 'tax'; law: TaxLevel }
  | { category: 'security'; law: 'CONSCRIPTION' | 'BAN_PARTY' }
  | { category: 'foreign'; law: 'WAR_JUSTIFICATION'; targetNation: string }
  | { category: 'enabling'; law: 'ENABLING_ACT' };
export type BillProposal = BillTarget & { party?: number };
export type Bill = BillProposal & {
  ticks: number;
  lobby: number;
  sponsor?: number;
  rulingVote?: boolean;
  voteEvent?: number;
  civicSupport?: number[];
  concessions?: ConcessionType[];
};
export interface PoliticsState {
  weekly?: import('./weekly-events').WeeklyMemory;
  appointments?: import('./characters').Appointment[];
  power: number;
  events?: PoliticalEvents;
  parliament?: Parliament;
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
  warJustifications?: string[];
  aiProposal?: { law: TradeLaw; sponsor: number; created: number };
  ignoredAlerts?: IgnoredAlert[];
  result?: string;
}

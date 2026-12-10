import type { BuildingType } from './construction';
import type { ResourceType, TradeLaw } from './resources';
import type { FiscalPolicy } from './economy';

export interface AIPersonality {
  aggression: number;
  industrialFocus: number;
  diplomaticCaution: number;
  navalAirBias: number;
}
export type BotActionPlan = { score: number; reason: string } & (
  | { kind: 'build'; provinceId: string; building: BuildingType }
  | { kind: 'rail'; from: string; to: string }
  | { kind: 'trade'; exporterId: string; resource: ResourceType }
  | { kind: 'law'; law: TradeLaw }
  | { kind: 'policy'; policy: FiscalPolicy }
);
export type BotDecisionLog = { nationId: string; tick: number; action: BotActionPlan };

import { CRISIS_KINDS } from './economy.ts';
import type { CrisisKind } from './economy';
export const EVENT_LIFETIME = 240;
export const ALERT_KINDS = [
  'construction',
  'production',
  'naval',
  'resources',
  'economy',
  'party',
] as const;
export type AlertKind = (typeof ALERT_KINDS)[number];
export type IgnoredAlert = { kind: AlertKind; tick: number; resolved?: true };

export type PoliticalEvent = {
  id: number;
  created: number;
  expires: number;
  kind: 'accepted' | 'rejected' | 'withdrawn' | 'election' | CrisisKind;
  party?: number;
  crisis?: { stateId?: string; relief?: number };
  refusal?: { affinity: number; preference: number; legitimacyLoss: number };
  status?: 'acknowledged' | 'yes' | 'no';
};
export const isCrisisEvent = (kind: PoliticalEvent['kind']): kind is CrisisKind =>
  CRISIS_KINDS.some((crisis) => crisis === kind);
export const isChoiceEvent = (kind: PoliticalEvent['kind']) =>
  kind === 'election' || isCrisisEvent(kind);
export interface PoliticalEvents {
  nextId: number;
  history: PoliticalEvent[];
  relations: number[];
  lastProposal: number[];
}

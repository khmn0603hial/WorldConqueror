import { CRISIS_KINDS } from './economy.ts';
import type { CrisisKind } from './economy';
import { isWeeklyEvent } from './weekly-events.ts';
import type { WeeklyEventKind } from './weekly-events';
import type { ResourceType } from './resources';
export const EVENT_LIFETIME = 240;
export const ALERT_KINDS = [
  'construction',
  'production',
  'naval',
  'resources',
  'economy',
  'party',
  'appointment',
  'research_idle',
  'research_done',
  'focus_idle',
] as const;
export type AlertKind = (typeof ALERT_KINDS)[number];
export type IgnoredAlert = { kind: AlertKind; tick: number; resolved?: true };

export type PoliticalEvent = {
  id: number;
  created: number;
  expires: number;
  kind:
    | 'accepted'
    | 'rejected'
    | 'withdrawn'
    | 'election'
    | 'ai_vote'
    | 'person_lost'
    | 'import_stopped'
    | 'faction_entry'
    | 'subject_call'
    | 'factory_sale'
    | 'french_settlement'
    | 'exile_request'
    | 'poland_partitioned'
    | CrisisKind
    | WeeklyEventKind;
  warCall?: { child: string; opponent: string };
  party?: number;
  billName?: string;
  automatic?: true;
  crisis?: {
    stateId?: string;
    relief?: number;
    personId?: number;
    resource?: ResourceType;
    exporterId?: string;
  };
  refusal?: { affinity: number; preference: number; legitimacyLoss: number };
  status?: 'acknowledged' | 'yes' | 'no';
};
export const isCrisisEvent = (kind: PoliticalEvent['kind']): kind is CrisisKind =>
  CRISIS_KINDS.some((crisis) => crisis === kind);
export const isChoiceEvent = (kind: PoliticalEvent['kind']) =>
  kind === 'election' ||
  kind === 'ai_vote' ||
  kind === 'subject_call' ||
  kind === 'factory_sale' ||
  kind === 'french_settlement' ||
  kind === 'exile_request' ||
  isCrisisEvent(kind) ||
  isWeeklyEvent(kind);
export interface PoliticalEvents {
  nextId: number;
  history: PoliticalEvent[];
  relations: number[];
  lastProposal: number[];
  handledChoices?: PoliticalEvent['kind'][];
}

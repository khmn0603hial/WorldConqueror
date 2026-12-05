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
  kind: 'accepted' | 'rejected' | 'withdrawn' | 'election';
  party?: number;
  refusal?: { affinity: number; preference: number; legitimacyLoss: number };
  status?: 'acknowledged' | 'yes' | 'no';
};
export interface PoliticalEvents {
  nextId: number;
  history: PoliticalEvent[];
  relations: number[];
  lastProposal: number[];
}

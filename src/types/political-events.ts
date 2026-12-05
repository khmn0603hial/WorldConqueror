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

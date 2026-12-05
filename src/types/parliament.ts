export type ConcessionType = 'WELFARE_SUBSIDY' | 'TAX_CUT' | 'MILITARY_BUDGET';
export interface Parliament {
  partySeats: number[];
  independentSeats: number;
  nextElection: number;
  banned: number[];
  conscription: boolean;
  concessions: Partial<Record<ConcessionType, number>>;
}

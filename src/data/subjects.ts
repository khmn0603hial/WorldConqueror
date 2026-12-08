export const overlords: Readonly<Record<string, string>> = {
  KGG: 'JPN',
  RAJ: 'GBR',
  CAN: 'GBR',
  AST: 'GBR',
  NZL: 'GBR',
  SAF: 'GBR',
  MON: 'SOV',
  PHI: 'USA',
  VIN: 'FRA',
  ISM: 'ITA',
};
export const subjectTrade = (a: string, b: string) => overlords[a] === b || overlords[b] === a;

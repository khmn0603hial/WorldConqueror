export interface GermanAppeal {
  focus: string;
  target: string;
  followUp?: 'austria' | 'slovakia';
}

export interface GermanFocusState {
  branch?: number;
  active?: { id: string; finish: number };
  completed: string[];
  appeals: GermanAppeal[];
  reports: { focus: string; text: string }[];
  lostSince1944?: boolean;
  wasAtWarSince?: number;
  pact?: boolean;
}

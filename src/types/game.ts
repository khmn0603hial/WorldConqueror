// Serializable domain state only. Camera, open panels and pointer state belong to UI.
export interface GameState {
  schemaVersion: 1;
  date: string;
  phase: 'selection' | 'atlas';
  playerCountryId: string | null;
  relations: Record<string, 'PLAYER' | 'ENEMY'>;
  systems: { clock: false; combat: false; economy: false; surrender: false };
}

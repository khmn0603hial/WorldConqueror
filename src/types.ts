export type Coordinate = [number, number];
export type Geometry = { type: 'Polygon'; coordinates: Coordinate[][] } | { type: 'MultiPolygon'; coordinates: Coordinate[][][] };
export interface Country {
  id: string; name: string; fullName: string; color: string; capital: Coordinate;
  capitalName?: string; category?: 'major'|'nordic'|'general'|'china'|'iceland';
  region: string; playable: boolean; ownedStateIds: string[]; coreStateIds: string[]; geometry?: Geometry;
}
export interface State {
  id: string; name: string; ownerId: string; controllerId: string;
  coreCountryIds: string[]; provinceIds: string[]; cityIds: string[];
  geometry: Geometry; center: Coordinate; bounds: [number, number, number, number];
  boundaryBasis: 'generated-strategic';
  provinceDensity: { count: 2 | 3 | 4 | 6 | 10; ruleId: string; label: string };
  isCapital: boolean; isFrontier: boolean; historicalRegion: string|null;
}
export interface Province {
  id: string; stateId: string; name: string; ownerId: string; controllerId: string;
  cityId: string | null; neighborIds: string[]; geometry: Geometry;
  isCapital: boolean;
  center: Coordinate; bounds: [number, number, number, number];
}
export interface City {
  id: string; name: string; ownerId: string; stateId: string; provinceId: string;
  coordinate: Coordinate; mapCoordinate: Coordinate; populationMinimum: number|null;
  capital?: boolean; role: string;
  populationBasis: string; sourceId: string;
}
export interface World {
  schemaVersion: 1; date: string;
  metadata: { title: string; provinceCounts: {standard: number; reduced: number}; provinceDensityBasis: string; cityPopulationThreshold: number;
    stateBoundaryBasis: string; borderBasis: string; coreBasis: string; sourceCommit: string };
  countries: Country[]; states: State[]; provinces: Province[]; cities: City[];
  background: Geometry[];
  terrain: { rivers: {id:string;name:string;rank:number;geometry:{type:'LineString';coordinates:Coordinate[]}|{type:'MultiLineString';coordinates:Coordinate[][]};bounds:number[]}[];
    mountains: {id:string;name:string;rank:number;geometry:Geometry;center:Coordinate;bounds:number[]}[];basis:string };
}
// Serializable domain state only. Camera, open panels and pointer state belong to UI.
export interface GameState {
  schemaVersion: 1; date: string; phase: 'selection' | 'atlas';
  playerCountryId: string | null; relations: Record<string, 'PLAYER' | 'ENEMY'>;
  systems: { clock: false; combat: false; economy: false; surrender: false };
}
export type Lens = 'political' | 'states' | 'provinces' | 'cores';

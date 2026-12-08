export interface RailEdge {
  a: string;
  b: string;
  level: number;
}
export interface RailJob {
  id: number;
  nation: string;
  paths: string[][];
  remaining: number;
  total: number;
}
export interface SupplyState {
  rails: Record<string, RailEdge>;
  portsInitialized?: true;
  jobs: RailJob[];
  deliveries: Record<string, { nation: string; route: string[]; progress: number; stock: number }>;
}

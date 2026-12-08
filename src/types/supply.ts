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
export interface SeaSupplyRoute {
  from: string;
  to: string;
}
export interface SupplyState {
  rails: Record<string, RailEdge>;
  portsInitialized?: true | 2;
  seaOrders?: Record<string, Record<string, SeaSupplyRoute>>;
  jobs: RailJob[];
  deliveries: Record<
    string,
    {
      nation: string;
      route: string[];
      progress: number;
      stock: number;
      terrainFactor?: number;
      sea?: SeaSupplyRoute & { key: string };
    }
  >;
}

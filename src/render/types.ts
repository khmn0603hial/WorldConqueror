import type { Coordinate, Lens, World } from '../types';

export interface MapView {
  colors?: Record<string, string>;
  factionColors?: Record<string, string>;
  capitals?: Record<string, string>;
  territory?: Record<string, string>;
  focusCores?: Record<string, string>;
  occupied?: string[];
  territoryVersion?: number;
  countryId: string;
  playerId: string | null;
  stateId: string | null;
  provinceId: string | null;
  lens: Lens;
  cities: boolean;
  labels: boolean;
  terrain: boolean;
}
export interface CameraFrame {
  width: number;
  height: number;
  k: number;
  tx: number;
  ty: number;
  baseScale: number;
}
export interface RenderRequest {
  id: number;
  camera: CameraFrame;
  view: MapView;
  padding: number;
  dpr: number;
}
export type WorkerInput = { type: 'init'; world: World } | { type: 'render'; request: RenderRequest };
export type WorkerOutput =
  | { type: 'ready' }
  | { type: 'error'; message: string }
  | {
      type: 'frame';
      bitmap: ImageBitmap;
      request: RenderRequest;
    };
export const project = ([x, y]: Coordinate): Coordinate => [x + 180, 90 - y];

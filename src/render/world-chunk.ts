import { MAP_WIDTH } from '../utils/mapWrap';
import type { Scene } from './scene';

/** Shared original geometry/IDs, translated for display only. No duplicated simulation state. */
export function WorldChunk(scene: Scene, offsetX: number, draw: () => void) {
  const original = scene.tx;
  scene.tx += offsetX * scene.k;
  if (scene.tx <= scene.width && scene.tx + MAP_WIDTH * scene.k >= 0) {
    scene.ctx.save();
    scene.ctx.beginPath();
    scene.ctx.rect(scene.tx, 0, MAP_WIDTH * scene.k, scene.height);
    scene.ctx.clip();
    draw();
    scene.ctx.restore();
  }
  scene.tx = original;
}
export function drawWorldChunks(scene: Scene, draw: () => void) {
  for (const offsetX of [-MAP_WIDTH, 0, MAP_WIDTH]) WorldChunk(scene, offsetX, draw);
}

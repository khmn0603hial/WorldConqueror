import { MAP_WIDTH, normalizeX, getShortestDeltaX } from '../utils/mapWrap.ts';
import type { Coordinate } from '../types';
import { project, type CameraFrame } from './types.ts';

export const MAX_ZOOM = 100;

export class Camera implements CameraFrame {
  width = 1;
  height = 1;
  k = 1;
  tx = 0;
  ty = 0;
  baseScale = 1;
  private initialized = false;

  snapshot(): CameraFrame {
    const { width, height, k, tx, ty, baseScale } = this;
    return { width, height, k, tx, ty, baseScale };
  }
  resize(width: number, height: number) {
    this.tx += (width - this.width) / 2;
    this.ty += (height - this.height) / 2;
    this.width = width;
    this.height = height;
    this.baseScale = Math.min(width / 380, height / 190);
    if (!this.initialized) {
      this.fitWorld();
      this.initialized = true;
    } else this.clamp();
  }
  centerX() {
    return this.width > 1100 ? this.width / 2 + 25 : this.width / 2;
  }
  fitWorld() {
    this.k = Math.max(this.width / MAP_WIDTH, this.height / 180);
    this.tx = (this.width - 360 * this.k) / 2;
    this.ty = (this.height - 180 * this.k) / 2;
  }
  focusPoint(point: Coordinate, zoom = 10) {
    this.k = this.baseScale * Math.min(MAX_ZOOM, zoom);
    const [x, y] = project(point);
    this.tx = this.centerX() - x * this.k;
    this.ty = this.height / 2 - y * this.k;
    this.clamp();
  }
  focusBounds([x0, y0, x1, y1]: number[]) {
    const space =
      this.width > 1100 ? this.width - 650 : this.width > 760 ? this.width - 340 : this.width;
    const zoom = Math.min(
      30,
      Math.max(
        1.5,
        Math.min(space / Math.max(x1 - x0 + 4, 4), (this.height - 170) / Math.max(y1 - y0 + 4, 4)) /
          this.baseScale,
      ),
    );
    this.focusPoint([(x0 + x1) / 2, (y0 + y1) / 2], zoom);
  }
  zoom(factor: number, x = this.centerX(), y = this.height / 2) {
    const next = Math.max(
      Math.max(this.width / MAP_WIDTH, this.height / 180),
      Math.min(this.baseScale * MAX_ZOOM, this.k * factor),
    );
    const ratio = next / this.k;
    this.tx = x - (x - this.tx) * ratio;
    this.ty = y - (y - this.ty) * ratio;
    this.k = next;
    this.clamp();
  }
  pan(dx: number, dy: number) {
    this.tx += dx;
    this.ty += dy;
    this.clamp();
  }
  clamp() {
    if (this.k > this.baseScale * MAX_ZOOM) {
      const ratio = (this.baseScale * MAX_ZOOM) / this.k;
      this.tx = this.width / 2 - (this.width / 2 - this.tx) * ratio;
      this.ty = this.height / 2 - (this.height / 2 - this.ty) * ratio;
      this.k *= ratio;
    }
    this.k = Math.max(this.k, this.width / MAP_WIDTH, this.height / 180);
    const targetX = (this.width / 2 - this.tx) / this.k;
    this.tx += (targetX - normalizeX(targetX)) * this.k;
    const targetZ = (this.height / 2 - this.ty) / this.k;
    const halfHeight = this.height / (2 * this.k);
    this.ty += (targetZ - Math.max(halfHeight, Math.min(180 - halfHeight, targetZ))) * this.k;
  }
  screenPoint(point: Coordinate): Coordinate {
    const [x, y] = project(point);
    const center = (this.width / 2 - this.tx) / this.k;
    return [(center + getShortestDeltaX(center, x)) * this.k + this.tx, y * this.k + this.ty];
  }
}

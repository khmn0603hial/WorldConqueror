import type { Country, Geometry, World } from '../types';
import { pathOf } from './geometry';
import { project } from './types';

export class SceneData {
  statePaths: Path2D[];
  provincePaths: Path2D[];
  backdrop: Path2D[];
  mountainPaths: Path2D[];
  riverPaths: Path2D[];
  countries: Map<string, Country>;
  countryArea = new Map<string, number>();
  countryParts: { id: string; bounds: number[]; paths: Path2D[] }[] = [];

  constructor(public world: World) {
    this.countries = new Map(world.countries.map((c) => [c.id, c]));
    this.statePaths = world.states.map((s) => pathOf(s.geometry));
    this.provincePaths = world.provinces.map((p) => pathOf(p.geometry));
    this.backdrop = world.background.map((g) => pathOf(g));
    this.mountainPaths = world.terrain.mountains.map((m) => pathOf(m.geometry));
    this.riverPaths = world.terrain.rivers.map((r) => {
      const path = new Path2D();
      const lines = r.geometry.type === 'LineString' ? [r.geometry.coordinates] : r.geometry.coordinates;
      for (const line of lines)
        line.forEach((point, i) => {
          const [x, y] = project(point);
          if (i) path.lineTo(x, y);
          else path.moveTo(x, y);
        });
      return path;
    });
    for (const state of world.states) {
      if (!state.coreCountryIds.includes(state.ownerId)) continue;
      const b = state.bounds;
      this.countryArea.set(
        state.ownerId,
        (this.countryArea.get(state.ownerId) ?? 0) + (b[2] - b[0]) * (b[3] - b[1]),
      );
    }
    for (const country of world.countries) {
      if (!country.geometry) continue;
      const polygons =
        country.geometry.type === 'Polygon'
          ? [country.geometry.coordinates]
          : country.geometry.coordinates;
      for (const coordinates of polygons) {
        const points = coordinates.flat();
        const geometry: Geometry = { type: 'Polygon', coordinates };
        this.countryParts.push({
          id: country.id,
          bounds: [
            Math.min(...points.map((p) => p[0])),
            Math.min(...points.map((p) => p[1])),
            Math.max(...points.map((p) => p[0])),
            Math.max(...points.map((p) => p[1])),
          ],
          paths: [pathOf(geometry, 0.18), pathOf(geometry, 0.04), pathOf(geometry)],
        });
      }
    }
  }
}

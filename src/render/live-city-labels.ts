import type { Coordinate, World } from '../types';
import type { CameraFrame } from './types';
import { cityIsCapital, cityNameSize, isCityVisible, showCityName } from './city-visibility';

export function paintCityNames(
  ctx: CanvasRenderingContext2D,
  world: World,
  frame: CameraFrame,
  project: (point: Coordinate) => Coordinate,
  territory: Record<string, string>,
  capitals?: Record<string, string>,
  player?: string | null,
) {
  const zoom = frame.k / frame.baseScale;
  const rows: { name: string; point: Coordinate; capital: boolean; minor: boolean; own: boolean }[] = [];
  const visible = ([x, y]: Coordinate) => x >= 0 && y >= 0 && x <= frame.width && y <= frame.height;
  const seats = new Set<string>();
  for (const city of world.cities) {
    if (city.capital) seats.add(city.ownerId);
    const capital = cityIsCapital(city, capitals, territory);
    if (!showCityName(zoom, capital) || (!capital && !isCityVisible(city, zoom))) continue;
    const point = project(city.mapCoordinate);
    if (visible(point))
      rows.push({
        name: city.name,
        point,
        capital,
        minor: city.role === 'minor' && !capital,
        own: city.ownerId === player,
      });
  }
  for (const c of world.countries) {
    if (!c.playable || seats.has(c.id)) continue;
    const point = project(c.capital);
    if (visible(point))
      rows.push({
        name: c.capitalName ?? c.name,
        point,
        capital: true,
        minor: false,
        own: c.id === player,
      });
  }
  rows.sort(
    (a, b) =>
      Number(b.capital) - Number(a.capital) ||
      Number(a.minor) - Number(b.minor) ||
      Number(b.own) - Number(a.own),
  );
  const occupied: number[][] = [];
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  for (const {
    name,
    point: [x, y],
    minor,
  } of rows) {
    const size = cityNameSize(zoom, minor);
    ctx.font = `${size}px "Malgun Gothic",sans-serif`;
    const half = size / 2 + 2;
    const box = [x + 5, y - half, x + 10 + ctx.measureText(name).width, y + half];
    if (occupied.some((r) => r[0] < box[2] && r[2] > box[0] && r[1] < box[3] && r[3] > box[1])) continue;
    occupied.push(box);
    ctx.lineWidth = Math.max(2, size / 4);
    ctx.strokeStyle = '#26322d';
    ctx.strokeText(name, x + 7, y);
    ctx.fillStyle = '#f1ead6';
    ctx.fillText(name, x + 7, y);
  }
}

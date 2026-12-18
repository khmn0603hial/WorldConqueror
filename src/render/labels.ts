import { isCityVisible } from './city-visibility';
import { mapDetail } from './map-detail';
import { drawCityMarker } from './city-marker';
import { cityIsCapital } from './city-visibility';
import type { Scene } from './scene';
import type { Coordinate } from '../types';
export function drawLabels(scene: Scene, zoom: number) {
  const ctx = scene.ctx;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const oceanLabels: [string, Coordinate][] = [
    ['태 평 양', [-148, 9]],
    ['대 서 양', [-32, 15]],
    ['인 도 양', [76, -24]],
    ['북 극 해', [0, 78]],
  ];
  if (mapDetail(zoom) === 1) {
    ctx.fillStyle = '#b4c7c04d';
    ctx.font = '14px Georgia, serif';
    for (const [name, p] of oceanLabels) {
      const [x, y] = scene.screenPoint(p);
      ctx.fillText(name, x, y);
    }
  }
  if (mapDetail(zoom) >= 3 && scene.view.lens !== 'political') {
    const visibleCityStates = new Set(
      scene.world.cities.filter((c) => isCityVisible(c, zoom)).map((c) => c.stateId),
    );
    ctx.font = '12px "Malgun Gothic",sans-serif';
    ctx.fillStyle = '#17291fc4';
    for (const s of scene.world.states) {
      if (!scene.visible(s.bounds) || visibleCityStates.has(s.id)) continue;
      const [x, y] = scene.screenPoint(s.center);
      if ((s.bounds[2] - s.bounds[0]) * scene.k > 55) ctx.fillText(s.name, x, y);
    }
  }
}
export function drawCities(scene: Scene, zoom: number) {
  const detail = mapDetail(zoom);
  const ctx = scene.ctx;
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  const isCapital = (city: Scene['world']['cities'][number]) =>
    cityIsCapital(city, scene.view.capitals, scene.view.territory);
  for (const city of scene.world.cities) {
    const capital = isCapital(city);
    if (!capital && (detail < 2 || !isCityVisible(city, zoom))) continue;
    const [x, y] = scene.screenPoint(city.mapCoordinate);
    if (x < 0 || y < 0 || x > scene.width || y > scene.height) continue;
    drawCityMarker(ctx, x, y, capital, city.role === 'minor' && !capital ? 0 : zoom);
  }
  const marked = new Set(scene.world.cities.filter((city) => city.capital).map((city) => city.ownerId));
  for (const country of scene.world.countries) {
    if (!country.playable || marked.has(country.id)) continue;
    const [x, y] = scene.screenPoint(country.capital);
    if (x < 0 || y < 0 || x > scene.width || y > scene.height) continue;
    drawCityMarker(ctx, x, y, true, zoom);
  }
}

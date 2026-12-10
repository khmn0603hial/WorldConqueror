import { isCityVisible } from './city-visibility';
import { mapDetail } from './map-detail';
import { drawCityMarker } from './city-marker';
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
  if (!detail) return;
  const ctx = scene.ctx;
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  const occupied: number[][] = [];
  const isCapital = (city: Scene['world']['cities'][number]) => {
    const seat = scene.view.capitals?.[city.ownerId];
    return seat ? seat === city.provinceId : !!city.capital && !scene.view.territory?.[city.provinceId];
  };
  const cities = [...scene.world.cities].sort(
    (a, b) =>
      Number(isCapital(b)) - Number(isCapital(a)) ||
      Number(a.role === 'minor') - Number(b.role === 'minor') ||
      Number(b.ownerId === scene.view.countryId) - Number(a.ownerId === scene.view.countryId),
  );
  for (const city of cities) {
    const capital = isCapital(city);
    if (!capital && (detail < 2 || !isCityVisible(city, zoom))) continue;
    const [x, y] = scene.screenPoint(city.mapCoordinate);
    if (x < 0 || y < 0 || x > scene.width || y > scene.height) continue;
    drawCityMarker(ctx, x, y, capital, city.role === 'minor' && !capital ? 0 : zoom);
    if (
      zoom < 2.8 &&
      !capital &&
      !['london', 'berlin', 'moscow', 'tokyo', 'new-york', 'shanghai', 'cairo', 'sydney'].includes(
        city.id,
      )
    )
      continue;
    if (!scene.view.labels) continue;
    ctx.font = `${city.role === 'minor' ? 10 : 12}px "Malgun Gothic",sans-serif`;
    const w = ctx.measureText(city.name).width + 9;
    const rect = [x + 5, y - 8, x + w + 8, y + 8];
    if (occupied.some((r) => r[0] < rect[2] && r[2] > rect[0] && r[1] < rect[3] && r[3] > rect[1]))
      continue;
    occupied.push(rect);
    ctx.lineWidth = 3;
    ctx.strokeStyle = '#26322ddd';
    ctx.strokeText(city.name, x + 7, y);
    ctx.fillStyle = '#f1ead6';
    ctx.fillText(city.name, x + 7, y);
  }
  const marked = new Set(scene.world.cities.filter((city) => city.capital).map((city) => city.ownerId));
  for (const country of scene.world.countries) {
    if (!country.playable || marked.has(country.id)) continue;
    const [x, y] = scene.screenPoint(country.capital);
    if (x < 0 || y < 0 || x > scene.width || y > scene.height) continue;
    drawCityMarker(ctx, x, y, true, zoom);
    if (scene.view.labels && zoom >= 2.8) {
      ctx.font = '12px "Malgun Gothic",sans-serif';
      ctx.lineWidth = 3;
      ctx.strokeStyle = '#26322ddd';
      ctx.strokeText(country.capitalName ?? country.name, x + 9, y);
      ctx.fillStyle = '#f1ead6';
      ctx.fillText(country.capitalName ?? country.name, x + 9, y);
    }
  }
}

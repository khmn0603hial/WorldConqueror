import { isCityVisible } from './city-visibility';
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
  if (zoom < 3) {
    ctx.fillStyle = '#b4c7c04d';
    ctx.font = '14px Georgia, serif';
    for (const [name, p] of oceanLabels) {
      const [x, y] = scene.screenPoint(p);
      ctx.fillText(name, x, y);
    }
  }
  const anchors: Record<string, Coordinate> = {
    SOV: [92, 61],
    USA: [-104, 40],
    CAN: [-109, 59],
    BRA: [-53, -10],
    AST: [134, -25],
    CHN: [105, 35],
    RAJ: [79, 23],
    GER: [11.5, 51],
    FRA: [2.1, 46.5],
    GBR: [-2.5, 54],
    JPN: [138, 38],
    ARG: [-64, -39],
    SAU: [45, 24],
    PER: [54, 32],
    ETH: [39, 9],
    SAF: [25, -30],
    MON: [104, 47],
    TUR: [34, 39],
    SPR: [-4, 40],
    POL: [24, 52],
  };
  const major = new Set(['SOV', 'USA', 'CAN', 'BRA', 'AST', 'CHN', 'RAJ']);
  for (const country of scene.world.countries) {
    if (!country.playable) continue;
    const area = scene.countryArea.get(country.id) ?? 0;
    if (!area) continue;
    if (area * scene.k * scene.k < 5200 && !major.has(country.id)) continue;
    const p = anchors[country.id] ?? country.capital;
    const [x, y] = scene.screenPoint(p);
    if (x < 0 || y < 0 || x > scene.width || y > scene.height) continue;
    ctx.font = `600 ${zoom < 2 ? 12 : 14}px "Malgun Gothic", sans-serif`;
    ctx.lineWidth = 3;
    ctx.strokeStyle = '#dfdbc53d';
    ctx.strokeText(country.name, x, y);
    ctx.fillStyle = '#26352e';
    ctx.fillText(country.name, x, y);
  }
  if (zoom > 6 && scene.view.lens !== 'political') {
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
  const ctx = scene.ctx;
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  const occupied: number[][] = [];
  const cities = [...scene.world.cities].sort(
    (a, b) =>
      Number(b.capital ?? false) - Number(a.capital ?? false) ||
      Number(a.role === 'minor') - Number(b.role === 'minor') ||
      Number(b.ownerId === scene.view.countryId) - Number(a.ownerId === scene.view.countryId),
  );
  for (const city of cities) {
    if (!isCityVisible(city, zoom)) continue;
    const [x, y] = scene.screenPoint(city.mapCoordinate);
    if (x < 0 || y < 0 || x > scene.width || y > scene.height) continue;
    drawCityMarker(ctx, x, y, !!city.capital, city.role === 'minor' && !city.capital ? 0 : zoom);
    if (
      zoom < 2.8 &&
      !city.capital &&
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

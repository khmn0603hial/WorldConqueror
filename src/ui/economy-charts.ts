import { economyPoint, ECONOMY_HISTORY_DAYS } from '../engine/economy-history';
import type { ConstructionState } from '../types/construction';

export const chartRanges = [30, 60, ECONOMY_HISTORY_DAYS] as const;
export type ChartRange = (typeof chartRanges)[number];
export const plot = { left: 69, right: 371, width: 390 };

type Series = { name: string; color: string; unit: string };
type Point = { day: number; values: number[] };
const epoch = Date.UTC(1930, 0, 1);
export function economyDate(day: number) {
  return new Date(epoch + day * 86_400_000).toISOString().slice(0, 10);
}
const format = (value: number) => value.toLocaleString('ko-KR', { maximumFractionDigits: 1 });
export const chartValue = (value: number, unit: string) => format(value) + unit;

function lineChart(
  key: string,
  title: string,
  series: Series[],
  points: Point[],
  start: number,
  end: number,
  range: ChartRange,
  note = '',
) {
  const unit = series[0].unit;
  const measured = Math.max(1, ...points.flatMap((point) => point.values));
  const magnitude = 10 ** Math.floor(Math.log10(measured));
  const max = unit === '%' ? 100 : Math.ceil(measured / magnitude) * magnitude;
  const x = (day: number) =>
    plot.left + ((day - start) * (plot.right - plot.left)) / Math.max(1, end - start);
  const y = (value: number) => 106 - (value / max) * 96;
  const latest = points[points.length - 1];
  const lines = series.map(({ color }, i) => {
    const positions = points.map((point) => `${x(point.day)},${y(point.values[i])}`).join(' ');
    return `<polyline points="${positions}" fill="none" stroke="${color}" stroke-width="2.5"/><circle cx="${x(latest.day)}" cy="${y(latest.values[i])}" r="3" fill="${color}"/>`;
  });
  const label = range === ECONOMY_HISTORY_DAYS ? '1년' : `${range}일`;
  return `<figure class="inflation-graph" data-economy-chart="${key}">
    <figcaption>${title}<strong>${series.map(({ color, name, unit }, i) => `<span style="color:${color}">${series.length > 1 ? name + ' ' : ''}${chartValue(latest.values[i], unit)}</span>`).join(' · ')}</strong></figcaption>
    <svg viewBox="0 0 390 132" role="img" aria-label="최근 ${label} ${title} 그래프"
      data-chart-points='${JSON.stringify(points)}' data-chart-series='${JSON.stringify(series)}' data-chart-start="${start}" data-chart-end="${end}">
      <path d="M69 10H371M69 58H371M69 106H371" stroke="#947e60" opacity=".55"/>
      <g fill="#55452e" text-anchor="end"><text x="64" y="14">${chartValue(max, unit)}</text><text x="64" y="62">${chartValue(max / 2, unit)}</text><text x="64" y="110">0${unit}</text></g>
      <g fill="#55452e"><text x="69" y="127">${economyDate(start)}</text><text x="371" y="127" text-anchor="end">${economyDate(end)}</text></g>
      ${lines.join('')}
    </svg>${note ? `<small>${note}</small>` : ''}
  </figure>`;
}

export function economyCharts(state: ConstructionState, id: string, range: ChartRange) {
  const current = economyPoint(state, id);
  const economy = state.economy?.[id];
  const end = current.day;
  const start = Math.max(0, end - range + 1);
  const within = ({ day }: { day: number }) => day >= start && day < end;
  const history = [...(economy?.history ?? []).filter(within), current];
  const inflation = economy?.inflation ?? 0;
  const rates = [...(economy?.inflationHistory ?? []).filter(within), { day: end, rate: inflation }];
  const chart = (key: string, title: string, series: Series[], points: Point[], note?: string) =>
    lineChart(key, title, series, points, start, end, range, note);
  const ranges = chartRanges
    .map(
      (days) =>
        `<button data-chart-range="${days}" aria-pressed="${days === range}">${days === ECONOMY_HISTORY_DAYS ? '1년' : `${days}일`}</button>`,
    )
    .join('');
  return (
    `<div class="economy-chart-ranges" role="group" aria-label="경제 그래프 기간">${ranges}</div>` +
    chart(
      'unemployment',
      '실업률',
      [{ name: '실업률', color: '#94352c', unit: '%' }],
      history.map((p) => ({ day: p.day, values: [p.unemployment] })),
    ) +
    chart(
      'treasury',
      '국고 잔액',
      [{ name: '국고 잔액', color: '#76500d', unit: '' }],
      history.map((p) => ({ day: p.day, values: [p.treasury] })),
    ) +
    chart(
      'civilian-military',
      '산업력',
      [
        { name: '민간공장', color: '#326044', unit: '개' },
        { name: '군수공장', color: '#a0382b', unit: '개' },
      ],
      history.map((p) => ({ day: p.day, values: [p.civilian, p.military] })),
    ) +
    chart(
      'inflation',
      '인플레이션',
      [{ name: '인플레이션', color: '#942f25', unit: '%' }],
      rates.map((p) => ({ day: p.day, values: [p.rate] })),
      `결제·공장 유지비 +${inflation.toFixed(1)}%`,
    )
  );
}

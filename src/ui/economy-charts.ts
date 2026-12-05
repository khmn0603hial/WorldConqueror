import { economyPoint } from '../engine/economy-history';
import type { ConstructionState } from '../types/construction';
import type { EconomyPoint } from '../types/economy';

type Metric = Exclude<keyof EconomyPoint, 'day'>;
const labels: Record<Metric, string> = {
  unemployment: '실업률',
  treasury: '화폐',
  civilian: '민수',
  military: '군수',
};
const colors: Record<Metric, string> = {
  unemployment: '#94352c',
  treasury: '#76500d',
  civilian: '#326044',
  military: '#a0382b',
};

export function economyCharts(state: ConstructionState, id: string) {
  const current = economyPoint(state, id);
  const start = Math.max(0, current.day - 59);
  const points = [
    ...(state.economy?.[id]?.history ?? []).filter(
      (point) => point.day >= start && point.day < current.day,
    ),
    current,
  ];
  const format = (value: number) => value.toLocaleString('ko-KR', { maximumFractionDigits: 1 });
  const chart = (title: string, metrics: Metric[], unit: string) => {
    const measured = Math.max(1, ...points.flatMap((point) => metrics.map((metric) => point[metric])));
    const magnitude = 10 ** Math.floor(Math.log10(measured));
    const max = unit === '%' ? 100 : Math.ceil(measured / magnitude) * magnitude;
    const lines = metrics.map((metric) => {
      const plot = points.map((point) => {
        const x = 69 + ((point.day - start) * 302) / Math.max(1, current.day - start);
        return [x, 106 - (point[metric] / max) * 96];
      });
      const [x, y] = plot[plot.length - 1];
      return `<polyline points="${plot.map(([x, y]) => `${x},${y}`).join(' ')}" fill="none" stroke="${colors[metric]}" stroke-width="2.5"/><circle cx="${x}" cy="${y}" r="3" fill="${colors[metric]}"/>`;
    });
    return `<figure class="inflation-graph" data-economy-chart="${metrics.join('-')}">
      <figcaption>${title}<strong>${metrics.map((metric) => `<span style="color:${colors[metric]}">${metrics.length > 1 ? labels[metric] + ' ' : ''}${format(current[metric])}${unit}</span>`).join(' · ')}</strong></figcaption>
      <svg viewBox="0 0 390 132" role="img" aria-label="최근 최대 60일 ${title} 그래프">
        <path d="M69 10H371M69 58H371M69 106H371" stroke="#947e60" opacity=".55"/>
        <g fill="#55452e" text-anchor="end"><text x="64" y="14">${format(max)}${unit}</text><text x="64" y="62">${format(max / 2)}${unit}</text><text x="64" y="110">0${unit}</text></g>
        <g fill="#55452e"><text x="69" y="127">${start + 1}일차</text><text x="371" y="127" text-anchor="end">${current.day + 1}일차</text></g>
        ${lines.join('')}
      </svg>
    </figure>`;
  };
  return (
    chart('실업률', ['unemployment'], '%') +
    chart('국고 잔액', ['treasury'], '') +
    chart('산업력', ['civilian', 'military'], '')
  );
}

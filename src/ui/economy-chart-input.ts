import { chartRanges, chartValue, economyDate, plot } from './economy-charts';
import type { ChartRange } from './economy-charts';
import type { UiContext } from './context';
import { refreshOffice } from './office-dossiers';

export function bindEconomyChartInput(ctx: UiContext) {
  const tip = document.createElement('div');
  tip.id = 'economy-chart-hint';
  tip.hidden = true;
  tip.setAttribute('role', 'tooltip');
  document.body.append(tip);
  let chart: SVGSVGElement | undefined;
  let series: { name: string; unit: string }[] = [];
  let points: { day: number; values: number[] }[] = [];
  let raw = '';
  let previous: (typeof points)[number] | undefined;

  function hide() {
    tip.hidden = true;
    previous = undefined;
  }

  document.addEventListener('click', (event) => {
    const button = (event.target as Element).closest<HTMLButtonElement>('[data-chart-range]');
    const range = Number(button?.dataset.chartRange) as ChartRange;
    if (!chartRanges.includes(range)) return;
    ctx.ui.economyChartRange = range;
    hide();
    refreshOffice(ctx);
  });
  document.addEventListener(
    'pointermove',
    (event) => {
      const svg = (event.target as Element).closest<SVGSVGElement>('svg[data-chart-points]');
      if (!svg) {
        if (!tip.hidden) hide();
        return;
      }
      if (svg !== chart) {
        chart = svg;
        series = JSON.parse(svg.dataset.chartSeries!);
        raw = '';
      }
      if (raw !== svg.dataset.chartPoints) {
        raw = svg.dataset.chartPoints!;
        points = JSON.parse(raw);
      }
      const bounds = svg.getBoundingClientRect();
      const x = ((event.clientX - bounds.left) / bounds.width) * plot.width;
      const fraction = Math.max(0, Math.min(1, (x - plot.left) / (plot.right - plot.left)));
      const start = Number(svg.dataset.chartStart);
      const day = start + fraction * (Number(svg.dataset.chartEnd) - start);
      const nearest = points.reduce((a, b) => (Math.abs(b.day - day) < Math.abs(a.day - day) ? b : a));
      if (previous !== nearest) {
        tip.textContent = [
          economyDate(nearest.day),
          ...series.map(({ name, unit }, i) => `${name} ${chartValue(nearest.values[i], unit)}`),
        ].join('\n');
        previous = nearest;
      }
      tip.hidden = false;
      tip.style.left = `${Math.min(innerWidth - tip.offsetWidth - 8, event.clientX + 12)}px`;
      tip.style.top = `${Math.min(innerHeight - tip.offsetHeight - 8, event.clientY + 12)}px`;
    },
    { passive: true },
  );
  document.addEventListener('pointerout', (event) => {
    if (chart?.contains(event.target as Node) && !chart.contains(event.relatedTarget as Node | null))
      hide();
  });
  document.addEventListener('scroll', hide, true);
}

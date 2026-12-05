import type { EconomyState } from '../types/economy';

export function inflationChart(economy: EconomyState, tick: number) {
  const day = Math.floor(tick / 4);
  const start = Math.max(0, day - 59);
  const points = (economy.inflationHistory ?? []).filter(
    (point) => point.day >= start && point.day < day,
  );
  const current = { day, rate: economy.inflation };
  const plot = [...points, current].map((point) => ({
    x: 38 + ((point.day - start) * 335) / Math.max(1, day - start),
    y: 108 - point.rate,
  }));
  const last = plot.at(-1)!;
  return `<figure class="inflation-graph"><figcaption>인플레이션 <strong>${economy.inflation.toFixed(1)}%</strong></figcaption>
    <svg viewBox="0 0 390 132" role="img" aria-label="최근 최대 60일 인플레이션 그래프">
      <path d="M38 8H373M38 58H373M38 108H373" stroke="#947e60" opacity=".55"/>
      <g fill="#55452e"><text x="1" y="12">100%</text><text x="7" y="62">50%</text><text x="14" y="112">0%</text>
      <text x="38" y="127">${start + 1}일차</text><text x="373" y="127" text-anchor="end">${day + 1}일차</text></g>
      <polyline points="${plot.map(({ x, y }) => `${x},${y}`).join(' ')}" fill="none" stroke="#942f25" stroke-width="2.5"/>
      <circle cx="${last.x}" cy="${last.y}" r="3" fill="#942f25"/>
    </svg><small>결제·공장 유지비 +${economy.inflation.toFixed(1)}%</small></figure>`;
}

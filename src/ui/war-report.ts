import { cityLoss } from '../engine/peace';
import { factionLeader, factionName, sameFaction } from '../engine/factions';
import { canObserveDivision } from '../engine/division-intelligence';
import { historicalCountryName } from '../engine/german-focus-bonuses';
import { flag } from './nation';
import type { AtlasApp } from '../app';
import { escape } from './icons';
import { updateMarkup } from './update-markup';
export function bindWarReport(app: AtlasApp) {
  const button = document.createElement('button'),
    panel = document.createElement('aside');
  button.className = 'war-alert';
  button.textContent = '⚔ 전쟁';
  button.setAttribute('aria-label', '전쟁 알림 · 전황 열기');
  document.querySelector('#top-alerts')!.before(button);
  panel.className = 'war-report';
  panel.hidden = true;
  document.body.append(panel);
  const store = app.ctx.construction;
  const show = (id: string) =>
    escape(historicalCountryName(store.state, id, app.ctx.index.countries.get(id)?.name ?? id));
  function draw() {
    const n = store.nationId,
      nation = n && store.state.resources?.nations[n];
    button.hidden = !nation || !nation.atWarWith.length;
    if (button.hidden) {
      panel.hidden = true;
      return;
    }
    button.setAttribute('aria-expanded', String(!panel.hidden));
    if (panel.hidden || !nation) return;
    const bar = (id: string) => {
      const v = cityLoss(store.state, store.context, id);
      const country = app.ctx.index.countries.get(id);
      const allied = n === id || sameFaction(store.state, n!, id);
      const divisions =
        store.state.army?.corps.filter(
          (u) => u.nation === id && canObserveDivision(store.state, store.context, n!, u),
        ).length ?? 0;
      const troops = store.state.resources?.nations[id]?.militaryManpower ?? 0;
      const casualties = Math.round(store.state.army?.casualties?.[id] ?? 0);
      return `<label>${country ? flag(country, false, store.state) : ''}${show(id)} · 항복도 ${v.percent}% <progress max="100" value="${v.percent}"></progress><small>${allied ? '사단' : '탐지 사단'} ${divisions} · 군복무 ${troops.toLocaleString()}명 · 누적 사상자 ${casualties.toLocaleString()}명</small></label>`;
    };
    const wars = new Map<string, string[]>();
    for (const enemy of nation.atWarWith) {
      const key = factionLeader(store.state, enemy) ?? enemy;
      wars.set(key, [...(wars.get(key) ?? []), enemy]);
    }
    const own = store.state.army?.factions?.[factionLeader(store.state, n!) ?? ''] ?? [n!];
    panel.style.maxHeight = '65vh';
    panel.style.overflowY = 'auto';
    updateMarkup(
      panel,
      `<header><b>⚔ 전황 · ${show(n!)}</b><button data-close-war aria-label="전황 닫기">×</button></header>${[
        ...wars.values(),
      ]
        .map(
          (enemies, i) =>
            `<h3>전쟁 ${i + 1} · ${factionName(factionLeader(store.state, enemies[0]) ?? '', show(enemies[0]), !!store.state.germanFocus?.completed.includes('axis-charter'))}</h3><div><section><h3>아군</h3>${own
              .filter((id) =>
                enemies.some((enemy) => store.state.resources?.nations[id]?.atWarWith.includes(enemy)),
              )
              .map(bar)
              .join('')}</section><section><h3>적국</h3>${enemies.map(bar).join('')}</section></div>`,
        )
        .join('')}`,
    );
  }
  button.onclick = () => {
    panel.hidden = !panel.hidden;
    draw();
  };
  button.oncontextmenu = (e) => {
    e.preventDefault();
    e.stopPropagation();
  };
  panel.onclick = (e) => {
    if ((e.target as Element).closest('[data-close-war]')) {
      panel.hidden = true;
      draw();
    }
  };
  store.subscribe(draw);
  draw();
}

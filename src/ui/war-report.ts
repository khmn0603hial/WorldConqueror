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
  const show = (id: string) => escape(app.ctx.index.countries.get(id)?.name ?? id);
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
    updateMarkup(
      panel,
      `<header><b>⚔ 전황 · ${show(n!)}</b><button data-close-war aria-label="전황 닫기">×</button></header><div><section><h3>동맹국</h3>${
        nation.transitAllies
          .filter((id) => !nation.atWarWith.includes(id) && id !== n)
          .map((id) => `<p>${show(id)}</p>`)
          .join('') || '<p>없음</p>'
      }</section><section><h3>적국</h3>${nation.atWarWith.map((id) => `<p>${show(id)}</p>`).join('')}</section></div>`,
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

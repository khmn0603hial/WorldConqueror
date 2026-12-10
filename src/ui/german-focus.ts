import { focusById, germanBranches, germanFocuses, germanPlans } from '../data/german-focuses';
import {
  germanFocus,
  germanFocusLock,
  selectGermanBranch,
  startGermanFocus,
} from '../engine/german-focus';
import { appealIs, resolveGermanAppeal } from '../engine/german-focus-diplomacy';
import { gameYear } from '../engine/research';
import type { AtlasApp } from '../app';
import type { UiContext } from './context';
import { escape, icon } from './icons';
import { renderList } from './sidebar';
import { germanRenamed } from '../engine/german-focus-bonuses';
import { updateMarkup } from './update-markup';

const categories = { politics: '정치', diplomacy: '외교', research: '연구', industry: '산업' };
export function germanFocusProgress(ctx: UiContext) {
  const s = ctx.construction.state;
  const active = germanFocus(s).active;
  const node = active && focusById.get(active.id);
  if (!node || !active) return '<p>진행 중인 중점 없음</p>';
  const days = Math.max(0, Math.ceil((active.finish - s.tick) / 4));
  return `<p><b>${node.name}</b> · ${days}일</p><progress aria-label="국가중점 진행률" max="${node.days * 4}" value="${Math.max(0, node.days * 4 + s.tick - active.finish)}"></progress>`;
}
export function germanFocusPanel(ctx: UiContext, id: string) {
  const { state: s, context: c } = ctx.construction;
  const f = germanFocus(s),
    year = gameYear(s.tick);
  const report = f.reports
    .slice(-6)
    .reverse()
    .map((entry) => `<li>${escape(entry.text)}</li>`)
    .join('');
  if (id !== 'GER') return `<h2>독일 국가중점</h2>${germanFocusProgress(ctx)}<ul>${report}</ul>`;
  const plans = germanPlans
    .map(([unlock, title]) => {
      const entries = germanFocuses
        .filter((node) => node.year === unlock)
        .map((node) => {
          const lock = germanFocusLock(s, node.id, c);
          const label = f.active?.id === node.id ? '진행 중' : lock || categories[node.category];
          const prior = node.prerequisite && focusById.get(node.prerequisite)?.name;
          const hint = [categories[node.category], prior ? '선행 중점 ' + prior : '', lock]
            .filter(Boolean)
            .join(' · ');
          return `<li><button data-german-focus="${node.id}" ${lock ? 'disabled' : ''} title="${escape(hint)}">${node.name}</button> <small>${node.days}일 · ${label}</small></li>`;
        })
        .join('');
      const branches =
        unlock === 1933
          ? germanBranches
              .map(
                (branch, i) =>
                  `<button data-german-branch="${i}" aria-pressed="${f.branch === i}" ${year < 1933 || f.branch !== undefined ? 'disabled' : ''}>${branch}</button>`,
              )
              .join('')
          : '';
      return `<details ${unlock === year ? 'open' : ''}><summary><b>${unlock} · ${title}</b></summary>${branches}${entries ? `<ul>${entries}</ul>` : ''}</details>`;
    })
    .join('');
  return `<h2>${icon('target')} 독일 국가중점</h2>${germanFocusProgress(ctx)}${plans}<h3>완료·외교 기록</h3><ul>${report}</ul>`;
}

const choices: Record<string, [string, string]> = {
  anschluss: ['합병 수용', '독립 유지'],
  munich: ['주데텐란트 할양', '영토 보전'],
  czech: ['보호령 편입', '편입 거부'],
  memel: ['메멜 반환', '반환 거부'],
  pact: ['불가침 협정 서명', '협정 거부'],
  danzig: ['단치히 할양', '요구 거부'],
  armistice: ['휴전 수용', '전쟁 지속'],
  unbroken: ['전황 보고 승인', '점령지 유화'],
  proclamation: ['국호 변경 승인', '대륙 경제 통합 승인'],
};
export function bindGermanFocus(app: AtlasApp) {
  const store = app.ctx.construction;
  const dialog = document.createElement('dialog');
  dialog.className = 'battle-detail german-focus-appeal';
  dialog.setAttribute('aria-label', '국가중점 전보');
  document.body.append(dialog);
  let resume = false;
  let renamed = false;
  const current = () => appealIs(germanFocus(store.state).appeals, store.nationId ?? '');
  const render = () => {
    const identity = germanRenamed(store.state);
    if (identity !== renamed) {
      renamed = identity;
      renderList(app.ctx);
    }
    const pending = current();
    if (!pending) {
      if (dialog.open) {
        dialog.close();
        if (resume && !store.running && !store.peacePaused) store.toggle();
        resume = false;
      }
      return;
    }
    const [yes, no] = choices[pending.focus] ?? ['요구 수락', '요구 거부'];
    updateMarkup(
      dialog,
      `<h2>${focusById.get(pending.focus)?.name ?? '외교 전보'}</h2><button data-focus-answer="yes">${yes}</button> <button data-focus-answer="no">${no}</button>`,
    );
    if (!dialog.open && !store.peacePaused) {
      dialog.show();
      resume = store.running;
      if (resume) store.pause(false);
    }
  };
  store.subscribe(render);
  dialog.addEventListener('click', (e) => {
    const result = (e.target as Element).closest<HTMLElement>('[data-focus-answer]')?.dataset
      .focusAnswer;
    const item = current();
    if (!result || !item) return;
    store.editGovernment(
      (s) => resolveGermanAppeal(s, store.context, item.focus, item.target, result === 'yes'),
      'automatic',
    );
  });
  document.addEventListener('click', (e) => {
    const data = (e.target as Element).closest('button')?.dataset;
    if (!data || store.nationId !== 'GER') return;
    if (data.germanBranch !== undefined)
      store.editGovernment((s) => selectGermanBranch(s, Number(data.germanBranch)), 'automatic');
    if (data.germanFocus)
      store.editGovernment((s) => startGermanFocus(s, store.context, data.germanFocus!), 'automatic');
  });
}

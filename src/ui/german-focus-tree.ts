import { germanBranches, germanFocuses, germanPlans } from '../data/german-focuses';
import {
  germanBranchAvailable,
  germanFocus,
  germanFocusLock,
  previousChapter,
} from '../engine/german-focus';
import type { AtlasApp } from '../app';
import { bindResearchPan } from './research-pan';
import { escape, icon } from './icons';
import { updateMarkup } from './update-markup';
import { germanFocusProgress } from './focus-progress';

const columnWidth = 179;
const rowHeight = 132;
const nodeWidth = 157;
const nodeHeight = 72;
const categories = { politics: 'flag', diplomacy: 'globe', research: 'research', industry: 'city' };
const effects = {
  politics: '정치력과 지지도 변동',
  diplomacy: '외교 전보 및 협상',
  research: '연구 속도와 생산 효율 상한 증가',
  industry: '시설 증설, 실업률 감소, 공장 생산량과 건설 속도 증가',
};
type Point = { x: number; y: number };

function path(from: Point, to: Point) {
  const x1 = from.x + nodeWidth / 2,
    x2 = to.x + nodeWidth / 2;
  const first = from.y + nodeHeight,
    last = to.y > from.y ? to.y : to.y + nodeHeight;
  const middle = last > first ? Math.round((first + last) / 2) : Math.max(first, last) + 13;
  return `<i class="focus-link" style="left:${x1}px;top:${first}px;height:${middle - first}px"></i>
    <i class="focus-link" style="left:${Math.min(x1, x2)}px;top:${middle}px;width:${Math.abs(x2 - x1)}px"></i>
    <i class="focus-link" style="left:${x2}px;top:${Math.min(last, middle)}px;height:${Math.abs(last - middle)}px"></i>`;
}

function renderTree(app: AtlasApp) {
  const { context, state } = app.ctx.construction;
  const progress = germanFocus(state);
  const points = new Map<string, Point>();
  const cards: string[] = [];
  const edges: [string, string][] = [];
  for (const [index, [chapter, title]] of germanPlans.entries()) {
    const y = index * rowHeight + 47;
    cards.push(`<h3 class="focus-year" style="top:${y}px"><b>${chapter}</b>${escape(title)}</h3>`);
    if (chapter === 1933) {
      for (const [branch, title] of germanBranches.entries()) {
        const x = 195 + branch * columnWidth;
        const done = progress.branch === branch;
        const available = germanBranchAvailable(state);
        const prior = previousChapter(1934).at(-1);
        if (prior) edges.push([prior, `branch-${branch}`]);
        points.set(`branch-${branch}`, { x, y });
        cards.push(
          `<button class="focus-node ${done ? 'is-complete' : available ? 'is-available' : ''}" style="left:${x}px;top:${y}px" data-german-branch="${branch}" ${available ? '' : 'disabled'} title="4개 노선 중 하나만 선택할 수 있습니다.">${icon('flag')}<b>&lt; ${title} &gt;</b><small>${done ? '선택됨' : '양자택일'}</small></button>`,
        );
      }
    }
    const entries = germanFocuses.filter(
      (node) =>
        node.year === chapter &&
        (node.branch === undefined || progress.branch === undefined || progress.branch === node.branch),
    );
    for (const [i, node] of entries.entries()) {
      const x = 195 + i * columnWidth;
      const lock = germanFocusLock(state, node.id, context);
      const done = progress.completed.includes(node.id);
      const active = progress.active?.id === node.id;
      const status = active
        ? `진행 중 · ${Math.ceil((progress.active!.finish - state.tick) / 4)}일`
        : done
          ? '완료'
          : lock || `${node.days}일`;
      points.set(node.id, { x, y });
      if (node.prerequisite) edges.push([node.prerequisite, node.id]);
      else if (node.branch !== undefined && chapter === 1934)
        edges.push([`branch-${node.branch}`, node.id]);
      else {
        const prior = previousChapter(chapter).at(-1);
        if (prior) edges.push([prior, node.id]);
      }
      const exclusive = node.id === 'unbroken' || node.id === 'emergency';
      const benefit =
        node.id === 'bank-stabilization'
          ? '인플레이션 −6%p · 정치력과 지지도 변동'
          : effects[node.category];
      const hint = [lock, node.days + '일', benefit].filter(Boolean).join(' · ');
      cards.push(
        `<button class="focus-node ${done ? 'is-complete' : active ? 'is-current' : lock ? '' : 'is-available'}" style="left:${x}px;top:${y}px" data-german-focus="${node.id}" title="${escape(hint)}">${icon(categories[node.category])}<b>${exclusive ? '&lt; ' : ''}${escape(node.name)}${exclusive ? ' &gt;' : ''}</b><small>${escape(status)}</small></button>`,
      );
    }
  }
  const links = edges
    .map(([from, to]) => (points.has(from) ? path(points.get(from)!, points.get(to)!) : ''))
    .join('');
  return links + cards.join('');
}

export function bindGermanFocusTree(app: AtlasApp) {
  const store = app.ctx.construction;
  const dialog = document.createElement('dialog');
  dialog.className = 'focus-tree';
  dialog.setAttribute('aria-labelledby', 'focus-tree-title');
  dialog.innerHTML = `<header><h2 id="focus-tree-title">${icon('target')} 독일 국가중점</h2><div class="focus-tree-progress"></div><button aria-label="계통도 닫기" data-close-focus>×</button></header><div class="focus-viewport" tabindex="0" aria-label="국가중점 계통도"><div class="focus-chart"></div></div>`;
  document.body.append(dialog);
  const viewport = dialog.querySelector<HTMLElement>('.focus-viewport')!;
  const chart = dialog.querySelector<HTMLElement>('.focus-chart')!;
  chart.style.minWidth = `${195 + Math.max(...germanPlans.map(([year]) => germanFocuses.filter((node) => node.year === year).length)) * columnWidth}px`;
  const countdown = dialog.querySelector('.focus-tree-progress')!;
  bindResearchPan(viewport);
  let previous = '';
  const refresh = () => {
    if (!dialog.open) return;
    if (store.nationId !== 'GER') {
      dialog.close();
      return;
    }
    const state = store.state;
    updateMarkup(countdown, germanFocusProgress(app.ctx));
    const key = JSON.stringify([
      Math.floor(state.tick / 4),
      state.germanFocus,
      state.politics?.GER?.legitimacy,
      state.resources?.nations.GER?.atWarWith,
    ]);
    if (previous !== key) {
      previous = key;
      updateMarkup(chart, renderTree(app));
    }
  };
  store.subscribe(refresh);
  document.addEventListener('click', (event) => {
    const button = (event.target as Element).closest<HTMLElement>(
      '[data-open-focus], [data-tab="focus"], [data-close-focus]',
    );
    if (button?.matches('[data-close-focus]')) dialog.close();
    else if (button && store.nationId === 'GER' && !dialog.open) {
      dialog.show();
      refresh();
      const state = store.state;
      const current = germanFocus(state).active?.id;
      const node = current
        ? germanFocuses.find((item) => item.id === current)
        : germanFocuses.find((item) => !germanFocusLock(state, item.id, store.context));
      const year = node?.year ?? (germanBranchAvailable(state) ? 1933 : 1930);
      viewport.scrollTop = Math.max(
        0,
        germanPlans.findIndex(([chapter]) => chapter === year) * rowHeight - 50,
      );
      viewport.focus();
    }
  });
  dialog.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') dialog.close();
  });
}

import {
  expansionFocuses,
  focusById,
  industrialInvestments,
  treasuryFocuses,
  type GermanFocus,
} from '../data/german-focuses';
import { BUILDING_CATALOG } from '../data/buildings';
import {
  cancelGermanFocus,
  germanFocus,
  germanFocusLock,
  startGermanFocus,
} from '../engine/german-focus';
import { focusIndustry } from '../engine/german-focus-effects';
import { generalForFocus } from '../engine/german-generals';
import type { AtlasApp } from '../app';
import { focusRemaining } from './focus-progress';
import { escape, icon } from './icons';
import { updateMarkup } from './update-markup';

const accords: Record<string, string> = {
  barbarossa: '독소 불가침 조약을 파기하고 소련에 대한 전쟁명분을 획득합니다.',
  'benelux-bypass':
    '독일이 벨기에·네덜란드·룩셈부르크 중 외교 조건을 충족하는 국가에 대한 전쟁명분을 획득합니다.',
  'axis-charter': '독일이 추축국을 창설하고 이탈리아를 가입시킵니다.',
  saar: '영국이 수락하면 자르가 독일로 편입됩니다.',
  anschluss: '오스트리아에 합병을 요구합니다. 거부하면 교전이 시작됩니다.',
  munich: '체코슬로바키아에 주데텐란트 할양을 요구합니다. 거부하면 교전이 시작됩니다.',
  czech: '체코슬로바키아에 보헤미아·모라비아 편입을 요구합니다.',
  memel: '리투아니아에 메멜 반환을 요구합니다. 거부하면 교전이 시작됩니다.',
  pact: '소련이 제안을 수락하면 독소 불가침 협정이 발효됩니다.',
  danzig: '폴란드에 단치히 할양을 요구합니다. 거부하면 영국과 프랑스가 참전할 수 있습니다.',
  armistice: '교전국에 휴전을 제안합니다. 거부하면 독일의 정당성이 5 감소합니다.',
};
const extra: Record<string, string> = {
  'bank-stabilization': '인플레이션 −6%p',
  rearmament: '전쟁 지지도 +15%p · AI 독일의 군수 공장 배정, 군수 자원 수입, 생산 예산 우선',
  'general-staff': '전쟁 지지도 +10%p',
  mandate: '의회 해산 · 파시즘 집권 · 정당성 −3',
  unbroken: '정당성 +8 · 전황 보고 선택지',
  administration: '독일 점령지 저항도 −10%p',
  'total-war': '경제법을 총동원령으로 전환',
  coal: '합성 석유 산출 보너스 +15%',
  refineries: '건설 슬롯 상한 보너스 +15%',
  underground: '폭격 방호 보너스 +15%',
  fortify: '식량 수요 −10%',
  proclamation: '국호를 대게르만국으로 바꾸고 지도색을 변경',
};
function describe(node: GermanFocus) {
  let effects: string[];
  switch (node.category) {
    case 'industry':
      effects = [
        `건설 가능한 독일 프로빈스에 ${BUILDING_CATALOG[focusIndustry(node.id)].name} ${industrialInvestments.has(node.id) ? '최대 10개' : '1단계'} 증설`,
        '실업률 −1%p · 철강 +40 · 석유 +60',
        '건설 속도 +2% · 공장 생산량 +2.5% (누적 상한 적용)',
      ];
      break;
    case 'research':
      effects = ['연구 속도 +4.5% · 생산 효율 상한 +1.5% (누적 상한 적용)'];
      break;
    case 'diplomacy':
      effects = [accords[node.id] ?? '상대국에 협력을 제안합니다. 수락 시 통행권을 얻습니다.'];
      break;
    case 'politics':
      effects = [
        node.id === 'mandate'
          ? '정치력 +100 · 파시즘 지지도 증가'
          : '정치력 +25 · 해당 이념 지지도 증가',
      ];
      if (node.id !== 'mandate' && node.id !== 'unbroken') effects.push('정당성 +3');
  }
  if (extra[node.id]) effects.push(extra[node.id]);
  if (generalForFocus(node.id)) effects.push(`장군 임명 가능 · ${generalForFocus(node.id)}`);
  if (treasuryFocuses.has(node.id)) effects.push('일일 세입 +10%');
  if (expansionFocuses.has(node.id)) effects.push('세계 긴장도 +25%p');
  return effects;
}

export function bindGermanFocusDetail(app: AtlasApp) {
  const store = app.ctx.construction;
  const dialog = document.createElement('dialog');
  dialog.className = 'focus-detail';
  dialog.setAttribute('aria-labelledby', 'focus-detail-title');
  document.body.append(dialog);
  let selected: GermanFocus | undefined;
  let opener: HTMLElement | undefined;
  let view = '';
  const refresh = () => {
    if (!dialog.open || !selected) return;
    if (store.nationId !== 'GER') {
      dialog.close();
      return;
    }
    const { state, context } = store;
    const active = germanFocus(state).active?.id === selected.id;
    const block = germanFocusLock(state, selected.id, context);
    const prior = selected.prerequisite && focusById.get(selected.prerequisite)?.name;
    const effects = describe(selected)
      .map((effect) => `<li>${escape(effect)}</li>`)
      .join('');
    const conditions =
      selected.id === 'barbarossa' ? '<p>1941년 이후 · 프랑스·벨기에·네덜란드·룩셈부르크 항복</p>' : '';
    const content = `<header><h2 id="focus-detail-title">${escape(selected.name)}</h2><button data-focus-detail-close aria-label="중점 상세창 닫기">×</button></header>
      <div class="focus-detail-body"><p>${icon('target')} ${selected.year}년 · 소요 ${selected.days}일${prior ? ` · 선행 ${escape(prior)}` : ''}</p>
      ${conditions}<h3>완료 효과</h3><ul>${effects}</ul>
      ${active ? focusRemaining(state, selected.id) : block ? `<p class="focus-condition">${escape(block)}</p>` : ''}
      <footer>${active ? '<button data-focus-cancel title="취소하면 중점 진행도가 초기화됩니다.">중점 취소</button>' : `<button data-focus-start ${block ? 'disabled' : ''}>중점 시작</button>`}</footer></div>`;
    if (content !== view) updateMarkup(dialog, (view = content));
  };
  store.subscribe(refresh);
  document.addEventListener('click', (event) => {
    const trigger = (event.target as Element).closest<HTMLElement>('[data-german-focus]');
    const id = trigger?.dataset.germanFocus;
    if (!id || store.nationId !== 'GER') return;
    selected = focusById.get(id);
    if (!selected) return;
    opener = trigger ?? undefined;
    if (!dialog.open) dialog.show();
    refresh();
    dialog.querySelector<HTMLElement>('[data-focus-detail-close]')?.focus();
  });
  dialog.addEventListener('click', (event) => {
    const button = (event.target as Element).closest('button');
    if (button?.matches('[data-focus-detail-close]')) dialog.close();
    if (!selected) return;
    const id = selected.id;
    if (button?.matches('[data-focus-start]'))
      store.editGovernment((s) => startGermanFocus(s, store.context, id), 'automatic');
    if (button?.matches('[data-focus-cancel]'))
      store.editGovernment((s) => cancelGermanFocus(s, id), 'automatic');
  });
  dialog.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') dialog.close();
  });
  dialog.addEventListener('close', () => opener?.focus());
}

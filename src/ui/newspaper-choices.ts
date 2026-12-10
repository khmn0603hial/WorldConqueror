import { weeklyBriefs } from '../data/weekly-events';
import { isWeeklyEvent } from '../types/weekly-events';
import type { PoliticalEvent } from '../types/political-events';
import { FACTORY_SALE_VALUE } from '../engine/factory-sale';
import { cashGate } from './cash-feedback';
import { escape } from './icons';

type Choice = { label: string; effect: string; cost?: number; disabled?: boolean };
type Choices = [Choice, Choice?];

export function newspaperChoices(
  event: PoliticalEvent,
  reliefCost: number,
  electionCost: number,
  canSell: boolean,
): Choices | undefined {
  const { kind } = event;
  if (isWeeklyEvent(kind)) {
    const brief = weeklyBriefs[kind];
    return [
      { label: brief.yes, effect: brief.yesEffect },
      brief.no && brief.noEffect ? { label: brief.no, effect: brief.noEffect } : undefined,
    ];
  }
  switch (kind) {
    case 'french_settlement':
      return [
        {
          label: '비시 프랑스 수립',
          effect: '프랑스 남부와 알제리·튀니지·모로코에 괴뢰국 수립. 영국에 프랑스 망명정부 요청.',
        },
        { label: '프랑스 합병', effect: '독일이 프랑스 본토 합병. 이탈리아에 코르시카와 알제리 이양.' },
      ];
    case 'exile_request':
      return [
        {
          label: '망명정부 수용',
          effect: `런던에 거점을 주고 망명 사단 ${event.billName === 'POL' ? 5 : 10}개 창설.`,
        },
        { label: '요청 거부', effect: '런던 거점을 제공하지 않습니다.' },
      ];
    case 'subject_call':
      return [
        { label: '참전', effect: '괴뢰국을 지원해 상대국과 전쟁에 들어갑니다.' },
        { label: '참전 거부', effect: '종주국은 이 전쟁에 참여하지 않습니다.' },
      ];
    case 'arrears':
      return [
        { label: '긴급 국채 발행', effect: '국고 +¤600\n인플레이션 최대 +10%p' },
        { label: '자금 회복 대기', effect: '국고가 충분해지면 대기 중인 공사 재개' },
      ];
    case 'food_crisis':
      return [
        { label: '식량 긴급 매입', effect: `식량 +${event.crisis?.relief ?? 0}`, cost: reliefCost },
        { label: '30일 배급제', effect: '30일간 식량 소비 −30%\n정당성 −5' },
      ];
    case 'strike':
      return [
        {
          label: '임금 지원',
          effect: '해당 주 소요 위험 −25%p\n해당 주 공사 중단 해제',
          cost: reliefCost,
        },
        { label: '14일 공사 중단', effect: '해당 주 소요 위험 −15%p\n14일간 해당 주 공사 중단' },
      ];
    case 'factory_sale':
      return [
        {
          label: '공장 매각',
          effect: `자국 프로빈스의 공장 1곳을 무작위로 제거\n국고 +¤${FACTORY_SALE_VALUE}`,
          disabled: !canSell,
        },
        { label: '거절', effect: '공장과 국고 유지' },
      ];
    case 'ai_vote':
      return [
        { label: '찬성', effect: '집권당 의석을 찬성표로 집계\n법안 통과 시 법안 비용 지불' },
        { label: '반대 · 무시', effect: '집권당 의석을 반대표로 집계' },
      ];
    case 'election':
      return [
        { label: '예', effect: '대국민 성명 발표\n정치력 최대 −5 · 정당성 +3', cost: electionCost },
        { label: '아니오', effect: '총선 결과에 따른 의석 재편 유지\n추가 비용이나 정당성 변화 없음' },
      ];
  }
}

export function renderNewspaperChoices(choices: Choices, treasury: number) {
  return choices
    .map((choice, index) => {
      if (!choice) return '';
      const { label, effect, cost, disabled } = choice;
      const hint = [
        label,
        effect,
        cost === undefined ? '' : `국고 −¤${cost.toFixed(1)}`,
        disabled ? '매각할 공장 없음' : '',
      ]
        .filter(Boolean)
        .join('\n');
      const button = `<button data-event-answer="${index ? 'no' : 'yes'}" data-hint="${escape(hint)}" ${disabled ? 'disabled' : cost === undefined ? '' : cashGate(cost, treasury)}>${label}${cost === undefined ? '' : ` · ¤${cost.toFixed(1)}`}</button>`;
      return disabled ? `<span tabindex="0" data-hint="${escape(hint)}">${button}</span>` : button;
    })
    .join('');
}

import { ideologyEffects, personIdeologyGrowth, roleEffects } from '../data/characters';
import { weeklyBriefs } from '../data/weekly-events';
import { assignedPeople } from '../engine/characters';
import { economyLaws, fiscalPolicies, initialEconomy } from '../engine/economy';
import { TAX_POLICIES } from '../engine/tax-policy';
import { CONCESSIONS } from '../engine/parliament';
import { scienceById } from '../engine/science-tech';
import { nationResearch } from '../engine/research';
import { TRADE_LAWS } from '../data/resources';
import type { UiContext } from './context';
import { escape, icon } from './icons';
import { portrait } from './person-portrait';
import { effectHint } from './research-dossier';

const fiscalHints = {
  PUBLIC_WORKS: '잔여 민수공장의 20%를 공공사업에 배정 · 실업률 감소',
  DEFICIT_BONDS: '건설 속도 +20% · 인플레이션 +1%p/일',
  AUSTERITY: '건설 속도 −15% · 인플레이션 −0.16%p/일',
};

export function nationEffects(ctx: UiContext, id: string) {
  const { state } = ctx.construction;
  const economy = state.economy?.[id] ?? initialEconomy(id);
  const politics = state.politics?.[id];
  const trade = TRADE_LAWS[state.resources?.nations[id]?.law ?? 'LIMITED_EXPORTS'];
  const law = economyLaws[economy.law];
  const tax = TAX_POLICIES[economy.taxLevel ?? 'STANDARD'];
  const signed = (n: number) => `${n > 0 ? '+' : ''}${(n * 100).toFixed(1)}`;
  const badge = (title: string, description: string, image: string, until?: number) => {
    if (until !== undefined && until <= state.tick) return '';
    const time = until === undefined ? '' : `\n남은 기간 ${Math.ceil((until - state.tick) / 4)}일`;
    return `<div class="nation-effect" data-nation-effect="${escape(title)}" tabindex="0" data-hint="${escape(title + '\n' + description + time)}">${image}<b>${escape(title)}</b></div>`;
  };
  const effects = [
    ...(id === 'USA'
      ? [badge('적극적 방위전략', 'AI 전선 배정 목표 · 동맹국 영토 80%', icon('flag'))]
      : []),
    ...(id === 'POL' && state.army?.europe?.partitioned
      ? [
          badge(
            '폴란드 분할',
            '폴란드 동부 소련 편입 · 서부 독일 편입 · 독일 및 소련과 강제 종전',
            icon('flag'),
          ),
        ]
      : []),
    ...(id === 'FRA'
      ? [badge('분열된 정부', '파리 함락 시 항복도 70%p · 나머지 핵심 도시의 합계는 30%p', icon('flag'))]
      : []),
    ...(tax.income !== 1
      ? [
          badge(
            tax.name,
            `민간 세입 ×${tax.income} · 주 소요 위험 목표 ${tax.unrest > 0 ? '+' : ''}${tax.unrest}%p`,
            icon('currency'),
          ),
        ]
      : []),
    badge(
      trade.name,
      `건설 속도 ${signed(trade.construction)}% · 생산 효율 성장 ${signed(trade.production)}%`,
      icon('lever'),
    ),
    badge(
      law.name,
      `민수 소비재 ${signed(law.goods)}% · ${economy.law === 'DEPRESSION' ? '건설 속도 −25%' : `군사 시설 건설 속도 ${signed(law.military)}%`}`,
      icon('currency'),
    ),
    ...economy.policies.map((id) => badge(fiscalPolicies[id], fiscalHints[id], icon('currency'))),
    ...Object.entries(politics?.parliament?.concessions ?? {}).map(([key, until]) => {
      const policy = CONCESSIONS[key as keyof typeof CONCESSIONS];
      return badge(policy.name, policy.effect, icon('flag'), until);
    }),
    ...(economy.weeklyModifiers ?? []).map((mod) =>
      badge(
        weeklyBriefs[mod.kind].title,
        [
          mod.construction && `건설 속도 ${signed(mod.construction)}%`,
          mod.production && `생산량 ${signed(mod.production)}%`,
          mod.goods && `민수 소비재 배정 ${signed(mod.goods)}%p`,
          mod.shortage && `자원 부족 페널티 완화 ${signed(mod.shortage)}%`,
        ]
          .filter(Boolean)
          .join(' · '),
        icon('book'),
        mod.until,
      ),
    ),
    ...nationResearch(state, id).completed.flatMap((key) => {
      const tech = scienceById.get(key);
      return tech ? [badge(tech.name, effectHint(tech.effects), icon('research'))] : [];
    }),
  ];
  if (economy.rationingUntil)
    effects.push(badge('식량 배급제', '식량 소비 −30%', icon('resources'), economy.rationingUntil));
  const stop = economy.workStoppage;
  if (stop)
    effects.push(
      badge(
        '공사 중단',
        `${ctx.index.states.get(stop.stateId)?.name ?? '해당 주'} 건설 중단`,
        icon('city'),
        stop.until,
      ),
    );
  if (politics?.weekly?.decreeLockUntil)
    effects.push(
      badge('긴급칙령 제한', '긴급 대통령령 사용 불가', icon('flag'), politics.weekly.decreeLockUntil),
    );
  if (economy.financialCrisis || economy.crashTicks)
    effects.push(
      badge(
        '금융 위기',
        '가용 건설 민수공장 절반 동결',
        icon('currency'),
        economy.financialCrisis ? undefined : state.tick + economy.crashTicks,
      ),
    );
  const people = assignedPeople(state, id).map((person) =>
    badge(
      person.name,
      [
        ctx.index.states.get(person.stateId)?.name,
        roleEffects[person.role],
        `${ideologyEffects[person.ideology]} +${personIdeologyGrowth(person.role).toFixed(2)}`,
      ]
        .filter(Boolean)
        .join('\n'),
      portrait(person.appearance, person.role),
    ),
  );
  return `<h3>국가 효과</h3><div class="nation-effects">${effects.join('')}</div>${people.length ? `<h3>배치 인물</h3><div class="nation-effects">${people.join('')}</div>` : ''}`;
}

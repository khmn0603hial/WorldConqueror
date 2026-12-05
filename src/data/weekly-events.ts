import type { WeeklyEventKind } from '../types/weekly-events';

export const weeklyBriefs: Record<
  WeeklyEventKind,
  {
    title: string;
    copy: string;
    yes: string;
    no?: string;
    yesEffect: string;
    noEffect?: string;
  }
> = {
  hunger_march: {
    title: '배고픔의 행진',
    copy: '실업자와 배급을 기다리던 시민들이 구호 대책을 요구했다.',
    yes: '구호식량 방출',
    no: '군경으로 해산',
    yesEffect: '구호 · 건설 14일간 −15%, 정당성 +4, 여당 지지 +2%p',
    noEffect: '해산 · 정당성 −5, 급진파 지지와 거리 무장 증가',
  },
  financial_crash: {
    title: '화폐 붕괴와 뱅크런',
    copy: '화폐 가치가 무너졌다. 은행 창구에 인출을 요구하는 줄이 늘어서고 있다.',
    yes: '긴축·화폐 개혁',
    no: '긴급 국채 발행',
    yesEffect: '개혁 · 물가 40%, 30일간 가용 건설 공장 절반 동결, 정당성 −10, 여당 지지 −12%p',
    noEffect: '국채 · 물가 70%, 소비재 +10%p, 14일 뒤 재점검',
  },
  depression_recovery: {
    title: '대공황 극복 선언',
    copy: '실업률이 12% 이하로 떨어졌다. 비상 경제체제를 전환할 수 있다.',
    yes: '민수 경제 정상화',
    yesEffect: '민수 중심 경제 전환 · 여당 지지 +5%p · 정당성 +5',
  },
  industrial_accident: {
    title: '노후 설비 산업 재해',
    copy: '노후 산업 시설에 사고가 발생했다. 피해 보상과 설비 점검이 요구되고 있다.',
    yes: '보상·안전 투자',
    no: '사고 은폐',
    yesEffect: '투자 · 건설 14일간 −10%, 정당성 +3',
    noEffect: '은폐 · 정치력 −15, 여당 지지 −2%p, 피해 지역 소요 +15%p',
  },
  resource_black_market: {
    title: '자원 암시장 적발',
    copy: '물자 공급이 끊기면서 비공식 유통망이 커졌다.',
    yes: '단속·물자 몰수',
    no: '비공식 유통 묵인',
    yesEffect: '몰수 · 정치력 −20, 해당 자원 +150, 정당성 +2',
    noEffect: '묵인 · 30일간 군수 생산의 자원 부족 손실 절반 완화, 물가 +5%p, 소비재 +3%p',
  },
  convoy_shortage: {
    title: '해상 봉쇄 물자난',
    copy: '해외 수입로의 해상 운송 효율이 50% 아래로 떨어졌다.',
    yes: '배급 축소',
    no: '민간 상선 징발',
    yesEffect: '배급 · 21일간 소비재 −5%p, 정당성 −4, 여당 지지 −3%p',
    noEffect: '징발 · 건설 21일간 −10%, 해상 수송 효율 +30%p',
  },
  coalition_crisis: {
    title: '연립정부 붕괴 위기',
    copy: '연정 파트너들이 국정 운영을 재협상하자고 요구했다.',
    yes: '연정 요구 수용',
    no: '연정 해제·조기 총선',
    yesEffect: '수용 · 30일간 소비재 +5%p, 연정 유지',
    noEffect: '결렬 · 즉시 총선 및 의석 재배분, 정당성 −8',
  },
  general_strike: {
    title: '전국 총파업 발발',
    copy: '실업과 산업 지역의 소요가 전국적인 파업으로 번졌다.',
    yes: '임금·배급 협상',
    no: '계엄령으로 진압',
    yesEffect: '협상 · 30일간 소비재 +8%p, 공사 중단 해제',
    noEffect: '진압 · 정당성 −6, 14일간 산업 생산과 건설 −50%, 공산당 무장력 +15',
  },
  street_clashes: {
    title: '도심 가두 충돌',
    copy: '공산파와 파시스트 양측의 거리 무장력이 동시에 40을 넘어섰다.',
    yes: '중립 치안 유지',
    no: '파시스트 측 방조',
    yesEffect: '중립 · 정치력 −25, 양측 무장력 −10, 정당성 +2',
    noEffect: '방조 · 파시스트 지지 +4%p, 무장력 +15, 정당성 −8',
  },
  constitutional_crisis: {
    title: '헌정 위기와 사법부 반발',
    copy: '긴급칙령이 연달아 발동되자 의회와 사법부가 항의했다.',
    yes: '의회 권한 보장',
    no: '관료 인사 개편',
    yesEffect: '권한 보장 · 정당성 +5, 긴급칙령 60일 금지',
    noEffect: '개편 · 정당성 −10, 야당 무장력 +12',
  },
  military_coup: {
    title: '군부의 최후통첩',
    copy: '낮은 정당성과 군사 인사의 불충이 겹쳐 군부가 내각 재편을 요구했다.',
    yes: '군부 요구 수용',
    no: '문민 내각 유지',
    yesEffect: '수용 · 군사 인사의 이념에 따라 보수 또는 파시스트 집권, 의회 정지, 정당성 40',
    noEffect: '거부 · 군사 인사 해임, 정당성 −8, 30일간 산업 생산 −15%',
  },
  war_bonds: {
    title: '전시 애국 채권 열풍',
    copy: '개전 초기 시민들이 전시 경제를 지원하기 위해 모였다.',
    yes: '국민 채권 모집',
    no: '고철·희토류 헌납',
    yesEffect: '채권 · 30일간 건설·생산 +15%',
    noEffect: '헌납 · 철강과 희토류 각각 +250',
  },
};

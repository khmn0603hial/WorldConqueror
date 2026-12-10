type Addition = [
  id: string,
  name: string,
  category: 'politics' | 'industry' | 'research' | 'diplomacy',
  prerequisite?: string,
];

export const focusAdditions: Record<number, Addition[]> = {
  1930: [
    ['municipal-credit', '지방 신용 금고', 'politics'],
    ['public-repairs', '공공시설 보수', 'industry'],
    ['workshop-standards', '공방 표준 조사', 'research'],
  ],
  1931: [
    ['bank-supervision', '은행 감독 강화', 'politics'],
    ['emergency-housing', '긴급 주택 사업', 'industry'],
    ['industrial-training', '산업기술 직업학교', 'research'],
  ],
  1932: [
    ['civil-service', '공무 체계 정비', 'politics'],
    ['domestic-orders', '국내 공공 조달', 'industry'],
    ['electrical-standards', '전기설비 규격화', 'research'],
  ],
  1934: [['rearmament', '재무장', 'politics']],
  1935: [['field-exercises', '합동 야전 훈련', 'research']],
  1936: [['armored-school', '기갑 교육단', 'research']],
  1937: [['general-staff', '참모본부 개편', 'politics']],
  1940: [
    ['benelux-bypass', '베네룩스 우회', 'diplomacy', 'western-trade'],
    ['western-commands', '서부 지휘부 재편', 'politics'],
    ['repair-depots', '철도 정비창', 'industry'],
  ],
  1941: [
    ['field-commands', '야전 지휘부 개편', 'politics'],
    ['winter-railways', '동계 철도 정비', 'industry'],
  ],
  1942: [
    ['industrial-safety', '전시 작업장 안전 규정', 'politics'],
    ['rail-repair', '철도 복구 역량 확장', 'industry'],
  ],
  1943: [
    ['civil-defense', '민방위 체계 재편', 'politics'],
    ['dispersed-assembly', '분산 조립 공정', 'research'],
  ],
  1944: [
    ['trade-integration', '대륙 물류 표준화', 'research'],
    ['industrial-integration', '대륙 산업 통합', 'industry'],
    ['civil-shelters', '민간 대피시설 정비', 'industry'],
    ['emergency-transport', '비상 수송계획', 'research'],
  ],
  1945: [
    ['industrial-recovery', '대륙 산업 복구', 'industry'],
    ['technical-cooperation', '기술 협력 위원회', 'research'],
    ['regional-administration', '지역 행정 통합', 'politics'],
    ['mainline-modernization', '간선 철도 현대화', 'industry'],
    ['final-staff-reform', '통합 참모 체계', 'research'],
  ],
};

export const alternateAdditions: Record<number, Addition[]> = {
  1: [
    ['federal-investment', '연방 기반시설 투자', 'industry'],
    ['parliamentary-reform', '의회 개혁', 'politics'],
  ],
  2: [
    ['worker-schools', '노동자 기술 교육', 'research'],
    ['planning-council', '산업 계획 위원회', 'politics'],
  ],
  3: [
    ['crown-industry', '왕립 산업 증설', 'industry'],
    ['crown-administration', '연방 행정 개편', 'politics'],
  ],
};

export const addedGermanFocusIds = new Set(
  [...Object.values(focusAdditions), ...Object.values(alternateAdditions)].flat().map(([id]) => id),
);

import { alternateAdditions, focusAdditions } from './german-focus-additions.ts';

export const germanBranches = ['파시즘', '민주주의', '공산주의', '왕당복고'] as const;
export const germanPlans = [
  [1930, '대공황의 그림자와 흔들리는 공화국'],
  [1931, '신용 붕괴와 가두의 함성'],
  [1932, '의회 마비와 비상 통치의 유혹'],
  [1933, '정권의 격변과 체제 분기'],
  [1934, '전권 확립과 군비 재건 착수'],
  [1935, '자르 복귀와 징병·중공업 시동'],
  [1936, '라인란트 재무장과 4개년 경제'],
  [1937, '자원 자급과 기갑 교리 태동'],
  [1938, '안슐루스와 뮌헨 담판'],
  [1939, '최후통첩과 개전 체제 돌입'],
  [1940, '서부 돌파와 대륙 질서 재편'],
  [1941, '동부 원정과 장기전 시험대'],
  [1942, '보급 위기와 전시 경제 전환'],
  [1943, '총력전 선포와 방공·지하화'],
  [1944, '무패의 성채와 대륙 패권 / 본토 방어와 최후의 결단'],
  [1945, '대게르만국 선포'],
] as const;

type Category = 'politics' | 'diplomacy' | 'research' | 'industry';
type Row = [
  id: string,
  name: string,
  category: Category,
  days: number,
  prerequisite?: string,
  branch?: number,
];
const chapters: Record<number, Row[]> = {
  1930: [
    ['relief-works', '실업자 공공근로', 'industry', 50],
    ['republic-dialogue', '공화국 내각의 긴급 협의', 'politics', 35],
    ['industrial-survey', '산업 설비 실태조사', 'research', 45],
  ],
  1931: [
    ['bank-stabilization', '은행 신용 안정화', 'politics', 45],
    ['municipal-infrastructure', '지방 기반시설 투자', 'industry', 55, 'relief-works'],
    ['industrial-standards', '산업 표준과 공정 개선', 'research', 55, 'industrial-survey'],
  ],
  1932: [
    ['constitutional-talks', '의회 타협 회담', 'politics', 40, 'republic-dialogue'],
    ['employment-plan', '전국 고용 회복 계획', 'industry', 55, 'municipal-infrastructure'],
    ['civilian-technology', '민수 기술 현대화', 'research', 55, 'industrial-standards'],
  ],
  1934: [
    ['mandate', '화염 속의 전권위임장', 'politics', 55],
    ['versailles', '베르사유 사슬 균열 타진', 'diplomacy', 25, 'mandate'],
    ['civil-engineering', '표준화 토목 공학', 'research', 60],
    ['autobahn', '아우토반 간선·치안 정비', 'industry', 45, 'civil-engineering'],
    ['republic-guarantees', '공화국 헌정 수호', 'politics', 45, undefined, 1],
    ['workers-councils', '노동자 평의회 설치', 'politics', 45, undefined, 2],
    ['federal-crown', '연방 군주국 복원', 'politics', 45, undefined, 3],
    ['fascist-treasury', '국가 세입 확충', 'politics', 35, 'mandate', 0],
    ['democratic-treasury', '의회 예산 개혁', 'politics', 35, 'republic-guarantees', 1],
    ['communist-treasury', '공영 기업 배당', 'politics', 35, 'workers-councils', 2],
    ['monarchist-treasury', '왕실 세입 정비', 'politics', 35, 'federal-crown', 3],
  ],
  1935: [
    ['oath', '장교단 충성 서약과 징병 부활', 'politics', 45],
    ['daimler-investment', '다임러-벤츠 투자', 'industry', 45],
    ['saar', '거대한 외교타협: 해군·자르 담판', 'diplomacy', 60, 'oath'],
    ['assembly', '컨베이어 조립·화기 규격화', 'research', 50],
    ['spandau', '슈판다우 병기창·특수강 증설', 'industry', 45, 'assembly'],
    ['social-housing', '공공주택과 일자리', 'industry', 60, 'republic-guarantees', 1],
    ['public-steel', '제철업 공영화', 'industry', 60, 'workers-councils', 2],
    ['crown-railworks', '왕립 철도 공방', 'industry', 60, 'federal-crown', 3],
  ],
  1936: [
    ['rhineland', '라인란트 진주와 사경제 통제', 'politics', 40],
    ['rome', '로마·발칸 통상 각서', 'diplomacy', 25, 'rhineland'],
    ['axis-charter', '로마·베를린 추축 창설', 'diplomacy', 40, 'rome'],
    ['coal', '석탄 액화·중공업 단지 연구', 'research', 80],
    ['refineries', '합성 정유·공단 슬롯 확장', 'industry', 55, 'coal'],
    ['republican-institutes', '공화국 기술연구소', 'research', 60, 'social-housing', 1],
    ['planned-production', '계획생산 기술학교', 'research', 60, 'public-steel', 2],
    ['royal-technical-academy', '왕립 기술원', 'research', 60, 'crown-railworks', 3],
  ],
  1937: [
    ['krupp-investment', '크루프 투자', 'industry', 45],
    ['allocation', '전시 자원 할당위원회', 'politics', 45, 'refineries'],
    ['nordic', '북유럽 철광석·추축 결속', 'diplomacy', 35, 'allocation'],
    ['chassis', '전차 차체·공작기계 표준화', 'research', 70],
    ['waterway', '내륙 수운·군수병기창 확충', 'industry', 50, 'chassis'],
  ],
  1938: [
    ['rheinmetall-investment', '라인메탈 투자', 'industry', 45],
    ['command', '총통 직할 작전명령 계통', 'politics', 40],
    ['anschluss', '안슐루스 — 빈으로 가는 행진', 'diplomacy', 35, 'command'],
    ['munich', '뮌헨 협정 — 벼랑 끝 중재 담판', 'diplomacy', 60, 'anschluss'],
    ['combined-arms', '기갑 기동·근접항공 협동', 'research', 55],
    ['airfields', '전차·비행장 라인 증설', 'industry', 40, 'combined-arms'],
  ],
  1939: [
    ['czech', '체코 병합 최후통첩', 'diplomacy', 25, 'munich'],
    ['memel', '메멜 반환 요구', 'diplomacy', 20],
    ['pact', '비밀 의정서와 국경선 거래', 'diplomacy', 40],
    ['danzig', '단치히 아니면 전쟁', 'diplomacy', 30],
    ['field-supply', '야포·전투기·보급 전력화', 'research', 60],
    ['reserves', '개전 탄약·연료 총비축', 'industry', 45],
  ],
  1940: [
    ['administration', '점령지 행정관 파견', 'politics', 55],
    ['western-trade', '서부·북유럽 협력 압박', 'diplomacy', 30],
    ['automation', '공정 자동화·신형 기갑 연구', 'research', 65],
    ['occupied-rails', '점령지 공장·철도망 개조', 'industry', 50, 'administration'],
  ],
  1941: [
    ['barbarossa', '바르바로사 작전', 'diplomacy', 60],
    ['labor', '전시 노동 총동원령', 'politics', 55],
    ['axis', '추축·동방 참전 외교', 'diplomacy', 30],
    ['winter', '동부 혹한·기갑 보급 기술', 'research', 70],
    ['gauge', '동부 궤간 개조·연료 확충', 'industry', 55, 'winter'],
  ],
  1942: [
    ['minister', '군수장관 전권과 긴급칙령', 'politics', 50],
    ['oil-ports', '유전·항만 벼랑 끝 협상', 'diplomacy', 40],
    ['shifts', '전시 3교대·생산 극대화', 'research', 70],
    ['workshops', '합성 정유·야전 정비창 증설', 'industry', 55, 'shifts'],
  ],
  1943: [
    ['total-war', '스포츠궁전 총력전 선포', 'politics', 50],
    ['neutral-trade', '동맹 결속·중립 통상 유지', 'diplomacy', 25],
    ['underground', '지하화 공법·방공/레이더', 'research', 80],
    ['flak', '지하 군수공장·대공포 배치', 'industry', 55, 'underground'],
  ],
  1944: [
    ['unbroken', '무패의 성채 — 1944 무손실 증명', 'politics', 50],
    ['recognition', '승전 외교 — 대륙 질서 영구 승인', 'diplomacy', 45, 'unbroken'],
    ['late-weapons', '승전 기술 — 차세대 제국 병기', 'research', 75, 'unbroken'],
    ['integration', '제국 수도권·대륙 간선 통합', 'industry', 55, 'unbroken'],
    ['emergency', '반체제 숙청·비상 치안령', 'politics', 50],
    ['armistice', '말기 휴전·중재 막후 타협', 'diplomacy', 60],
    ['late-defense', '통계적 품질관리·말기 방어병기', 'research', 45],
    ['fortify', '본토 요새화·비상 배급 통제', 'industry', 45],
  ],
  1945: [['proclamation', '대게르만국 선포', 'politics', 60, 'recognition']],
};
export const defensiveFocuses = new Set([
  'emergency',
  'armistice',
  'late-defense',
  'fortify',
  'civil-shelters',
  'emergency-transport',
]);
function chapterNodes(year: number, rows: Row[], branch?: number) {
  return rows.map(([id, name, category, , prerequisite], i) => ({
    id,
    name,
    category,
    days: Math.floor((365 * (i + 1)) / rows.length) - Math.floor((365 * i) / rows.length),
    prerequisite,
    branch,
    year,
  }));
}
const extraRows = (additions: (typeof focusAdditions)[number] = []): Row[] =>
  additions.map(([id, name, category, prerequisite]) => [id, name, category, 0, prerequisite]);
export const germanFocuses = Object.entries(chapters)
  .flatMap(([key, original]) => {
    const year = Number(key);
    const rows = [...original.filter((row) => !row[5]), ...extraRows(focusAdditions[year])];
    if (year === 1944)
      return [false, true].flatMap((defensive) =>
        chapterNodes(
          year,
          rows.filter(([id]) => defensiveFocuses.has(id) === defensive),
          0,
        ),
      );
    return chapterNodes(year, rows, year >= 1934 ? 0 : undefined);
  })
  .concat(
    [1, 2, 3].flatMap((branch) =>
      chapterNodes(
        1934,
        [
          ...Object.values(chapters)
            .flat()
            .filter((row) => row[5] === branch),
          ...extraRows(alternateAdditions[branch]),
        ],
        branch,
      ),
    ),
  );
export type GermanFocus = (typeof germanFocuses)[number];
export const focusById = new Map(germanFocuses.map((focus) => [focus.id, focus]));
export const industrialInvestments = new Set([
  'daimler-investment',
  'krupp-investment',
  'rheinmetall-investment',
]);
export const treasuryFocuses = new Set([
  'fascist-treasury',
  'democratic-treasury',
  'communist-treasury',
  'monarchist-treasury',
]);
export const expansionFocuses = new Set([
  'barbarossa',
  'benelux-bypass',
  'saar',
  'rhineland',
  'anschluss',
  'munich',
  'czech',
  'memel',
  'danzig',
]);

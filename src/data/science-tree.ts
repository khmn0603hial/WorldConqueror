import type { ScienceBranch, ScienceModifiers, ScienceTechNode } from '../types/research';

export const SCIENCE_LABELS: Record<ScienceBranch, string> = {
  MOTOR_INFANTRY: '차량화 보병',
  MOTOR_ARTILLERY: '차량화 포병',
  LOGISTICS_TECH: '보급·철도',
  CONSTRUCTION_TECH: '공업·건설',
  INDUSTRY_TECH: '산업·생산',
  AGRICULTURE_SYNTH_TECH: '비료·화학',
  RADAR_TECH: '레이더·전자',
  COMPUTING_NUCLEAR_TECH: '전산·핵물리',
};

type Level = [name: string, year: number, days: number, effects: Partial<ScienceModifiers>];
const branches: Record<ScienceBranch, Level[]> = {
  MOTOR_INFANTRY: [['보병 수송 트럭', 1933, 42, {}]],
  MOTOR_ARTILLERY: [['차량 견인 야포', 1934, 42, {}]],
  LOGISTICS_TECH: Array.from({ length: 5 }, (_, i) => [
    '철도 수송·보급 (+1 프로빈스) ' + (i + 1),
    1930 + i * 3,
    35 + i * 8,
    {},
  ]),
  CONSTRUCTION_TECH: [
    ['표준화 토목 공학', 1930, 30, { constructionSpeedBonus: 0.1 }],
    ['철근 콘크리트 고층 공법', 1933, 30, { maxSlotsBonus: 0.15 }],
    ['조립식 중공업 단지', 1936, 45, { maxSlotsBonus: 0.2, constructionSpeedBonus: 0.1 }],
    ['전시 분산·지하화 공법', 1939, 60, { maxSlotsBonus: 0.25, bombingProtection: 0.2 }],
    ['초고속 프리패브 대량 공단', 1943, 75, { maxSlotsBonus: 0.3, constructionSpeedBonus: 0.15 }],
  ],
  INDUSTRY_TECH: [
    ['테일러 과학적 관리법', 1930, 30, { efficiencyCapBonus: 0.1 }],
    ['컨베이어 조립 라인 확장', 1933, 30, { efficiencyCapBonus: 0.1, efficiencyRetentionBonus: 0.1 }],
    ['정밀 공작기계 표준화', 1937, 60, { efficiencyCapBonus: 0.15, efficiencyRetentionBonus: 0.15 }],
    ['전시 3교대·공정 자동화', 1940, 45, { efficiencyCapBonus: 0.15, factoryOutputBonus: 0.1 }],
    ['통계적 품질관리(SQC)', 1943, 60, { efficiencyCapBonus: 0.2, efficiencyRetentionBonus: 0.2 }],
  ],
  AGRICULTURE_SYNTH_TECH: [
    ['하버-보슈 암모니아 합성 개량', 1930, 30, { foodOutputBonus: 0.15 }],
    ['과인산석회·복합 화학비료', 1934, 30, { foodOutputBonus: 0.2 }],
    ['석탄 액화 및 합성 고무 공정', 1937, 60, { syntheticOutputBonus: 0.35 }],
    ['고수확 품종 개량 및 농기계화', 1940, 45, { foodOutputBonus: 0.25 }],
    ['유기인계 살충제·집중 식량 증산', 1943, 60, { foodOutputBonus: 0.3, rationUseReduction: 0.15 }],
  ],
  RADAR_TECH: [
    ['단파 무선 방향 탐지기', 1931, 30, { radarRangeBonus: 1, interceptionBonus: 0.05 }],
    ['체인 홈 조기경보 레이더', 1935, 60, { radarRangeBonus: 2, surpriseBombingProtection: 0.15 }],
    ['센티미터파 마그네트론', 1938, 75, { radarRangeBonus: 2, interceptionPenaltyReduction: 0.5 }],
    ['사격통제 레이더 연동', 1941, 60, { targetingBonus: 0.2 }],
    ['근접 신관 및 초정밀 레이더', 1944, 90, { radarRangeBonus: 3, bomberInterceptBonus: 0.3 }],
  ],
  COMPUTING_NUCLEAR_TECH: [
    ['로터식 기계 암호기', 1931, 30, { researchSpeedBonus: 0.03, encryptionBonus: 0.15 }],
    ['튜링 전기기계식 해독기', 1936, 60, { decryptionBonus: 0.25, intelligenceCombatBonus: 0.05 }],
    ['핵분열 연쇄반응 기초 이론', 1939, 60, { researchSpeedBonus: 0.05, atomicPrerequisite: 1 }],
    ['콜로서스 진공관 전자계산기', 1942, 75, { researchSpeedBonus: 0.1, decryptionBonus: 0.35 }],
    ['우라늄 농축 및 핵무기 공학', 1944, 90, { strategicUnlock: 1 }],
  ],
};

export const SCIENCE_TREE: ScienceTechNode[] = (Object.keys(branches) as ScienceBranch[]).flatMap(
  (branch) =>
    branches[branch].map(([name, targetYear, baseDays, effects], index) => ({
      id: `science:${branch}:${index + 1}`,
      branch,
      tier: index + 1,
      name,
      targetYear,
      baseDays,
      effects,
      isBreakthrough: baseDays >= 60,
      prerequisiteId: index ? `science:${branch}:${index}` : null,
    })),
);

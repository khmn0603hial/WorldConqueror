import type { PersonRole } from '../types/characters';

export const roleLabels: Record<PersonRole, string> = {
  cabinet: '내각',
  military: '군사',
  agitator: '선동가',
  minister: '경제장관',
  spy: '스파이',
};
export const roleIcons: Record<PersonRole, string> = {
  cabinet: 'flag',
  military: 'target',
  agitator: 'lever',
  minister: 'currency',
  spy: 'compass',
};
const roles: PersonRole[] = ['cabinet', 'military', 'agitator', 'minister', 'spy'];
const names: Record<string, string[]> = {
  GER: ['오토 바이스', '에리히 크라우스', '마르타 베르너', '한스 켈러', '엘자 슈타인'],
  USA: ['아서 리드', '헬렌 워드', '조지 브룩스', '클라라 밀러', '월터 헤이즈'],
  GBR: ['에드윈 클라크', '앨리스 벨', '로버트 필즈', '마거릿 콜', '해럴드 쇼'],
  FRA: ['뤼시앵 모로', '장 르루', '클레르 베르나르', '잔 뒤부아', '앙리 르노'],
  SOV: ['이반 볼코프', '니나 소콜로바', '파벨 오를로프', '베라 페트로바', '알렉세이 레베데프'],
  ITA: ['루카 페리', '마르코 리치', '소피아 콘티', '카를로 로시', '엘레나 모레티'],
  JPN: ['다카하시 렌', '모리 켄지', '이토 하루', '나카무라 아키', '오카다 나오'],
  KOR: ['김현우', '박성호', '윤정희', '최도윤', '한서연'],
  CHN: ['리원', '장웨이', '천리', '왕샤오', '류밍'],
};
const fallback = ['아드리안', '헬레나', '마르틴', '레나', '다니엘'];
const germanCabinet = [
  ['요제프 괴벨스', 'agitator', '선동가'],
  ['알베르트 슈페어', 'cabinet', '건축가'],
  ['프리츠 토트', 'minister', '경제'],
  ['헤르만 괴링', 'military', '공군'],
  ['하인리히 힘러', 'military', '친위대'],
] as const;
export function characters(nation: string, includeCabinet = false) {
  const seed = Array.from(nation).reduce((n, ch) => n * 31 + ch.charCodeAt(0), 0);
  const roster = roles.map((role, id) => ({
    id,
    role,
    name: (names[nation] ?? fallback)[id],
    ideology: (seed + id) % 4,
    appearance: seed + id * 17,
    title: undefined as string | undefined,
  }));
  return nation === 'GER' && includeCabinet
    ? [
        ...roster,
        ...germanCabinet.map(([name, role, title], i) => ({
          id: 5 + i,
          name,
          role,
          title,
          ideology: 3,
          appearance: seed + 101 + 19 * i,
        })),
      ]
    : roster;
}

export const personIdeologyGrowth = (role: PersonRole) => (role === 'agitator' ? 0.3 : 0.07);

export const roleEffects: Record<PersonRole, string> = {
  cabinet: '정치력 +0.08/일',
  military: '배치 주의 소요 위험 목표 −12%p · 전국 실업률 100% 미만에서 적용',
  agitator: '배치 주에서 본인 이념 선전 강화',
  minister: '국가 자원 산출 +10% · 인플레이션 −0.08%p/일',
  spy: '배치 주의 산업 시설 수와 소요 위험 열람',
};
export const ideologyEffects = [
  '배치 주의 공산 지지 성장',
  '배치 주의 민주 지지 성장',
  '배치 주의 왕당 지지 성장',
  '배치 주의 파시스트 지지 성장',
];

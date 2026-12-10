import type { ConstructionState } from '../types/construction';
import { rulingBloc } from './regional-politics.ts';

const starting: Record<string, string> = {
  USA: '허버트 후버',
  GBR: '램지 맥도널드',
  FRA: '앙드레 타르디외',
  GER: '파울 폰 힌덴부르크',
  ITA: '베니토 무솔리니',
  JPN: '하마구치 오사치',
  SOV: '이오시프 스탈린',
};
const leaders: Record<string, Partial<Record<number, string>>> = {
  GER: { 0: '에른스트 텔만', 1: '오토 벨스', 2: '빌헬름 2세', 3: '아돌프 히틀러' },
  USA: { 1: '프랭클린 D. 루스벨트', 2: '허버트 후버' },
  GBR: { 1: '램지 맥도널드', 2: '스탠리 볼드윈', 3: '오즈월드 모즐리' },
  FRA: { 1: '레옹 블룸', 2: '앙드레 타르디외', 3: '프랑수아 드 라로크' },
  SOV: { 0: '이오시프 스탈린', 1: '레프 트로츠키', 2: '니콜라이 부하린', 3: '표도르 단' },
};
export function nationalLeader(s: ConstructionState, id: string) {
  const ruling = rulingBloc(s, id);
  if (id === 'GER' && ruling === 1 && s.germanFocus?.branch === undefined) return starting.GER;
  return leaders[id]?.[ruling] ?? starting[id] ?? '국가 지도자';
}
export const germanFascistCabinet = (s: ConstructionState, id: string) =>
  id === 'GER' && rulingBloc(s, id) === 3;

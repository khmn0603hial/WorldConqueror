export const parties = ['공산·사회주의', '자유·사민주의', '보수·왕당파', '파시스트'];
export const PARTY_COLORS = ['#b85e52', '#588bb7', '#aea05f', '#686573'];

export const partyNames = (id: string) =>
  id === 'SOV'
    ? ['스탈린주의', '트로츠키주의', '부하린파', '멘셰비키']
    : id === 'USA'
      ? ['', '민주당', '공화당', '']
      : id === 'FRA'
        ? [...parties.slice(0, 3), '불의 십자단']
        : parties;
export const partyColors = (id: string) =>
  id === 'SOV' ? ['#821f25', '#ef91b1', '#8d58a7', '#ffffff'] : PARTY_COLORS;

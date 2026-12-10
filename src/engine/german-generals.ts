import type { Army, Commander, Corps } from '../types/army';

type Profile = [name: string, attack: number, defense: number, maneuver: number, logistics: number];
const starting: Profile[] = [
  ['하인츠 구데리안', 10, 9, 10, 8],
  ['발터 모델', 9, 10, 8, 8],
  ['프리드리히 파울루스', 8, 8, 8, 10],
];
const unlocks: Record<string, Profile> = {
  rearmament: ['게르트 폰 룬트슈테트', 9, 10, 8, 9],
  'field-exercises': ['에르빈 롬멜', 10, 8, 10, 8],
  'armored-school': ['에리히 폰 만슈타인', 10, 9, 10, 9],
  'general-staff': ['귄터 폰 클루게', 9, 9, 9, 8],
  command: ['에발트 폰 클라이스트', 9, 9, 10, 8],
  'combined-arms': ['헤르만 호트', 10, 8, 10, 8],
  'field-supply': ['빌헬름 리터 폰 레프', 8, 10, 8, 9],
  'western-commands': ['알베르트 케셀링', 9, 10, 9, 9],
  'field-commands': ['페도어 폰 보크', 10, 9, 9, 8],
  'final-staff-reform': ['고트하르트 하인리치', 8, 10, 9, 9],
};
export const generalForFocus = (id: string) => unlocks[id]?.[0];
export function germanGenerals(army: Army, completed: readonly string[] = []) {
  const existing = new Set(army.generals?.filter((g) => g.nation === 'GER').map((g) => g.stats.name));
  const profiles = [
    ...starting,
    ...completed.flatMap((id) => (unlocks[id] ? [unlocks[id]] : [])),
  ].filter(([name], i, all) => !existing.has(name) && all.findIndex((p) => p[0] === name) === i);
  if (!profiles.length) return army;
  const generals = profiles.map(([name, attack, defense, maneuver, logistics], index) => ({
    id: army.next + index,
    nation: 'GER',
    stats: {
      name,
      attack,
      defense,
      maneuver,
      logistics,
      level: 10,
      loyalty: 85,
      faction: '정규군',
      traits:
        name === starting[0][0]
          ? ['armor-specialist']
          : name === starting[1][0]
            ? ['infantry-artillery-specialist']
            : name === starting[2][0]
              ? ['supply-specialist']
              : [],
      victories: 0,
    },
  }));
  return {
    ...army,
    generals: [...(army.generals ?? []), ...generals],
    next: army.next + generals.length,
  };
}
export function groupCommander(army: Army, unit: Corps) {
  const group = unit.group && army.groups?.find((item) => item.id === unit.group);
  return group ? army.generals?.find((item) => item.id === group.leader)?.stats : unit.commander;
}
export const commanderSupplyUse = (commander?: Commander) =>
  commander?.traits.includes('supply-specialist') ? 0.85 : 1;
export function commanderSpecialties(unit: Corps, commander?: Commander) {
  const line = unit.formation?.line ?? [];
  const share = (weapon: string) =>
    line.length
      ? line.filter((b) => b.weapon === weapon).length / line.length
      : Number(weapon === 'ARMOR' ? unit.type === 'armor' : unit.type === 'infantry');
  const armor = commander?.traits.includes('armor-specialist') ? 0.25 * share('ARMOR') : 0;
  const combined = commander?.traits.includes('infantry-artillery-specialist');
  return {
    attack: 1 + armor + (combined ? 0.1 * share('INFANTRY_EQ') + 0.25 * share('ARTILLERY') : 0),
    defense: 1 + armor,
    artillery: combined ? 1.25 : 1,
  };
}

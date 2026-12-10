import type { ConstructionContext, ConstructionState } from '../types/construction';
import type { GermanAppeal } from '../types/german-focus';
import { focusById } from '../data/german-focuses.ts';
import { enterWar, joinWars } from './subject-wars.ts';
import { notifyWarEntries } from './factions.ts';
import { initialPolitics } from './politics.ts';
import { eliminated, warTargetBlock } from './diplomacy.ts';
import { guaranteesIndependence } from './guarantees.ts';
import { removeAnnexedForces } from './annexed-forces.ts';
import { establishSlovakia } from './focus-territory.ts';
import { breakGermanSovietPact, signPartitionPact } from './partition-pacts.ts';
import { uzhhorodProvinceId } from '../data/czech-partition.ts';
import { gameYear } from './research.ts';

const targets: Record<string, string> = {
  saar: 'GBR',
  anschluss: 'AUS',
  munich: 'CZE',
  czech: 'CZE',
  memel: 'LIT',
  pact: 'SOV',
  danzig: 'POL',
  versailles: 'ITA',
  rome: 'ITA',
  nordic: 'SWE',
  'western-trade': 'NOR',
  axis: 'ROM',
  'oil-ports': 'ROM',
  'neutral-trade': 'SWE',
  recognition: 'ITA',
  unbroken: 'GER',
  proclamation: 'GER',
};
const ultimatums = new Set(['anschluss', 'munich', 'czech', 'memel', 'danzig']);
export const beneluxTargets = (s: ConstructionState, c: ConstructionContext) =>
  ['BEL', 'HOL', 'LUX'].filter(
    (id) => !warTargetBlock(s, c, 'GER', id) && !s.politics?.GER?.warJustifications?.includes(id),
  );
export function germanWarFocusBlock(s: ConstructionState, c: ConstructionContext, focus: string) {
  if (focus === 'barbarossa') {
    if (gameYear(s.tick) < 1941) return '1941년부터 시작할 수 있습니다.';
    const surrendered = new Set([...(s.army?.capitulated ?? []), ...(s.army?.defeated ?? [])]);
    if (!['FRA', 'BEL', 'HOL', 'LUX'].every((id) => surrendered.has(id)))
      return '프랑스·벨기에·네덜란드·룩셈부르크가 모두 항복해야 합니다.';
    return warTargetBlock(breakGermanSovietPact(s), c, 'GER', 'SOV') ?? '';
  }
  if (focus === 'benelux-bypass')
    return beneluxTargets(s, c).length ? '' : '전쟁명분을 얻을 수 있는 베네룩스 국가가 없습니다.';
  if (!ultimatums.has(focus)) return '';
  const target = targets[focus];
  if (!s.resources?.nations[target] || eliminated(s, c, target))
    return '요구 대상 국가가 존재하지 않습니다.';
  if (
    guaranteesIndependence(s, 'GER', target) ||
    (focus === 'danzig' && guaranteesIndependence(s, 'GER', 'DZG'))
  )
    return '독일의 독립보장이 유지되는 동안 진행할 수 없습니다.';
  return '';
}
export function focusAppeal(s: ConstructionState, focus: string) {
  const target = focus === 'armistice' ? s.resources?.nations.GER?.atWarWith[0] : targets[focus];
  return target && s.resources?.nations[target] ? { focus, target } : undefined;
}
export function germanReport(s: ConstructionState, focus: string, text: string) {
  if (!s.germanFocus) return s;
  return {
    ...s,
    germanFocus: { ...s.germanFocus, reports: [...s.germanFocus.reports, { focus, text }].slice(-40) },
  };
}
function followUp(s: ConstructionState, focus: string, kind: GermanAppeal['followUp']) {
  const f = s.germanFocus!;
  return {
    ...s,
    germanFocus: { ...f, appeals: [...f.appeals, { focus, target: 'GER', followUp: kind }] },
  };
}
function transfer(
  s: ConstructionState,
  c: ConstructionContext,
  name: string,
  owner: string,
  reserve?: string,
) {
  if (!s.army) return s;
  const army = s.army;
  const ids = (c.politicalStates ?? [])
    .filter((r) => r.ownerId === owner && (!name || (r.historicalRegion ?? r.name).includes(name)))
    .flatMap((r) => r.provinceIds)
    .filter(
      (id) =>
        id !== reserve &&
        (army.control[id] ?? army.annexed?.[id] ?? c.profiles.get(id)?.ownerId) === owner,
    );
  const moved = Object.fromEntries(ids.map((id) => [id, 'GER']));
  if (!ids.length) return s;
  return {
    ...s,
    army: removeAnnexedForces(
      {
        ...army,
        control: { ...army.control, ...moved },
        annexed: { ...army.annexed, ...moved },
        focusCores: { ...army.focusCores, ...moved },
      },
      c,
      [owner],
    ),
  };
}
function endGermanWar(s: ConstructionState, target: string) {
  const r = s.resources;
  if (!r?.nations[target] || !r.nations.GER) return s;
  return {
    ...s,
    resources: {
      ...r,
      nations: {
        ...r.nations,
        GER: { ...r.nations.GER, atWarWith: r.nations.GER.atWarWith.filter((n) => n !== target) },
        [target]: {
          ...r.nations[target],
          atWarWith: r.nations[target].atWarWith.filter((n) => n !== 'GER'),
        },
      },
    },
  };
}
const weights: Record<string, number> = {
  saar: 95,
  anschluss: 95,
  munich: 94,
  czech: 92,
  memel: 97,
  pact: 94,
  danzig: 3,
  armistice: 10,
};
export function resolveGermanAppeal(
  s: ConstructionState,
  c: ConstructionContext,
  focus: string,
  target: string,
  accept?: boolean,
) {
  const f = s.germanFocus;
  const pending = f?.appeals.find((entry) => entry.focus === focus && entry.target === target);
  if (!f || !pending || !s.resources?.nations[target]) return s;
  const seed = [...(focus + target)].reduce((n, ch) => Math.imul(n, 31) + ch.charCodeAt(0), s.tick);
  const units = (id: string) => s.army?.corps.filter((u) => u.nation === id).length ?? 0;
  const leverage = Math.min(10, Math.max(-25, units('GER') - units(target)));
  const yes = accept ?? (seed >>> 0) % 100 < (weights[focus] ?? 82) + leverage;
  const next = {
    ...s,
    germanFocus: {
      ...f,
      appeals: f.appeals.filter((entry) => entry.focus !== focus || entry.target !== target),
    },
  };
  let state: ConstructionState = next;
  if (pending.followUp === 'austria') return next;
  if (pending.followUp === 'slovakia') {
    const result =
      accept !== false
        ? establishSlovakia(next, c)
        : transfer(transfer(next, c, '슬로바키아', 'CZE'), c, '루테니아', 'CZE');
    return germanReport(result, focus, accept !== false ? '슬로바키아 괴뢰국 수립' : '슬로바키아 합병');
  }
  const block = germanWarFocusBlock(s, c, focus);
  if (block) return germanReport(next, focus, block);
  if (!yes) {
    if (ultimatums.has(focus)) {
      const allies = Object.values(next.army?.factions ?? {}).find((members) =>
        members.includes(target),
      ) ?? [target];
      for (const enemy of allies) state = enterWar(state, 'GER', enemy);
      state = notifyWarEntries(s, joinWars(state));
    } else if (focus === 'armistice') {
      const politics = state.politics?.GER ?? initialPolitics('GER');
      state = {
        ...state,
        politics: {
          ...state.politics,
          GER: { ...politics, legitimacy: Math.max(0, politics.legitimacy - 5) },
        },
      };
    }
  } else {
    switch (focus) {
      case 'saar':
        state = transfer(next, c, '', 'SAR');
        break;
      case 'anschluss':
        state = followUp(transfer(next, c, '', 'AUS'), focus, 'austria');
        break;
      case 'munich':
        state = transfer(next, c, '주데텐', 'CZE');
        break;
      case 'czech':
        state = followUp(
          ['보헤미아', '모라비아', '주데텐', '루테니아'].reduce<ConstructionState>(
            (result, region) => transfer(result, c, region, 'CZE', uzhhorodProvinceId),
            next,
          ),
          focus,
          'slovakia',
        );
        break;
      case 'memel':
        state = transfer(next, c, '메멜', 'LIT');
        break;
      case 'danzig':
        state = transfer(next, c, '', 'DZG');
        break;
      case 'pact':
        state = signPartitionPact(next);
        break;
      case 'armistice':
        state = endGermanWar(next, target);
        break;
      case 'unbroken':
      case 'proclamation':
        break;
      default: {
        const r = next.resources!;
        const partner = r.nations[target];
        state = {
          ...next,
          resources: {
            ...r,
            nations: {
              ...r.nations,
              [target]: {
                ...partner,
                transitAllies: [...new Set([...partner.transitAllies, 'GER'])],
              },
            },
          },
        };
      }
    }
  }
  if (focus === 'unbroken' && !yes && state.army?.occupation)
    state = {
      ...state,
      army: {
        ...state.army,
        occupation: Object.fromEntries(
          Object.entries(state.army.occupation).map(([key, value]) => [
            key,
            key.startsWith('GER:')
              ? { ...value, resistance: Math.max(0, value.resistance - 15) }
              : value,
          ]),
        ),
      },
    };
  if (focus === 'proclamation' && !yes) {
    const p = state.politics?.GER ?? initialPolitics('GER');
    state = {
      ...state,
      politics: { ...state.politics, GER: { ...p, legitimacy: Math.min(100, p.legitimacy + 5) } },
    };
  }
  return germanReport(
    state,
    focus,
    `${focusById.get(focus)?.name ?? focus} · ${target} ${yes ? '수락' : '거부'}`,
  );
}
export const appealIs = (entries: GermanAppeal[], target: string) =>
  entries.find((entry) => entry.target === target);

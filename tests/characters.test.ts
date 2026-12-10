import test from 'node:test';
import assert from 'node:assert/strict';
import {
  appointPerson,
  assignedPeople,
  processAppointmentRisk,
  restoreAppointments,
} from '../src/engine/characters.ts';
import { eventState } from '../src/engine/coalitions.ts';
import { createConstructionState } from '../src/engine/construction/state.ts';
import {
  advanceGermanFocus,
  cancelGermanFocus,
  germanFocus,
  germanFocusLock,
  selectGermanBranch,
  startGermanFocus,
} from '../src/engine/german-focus.ts';
import { germanFascistCabinet, nationalLeader } from '../src/engine/national-leader.ts';
import { newResourceNation } from '../src/engine/resource-setup.ts';
import { characters } from '../src/data/characters.ts';
import { defensiveFocuses, focusById, germanFocuses } from '../src/data/german-focuses.ts';
import type { ConstructionContext } from '../src/types/construction';
import type { State } from '../src/types/world';

const home = { id: 'berlin', ownerId: 'GER', controllerId: 'GER' } as State;
const foreign = { id: 'paris', ownerId: 'FRA', controllerId: 'FRA' } as State;

const yearTick = (year: number) => (Date.UTC(year, 0, 1) - Date.UTC(1930, 0, 1)) / 21_600_000;
const interwar = germanFocuses.filter((focus) => focus.year <= 1932).map((focus) => focus.id);

test('Germany changes its leader and unlocks the five appointments with the fascist branch', () => {
  const fresh = { ...createConstructionState(), tick: yearTick(1933) };
  assert.equal(nationalLeader(fresh, 'GER'), '파울 폰 힌덴부르크');
  assert.equal(appointPerson(fresh, 'GER', 5, home), fresh);
  assert.equal(selectGermanBranch(fresh, 0), fresh);
  const changed = selectGermanBranch(
    {
      ...fresh,
      germanFocus: { completed: interwar, reports: [], appeals: [] },
    },
    0,
  );
  assert.equal(nationalLeader(changed, 'GER'), '아돌프 히틀러');
  assert.deepEqual(
    characters('GER', germanFascistCabinet(changed, 'GER'))
      .slice(5)
      .map((person) => person.title),
    ['선동가', '건축가', '경제', '공군', '친위대'],
  );
  assert.equal(assignedPeople(appointPerson(changed, 'GER', 5, home), 'GER')[0]?.name, '요제프 괴벨스');
});

test('Germany starts and completes focuses autonomously while the player is abroad', () => {
  const context = { profiles: new Map() } as ConstructionContext;
  const fresh = {
    ...createConstructionState(),
    tick: yearTick(1934),
    resources: { version: 1 as const, nextId: 1, nations: { GER: newResourceNation() }, deals: [] },
  };
  assert.equal(advanceGermanFocus(fresh, context, 'GER'), fresh);
  assert.equal(
    germanFocus(advanceGermanFocus({ ...fresh, tick: 4 }, context, 'FRA')).active?.id,
    'relief-works',
  );
  const started = advanceGermanFocus(
    {
      ...fresh,
      germanFocus: { completed: interwar, reports: [], appeals: [] },
    },
    context,
    'FRA',
  );
  assert.equal(germanFocus(started).active?.id, 'mandate');
  const completed = advanceGermanFocus(
    {
      ...started,
      tick: germanFocus(started).active!.finish,
    },
    context,
    'FRA',
  );
  assert.deepEqual(germanFocus(completed).completed, [...interwar, 'mandate']);
  assert.equal(germanFocus(completed).active?.id, 'versailles');
});

test('Interwar focuses unlock from predecessors and each route stage costs 365 days', () => {
  const context = { profiles: new Map() } as ConstructionContext;
  const fresh = createConstructionState();
  assert.equal(
    germanFocus(startGermanFocus(fresh, context, 'industrial-survey')).active?.id,
    'industrial-survey',
  );
  assert.equal(germanFocusLock(fresh, 'constitutional-talks', context), '선행 중점 필요');
  const available = { ...fresh, germanFocus: { completed: interwar, reports: [], appeals: [] } };
  const stageDays = new Map<string, number>();
  for (const node of germanFocuses) {
    const key = [node.year, node.branch, defensiveFocuses.has(node.id)].join(':');
    stageDays.set(key, (stageDays.get(key) ?? 0) + node.days);
  }
  assert.ok([...stageDays.values()].every((days) => days === 365));
  for (const [branch, id] of [
    [1, 'republic-guarantees'],
    [2, 'workers-councils'],
    [3, 'federal-crown'],
  ] as const) {
    const routed = selectGermanBranch(available, branch);
    assert.equal(germanFocus(startGermanFocus(routed, context, id)).active?.id, id);
    assert.equal(germanFocusLock(routed, 'mandate', context), '파시즘 분기 필요');
  }
});

test('Cancelling a focus clears its remaining time without applying its completion effects', () => {
  const context = { profiles: new Map() } as ConstructionContext;
  const fresh = createConstructionState();
  const active = startGermanFocus(fresh, context, 'relief-works');
  assert.equal(cancelGermanFocus(active, 'industrial-survey'), active);
  const cancelled = cancelGermanFocus(active, 'relief-works');
  assert.equal(germanFocus(cancelled).active, undefined);
  assert.deepEqual(germanFocus(cancelled).completed, []);
  const restarted = startGermanFocus({ ...cancelled, tick: 16 }, context, 'relief-works');
  assert.equal(germanFocus(restarted).active?.finish, 16 + focusById.get('relief-works')!.days * 4);
});

test('Characters can be appointed in a fresh game, reassigned, and dismissed', () => {
  const fresh = createConstructionState();
  assert.equal(appointPerson(fresh, 'GER', 0, foreign), fresh);
  const appointed = appointPerson(fresh, 'GER', 0, home);
  assert.equal(assignedPeople(appointed, 'GER')[0]?.stateId, 'berlin');
  assert.equal(appointPerson(appointed, 'GER', 4, foreign), appointed);
  const spy = appointPerson(appointed, 'GER', 4, home);
  assert.equal(assignedPeople(spy, 'GER').find((person) => person.role === 'spy')?.stateId, 'berlin');
  assert.deepEqual(restoreAppointments([{ id: 4, stateId: 'paris' }], 'GER', [home, foreign]), [
    { id: 4, stateId: 'paris' },
  ]);
  const removed = appointPerson(spy, 'GER', 0);
  assert.deepEqual(restoreAppointments(removed.politics?.GER.appointments, 'GER', [home, foreign]), [
    { id: 4, stateId: 'berlin' },
  ]);
});

test('Severe unrest can remove an assigned person from the roster and records a death', () => {
  let state = appointPerson(createConstructionState(), 'GER', 0, home);
  state.politics!.GER.regional = { berlin: { popularity: [25, 25, 25, 25], risk: 100 } };
  for (let step = 1; step < 80 && assignedPeople(state, 'GER').length; step++)
    state = processAppointmentRisk({ ...state, tick: step * 28 }, 'GER', [home]);
  assert.equal(assignedPeople(state, 'GER').length, 0);
  assert.equal(state.politics?.GER.appointments?.[0].dead, true);
  assert.equal(eventState(state.politics!.GER).history[0].kind, 'person_lost');
  assert.equal(appointPerson(state, 'GER', 0, home), state);
});

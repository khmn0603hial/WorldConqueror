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
import type { State } from '../src/types/world';

const home = { id: 'berlin', ownerId: 'GER', controllerId: 'GER' } as State;
const foreign = { id: 'paris', ownerId: 'FRA', controllerId: 'FRA' } as State;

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

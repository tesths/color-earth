import test from 'node:test';
import assert from 'node:assert/strict';
import { ClassroomStore } from '../lib/classroom-store.js';

test('eight groups are independent and a new classroom starts empty', () => {
  const store = new ClassroomStore();
  assert.equal(store.snapshot().students.length, 8);
  const saved = store.save(1, { ocean: 'blue' }, store.round);
  saved.entry.colors.ocean = 'red';
  assert.equal(store.snapshot().students[0].colors.ocean, 'blue');
  assert.deepEqual(store.snapshot().students[1].colors, {});
  assert.deepEqual(new ClassroomStore().snapshot().students[0].colors, {});
});

test('clearing rejects late uploads from all eight groups', () => {
  const store = new ClassroomStore();
  const round = store.round;
  for (let id = 1; id <= 8; id++) store.save(id, { land: 'green' }, round);
  const cleared = store.clear();
  assert.notEqual(round, cleared.round);
  for (const row of cleared.students) {
    assert.deepEqual(row.colors, {});
    assert.ok(store.save(row.id, { land: 'green' }, round).stale);
  }
  assert.deepEqual(store.snapshot(), cleared);
  assert.ok(store.save(1, { land: 'pink' }, cleared.round).entry);
});

test('invalid colors, regions and groups are rejected', () => {
  const store = new ClassroomStore();
  for (const colors of [{ unknown: 'blue' }, { ocean: 'ultraviolet' }, []]) {
    assert.ok(store.save(1, colors, store.round).error);
  }
  assert.ok(store.save(9, {}, store.round).error);
});

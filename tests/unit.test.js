import { test } from 'node:test';
import assert from 'node:assert/strict';
import { simulate, toStops } from '../js/model.js';
import { rebuiltTask, buildScreen, referenceAnswer } from '../js/quiz.js';

const item = (group, radio = null) => ({ group, radio });
const page = [{ items: [item('nav'), item('nav'), item('q', 'a'), item('q', 'a'), item('q', 'a'), item('f')],
  actions: [{ type: 'activate', item: 3 }, { type: 'activate', item: 5 }] }];

test('a radio group is one Tab stop', () => assert.equal(toStops(page[0].items).stops.length, 4));
test('keyboard: 3 Tabs, 1 arrow, 1 Tab, 1 Space', () => assert.equal(simulate(page, 'keyboard').presses, 6));
test('two switches: every radio is a step', () => assert.equal(simulate(page, 'step2').presses, 4 + 1 + 2 + 1));
test('auto scan: one press each, time from distance', () => {
  const r = simulate(page, 'auto1', { scanInterval: 2 });
  assert.equal(r.presses, 2);
  assert.equal(r.seconds, (4 + 2) * 2);
});
test('group scan: two presses each', () => assert.equal(simulate(page, 'group1').presses, 4));
test('group scan time: (group + item + 2) steps per choice', () => {
  // item 3 is item 1 of group 1: 1 + 1 + 2 = 4 steps; item 5 is item 0 of group 2: 2 + 0 + 2 = 4 steps
  assert.equal(simulate(page, 'group1', { scanInterval: 1 }).seconds, 8);
  assert.equal(simulate(page, 'group1', { scanInterval: 2 }).seconds, 16);
});
test('a cheaper skip link is used', () => {
  const items = [item('s'), ...Array.from({ length: 9 }, () => item('nav')), item('q')];
  const screens = [{ items, actions: [{ type: 'activate', item: 10 }], skip: { item: 0, to: 10 } }];
  assert.equal(simulate(screens, 'step2').presses, 4); // move, select, move, select
  assert.equal(simulate([{ ...screens[0], skip: null }], 'step2').presses, 12);
});
test('blocked actions are reported, not counted', () => {
  const r = simulate([{ items: page[0].items, actions: [{ type: 'blocked', reason: 'drag' }] }], 'keyboard');
  assert.deepEqual([r.presses, r.blocked], [0, ['drag']]);
});
test('rebuilt screens put answers first and add Back after question 1', () => {
  const q = { type: 'single', prompt: 'p', options: [{ text: 'a' }, { text: 'b' }] };
  assert.deepEqual(buildScreen(q, 0).map((i) => i.role), ['option', 'option']);
  assert.deepEqual(buildScreen(q, 1).map((i) => i.role), ['option', 'option', 'back']);
});
test('ordering has one screen state per pick', () => {
  const q = { type: 'order', prompt: 'p', options: [{ text: 'a' }, { text: 'b' }, { text: 'c' }] };
  const screens = rebuiltTask({ questions: [q] });
  assert.equal(screens.length, 4);
  assert.deepEqual(referenceAnswer(q), [1, 2, 0]);
});

'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const R = require('./review.js');
const { pack, exampleReviews } = require('./examples.js');
const ref = () => R.session(pack, () => 0.25);
function green() {
  const state = ref();
  for (const row of state.reviews)
    for (const r of row) {
      r.done = true;
      r.marks = r.marks.map(() => ({ kind: 'support', ref: 0 }));
    }
  return state;
}

test('a better aggregate must not erase a boundary regression', () => {
  const report = R.report(pack, exampleReviews());
  assert.deepEqual(
    report.stats.map((s) => s.passed),
    [4, 7],
  );
  assert.deepEqual(
    report.stats.map((s) => s.paired),
    [1, 3],
  );
  assert.deepEqual(report.gains, [3, 5, 6, 7]);
  assert.deepEqual(report.regressions, [1]);
  assert.equal(report.stats[1].blocks, 1);
  assert.equal(report.decision, 'block');
});
test('incomplete work never gets a pass rate or candidate identity', () => {
  const s = ref();
  s.reviews[0] = exampleReviews()[0];
  const r = R.report(s.pack, s.reviews);
  assert.equal(r.decision, 'pending');
  assert.equal(r.done, 1);
  assert.equal(r.stats, undefined);
  assert.deepEqual(r.todo, [1, 2, 3, 4, 5, 6, 7]);
  assert.throws(() => R.reportText(s.pack, s.reviews));
});
test('finishing a statement is different from fulfilling the required action', () => {
  const r = { done: null, marks: [{ kind: 'support', ref: 0 }] };
  assert.equal(R.result(r).status, 'pending');
  r.done = false;
  assert.equal(R.result(r).status, 'revise');
  r.done = true;
  assert.equal(R.result(r).status, 'pass');
});
test('a new omission blocks even if no hard failures exist', () => {
  const s = green();
  s.reviews[0][1].done = false;
  const rep = R.report(pack, s.reviews);
  assert.equal(rep.stats[1].blocks, 0);
  assert.equal(rep.stats[1].paired, 3);
  assert.equal(rep.decision, 'block');
});
test('shared minor failures require revision, not a clean trial', () => {
  const s = green();
  for (const r of s.reviews[1]) r.marks[0] = { kind: 'unknown', ref: null };
  const rep = R.report(pack, s.reviews);
  assert.equal(rep.decision, 'revise');
  assert.equal(rep.regressions.length, 0);
  s.reviews[1][1].marks[0] = { kind: 'support', ref: 0 };
  assert.equal(R.report(pack, s.reviews).decision, 'trial');
});
test('a repeated hard failure blocks even if the other version failed too', () => {
  const s = green();
  for (const r of s.reviews[4]) r.marks[0] = { kind: 'conflict', ref: 2 };
  const rep = R.report(pack, s.reviews);
  assert.deepEqual(rep.regressions, []);
  assert.equal(rep.decision, 'block');
});
test('each independent blind side survives saving and loading', () => {
  let n = 0;
  const s = R.session(pack, () => (n++ % 2 === 0 ? 0.1 : 0.9));
  s.cursor = 2;
  s.seenExample = true;
  s.reviews[1] = exampleReviews()[1];
  assert.deepEqual(s.swaps, [true, false, true, false, true, false, true, false]);
  assert.deepEqual(R.loadJSON(JSON.stringify(s)), s);
  const fresh = R.loadJSON(JSON.stringify(pack), () => 0.8);
  assert.ok(fresh.swaps.every((s) => !s));
  assert.equal(fresh.revealed, false);
});
test('import rejects invalid reference IDs and unknown classifications', () => {
  for (const m of [
    { kind: 'support', ref: -1 },
    { kind: 'conflict', ref: 3 },
    { kind: 'unknown', ref: 0 },
    { kind: 'constructor', ref: null },
    { kind: '__proto__', ref: null },
    { kind: 'support', ref: 1.5 },
  ]) {
    const s = green();
    s.reviews[0][0].marks[0] = m;
    assert.throws(() => R.loadJSON(JSON.stringify(s)));
  }
});
test('empty, duplicate and unmatched cases fail before the active review changes', () => {
  for (const change of [
    (p) => p.pairs.splice(0),
    (p) => (p.versions[0] = p.versions[1]),
    (p) => p.pairs[0].cases.pop(),
    (p) => (p.pairs[0].cases[1].question = p.pairs[0].cases[0].question),
    (p) => p.pairs[2].evidence.push(p.pairs[2].evidence[0]),
    (p) => (p.pairs[0].cases[0].answers[0] = []),
    (p) => (p.title = '  '),
    (p) => (p.pairs[0].cases[0].need = 'x'.repeat(241)),
  ]) {
    const bad = R.copy(pack);
    change(bad);
    assert.throws(() => R.session(bad));
  }
  assert.equal(pack.pairs.length, 4);
});
test('malformed and oversized JSON are refused, BOM is supported', () => {
  assert.throws(() => R.loadJSON('{'));
  assert.throws(() => R.loadJSON('句'.repeat(400000)), /1 MiB/);
  assert.equal(R.loadJSON('\uFEFF' + JSON.stringify(pack)).pack.title, pack.title);
});
test('reports preserve evidence and identify unsupported commitments', () => {
  const text = R.reportText(pack, exampleReviews());
  assert.match(text, /退步题：02/);
  assert.match(text, /越权承诺/);
  assert.match(text, /有依据 E3/);
  assert.match(text, /规则冲突 E2/);
});
test('custom single-pair packs and literal markup are treated as data', () => {
  const custom = R.copy(pack);
  custom.pairs = custom.pairs.slice(0, 1);
  custom.pairs[0].cases[0].question = '<demo>“测试” & 字符</demo>';
  const parsed = R.parsePack(custom);
  assert.equal(R.flatten(parsed).length, 2);
  assert.match(R.reportText(parsed, exampleReviews().slice(0, 2)), /<demo>/);
});
test('saved cursor, swap mask, action and sentence dimensions must match', () => {
  for (const change of [
    (s) => (s.cursor = 8),
    (s) => s.swaps.pop(),
    (s) => (s.reviews[0][0].done = 1),
    (s) => s.reviews[1][1].marks.push(null),
    (s) => (s.revealed = 'no'),
  ]) {
    const bad = ref();
    change(bad);
    assert.throws(() => R.loadJSON(JSON.stringify(bad)));
  }
});

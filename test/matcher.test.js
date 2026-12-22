import { describe, it } from 'mocha';
import expect from 'expect.js';
import { addCondition, listConditions, parseMatcher, parseMatcherValue, parseMatcherValues, removeCondition } from '../helpers/matcher.js';

describe('matcher conditions', () => {
  it('adds conditions to nested fields without changing the original', () => {
    const matcher = { metadata: { tenant: 'acme' } };
    const result = addCondition(matcher, ['payload', 'amount'], '$eq', 5);
    expect(result).to.eql({ metadata: { tenant: 'acme' }, payload: { amount: 5 } });
    expect(matcher).to.eql({ metadata: { tenant: 'acme' } });
  });

  it('combines comparisons of the same field and replaces plain values', () => {
    let matcher = addCondition({ payload: { amount: 5 } }, ['payload', 'amount'], '$gte', 1);
    matcher = addCondition(matcher, ['payload', 'amount'], '$lt', 10);
    expect(matcher).to.eql({ payload: { amount: { $gte: 1, $lt: 10 } } });
    expect(addCondition(matcher, ['payload', 'amount'], '$in', [1, 2])).to.eql({ payload: { amount: [1, 2] } });
  });

  it('lists all conditions', () => {
    expect(listConditions({ payload: { amount: { $gte: 1, $lt: 10 }, type: ['A', 'B'] }, stream: 'x' })).to.eql([
      { path: ['payload', 'amount'], operator: '$gte', value: 1 },
      { path: ['payload', 'amount'], operator: '$lt', value: 10 },
      { path: ['payload', 'type'], operator: '$in', value: ['A', 'B'] },
      { path: ['stream'], operator: '$eq', value: 'x' }
    ]);
  });

  it('removes a condition and the objects that become empty', () => {
    const matcher = { payload: { amount: { $gte: 1, $lt: 10 } }, stream: 'x' };
    const once = removeCondition(matcher, { path: ['payload', 'amount'], operator: '$gte' });
    expect(once).to.eql({ payload: { amount: { $lt: 10 } }, stream: 'x' });
    expect(removeCondition(once, { path: ['payload', 'amount'], operator: '$lt' })).to.eql({ stream: 'x' });
    expect(removeCondition({ stream: 'x' }, { path: ['stream'], operator: '$eq' })).to.eql({});
  });

  it('parses values as JSON with a fallback to text', () => {
    expect(parseMatcherValue(' 12 ')).to.be(12);
    expect(parseMatcherValue('acme')).to.be('acme');
    expect(parseMatcherValues('1, acme, "a, b"')).to.eql([1, 'acme', 'a, b']);
  });

  it('only accepts objects as matcher', () => {
    expect(parseMatcher(' ')).to.eql({});
    expect(() => parseMatcher('[1]')).to.throwException(/JSON object/);
  });
});

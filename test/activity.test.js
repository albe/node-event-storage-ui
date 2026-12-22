import { describe, it } from 'mocha';
import expect from 'expect.js';
import { countPerTimeSlice } from '../helpers/activity.js';

describe('countPerTimeSlice', () => {
  it('counts over equal time slices regardless of the order', () => {
    expect(countPerTimeSlice([30, 0, 10, 39], 4)).to.eql([
      { start: 0, count: 1 },
      { start: 10, count: 1 },
      { start: 20, count: 0 },
      { start: 30, count: 2 }
    ]);
  });

  it('handles a single timestamp and none at all', () => {
    expect(countPerTimeSlice([7], 2).map(({ count }) => count)).to.eql([1, 0]);
    expect(countPerTimeSlice([], 4)).to.eql([]);
  });
});

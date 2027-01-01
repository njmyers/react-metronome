import { describe, expect, test } from 'vitest';
import { Clock, type ClockState } from './clock';

const startAt = (date: number, ms: number): ClockState => ({
  date,
  counter: 0,
  beats: 0,
  ms,
});

/** `[now, counter, beats]` after a frame, or a tempo change between frames. */
type Step = [now: number, counter: number, beats: number] | { ms: number };

/** Plays the `now` of each frame and expects exactly the recorded result. */
const expectRun = (start: ClockState, steps: Step[]) => {
  let state = start;
  const actual = steps.map((step): Step => {
    if ('ms' in step) {
      state = { ...state, ...step };
      return step;
    }
    state = { ...state, ...Clock.advance(state, step[0]) };
    return [state.date, state.counter, state.beats];
  });
  expect(actual).toEqual(steps);
};

// The expected values were recorded by running the original
// archive/components/src/Clock/clock-side-effects.js on the same `now`
// sequences. They are exact, rounding included: don't round or recompute them.
describe('Clock.advance matches the original', () => {
  test('over an ordinary run', () => {
    expectRun(startAt(1000.3, 500), [
      [1101.4, 101.10000000000014, 0],
      [1250.7, 250.4000000000001, 0],
      [1399.9, 399.60000000000014, 0],
      // The beat is over, but it only registers on the next frame.
      [1502.2, 501.9000000000001, 0],
      [1503.6, 3.2999999999999545, 1],
      [1750.1, 249.79999999999995, 1],
      [1998.8, 498.5, 1],
      [2001.5, 501.20000000000005, 1],
      [2002.9, 2.6000000000001364, 2],
      [2100.4, 100.10000000000014, 2],
    ]);
  });

  test('when a frame lands exactly on the beat', () => {
    expectRun(startAt(2000, 500), [
      [2499, 499, 0],
      [2500, 500, 0],
      [2501, 1, 1],
      [2999, 499, 1],
      [3000, 500, 1],
      // Two frames can share a timestamp when the clock is coarse.
      [3000, 0, 2],
      [3001, 1, 2],
    ]);
  });

  test('when a frame lands just before the beat', () => {
    expectRun(startAt(2000, 500), [
      [2499.9, 499.9000000000001, 0],
      [2500, 500, 0],
      [2501.2, 1.199999999999818, 1],
    ]);
  });

  test('when a frame lands just after the beat', () => {
    expectRun(startAt(2000, 500), [
      [2500.1, 500.0999999999999, 0],
      [2501.2, 1.199999999999818, 1],
      [2502.3, 2.300000000000182, 1],
    ]);
  });

  test('carrying the remainder over many beats', () => {
    expectRun(startAt(345.6, 150), [
      [407.3, 61.69999999999999, 0],
      [455.6, 110, 0],
      [510.7, 165.09999999999997, 0],
      [511.9, 16.299999999999955, 1],
      [564.8, 69.19999999999993, 1],
      [612.4, 116.79999999999995, 1],
      [662.8, 167.19999999999993, 1],
      [666.1, 20.5, 2],
      [727.8, 82.19999999999993, 2],
      [776.1, 130.5, 2],
      [831.2, 185.60000000000002, 2],
      [832.4, 36.799999999999955, 3],
      [885.3, 89.69999999999993, 3],
      [932.9, 137.29999999999995, 3],
      [983.3, 187.69999999999993, 3],
      [986.6, 41, 4],
      [1048.3, 102.69999999999993, 4],
      [1096.6, 150.9999999999999, 4],
      [1151.7, 56.10000000000002, 5],
      [1152.9, 57.30000000000007, 5],
      [1205.8, 110.19999999999993, 5],
      [1253.4, 157.80000000000007, 5],
      [1303.8, 58.19999999999993, 6],
      [1307.1, 61.499999999999886, 6],
    ]);
  });

  // Soon after page load, when timestamps are small, regrouping the sum gives
  // 5.499999999999886 on the beat instead.
  test('down to the order of the additions', () => {
    expectRun(startAt(24.1, 1020), [
      [663.7, 639.6, 0],
      [1044.6, 1020.4999999999999, 0],
      [1049.6, 5.5, 1],
      [1055.2, 11.100000000000136, 1],
    ]);
  });

  test('when the tempo speeds up past the current position', () => {
    expectRun(startAt(100.1, 500), [
      [300.4, 200.29999999999998, 0],
      [500.2, 400.1, 0],
      { ms: 300 },
      // Already beyond the shorter beat, so the next frame ends it.
      [501.5, 101.40000000000003, 1],
      [620.3, 220.2, 1],
      [702.9, 302.8, 1],
      [704.1, 4.000000000000057, 2],
    ]);
  });

  test('when the tempo slows down just before the beat registers', () => {
    expectRun(startAt(100.1, 300), [
      [300.4, 200.29999999999998, 0],
      [401.2, 301.1, 0],
      { ms: 500 },
      [402.5, 302.40000000000003, 0],
      [599.8, 499.7, 0],
      [601.3, 501.2, 0],
      [602.6, 2.500000000000057, 1],
    ]);
  });

  test('catching up one beat per frame after a long stall', () => {
    expectRun(startAt(5000.2, 500), [
      [5100.5, 100.30000000000018, 0],
      [7350.9, 2350.7, 0],
      [7352.1, 1851.9000000000005, 1],
      [7353.4, 1353.1999999999998, 2],
      [7354.6, 854.4000000000005, 3],
      [7355.8, 355.60000000000036, 4],
      [7357.3, 357.10000000000036, 4],
      [7358.5, 358.3000000000002, 4],
    ]);
  });
});

test.each([
  { counter: 0, ms: 500, expected: false },
  { counter: 499.99999999999994, ms: 500, expected: false },
  { counter: 500, ms: 500, expected: true },
  { counter: 500.00000000000006, ms: 500, expected: true },
  { counter: 2000, ms: 500, expected: true },
  { counter: NaN, ms: 500, expected: false },
  { counter: 500, ms: NaN, expected: false },
])(
  'starting a beat is $expected at $counter of $ms ms',
  ({ counter, ms, expected }) => {
    const { beats } = Clock.advance({ date: 0, counter, beats: 0, ms }, 1);
    expect(beats).toBe(expected ? 1 : 0);
  }
);

test('never drifts at a constant tempo', () => {
  const start = startAt(1234.5, 351);
  const gaps = [1.1, 4.3, 1.2, 16.7, 1.9, 120.6, 2.4];
  let state = start;
  let worst = 0;

  // About 35 minutes of irregular frames.
  for (let i = 0; i < 100_000; i++) {
    const now = state.date + gaps[i % gaps.length];
    state = { ...state, ...Clock.advance(state, now) };
    const elapsed = state.date - start.date;
    const counted = state.beats * state.ms + state.counter;
    worst = Math.max(worst, Math.abs(elapsed - counted));
  }

  expect(state.beats).toBeGreaterThan(5000);
  expect(worst).toBeLessThan(1e-6);
});

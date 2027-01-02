import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { useMetronome } from './metronome';

const { getState, setState, getInitialState } = useMetronome;

beforeEach(() => {
  vi.spyOn(performance, 'now').mockReturnValue(1234.5);
});

afterEach(() => {
  vi.restoreAllMocks();
  setState(getInitialState(), true);
});

test('has the initial values of the original', () => {
  expect(getState()).toMatchObject({
    date: 0,
    counter: 0,
    beats: 0,
    ms: 1000,
    bpm: 60,
    beat: 4,
    running: false,
  });
});

test.each([
  { action: 'start', running: true },
  { action: 'stop', running: false },
] as const)('$action resets the clock in one update', ({ action, running }) => {
  setState({ date: 1, counter: 2, beats: 3, ms: 400, beat: 5 });
  const listener = vi.fn();
  const unsubscribe = useMetronome.subscribe(listener);

  getState()[action]();
  unsubscribe();

  expect(listener).toHaveBeenCalledOnce();
  expect(getState()).toMatchObject({
    date: 1234.5,
    counter: 0,
    beats: 0,
    ms: 400,
    beat: 5,
    running,
  });
});

describe('tempo', () => {
  test.each([
    { bpm: 30, ms: 2000 },
    { bpm: 29.99, ms: 2000 },
    { bpm: 29, ms: 2000 },
    { bpm: 0, ms: 2000 },
    { bpm: -120, ms: 2000 },
    { bpm: -Infinity, ms: 2000 },
    { bpm: 31, ms: 1935 },
    { bpm: 120, ms: 500 },
    { bpm: 133, ms: 451 },
    { bpm: 398, ms: 151 },
    // Rounds to the same length as 400.
    { bpm: 399, ms: 150 },
    { bpm: 400, ms: 150 },
    { bpm: 400.01, ms: 150 },
    { bpm: 401, ms: 150 },
    { bpm: Infinity, ms: 150 },
  ])('setBPM($bpm) gives $ms ms', ({ bpm, ms }) => {
    getState().setBPM(bpm);
    expect(getState().ms).toBe(ms);
  });

  test.each([
    { value: 2000, ms: 2000 },
    { value: 2000.1, ms: 2000 },
    { value: Infinity, ms: 2000 },
    { value: 1999.9, ms: 1999.9 },
    { value: 150.1, ms: 150.1 },
    { value: 150, ms: 150 },
    { value: 149.9, ms: 150 },
    { value: 0, ms: 150 },
    { value: -500, ms: 150 },
  ])('setMS($value) gives $ms ms', ({ value, ms }) => {
    getState().setMS(value);
    expect(getState().ms).toBe(ms);
  });

  test.each([
    { bpm: 399, shown: 399 },
    { bpm: 119.6, shown: 120 },
    { bpm: 1000, shown: 400 },
  ])('setBPM($bpm) shows $shown BPM', ({ bpm, shown }) => {
    getState().setBPM(bpm);
    expect(getState().bpm).toBe(shown);
  });

  test('changes without a reset', () => {
    const clock = { date: 1, counter: 2, beats: 3, running: true };
    setState(clock);
    getState().setBPM(90);
    expect(getState()).toMatchObject({ ...clock, ms: 667 });
    getState().setMS(300);
    expect(getState()).toMatchObject({ ...clock, ms: 300 });
  });
});

test.each([0, 1, 7])('accepts a beat of %i', (beat) => {
  getState().setBeat(beat);
  expect(getState().beat).toBe(beat);
});

test.each(['setMS', 'setBPM', 'setBeat'] as const)('%s ignores NaN', (name) => {
  const before = getState();
  before[name](NaN);
  expect(getState()).toBe(before);
});

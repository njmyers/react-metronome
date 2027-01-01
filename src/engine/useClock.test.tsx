// @vitest-environment happy-dom
import { act, StrictMode } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { useMetronome } from '../store/metronome';
import { useClock } from './useClock';

const { getState, setState, getInitialState, subscribe } = useMetronome;

let root: Root;
let renders: number;

const Component = () => {
  useClock();
  renders++;
  return null;
};

const mount = (children = <Component />) => act(() => root.render(children));
const unmount = () => act(() => root.unmount());

/** Runs the loop for `ms` and returns how many times it wrote to the store. */
const countFrames = (ms: number) => {
  let frames = 0;
  const unsubscribe = subscribe(() => frames++);
  vi.advanceTimersByTime(ms);
  unsubscribe();
  return frames;
};

beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  // Also fakes performance.now(), which moves along with the timers.
  vi.useFakeTimers();
  root = createRoot(document.createElement('div'));
  renders = 0;
});

afterEach(() => {
  unmount();
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  setState(getInitialState(), true);
});

test('does nothing until started', () => {
  mount();
  expect(vi.getTimerCount()).toBe(0);
});

test('counts beats while running, without rerendering', () => {
  mount();
  getState().setMS(500);
  getState().start();
  const { date } = getState();

  expect(countFrames(499)).toBe(499);
  expect(getState()).toMatchObject({ date: date + 499, counter: 499 });

  // A beat registers on the frame after the one that completes it.
  vi.advanceTimersByTime(1);
  expect(getState()).toMatchObject({ counter: 500, beats: 0 });
  vi.advanceTimersByTime(1);
  expect(getState()).toMatchObject({ counter: 1, beats: 1 });

  vi.advanceTimersByTime(10_000);
  expect(getState()).toMatchObject({ counter: 1, beats: 21 });
  expect(renders).toBe(1);
});

test('reads the time once per frame and keeps up when timers run late', () => {
  mount();
  getState().setMS(500);
  const now = vi.spyOn(performance, 'now').mockReturnValue(1000);
  getState().start();
  now.mockClear();

  now.mockReturnValueOnce(1510.5).mockReturnValueOnce(1514.75);
  vi.advanceTimersByTime(2);

  expect(now).toHaveBeenCalledTimes(2);
  expect(getState()).toMatchObject({ date: 1514.75, counter: 14.75, beats: 1 });
});

test('stop cancels the loop and resets the clock', () => {
  mount();
  getState().start();
  vi.advanceTimersByTime(1500);
  getState().stop();

  expect(vi.getTimerCount()).toBe(0);
  const stopped = getState();
  expect(stopped).toMatchObject({
    date: performance.now(),
    counter: 0,
    beats: 0,
    running: false,
  });
  vi.advanceTimersByTime(1000);
  expect(getState()).toBe(stopped);
});

describe('runs a single loop', () => {
  test('when restarted right after stopping', () => {
    mount();
    getState().start();
    vi.advanceTimersByTime(1500);
    getState().stop();
    getState().start();

    expect(vi.getTimerCount()).toBe(1);
    expect(countFrames(100)).toBe(100);
    expect(getState()).toMatchObject({ counter: 100, beats: 0 });
  });

  test('when started twice, restarting the count', () => {
    mount();
    getState().start();
    vi.advanceTimersByTime(1500);
    getState().start();

    expect(vi.getTimerCount()).toBe(1);
    expect(countFrames(100)).toBe(100);
    expect(getState()).toMatchObject({ counter: 100, beats: 0 });
  });

  test('in StrictMode', () => {
    mount(
      <StrictMode>
        <Component />
      </StrictMode>
    );
    getState().start();

    expect(vi.getTimerCount()).toBe(1);
    expect(countFrames(100)).toBe(100);

    getState().stop();
    expect(vi.getTimerCount()).toBe(0);
  });

  test('when used by two components', () => {
    mount(
      <>
        <Component />
        <Component />
      </>
    );
    getState().start();

    expect(vi.getTimerCount()).toBe(1);
    expect(countFrames(100)).toBe(100);
  });
});

test('stops the metronome when unmounted while running', () => {
  mount();
  getState().start();
  vi.advanceTimersByTime(1500);
  unmount();

  expect(vi.getTimerCount()).toBe(0);
  expect(getState()).toMatchObject({ counter: 0, beats: 0, running: false });
});

describe('a subscriber can', () => {
  test('stop the metronome in the middle of a frame', () => {
    mount();
    const unsubscribe = subscribe(({ beats, running, stop }) => {
      if (running && beats === 1) stop();
    });
    getState().start();
    vi.advanceTimersByTime(1500);
    unsubscribe();

    expect(getState().running).toBe(false);
    expect(vi.getTimerCount()).toBe(0);
  });

  test('stop the metronome as it starts', () => {
    // Subscribed before the hook, so it is notified first.
    const unsubscribe = subscribe(({ running, stop }) => {
      if (running) stop();
    });
    mount();
    getState().start();
    unsubscribe();

    expect(vi.getTimerCount()).toBe(0);
  });
});

test('changes tempo while running without a reset', () => {
  mount();
  getState().setMS(500);
  getState().start();
  vi.advanceTimersByTime(701);
  expect(getState()).toMatchObject({ counter: 201, beats: 1 });

  getState().setMS(300);
  expect(getState()).toMatchObject({ counter: 201, beats: 1 });
  expect(vi.getTimerCount()).toBe(1);

  vi.advanceTimersByTime(100);
  expect(getState()).toMatchObject({ counter: 1, beats: 2 });
});

test('keeps counting beats when there is no accent', () => {
  mount();
  getState().setBeat(0);
  getState().start();
  vi.advanceTimersByTime(3001);
  expect(getState()).toMatchObject({ beat: 0, beats: 3 });
});

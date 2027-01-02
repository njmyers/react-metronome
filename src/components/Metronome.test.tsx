// @vitest-environment happy-dom
import { act, Profiler } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { useClock } from '../engine/useClock';
import { useMetronome } from '../store/metronome';
import { Metronome } from './Metronome';
import { TapButton } from './TapButton';

const { getState, setState, getInitialState } = useMetronome;

let container: HTMLElement;
let root: Root;
const onRender = vi.fn();

const App = () => {
  useClock();
  return <Metronome />;
};

/** The slider with the given label, found the way a screen reader would. */
const slider = (name: string) => {
  const label = [...container.querySelectorAll('label')].find((element) =>
    element.textContent.startsWith(name)
  )!;
  const input = container.querySelector<HTMLInputElement>(
    `input[type="range"][id="${label.htmlFor}"]`
  )!;
  return { label, input };
};

const button = (text: string) =>
  [...container.querySelectorAll('button')].find(
    (element) => element.textContent === text
  );

/** Moves a slider like a user does: React ignores changes to `input.value`. */
const slide = ({ input }: ReturnType<typeof slider>, value: number) =>
  act(() => {
    Object.getOwnPropertyDescriptor(
      HTMLInputElement.prototype,
      'value'
    )!.set!.call(input, String(value));
    input.dispatchEvent(new Event('input', { bubbles: true }));
  });

beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  // Also fakes performance.now(), which moves along with the timers.
  vi.useFakeTimers();
  container = document.createElement('div');
  document.body.append(container);
  root = createRoot(container);
  act(() =>
    root.render(
      <Profiler id="app" onRender={onRender}>
        <App />
      </Profiler>
    )
  );
  onRender.mockClear();
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  setState(getInitialState(), true);
});

describe('the BPM slider', () => {
  test('goes from 30 to 400 and starts at 60', () => {
    const { label, input } = slider('BPM');
    expect(input).toMatchObject({ min: '30', max: '400', value: '60' });
    expect(label.textContent).toBe('BPM: 60');
  });

  test('can select and show every whole BPM', () => {
    const bpm = slider('BPM');
    for (let value = 400; value >= 30; value--) {
      slide(bpm, value);
      expect(bpm.input.value).toBe(String(value));
      expect(bpm.label.textContent).toBe(`BPM: ${value}`);
      expect(getState().ms).toBe(Math.round(60_000 / value));
    }
  });

  test('follows a tempo set in ms, also right after sliding', () => {
    const bpm = slider('BPM');
    slide(bpm, 399);
    for (const [ms, value] of [
      [500, '120'],
      // The length that 399 BPM has too.
      [150, '400'],
      [5000, '30'],
      [10, '400'],
    ] as const) {
      act(() => getState().setMS(ms));
      expect(bpm.input.value).toBe(value);
      expect(bpm.label.textContent).toBe(`BPM: ${value}`);
    }
  });
});

test('the beat slider sets the beat as a number, down to 0', () => {
  const beat = slider('Beat');
  expect(beat.input).toMatchObject({ min: '0', max: '7', value: '4' });

  for (const value of [7, 0]) {
    slide(beat, value);
    expect(getState().beat).toBe(value);
    expect(beat.input.value).toBe(String(value));
    expect(beat.label.textContent).toBe(`Beat: ${value}`);
  }
});

test('the switch starts and stops the metronome', () => {
  act(() => button('Start')!.click());
  expect(getState().running).toBe(true);
  expect(button('Start')).toBeUndefined();

  act(() => button('Stop')!.click());
  expect(getState().running).toBe(false);
  expect(button('Start')).toBeDefined();
});

test('nothing rerenders while the metronome runs', () => {
  act(() => button('Start')!.click());
  expect(onRender).toHaveBeenCalledOnce();

  act(() => vi.advanceTimersByTime(5000));
  expect(getState().beats).toBe(4);
  expect(onRender).toHaveBeenCalledOnce();
});

test('the tap button is disabled until it has something to do', () => {
  expect(button('Tap')!.disabled).toBe(true);

  const onTap = vi.fn();
  act(() => root.render(<TapButton onTap={onTap} />));
  act(() => button('Tap')!.click());
  expect(onTap).toHaveBeenCalledOnce();
});

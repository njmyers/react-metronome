// @vitest-environment happy-dom
import { act, StrictMode, type ReactNode } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';

interface Click {
  sound: string;
  /** When it plays, on the clock of performance.now(). */
  at: number;
  cancelled: boolean;
}

let clicks: Click[];
let contexts: FakeAudioContext[];

/** Its time moves along with the fake timers, but only while it is running. */
class FakeAudioContext {
  state = 'suspended';
  destination = {};
  private elapsed = 0;
  private resumedAt = 0;

  constructor() {
    contexts.push(this);
  }

  get currentTime() {
    const running = this.state === 'running';
    const sinceResume = running ? performance.now() - this.resumedAt : 0;
    return (this.elapsed + sinceResume) / 1000;
  }

  resume = vi.fn(async () => {
    if (this.state === 'running') return;
    await Promise.resolve();
    this.state = 'running';
    this.resumedAt = performance.now();
  });

  interrupt() {
    this.elapsed = this.currentTime * 1000;
    this.state = 'interrupted';
  }

  createBufferSource() {
    const source = {
      buffer: { sound: 'none' },
      connect: vi.fn(),
      start: (time: number) => {
        expect(source.connect).toHaveBeenCalledWith(this.destination);
        expect(this.state).toBe('running');
        // The real one throws on negative times, and plays past ones late.
        expect(time).toBeGreaterThanOrEqual(this.currentTime);
        const at = performance.now() + (time - this.currentTime) * 1000;
        const click = { sound: source.buffer.sound, at, cancelled: false };
        source.stop = () => {
          click.cancelled = at > performance.now();
        };
        clicks.push(click);
      },
      stop: (): void => {
        throw new Error('Stopped before it was started');
      },
    };
    return source;
  }
}

class FakeOfflineAudioContext {
  async decodeAudioData(data: string) {
    if (data.startsWith('<')) throw new Error('Unable to decode audio data');
    return { sound: /cow-bell|rimshot/.exec(data)?.[0] };
  }
}

/** Serves each URL as its own contents. */
const serve = async (url: string) => ({
  ok: true,
  status: 200,
  arrayBuffer: async (): Promise<string> => url,
});

const fetchMock = vi.fn(serve);
const logError = vi.fn();

let useMetronome: typeof import('../store/metronome').useMetronome;
let AudioScheduler: typeof import('./audioScheduler').AudioScheduler;
let App: typeof import('../App').default;
let Component: () => ReactNode;
let renders: number;
let container: HTMLElement;
let root: Root;

const metronome = () => useMetronome.getState();
const run = (ms: number) => vi.advanceTimersByTimeAsync(ms);

/** Mounts and lets the sounds load. */
const mount = async (children: ReactNode = <Component />) => {
  act(() => root.render(children));
  await run(0);
};

/** Starts at the given tempo and returns the time of the start. */
const startAt = (ms: number) => {
  metronome().setMS(ms);
  metronome().start();
  return performance.now();
};

/** `[sound, ms since start]` of every click that was not cancelled. */
const played = (start: number) =>
  clicks
    .filter(({ cancelled }) => !cancelled)
    .map(({ sound, at }) => [sound, Number((at - start).toFixed(6))]);

beforeEach(async () => {
  clicks = [];
  contexts = [];
  renders = 0;
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  vi.stubGlobal('AudioContext', FakeAudioContext);
  vi.stubGlobal('OfflineAudioContext', FakeOfflineAudioContext);
  vi.stubGlobal('fetch', fetchMock);
  vi.spyOn(console, 'error').mockImplementation(logError);

  // The scheduler keeps its audio for as long as the page lives, so every test
  // needs a new copy of it.
  vi.resetModules();
  ({ useMetronome } = await import('../store/metronome'));
  ({ AudioScheduler } = await import('./audioScheduler'));
  ({ default: App } = await import('../App'));
  const { useClock } = await import('./useClock');
  const { useAudioScheduler } = await import('./useAudioScheduler');
  Component = () => {
    useClock();
    useAudioScheduler();
    renders++;
    return null;
  };

  // Also fakes performance.now(), which moves along with the timers.
  vi.useFakeTimers();
  container = document.createElement('div');
  document.body.append(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  fetchMock.mockReset().mockImplementation(serve);
  logError.mockReset();
});

describe('clicks', () => {
  test('once at the end of every beat, accenting the first', async () => {
    await mount();
    const start = startAt(500);
    await run(4600);

    expect(played(start)).toEqual([
      ['cow-bell', 500],
      ['rimshot', 1000],
      ['rimshot', 1500],
      ['rimshot', 2000],
      ['cow-bell', 2500],
      ['rimshot', 3000],
      ['rimshot', 3500],
      ['rimshot', 4000],
      ['cow-bell', 4500],
    ]);
    expect(renders).toBe(1);
    expect(logError).not.toHaveBeenCalled();
  });

  test('at the fastest tempo', async () => {
    await mount();
    const start = startAt(150);
    await run(15_010);

    const times = played(start).map(([, at]) => at);
    expect(times).toEqual(Array.from({ length: 100 }, (_, i) => 150 * (i + 1)));
  });

  test.each([
    { beat: 0, sounds: ['rimshot', 'rimshot', 'rimshot', 'rimshot'] },
    { beat: 1, sounds: ['cow-bell', 'cow-bell', 'cow-bell', 'cow-bell'] },
    { beat: 3, sounds: ['cow-bell', 'rimshot', 'rimshot', 'cow-bell'] },
  ])('with the accents of a beat of $beat', async ({ beat, sounds }) => {
    await mount();
    metronome().setBeat(beat);
    const start = startAt(200);
    await run(810);
    expect(played(start).map(([sound]) => sound)).toEqual(sounds);
  });

  test('are scheduled less than 100 ms ahead', async () => {
    await mount();
    startAt(500);
    await run(400);
    expect(clicks).toHaveLength(0);
    await run(1);
    expect(clicks).toHaveLength(1);
  });
});

describe('stopping', () => {
  test('cancels a click that is already scheduled', async () => {
    await mount();
    const start = startAt(500);
    await run(950);
    expect(clicks).toHaveLength(2);

    metronome().stop();
    await run(2000);
    expect(clicks).toHaveLength(2);
    expect(played(start)).toEqual([['cow-bell', 500]]);
  });

  test('on the first beat does not hold up the next start', async () => {
    await mount();
    startAt(500);
    await run(450);
    metronome().stop();

    await run(10);
    const start = startAt(500);
    await run(1010);
    expect(played(start)).toEqual([
      ['cow-bell', 500],
      ['rimshot', 1000],
    ]);
  });

  test('does not cut off a click that is playing', async () => {
    await mount();
    const start = startAt(500);
    await run(500);
    metronome().stop();
    expect(played(start)).toEqual([['cow-bell', 500]]);
  });

  test('happens on unmount', async () => {
    await mount();
    const start = startAt(500);
    await run(450);
    await mount(null);
    await run(2000);
    expect(clicks).toHaveLength(1);
    expect(played(start)).toEqual([]);
  });
});

test.each([450, 950])(
  'starting again after %i ms restarts the count',
  async (ms) => {
    await mount();
    startAt(500);
    await run(ms);
    clicks.splice(0, clicks.length - 1);

    const start = startAt(500);
    await run(1010);
    expect(played(start)).toEqual([
      ['cow-bell', 500],
      ['rimshot', 1000],
    ]);
  }
);

describe('a tempo change after the click is scheduled', () => {
  test('moves the click when slowing down', async () => {
    await mount();
    const start = startAt(500);
    await run(450);
    metronome().setMS(700);
    await run(1000);
    expect(played(start)).toEqual([
      ['cow-bell', 700],
      ['rimshot', 1400],
    ]);
  });

  test('plays it at once when the beat is suddenly over', async () => {
    await mount();
    const start = startAt(500);
    await run(450);
    metronome().setMS(400);
    await run(400);
    expect(played(start)).toEqual([
      ['cow-bell', 450],
      ['rimshot', 800],
    ]);
  });

  test('does not repeat a click that has played', async () => {
    await mount();
    const start = startAt(500);
    // The beat only registers on the next frame.
    await run(500);
    metronome().setMS(550);
    await run(100);
    expect(played(start)).toEqual([['cow-bell', 500]]);
  });
});

test('skips the clicks missed in a long stall', async () => {
  await mount();
  const start = startAt(500);
  await run(600);
  // Blocks the page for 2.2 s: time passes, but no timers run.
  const now = performance.now.bind(performance);
  vi.spyOn(performance, 'now').mockImplementation(() => now() + 2200);
  await run(1300);

  expect(played(start)).toEqual([
    ['cow-bell', 500],
    // Beats 2 to 5 went by in the stall.
    ['rimshot', 3000],
    ['rimshot', 3500],
    ['rimshot', 4000],
  ]);
});

describe('loading', () => {
  test('happens before the start, without an audio context', async () => {
    await mount();
    expect(fetchMock.mock.calls.map(([url]) => url).sort()).toEqual([
      expect.stringContaining('cow-bell.mp3'),
      expect.stringContaining('rimshot.mp3'),
    ]);
    expect(contexts).toHaveLength(0);

    startAt(500);
    await run(1000);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  test('joins in on the beat when it finishes late', async () => {
    fetchMock.mockImplementation(async (url) => {
      await new Promise((resolve) => setTimeout(resolve, 1200));
      return serve(url);
    });
    await mount();
    const start = startAt(500);
    await run(2100);
    expect(played(start)).toEqual([
      ['rimshot', 1500],
      ['rimshot', 2000],
    ]);
    expect(logError).not.toHaveBeenCalled();
  });

  test.each([
    {
      failure: 'the network is down',
      fail: async () => {
        throw new TypeError('Failed to fetch');
      },
    },
    {
      failure: 'the file is missing',
      fail: async () => ({ ...(await serve('/')), ok: false, status: 404 }),
    },
    {
      failure: 'the file is not audio',
      fail: async () => serve('<!doctype html>'),
    },
  ])('logs an error and retries on start when $failure', async ({ fail }) => {
    fetchMock.mockImplementation(fail);
    await mount();
    expect(logError).toHaveBeenCalledTimes(2);
    expect(logError).toHaveBeenCalledWith(
      'Could not load the cowBell sound',
      expect.any(Error)
    );

    startAt(500);
    await run(1100);
    expect(clicks).toHaveLength(0);
    expect(logError).toHaveBeenCalledTimes(4);
    metronome().stop();

    fetchMock.mockImplementation(serve);
    const start = startAt(500);
    await run(600);
    expect(played(start)).toEqual([['cow-bell', 500]]);
  });

  test('plays the sound that did load', async () => {
    fetchMock.mockImplementation((url) =>
      serve(url.includes('cow-bell') ? '<!doctype html>' : url)
    );
    await mount();
    const start = startAt(500);
    await run(1100);
    expect(played(start)).toEqual([['rimshot', 1000]]);
  });
});

describe('the audio context', () => {
  test('resumes inside the click on Start', async () => {
    await mount(<App />);
    const button = [...container.querySelectorAll('button')].at(-1)!;
    expect(button.textContent).toBe('Start');

    let resumed = false;
    act(() => {
      button.click();
      // Still in the same call: nothing asynchronous has run yet.
      resumed = contexts[0]?.resume.mock.calls.length === 1;
    });
    expect(resumed).toBe(true);
    expect(button.textContent).toBe('Stop');

    await run(1010);
    expect(clicks).toHaveLength(1);
    act(() => button.click());
    expect(button.textContent).toBe('Start');
    expect(metronome().running).toBe(false);
  });

  test('can be resumed by another gesture, such as a tap', async () => {
    await mount();
    AudioScheduler.resume();
    expect(contexts).toHaveLength(1);
    startAt(500);
    await run(600);
    expect(contexts).toHaveLength(1);
    expect(clicks).toHaveLength(1);
  });

  test('is kept, and resumed again after an interruption', async () => {
    await mount();
    startAt(500);
    await run(1050);
    contexts[0].interrupt();
    await run(5000);
    // Nothing piles up while time stands still.
    expect(clicks).toHaveLength(2);

    metronome().stop();
    clicks = [];
    const start = startAt(500);
    await run(600);
    expect(contexts).toHaveLength(1);
    expect(contexts[0].state).toBe('running');
    expect(played(start)).toEqual([['cow-bell', 500]]);
  });

  test('logs an error when it cannot resume', async () => {
    await mount();
    AudioScheduler.resume();
    await run(0);
    contexts[0].interrupt();
    contexts[0].resume.mockRejectedValueOnce(new Error('Interrupted'));
    startAt(500);
    await run(600);
    expect(clicks).toHaveLength(0);
    expect(logError).toHaveBeenCalledWith(
      'Could not start the audio',
      expect.any(Error)
    );
  });
});

test('StrictMode leaves one scheduler running', async () => {
  await mount(
    <StrictMode>
      <Component />
    </StrictMode>
  );
  const start = startAt(500);
  await run(1010);

  expect(fetchMock).toHaveBeenCalledTimes(2);
  expect(contexts).toHaveLength(1);
  expect(played(start)).toEqual([
    ['cow-bell', 500],
    ['rimshot', 1000],
  ]);
});

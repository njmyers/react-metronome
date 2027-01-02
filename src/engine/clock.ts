const FRAME_DELAY = 1;

/** The timing state one frame of the metronome loop reads. */
export interface ClockState {
  /** Timestamp of the latest frame, in ms. */
  date: number;
  /** Time since the current beat began, in ms. */
  counter: number;
  /** Beats elapsed since the metronome started. */
  beats: number;
  /** Length of a beat, in ms. */
  ms: number;
}

/** What a frame updates. The tempo is not part of it. */
export type ClockFrame = Omit<ClockState, 'ms'>;

/**
 * The metronome's clock: a loop that calls back every frame, and the math for
 * each frame. The caller keeps the timing state.
 */
export class Clock {
  /** Set for as long as the loop runs. Static, so there is only ever one loop. */
  private static timeoutID: ReturnType<typeof setTimeout> | undefined;

  /**
   * Calls `onFrame` with the current time on every frame until `stop`. Does
   * nothing if the loop is already running.
   *
   * Keep `setTimeout`: `requestAnimationFrame` pauses in the background and is
   * tied to the display's refresh rate.
   */
  static start(onFrame: (now: number) => void): void {
    if (Clock.timeoutID === undefined) Clock.schedule(onFrame);
  }

  /** Cancels the loop. */
  static stop(): void {
    clearTimeout(Clock.timeoutID);
    Clock.timeoutID = undefined;
  }

  /**
   * Computes the frame at `now`. Pure.
   *
   * The beat is decided on the previous state, before the elapsed time is added,
   * so a beat registers one frame after `counter` reaches `ms`. A frame advances
   * at most one beat; any time left over is carried in `counter`, which keeps the
   * total from drifting.
   */
  static advance(prev: ClockState, now: number): ClockFrame {
    const difference = now - prev.date;

    if (Clock.shouldBeat(prev)) {
      return {
        date: now,
        // Left to right, as in the original: regrouping changes the rounding.
        counter: prev.counter + difference - prev.ms,
        beats: prev.beats + 1,
      };
    }

    return {
      date: now,
      counter: prev.counter + difference,
      beats: prev.beats,
    };
  }

  private static schedule(onFrame: (now: number) => void): void {
    Clock.timeoutID = setTimeout(() => {
      // Schedule first, so that `onFrame` can stop the loop.
      Clock.schedule(onFrame);
      onFrame(performance.now());
    }, FRAME_DELAY);
  }

  /** Whether the current beat is complete, so the next frame starts a new one. */
  private static shouldBeat({ counter, ms }: ClockState): boolean {
    return counter >= ms;
  }
}

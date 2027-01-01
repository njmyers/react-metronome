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

/** The metronome's timing math. Pure: the caller keeps the state and the time. */
export class Clock {
  /**
   * Computes the frame at `now`.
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

  /** Whether the current beat is complete, so the next frame starts a new one. */
  private static shouldBeat({ counter, ms }: ClockState): boolean {
    return counter >= ms;
  }
}

import { create } from 'zustand';
import type { ClockState } from '../engine/clock';

export const MIN_BPM = 30;
export const MAX_BPM = 400;

const bpmToMs = (bpm: number) => Math.round((60 * 1000) / bpm);

const msToBpm = (ms: number) => Math.round((60 * 1000) / ms);

const clamp = (value: number, min: number, max: number) =>
  Math.min(Math.max(value, min), max);

/** A metronome at the very start of its first beat. */
const reset = () => ({ date: performance.now(), counter: 0, beats: 0 });

export interface MetronomeState extends ClockState {
  /**
   * The tempo to show, as a whole number. Stored because it can't always be
   * derived from `ms`: 399 and 400 BPM are both 150 ms long, for example.
   */
  bpm: number;
  /** Beats per accent. 0 means no accents at all. */
  beat: number;
  running: boolean;

  /** Starts from the first beat, also when already running. */
  start: () => void;
  stop: () => void;
  /** Sets the length of a beat, clamped to 30-400 BPM. Ignores NaN. */
  setMS: (ms: number) => void;
  /** Sets the tempo, clamped to 30-400 BPM. Ignores NaN. */
  setBPM: (bpm: number) => void;
  /** Ignores NaN. */
  setBeat: (beat: number) => void;
}

/**
 * The metronome's state.
 *
 * While it runs, `date` and `counter` change every few milliseconds. Components
 * should select only what they render, e.g. `useMetronome((s) => s.running)`,
 * and never the whole state. Code that needs every frame should skip React: use
 * `useMetronome.subscribe((state, prev) => ...)` in an effect, or read
 * `useMetronome.getState()` from an animation frame.
 */
export const useMetronome = create<MetronomeState>()((set) => ({
  date: 0,
  counter: 0,
  beats: 0,
  ms: 1000,
  bpm: 60,
  beat: 4,
  running: false,

  start: () => set({ ...reset(), running: true }),
  stop: () => set({ ...reset(), running: false }),

  setMS: (value) => {
    const ms = clamp(value, bpmToMs(MAX_BPM), bpmToMs(MIN_BPM));
    if (!Number.isNaN(ms)) set({ ms, bpm: msToBpm(ms) });
  },
  // Clamped before converting, or 0 and negative tempos would turn into
  // infinite and negative lengths. Both limits are a whole number of ms, so
  // rounding can't push the result back out of range.
  setBPM: (value) => {
    const bpm = clamp(value, MIN_BPM, MAX_BPM);
    if (!Number.isNaN(bpm)) set({ ms: bpmToMs(bpm), bpm: Math.round(bpm) });
  },
  setBeat: (beat) => {
    if (!Number.isNaN(beat)) set({ beat });
  },
}));

import { create } from 'zustand';
import type { ClockState } from '../engine/clock';

const MIN_BPM = 30;
const MAX_BPM = 400;

const bpmToMs = (bpm: number) => Math.round((60 * 1000) / bpm);

const clamp = (value: number, min: number, max: number) =>
  Math.min(Math.max(value, min), max);

/** A metronome at the very start of its first beat. */
const reset = () => ({ date: performance.now(), counter: 0, beats: 0 });

export interface MetronomeState extends ClockState {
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
export const useMetronome = create<MetronomeState>()((set, get) => ({
  date: 0,
  counter: 0,
  beats: 0,
  ms: 1000,
  beat: 4,
  running: false,

  start: () => set({ ...reset(), running: true }),
  stop: () => set({ ...reset(), running: false }),

  setMS: (value) => {
    const ms = clamp(value, bpmToMs(MAX_BPM), bpmToMs(MIN_BPM));
    if (!Number.isNaN(ms)) set({ ms });
  },
  // Clamped before converting, or 0 and negative tempos would turn into
  // infinite and negative lengths. Both limits are a whole number of ms, so
  // rounding can't push the result back out of range.
  setBPM: (bpm) => get().setMS(bpmToMs(clamp(bpm, MIN_BPM, MAX_BPM))),
  setBeat: (beat) => {
    if (!Number.isNaN(beat)) set({ beat });
  },
}));

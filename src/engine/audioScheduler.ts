import { sounds } from '../assets/sounds';
import type { MetronomeState } from '../store/metronome';

/** How long before the end of a beat its click is scheduled, in ms. */
const LOOKAHEAD = 100;

/**
 * Samples are decoded at the rate most devices play at. The browser resamples
 * them where the rate differs.
 */
const SAMPLE_RATE = 48_000;

type Sound = keyof typeof sounds;

/**
 * Plays the metronome's clicks. The clock only says roughly where in the beat we
 * are; each click is handed to the Web Audio clock shortly before it is due, and
 * that plays it on time.
 *
 * All static, so there is only ever one scheduler and one audio context.
 */
export class AudioScheduler {
  /** Created by the first `resume`, and then kept for good. */
  private static context: AudioContext | undefined;
  private static readonly buffers: Partial<Record<Sound, AudioBuffer>> = {};
  /** Sounds that are loaded or loading. */
  private static readonly requested = new Set<Sound>();

  /** The state last seen while running. Unset while stopped. */
  private static previous: MetronomeState | undefined;
  /** Whether the click that ends the current beat has been scheduled. */
  private static scheduled = false;
  /** The latest click scheduled. */
  private static click:
    { source: AudioBufferSourceNode; time: number } | undefined;

  /**
   * Loads the sounds, except any that are already loaded or loading. Needs no
   * user gesture. Failures are logged, and `update` tries again on every start.
   */
  static load(): void {
    for (const sound of Object.keys(sounds) as Sound[]) {
      if (!AudioScheduler.requested.has(sound)) {
        void AudioScheduler.loadSound(sound);
      }
    }
  }

  /**
   * Lets the page make sound, including after an interruption such as a phone
   * call. Browsers only allow it during a user gesture, so call it synchronously
   * from the event handler. Starting the metronome does this already.
   */
  static resume(): void {
    AudioScheduler.context ??= new AudioContext();
    // Whatever the state is: iOS has an extra one, "interrupted".
    AudioScheduler.context.resume().catch((error: unknown) => {
      console.error('Could not start the audio', error);
    });
  }

  /** Call with the latest state after every change. */
  static update(state: MetronomeState): void {
    if (!state.running) {
      AudioScheduler.stop();
      return;
    }

    const { previous } = AudioScheduler;
    AudioScheduler.previous = state;

    if (!previous || AudioScheduler.hasRestarted(state, previous)) {
      AudioScheduler.cancelClick();
      AudioScheduler.scheduled = false;
      AudioScheduler.resume();
      AudioScheduler.load();
    } else if (state.beats !== previous.beats) {
      AudioScheduler.scheduled = false;
    } else if (state.ms !== previous.ms && AudioScheduler.scheduled) {
      // The beat now ends at another time. Move its click, unless it has played.
      AudioScheduler.scheduled = !AudioScheduler.cancelClick();
    }

    AudioScheduler.scheduleClick(state);
  }

  /** Silences a click that is scheduled but has not played yet. */
  static stop(): void {
    AudioScheduler.cancelClick();
    AudioScheduler.scheduled = false;
    AudioScheduler.previous = undefined;
  }

  private static async loadSound(sound: Sound): Promise<void> {
    AudioScheduler.requested.add(sound);
    try {
      const response = await fetch(sounds[sound]);
      if (!response.ok) throw new Error(`HTTP status ${response.status}`);
      // Browsers complain about an AudioContext made before a user gesture, but
      // not about an offline one.
      const decoder = new OfflineAudioContext(1, 1, SAMPLE_RATE);
      AudioScheduler.buffers[sound] = await decoder.decodeAudioData(
        await response.arrayBuffer()
      );
    } catch (error) {
      AudioScheduler.requested.delete(sound);
      console.error(`Could not load the ${sound} sound`, error);
    }
  }

  /** Whether the count went back to the first beat without a stop in between. */
  private static hasRestarted(
    state: MetronomeState,
    previous: MetronomeState
  ): boolean {
    return (
      state.beats < previous.beats ||
      (state.beats === previous.beats && state.counter < previous.counter)
    );
  }

  /** Schedules the click that ends the current beat, once it is close enough. */
  private static scheduleClick({ ms, counter, beats, beat }: MetronomeState) {
    const remaining = ms - counter;
    if (AudioScheduler.scheduled || remaining >= LOOKAHEAD) return;
    // Far too late, e.g. while the clock catches up after a stall. Playing these
    // would be a burst of clicks.
    if (remaining < -LOOKAHEAD) return;

    const { context } = AudioScheduler;
    // `beats % 0` is NaN, so a `beat` of 0 never plays the cow-bell.
    const buffer =
      AudioScheduler.buffers[beats % beat !== 0 ? 'rimshot' : 'cowBell'];
    // Not ready yet, so try again on the next frame. Time stands still in a
    // context that isn't running: clicks scheduled now would pile up and then
    // all play at once.
    if (!buffer || context?.state !== 'running') return;

    const source = context.createBufferSource();
    source.buffer = buffer;
    source.connect(context.destination);
    const time = context.currentTime + Math.max(0, remaining) / 1000;
    source.start(time);

    AudioScheduler.click = { source, time };
    AudioScheduler.scheduled = true;
  }

  /** Cancels the latest click. Returns whether it was still to be played. */
  private static cancelClick(): boolean {
    const { click, context } = AudioScheduler;
    if (!click || !context || click.time <= context.currentTime) return false;
    click.source.stop();
    AudioScheduler.click = undefined;
    return true;
  }
}

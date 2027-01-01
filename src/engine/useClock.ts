import { useEffect } from 'react';
import { useMetronome } from '../store/metronome';
import { Clock } from './clock';

const FRAME_DELAY = 1;

// Shared by every caller of useClock, as the store is, so that there can only
// ever be one loop. Set for as long as the loop runs.
let timeoutID: ReturnType<typeof setTimeout> | undefined;

const frame = () => {
  // Schedule first: writing to the store runs its subscribers, and one that
  // stops the metronome has to find the timeout it should cancel.
  timeoutID = setTimeout(frame, FRAME_DELAY);
  useMetronome.setState((state) => Clock.advance(state, performance.now()));
};

/** Starts or cancels the loop, whichever the store now calls for. */
const syncLoop = () => {
  // Not taken from the subscription's arguments, which are out of date if an
  // earlier subscriber has changed the store again.
  const { running } = useMetronome.getState();

  if (running && timeoutID === undefined) {
    timeoutID = setTimeout(frame, FRAME_DELAY);
  } else if (!running) {
    clearTimeout(timeoutID);
    timeoutID = undefined;
  }
};

/**
 * Runs the clock while the metronome is running, and stops the metronome on
 * unmount. Never rerenders the component that calls it.
 *
 * Keep `setTimeout`: `requestAnimationFrame` pauses in the background and is
 * tied to the display's refresh rate.
 */
export const useClock = () => {
  useEffect(() => {
    const unsubscribe = useMetronome.subscribe(syncLoop);
    syncLoop();

    return () => {
      // While still subscribed, so this cancels the loop too.
      useMetronome.getState().stop();
      unsubscribe();
    };
  }, []);
};

import { useEffect } from 'react';
import { useMetronome } from '../store/metronome';
import { Clock } from './clock';

const onFrame = (now: number) =>
  useMetronome.setState((state) => Clock.advance(state, now));

/** Starts or stops the clock, whichever the store now calls for. */
const syncClock = () => {
  // Not taken from the subscription's arguments, which are out of date if an
  // earlier subscriber has changed the store again.
  if (useMetronome.getState().running) Clock.start(onFrame);
  else Clock.stop();
};

/**
 * Runs the clock while the metronome is running, and stops the metronome on
 * unmount. Never rerenders the component that calls it.
 */
export const useClock = () => {
  useEffect(() => {
    const unsubscribe = useMetronome.subscribe(syncClock);
    syncClock();

    return () => {
      // While still subscribed, so this stops the clock too.
      useMetronome.getState().stop();
      unsubscribe();
    };
  }, []);
};

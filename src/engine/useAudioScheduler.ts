import { useEffect } from 'react';
import { useMetronome } from '../store/metronome';
import { AudioScheduler } from './audioScheduler';

// Not taken from the subscription's arguments, which are out of date if an
// earlier subscriber has changed the store again.
const syncAudio = () => AudioScheduler.update(useMetronome.getState());

/**
 * Plays the clicks while the metronome is running. Needs `useClock` to keep the
 * time. Never rerenders the component that calls it.
 */
export const useAudioScheduler = () => {
  useEffect(() => {
    AudioScheduler.load();
    const unsubscribe = useMetronome.subscribe(syncAudio);
    syncAudio();

    return () => {
      unsubscribe();
      AudioScheduler.stop();
    };
  }, []);
};

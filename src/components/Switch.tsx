import { useMetronome } from '../store/metronome';

export const Switch = () => {
  const running = useMetronome((state) => state.running);
  const { start, stop } = useMetronome.getState();

  // Browsers only allow sound that starts inside the click event, so call
  // `start` directly and not from an effect or a timeout.
  return (
    <button type="button" className="button" onClick={running ? stop : start}>
      {running ? 'Stop' : 'Start'}
    </button>
  );
};

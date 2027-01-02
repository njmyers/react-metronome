import base from './assets/base.svg';
import wand from './assets/wand.svg';
import { useAudioScheduler } from './engine/useAudioScheduler';
import { useClock } from './engine/useClock';
import { useMetronome } from './store/metronome';
import './styles/placeholder.sass';

function App() {
  useClock();
  useAudioScheduler();
  const running = useMetronome((state) => state.running);
  const { start, stop } = useMetronome.getState();

  return (
    <main className="placeholder">
      <figure className="placeholder_figure">
        <img src={base} alt="" width="100" height="150" />
        <img src={wand} alt="" width="100" height="150" />
      </figure>
      <h1>Metronome</h1>
      {/* Resuming the audio relies on starting inside the click event. */}
      <button type="button" onClick={running ? stop : start}>
        {running ? 'Stop' : 'Start'}
      </button>
    </main>
  );
}

export default App;

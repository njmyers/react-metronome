import { Metronome } from './components/Metronome';
import { useAudioScheduler } from './engine/useAudioScheduler';
import { useClock } from './engine/useClock';

function App() {
  useClock();
  useAudioScheduler();

  return <Metronome />;
}

export default App;

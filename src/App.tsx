import base from './assets/base.svg';
import wand from './assets/wand.svg';
import { useClock } from './engine/useClock';
import './styles/placeholder.sass';

function App() {
  useClock();

  return (
    <main className="placeholder">
      <figure className="placeholder_figure">
        <img src={base} alt="" width="100" height="150" />
        <img src={wand} alt="" width="100" height="150" />
      </figure>
      <h1>Metronome</h1>
      <p>Coming soon.</p>
    </main>
  );
}

export default App;

import { MAX_BPM, MIN_BPM, useMetronome } from '../store/metronome';
import './controls.sass';
import './range.sass';

export const Controls = () => {
  const bpm = useMetronome((state) => state.bpm);
  const beat = useMetronome((state) => state.beat);
  const { setBPM, setBeat } = useMetronome.getState();

  // The values in the labels are hidden from screen readers, which already read
  // out the slider's own value.
  return (
    <section className="controls">
      <div>
        <label htmlFor="bpm">
          BPM: <span aria-hidden="true">{bpm}</span>
        </label>
        <input
          type="range"
          id="bpm"
          min={MIN_BPM}
          max={MAX_BPM}
          value={bpm}
          onChange={(event) => setBPM(Number(event.target.value))}
        />
      </div>
      <div>
        <label htmlFor="beat">
          Beat: <span aria-hidden="true">{beat}</span>
        </label>
        <input
          type="range"
          id="beat"
          min={0}
          max={7}
          value={beat}
          onChange={(event) => setBeat(Number(event.target.value))}
        />
      </div>
    </section>
  );
};

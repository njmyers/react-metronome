import { Buttons } from './Buttons';
import { Controls } from './Controls';
import { Layout } from './Layout';
import './metronome.sass';
import { Title } from './Title';
import { Wand } from './Wand';

export const Metronome = () => (
  <Layout>
    <Title text="metronome" />
    <Controls />
    <div className="metronome">
      <Wand />
      <Buttons />
    </div>
  </Layout>
);

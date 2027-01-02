import { renderToStaticMarkup } from 'react-dom/server';
import { expect, test } from 'vitest';
import App from './App';

test('renders the app', () => {
  expect(renderToStaticMarkup(<App />)).toContain('aria-label="metronome"');
});

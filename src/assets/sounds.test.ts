import { build, type Rolldown } from 'vite';
import { expect, test } from 'vitest';

test('the app bundles only the sounds in use, as separate files', async () => {
  const { output } = (await build({
    logLevel: 'error',
    build: { write: false },
  })) as Rolldown.RolldownOutput;

  // The CSP's connect-src blocks fetching data: URIs, so they can't be inlined.
  const fileNames = output
    .map(({ fileName }) => fileName)
    .filter((fileName) => fileName.endsWith('.mp3'));
  expect(fileNames.sort()).toEqual([
    expect.stringMatching(/^assets\/cow-bell-[\w-]{8}\.mp3$/),
    expect.stringMatching(/^assets\/rimshot-[\w-]{8}\.mp3$/),
  ]);

  const [entry] = output;
  for (const fileName of fileNames) {
    expect(entry.code).toContain(`/${fileName}`);
  }
});

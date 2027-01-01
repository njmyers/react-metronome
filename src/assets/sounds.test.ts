import { build, type Rolldown } from 'vite';
import { expect, test } from 'vitest';

// Nothing plays the sounds yet, so the app build leaves them out. Build the
// module on its own to check what importing it will bundle.
test('bundles only the sounds in use, as separate files', async () => {
  const { output } = (await build({
    logLevel: 'error',
    build: {
      write: false,
      rolldownOptions: {
        input: 'src/assets/sounds.ts',
        preserveEntrySignatures: 'strict',
      },
    },
  })) as Rolldown.RolldownOutput;

  // The CSP's connect-src blocks fetching data: URIs, so they can't be inlined.
  const assets = output.filter(({ type }) => type === 'asset');
  expect(assets.map(({ fileName }) => fileName).sort()).toEqual([
    expect.stringMatching(/^assets\/cow-bell-[\w-]{8}\.mp3$/),
    expect.stringMatching(/^assets\/rimshot-[\w-]{8}\.mp3$/),
  ]);

  const [entry] = output;
  for (const { fileName } of assets) {
    expect(entry.code).toContain(`/${fileName}`);
  }
});

import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
// @ts-expect-error type error without @types/node package
import process from 'node:process';

// Set by the Tauri CLI when developing on a physical mobile device.
const host = process.env.TAURI_DEV_HOST;

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],

  // Keep Rust errors visible in `tauri dev`.
  clearScreen: false,

  // By default Vite scans every .html file under the root for dependencies,
  // which would pick up the old apps in archive/.
  optimizeDeps: {
    entries: ['index.html'],
  },

  // Keep Vitest out of the old tests in archive/.
  test: {
    include: ['src/**/*.test.{ts,tsx}'],
  },

  server: {
    // Must match `build.devUrl` in src-tauri/tauri.conf.json.
    port: 1420,
    strictPort: true,
    host: host || false,
    hmr: host ? { protocol: 'ws', host, port: 1421 } : undefined,
    watch: {
      ignored: ['**/src-tauri/**', '**/archive/**'],
    },
  },
});

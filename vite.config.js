import { defineConfig } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';
import { renameSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';

// One shareable file: dist/merrick-lab.html
const renameOutput = () => ({
  name: 'rename-output',
  closeBundle() {
    const from = resolve('dist/index.html');
    if (existsSync(from)) renameSync(from, resolve('dist/merrick-lab.html'));
  },
});

export default defineConfig({
  plugins: [viteSingleFile(), renameOutput()],
  build: { target: 'es2020', assetsInlineLimit: 100000000 },
  test: { include: ['tests/unit/**/*.test.js'], testTimeout: 20000 },
});

import { createHash } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { fileURLToPath, URL } from 'node:url';
import react from '@vitejs/plugin-react';
import tailwind from '@tailwindcss/vite';
import type { Plugin } from 'vite';
import { defineConfig } from 'vitest/config';

const root = fileURLToPath(new URL('.', import.meta.url));
const listFiles = (dir: string): string[] =>
  readdirSync(dir, { withFileTypes: true }).flatMap((entry) =>
    entry.isDirectory()
      ? listFiles(join(dir, entry.name))
      : [join(dir, entry.name)],
  );

/**
 * Emite sw.js con la lista exacta del shell del build (F8.1). La versión es el hash
 * del contenido: cualquier cambio publicado instala un service worker nuevo.
 */
function serviceWorker(): Plugin {
  return {
    name: 'menutina-service-worker',
    apply: 'build',
    generateBundle(_, bundle) {
      const hash = createHash('sha256');
      const shell = ['/index.html'];
      for (const [name, output] of Object.entries(bundle).sort()) {
        if (name.endsWith('.map')) continue;
        if (name !== 'index.html') shell.push('/' + name);
        hash.update(name);
        hash.update(output.type === 'chunk' ? output.code : output.source);
      }
      const publicDir = join(root, 'public');
      for (const file of listFiles(publicDir).sort()) {
        const path = '/' + relative(publicDir, file).split(sep).join('/');
        if (path.endsWith('.txt')) continue;
        shell.push(path);
        hash.update(path);
        hash.update(readFileSync(file));
      }
      const template = readFileSync(
        join(root, 'src/pwa/service-worker.js'),
        'utf8',
      );
      this.emitFile({
        type: 'asset',
        fileName: 'sw.js',
        source: template
          .replace('__VERSION__', hash.digest('hex').slice(0, 16))
          .replace('__SHELL__', JSON.stringify(shell)),
      });
    },
  };
}

export default defineConfig({
  plugins: [react(), tailwind(), serviceWorker()],
  resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
  server: { port: 5173, strictPort: true },
  test: {
    environment: 'jsdom',
    include: ['test/**/*.test.tsx'],
    setupFiles: ['./test/setup.ts'],
  },
});

import { readdirSync } from 'node:fs';
import { isAbsolute, relative, resolve } from 'node:path';
import { defineConfig } from 'vite';

const staticFiles = ["THIRD_PARTY_NOTICES.txt", "assets/portraits/kite.png", "assets/portraits/slate.png", "records/checkpoint-card.txt", "records/receiver-audit.txt", "records/west-gate-log-amended.txt", "records/west-gate-log-first.txt"];
let root;

export default defineConfig({
  server: {
    fs: {
      strict: true,
      deny: ['.env', '.env.*', '*.{crt,pem,key}', '**/.git/**',
        '**/internal/**', '**/research/**', '**/integration/**', '**/*.zip'],
    },
  },
  plugins: [{
    name: 'portfolio-input-boundary',
    apply: 'build',
    enforce: 'pre',
    configResolved(config) {
      root = config.root;
    },
    buildStart() {
      const expected = new Set(staticFiles);
      const allowedDirectories = new Set(['assets', 'assets/portraits', 'records']);
      const directory = resolve(root, 'public');
      for (const entry of readdirSync(directory, { recursive: true, withFileTypes: true })) {
        const file = relative(directory, resolve(entry.parentPath, entry.name)).replaceAll('\\', '/');
        if (!(entry.isDirectory() ? allowedDirectories.has(file) : entry.isFile() && expected.delete(file))) {
          this.error('Unexpected public asset: ' + file);
        }
      }
      if (expected.size) this.error('Missing approved public assets');
    },
    load(id) {
      const path = id.split('?')[0];
      if (!isAbsolute(path)) return;
      const file = relative(root, path).replaceAll('\\', '/');
      if (file !== 'index.html' && !file.startsWith('src/') && !file.startsWith('node_modules/')) {
        this.error('Forbidden build input: ' + file);
      }
    },
  }],
});

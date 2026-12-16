import assert from 'node:assert/strict';
import { cp, mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'vite';

const project = fileURLToPath(new URL('../', import.meta.url));
const root = await mkdtemp(join(project, '.boundary-'));
const configFile = join(project, 'vite.config.mjs');
const compile = () => build({ root, configFile, logLevel: 'silent', build: { write: false } });
try {
  await cp(join(project, 'public'), join(root, 'public'), {recursive: true});
  await mkdir(join(root, 'src'));
  await writeFile(join(root, 'index.html'), '<script type="module" src="/src/entry.js"></script>');
  await writeFile(join(root, 'src', 'entry.js'), 'console.log("fixture");');
  await compile();
  const unexpected = join(root, 'public', 'extra.txt');
  await writeFile(unexpected, 'fixture');
  await assert.rejects(compile(), /Unexpected public asset/);
  await rm(unexpected);
  await mkdir(join(root, 'internal'));
  await writeFile(join(root, 'internal', 'record.json'), '{"fixture":true}');
  await writeFile(join(root, 'src', 'entry.js'), 'import local from "../internal/record.json"; console.log(local);');
  await assert.rejects(compile(), /Forbidden build input/);
  console.log('Build boundary rejects both unapproved copied assets and private imports');
} finally {
  await rm(root, { recursive: true, force: true });
}

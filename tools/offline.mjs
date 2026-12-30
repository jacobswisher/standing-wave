// Tells sw.js which files there are, and what is in them. `npm run offline`, before you put it on the net.
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const ROOT = new URL('..', import.meta.url);
const print = (bytes) => createHash('sha256').update(bytes).digest('hex').slice(0, 16);

/** sw.js as it should be. `read` reads a file. */
export function listed(read = (path) => readFileSync(new URL(path, ROOT))) {
  const files = ['index.html', ...['src', 'vendor'].flatMap((folder) => readdirSync(new URL(`${folder}/`, ROOT)).filter((name) => name.endsWith('.js')).sort().map((name) => `${folder}/${name}`))];
  const list = files.map((path) => `  '${path}': '${print(read(path))}',\n`).join('');
  return String(read('sw.js')).replace(/^const VERSION = '\w*';$/m, `const VERSION = '${print(list)}';`).replace(/(?<=^const FILES = \{\n)[^}]*(?=^\};)/m, list);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) writeFileSync(new URL('sw.js', ROOT), listed());

// Runs every test at the same time, and prints what each has to say.
import { spawn } from 'node:child_process';
import { readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const here = fileURLToPath(new URL('.', import.meta.url)), me = fileURLToPath(import.meta.url);
const tests = readdirSync(here).map((name) => here + name).filter((path) => path !== me);
const codes = await Promise.all(tests.map((path) => new Promise((done) => {
  const run = spawn(process.execPath, [path], { stdio: ['ignore', 'pipe', 'inherit'] });
  let said = '';
  run.stdout.on('data', (text) => { said += text; });
  run.on('close', (code) => { process.stdout.write(said); done(code); });
})));
process.exit(codes.some(Boolean) ? 1 : 0);

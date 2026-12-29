// Runs every test, a few at a time, and prints what each has to say. Those that take long go first.
import { spawn } from 'node:child_process';
import { readdirSync } from 'node:fs';
import { availableParallelism } from 'node:os';
import { fileURLToPath } from 'node:url';

const LONG = ['vacuum.cjs', 'weather.cjs', 'begin.cjs', 'pen.cjs', 'kite.cjs', 'trails.cjs', 'stones.cjs', 'rest.cjs', 'comb.cjs', 'dog.cjs', 'pools.cjs', 'drip.cjs', 'postcard.cjs'];
const here = fileURLToPath(new URL('.', import.meta.url)), rank = (name) => (LONG.includes(name) ? LONG.indexOf(name) : LONG.length);
const waiting = readdirSync(here).filter((name) => name !== 'all.mjs').sort((a, b) => rank(a) - rank(b)), codes = [];

/** Takes one test after the other. */
async function work() {
  for (let name; (name = waiting.shift());) {
    const begun = Date.now(), run = spawn(process.execPath, [here + name], { stdio: ['ignore', 'pipe', 'inherit'] });
    let said = '';
    run.stdout.on('data', (text) => { said += text; });
    codes.push(await new Promise((done) => { run.on('close', done); }));
    process.stdout.write(`${said}     ${name}: ${((Date.now() - begun) / 1000).toFixed(0)} s\n`);
  }
}
await Promise.all(Array.from({ length: Math.max(2, availableParallelism()) }, work));
process.exit(codes.some(Boolean) ? 1 : 0);

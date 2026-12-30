// A static file server for development and tests. `npm start`, then open the printed address.
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.png': 'image/png', '.webmanifest': 'application/manifest+json' };

/** `instead(path)`: what it gives out for a file, if not what is in it. */
export const serve = (port = 0, instead = () => null) => new Promise((resolve) => {
  const server = createServer(async (request, response) => {
    try {
      const asked = normalize(decodeURIComponent(new URL(request.url, 'http://x').pathname)), path = asked === '/' ? '/index.html' : asked;
      const body = instead(path.slice(1)) ?? await readFile(join(ROOT, path));
      response.writeHead(200, { 'content-type': TYPES[extname(path)] ?? 'application/octet-stream' });
      response.end(body);
    } catch {
      response.writeHead(404).end();
    }
  }).listen(port, 'localhost', () => resolve({ server, url: `http://localhost:${server.address().port}/` }));
});

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  serve(Number(process.env.PORT) || 5173).then(({ url }) => console.log(url));
}

// A static file server for development and tests. `npm start`, then open the printed address.
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const TYPES = { '.html': 'text/html', '.js': 'text/javascript' };

export const serve = (port = 0) => new Promise((resolve) => {
  const server = createServer(async (request, response) => {
    try {
      const path = normalize(decodeURIComponent(new URL(request.url, 'http://x').pathname));
      const body = await readFile(join(ROOT, path === '/' ? 'index.html' : path));
      response.writeHead(200, { 'content-type': TYPES[extname(path) || '.html'] ?? 'application/octet-stream' });
      response.end(body);
    } catch {
      response.writeHead(404).end();
    }
  }).listen(port, 'localhost', () => resolve({ server, url: `http://localhost:${server.address().port}/` }));
});

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  serve(Number(process.env.PORT) || 5173).then(({ url }) => console.log(url));
}

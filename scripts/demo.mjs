// Serves the demo page at http://localhost:4173.
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';

const port = Number(process.env.PORT ?? 4173);
createServer(async ({ url }, response) => {
  const script = url === '/index.js';
  response.setHeader('Content-Type', script ? 'text/javascript' : 'text/html');
  response.end(await readFile(new URL(script ? '../dist/index.js' : 'demo.html', import.meta.url)));
}).listen(port, '127.0.0.1', () => console.log(`http://localhost:${port}`));

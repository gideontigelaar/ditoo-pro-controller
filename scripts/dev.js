// Serves the playground on localhost (Web Bluetooth needs it) and rebuilds src/ on save.
import { spawn } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { extname, join, normalize, sep } from 'node:path';

const root = join(import.meta.dirname, '..');
const port = Number(process.env.PORT ?? 8080);
const served = ['playground', 'dist'];
const types = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.map': 'application/json; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.gif': 'image/gif',
};

const tsc = spawn('tsc', ['--watch', '--preserveWatchOutput'], { stdio: 'inherit' });
tsc.on('error', () => {
  console.error('Could not start tsc. Run this with `npm run dev`.');
  process.exit(1);
});

const server = createServer(async (request, response) => {
  const { pathname } = new URL(request.url ?? '/', 'http://localhost');

  if (pathname === '/' || pathname === '/playground') {
    response.writeHead(302, { Location: '/playground/' }).end();
    return;
  }

  const relative = normalize(decodeURIComponent(pathname)).replace(/^[/\\]+/, '');
  const path = join(root, relative.endsWith(sep) || relative.endsWith('/') ? join(relative, 'index.html') : relative);

  if (!served.some((folder) => path.startsWith(join(root, folder) + sep))) {
    response.writeHead(404).end('Not found');
    return;
  }

  try {
    const body = await readFile(path);
    response.writeHead(200, {
      'Content-Type': types[extname(path)] ?? 'application/octet-stream',
      'Cache-Control': 'no-store',
    });
    response.end(body);
  } catch {
    response.writeHead(404).end('Not found');
  }
});

server.listen(port, '127.0.0.1', () => {
  console.log(`Playground: http://localhost:${port}/playground/`);
});

process.on('SIGINT', () => {
  tsc.kill();
  server.close();
  process.exit(0);
});

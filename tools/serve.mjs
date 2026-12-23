// `npm start`: opens the clock in a desktop browser while you work on it.
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../src/', import.meta.url));
const port = Number(process.env.PORT) || 8080;
const types = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml',
  '.csv': 'text/csv', '.woff2': 'font/woff2', '.mp3': 'audio/mpeg',
};

createServer(async (req, res) => {
  try {
    const path = normalize(decodeURIComponent(new URL(req.url, 'http://localhost').pathname));
    const body = await readFile(join(root, path === '/' ? 'index.html' : path));
    res.writeHead(200, { 'Content-Type': types[extname(path)] || (path === '/' ? types['.html'] : 'application/octet-stream') });
    res.end(body);
  } catch (err) {
    res.writeHead(404).end();
  }
}).listen(port, '127.0.0.1', () => console.log(`Azan Clock: http://localhost:${port}`));

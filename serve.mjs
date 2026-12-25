// Server lokal untuk mencoba program: node serve.mjs lalu buka http://localhost:5178
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';

const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.wasm': 'application/wasm' };
const root = import.meta.dirname;

createServer(async (req, res) => {
  try {
    // decodeURIComponent melempar pada alamat rusak, jadi harus di dalam try.
    const path = normalize(decodeURIComponent(new URL(req.url, 'http://x').pathname));
    const body = await readFile(join(root, path === '/' ? 'index.html' : path));
    res.writeHead(200, { 'Content-Type': types[extname(path)] ?? (path === '/' ? types['.html'] : 'application/octet-stream'), 'Cache-Control': 'no-cache' });
    res.end(body);
  } catch {
    res.writeHead(404).end();
  }
}).listen(process.env.PORT ?? 5178, '127.0.0.1');

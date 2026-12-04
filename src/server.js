import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const types = new Map([
  ['.html', 'text/html; charset=utf-8'],
  ['.js', 'text/javascript; charset=utf-8'],
  ['.css', 'text/css; charset=utf-8'],
  ['.svg', 'image/svg+xml'],
  ['.json', 'application/json; charset=utf-8']
]);

function rawRequestPath(requestUrl) {
  const target = String(requestUrl || '/');
  const end = target.search(/[?#]/);
  const rawPath = (end === -1 ? target : target.slice(0, end)) || '/';
  if (!rawPath.startsWith('/')) throw new Error('Unsupported request target');
  const decoded = decodeURIComponent(rawPath);
  if (decoded.includes('\0')) throw new Error('NUL bytes are not valid paths');
  return decoded;
}

const server = http.createServer((request, response) => {
  let pathname;
  try {
    pathname = rawRequestPath(request.url);
  } catch {
    response.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' }).end('Not found');
    return;
  }
  if (pathname === '/') {
    response.writeHead(302, { location: '/web/index.html', 'cache-control': 'no-store' }).end('Redirecting to /web/index.html');
    return;
  }
  let file = path.resolve(root, `.${pathname}`);
  const relative = path.relative(root, file);
  if (relative.startsWith('..') || path.isAbsolute(relative)) {
    response.writeHead(403, { 'content-type': 'text/plain; charset=utf-8' }).end('Forbidden');
    return;
  }
  if (fs.existsSync(file) && fs.statSync(file).isDirectory()) file = path.join(file, 'index.html');
  if (!fs.existsSync(file) || !fs.statSync(file).isFile()) {
    response.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' }).end('Not found');
    return;
  }
  response.writeHead(200, {
    'content-type': types.get(path.extname(file)) || 'application/octet-stream',
    'cache-control': 'no-store',
    'content-security-policy': "default-src 'self'; img-src 'self' data: blob:; style-src 'self'; script-src 'self'; connect-src 'self'; object-src 'none'; base-uri 'none'"
  });
  fs.createReadStream(file).pipe(response);
});
const port = Number(process.env.PORT || 8765);
server.listen(port, '127.0.0.1', () => {
  console.log(`Offline studio available at http://127.0.0.1:${server.address().port}/web/index.html`);
});

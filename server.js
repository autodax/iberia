const http = require('http');
const fs = require('fs');
const path = require('path');

const PORT = Number(process.env.PORT) || 3000;
const ROOT = __dirname;
const ASSETS_DIR = path.resolve(ROOT, 'assets');
const DOCS_DIR = path.resolve(ROOT, 'docs');

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
  '.mp3': 'audio/mpeg',
  '.wav': 'audio/wav',
  '.ogg': 'audio/ogg',
  '.pdf': 'application/pdf'
};

function sendFile(res, filePath, isHead) {
  const ext = path.extname(filePath).toLowerCase();
  const contentType = MIME_TYPES[ext] || 'application/octet-stream';
  fs.stat(filePath, (err, stat) => {
    if (err || !stat.isFile()) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Not found');
      return;
    }
    const headers = {
      'Content-Type': contentType,
      'Content-Length': stat.size
    };
    if (ext === '.html') {
      headers['Cache-Control'] = 'no-store';
    }
    res.writeHead(200, headers);
    if (isHead) {
      res.end();
      return;
    }
    const stream = fs.createReadStream(filePath);
    stream.on('error', () => {
      if (!res.headersSent) {
        res.writeHead(500, { 'Content-Type': 'text/plain; charset=utf-8' });
      }
      res.end('Server error');
    });
    stream.pipe(res);
  });
}

function resolveSafe(baseDir, relPath) {
  const decoded = decodeURIComponent(relPath);
  const fullPath = path.resolve(baseDir, '.' + decoded);
  if (fullPath !== baseDir && !fullPath.startsWith(baseDir + path.sep)) {
    return null;
  }
  return fullPath;
}

const server = http.createServer((req, res) => {
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.writeHead(405, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Method not allowed');
    return;
  }

  let parsedUrl;
  try {
    parsedUrl = new URL(req.url, 'http://localhost');
  } catch {
    res.writeHead(400, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Bad request');
    return;
  }

  const pathname = parsedUrl.pathname;
  const isHead = req.method === 'HEAD';

  if (pathname === '/' || pathname === '/index.html') {
    const view = parsedUrl.searchParams.get('view');
    const target = view === 'mockup'
      ? path.join('tools', 'rail-mockup.html')
      : 'index.html';
    sendFile(res, path.join(ROOT, target), isHead);
    return;
  }

  if (pathname === '/game') {
    sendFile(res, path.join(ROOT, 'index.html'), isHead);
    return;
  }

  if (pathname === '/selection-mockup.html' || pathname === '/tools/selection-mockup.html') {
    sendFile(res, path.join(ROOT, 'tools', 'selection-mockup.html'), isHead);
    return;
  }

  if (pathname === '/rail-mockup.html' || pathname === '/mockup' || pathname === '/tools/rail-mockup.html') {
    sendFile(res, path.join(ROOT, 'tools', 'rail-mockup.html'), isHead);
    return;
  }

  if (pathname === '/src/map.js') {
    sendFile(res, path.join(ROOT, 'src', 'map.js'), isHead);
    return;
  }

  if (pathname.startsWith('/assets/')) {
    const target = resolveSafe(ASSETS_DIR, pathname.slice('/assets'.length));
    if (!target) {
      res.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Forbidden');
      return;
    }
    sendFile(res, target, isHead);
    return;
  }

  if (pathname.startsWith('/docs/')) {
    const target = resolveSafe(DOCS_DIR, pathname.slice('/docs'.length));
    if (!target) {
      res.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Forbidden');
      return;
    }
    sendFile(res, target, isHead);
    return;
  }

  res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
  res.end('Not found');
});

server.listen(PORT, '0.0.0.0', () => {
  console.log(`Iberia board game server listening on http://0.0.0.0:${PORT}`);
});

const http = require('http');
const fs = require('fs');
const path = require('path');

const PORT = 5173;
const ROOT = __dirname;
const PARENT = path.resolve(__dirname, '..');

const types = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
  '.mp4': 'video/mp4'
};

http.createServer((req, res) => {
  let urlClean = decodeURIComponent(req.url.split('?')[0]);
  let filePath;

  if (urlClean.startsWith('/img-videos/') || urlClean === '/nav-global.js' || urlClean.startsWith('/nav-global.js')) {
    filePath = path.join(PARENT, urlClean);
  } else if (urlClean.startsWith('/vendas-bc-2027/')) {
    filePath = path.join(ROOT, urlClean.replace('/vendas-bc-2027/', ''));
  } else {
    const candidateRoot = path.join(ROOT, urlClean === '/' ? '/index.html' : urlClean);
    if (fs.existsSync(candidateRoot)) {
      filePath = candidateRoot;
    } else {
      const candidateParent = path.join(PARENT, urlClean);
      if (fs.existsSync(candidateParent)) {
        filePath = candidateParent;
      } else {
        filePath = candidateRoot;
      }
    }
  }

  if (fs.existsSync(filePath) && fs.statSync(filePath).isDirectory()) {
    const candidateIndex = path.join(filePath, 'index.html');
    if (fs.existsSync(candidateIndex)) {
      filePath = candidateIndex;
    }
  } else if (!fs.existsSync(filePath) && fs.existsSync(filePath + '.html')) {
    filePath = filePath + '.html';
  }

  fs.stat(filePath, (err, stat) => {
    if (err || !stat.isFile()) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Not found: ' + req.url);
      return;
    }

    const ext = path.extname(filePath).toLowerCase();
    const contentType = types[ext] || 'application/octet-stream';
    const totalSize = stat.size;

    // Handle Range requests for videos
    const range = req.headers.range;
    if (range && ext === '.mp4') {
      const parts = range.replace(/bytes=/, '').split('-');
      const start = parseInt(parts[0], 10);
      const end = parts[1] ? parseInt(parts[1], 10) : totalSize - 1;
      const chunkSize = (end - start) + 1;

      res.writeHead(206, {
        'Content-Range': 'bytes ' + start + '-' + end + '/' + totalSize,
        'Accept-Ranges': 'bytes',
        'Content-Length': chunkSize,
        'Content-Type': contentType
      });

      const stream = fs.createReadStream(filePath, { start, end });
      stream.pipe(res);
      return;
    }

    res.writeHead(200, {
      'Content-Length': totalSize,
      'Content-Type': contentType,
      'Accept-Ranges': 'bytes'
    });

    fs.createReadStream(filePath).pipe(res);
  });
}).listen(PORT, () => console.log('vendas-bc-2027 server running on port ' + PORT));

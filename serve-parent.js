const http = require('http');
const fs = require('fs');
const path = require('path');
const PORT = 5173;
const ROOT = __dirname;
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

function send(res, status, body, type) {
  res.writeHead(status, { 'Content-Type': type || 'text/plain; charset=utf-8' });
  res.end(body);
}

http.createServer((req, res) => {
  let urlPath = decodeURIComponent(req.url.split('?')[0]);
  let filePath = path.join(ROOT, urlPath);

  fs.stat(filePath, (err, stat) => {
    if (!err && stat.isDirectory()) filePath = path.join(filePath, 'index.html');

    fs.readFile(filePath, (err2, data) => {
      if (err2) {
        // allow extensionless URLs such as /vendas-bc-2027/index
        if (!path.extname(filePath)) {
          const alt = filePath + '.html';
          return fs.readFile(alt, (err3, data2) => {
            if (err3) return send(res, 404, 'Not found: ' + req.url);
            send(res, 200, data2, types['.html']);
          });
        }
        return send(res, 404, 'Not found: ' + req.url);
      }
      send(res, 200, data, types[path.extname(filePath).toLowerCase()] || 'application/octet-stream');
    });
  });
}).listen(PORT, () => console.log('Server on ' + PORT));

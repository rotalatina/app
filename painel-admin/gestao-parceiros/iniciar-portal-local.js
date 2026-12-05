#!/usr/bin/env node
'use strict';

const http = require('http');
const fs = require('fs');
const path = require('path');

const PORT = Number(process.env.PORT || process.argv[2] || 8080);
const HOST = '127.0.0.1';
const DOC_ROOT = path.resolve(__dirname, '..', '..');
const PORTAL_ENTRY = '/painel-admin/gestao-parceiros/painel-parceiro/index.html';

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.htm': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
  '.pdf': 'application/pdf',
  '.mp4': 'video/mp4'
};

function safeResolve(urlPathname) {
  let decoded;
  try {
    decoded = decodeURIComponent(urlPathname);
  } catch (e) {
    return null;
  }
  const normalized = path.normalize(decoded).replace(/^([/\\])+/, '');
  const fullPath = path.resolve(DOC_ROOT, normalized);
  if (fullPath !== DOC_ROOT && !fullPath.startsWith(DOC_ROOT + path.sep)) {
    return null;
  }
  return fullPath;
}

const server = http.createServer(function (req, res) {
  const reqUrl = new URL(req.url || '/', 'http://' + HOST + ':' + PORT);

  if (reqUrl.pathname === '/' || reqUrl.pathname === '/painel-admin/gestao-parceiros/' || reqUrl.pathname === '/painel-admin/gestao-parceiros') {
    res.writeHead(302, { Location: PORTAL_ENTRY });
    res.end();
    return;
  }

  let filePath = safeResolve(reqUrl.pathname);
  if (!filePath) {
    res.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Acesso negado.');
    return;
  }

  fs.stat(filePath, function (err, stats) {
    if (err) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Arquivo não encontrado: ' + reqUrl.pathname);
      return;
    }

    if (stats.isDirectory()) {
      filePath = path.join(filePath, 'index.html');
    }

    fs.readFile(filePath, function (readErr, data) {
      if (readErr) {
        res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
        res.end('Arquivo não encontrado.');
        return;
      }

      const ext = path.extname(filePath).toLowerCase();
      const contentType = MIME_TYPES[ext] || 'application/octet-stream';
      res.writeHead(200, {
        'Content-Type': contentType,
        'Cache-Control': 'no-store'
      });
      res.end(data);
    });
  });
});

server.on('error', function (err) {
  if (err && err.code === 'EADDRINUSE') {
    console.log('Servidor já está rodando em http://localhost:' + PORT + PORTAL_ENTRY);
    process.exit(0);
  }
  console.error('Erro ao iniciar servidor local:', err);
  process.exit(1);
});

server.listen(PORT, HOST, function () {
  console.log('==============================================================');
  console.log(' Portal de Parceiros (HTTP Local) ativo!');
  console.log(' Abra no navegador:');
  console.log('   http://localhost:' + PORT + PORTAL_ENTRY);
  console.log(' Para encerrar, feche esta janela ou pressione Ctrl+C.');
  console.log('==============================================================');
});

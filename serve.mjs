// 提一提 PWA — zero-dependency static preview server (for localhost / LAN testing)
// Usage: node serve.mjs   (optional: PORT=5173 node serve.mjs)
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { fileURLToPath } from 'node:url';

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT) || 5173;
const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.txt': 'text/plain; charset=utf-8'
};

const server = http.createServer((req, res) => {
  try {
    const urlPath = decodeURIComponent((req.url || '/').split('?')[0]);
    let rel = urlPath.replace(/^\/+/, '');
    if (rel === '' || rel.endsWith('/')) rel += 'index.html';
    const filePath = path.resolve(ROOT, rel);
    if (filePath !== ROOT && !filePath.startsWith(ROOT + path.sep)) {
      res.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Forbidden');
      return;
    }
    let stat = null;
    try { stat = fs.statSync(filePath); } catch (e) { stat = null; }
    if (stat && stat.isDirectory()) {
      res.writeHead(302, { Location: urlPath.replace(/\/?$/, '/') });
      res.end();
      return;
    }
    if (!stat || !stat.isFile()) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Not found');
      return;
    }
    const ext = path.extname(filePath).toLowerCase();
    const headers = {
      'Content-Type': TYPES[ext] || 'application/octet-stream',
      'Content-Length': stat.size,
      'Cache-Control': ext === '.html' || ext === '.js' || ext === '.css' || ext === '.webmanifest' ? 'no-cache' : 'public, max-age=3600'
    };
    res.writeHead(200, headers);
    if (req.method === 'HEAD') { res.end(); return; }
    fs.createReadStream(filePath).pipe(res);
  } catch (err) {
    res.writeHead(500, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Server error');
  }
});

server.listen(PORT, '0.0.0.0', () => {
  console.log('');
  console.log('  提一提 PWA 预览服务已启动');
  console.log('  本机：  http://localhost:' + PORT + '/');
  const nets = os.networkInterfaces();
  const addrs = [];
  Object.values(nets).forEach((list) => (list || []).forEach((ni) => {
    if (ni.family === 'IPv4' && !ni.internal) addrs.push(ni.address);
  }));
  addrs.forEach((a) => console.log('  同一 Wi-Fi 手机预览（无离线/安装）：http://' + a + ':' + PORT + '/'));
  console.log('  安装到手机需要 HTTPS 部署（见 README），localhost 仅用于本机调试。');
  console.log('');
});

#!/usr/bin/env node
/* Máy chủ chạy trên máy cá nhân: npm start, rồi mở http://127.0.0.1:8765/
   Tài khoản nạp tệp đọc từ .env (xem .env.example). Số liệu đã lưu nằm trong data/luu.json. Cần Node.js 20.12 trở lên. */
'use strict';
const http = require('node:http'), fs = require('node:fs'), path = require('node:path');
const ROOT = path.join(__dirname, '..');
try { process.loadEnvFile(path.join(ROOT, '.env')); } catch { console.log('Chưa có tệp .env: trang xem được nhưng chưa đăng nhập để nạp tệp được.'); }

const HOST = '127.0.0.1', PORT = Number(process.env.PORT || 8765), PUBLIC = path.join(ROOT, 'public');
const FILE = path.join(ROOT, 'data', 'luu.json'), PREVIOUS = path.join(ROOT, 'data', 'luu-truoc.json');
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8', '.png': 'image/png' };

const store = {
  async read() { return fs.existsSync(FILE) ? JSON.parse(fs.readFileSync(FILE, 'utf8')) : null; },
  async write(data, version) {
    const cur = await this.read();
    if ((cur?.version || '') !== version) return false;
    fs.mkdirSync(path.dirname(FILE), { recursive: true });
    if (cur) fs.copyFileSync(FILE, PREVIOUS);
    fs.writeFileSync(FILE + '.tmp', JSON.stringify({ data, version: String(Date.now()) }));
    fs.renameSync(FILE + '.tmp', FILE);          // đổi tên để không bao giờ có tệp ghi dở
    return true;
  },
};

http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, `http://${HOST}:${PORT}`);
    if (url.pathname.startsWith('/api/')) {
      const { handle } = await import('./api.mjs');
      const body = ['GET', 'HEAD'].includes(req.method) ? undefined : req;
      const r = await handle(new Request(url, { method: req.method, headers: req.headers, body, duplex: 'half' }), store, process.env, req.socket.remoteAddress);
      res.writeHead(r.status, Object.fromEntries(r.headers));
      return res.end(await r.text());
    }
    const file = path.join(PUBLIC, url.pathname === '/' ? 'index.html' : path.basename(url.pathname));   // public/ không có thư mục con
    if (!fs.existsSync(file)) { res.writeHead(404); return res.end(); }
    res.writeHead(200, { 'Content-Type': TYPES[path.extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' });
    fs.createReadStream(file).pipe(res);
  } catch (e) {
    console.error('Lỗi xử lý yêu cầu:', e.message);
    if (!res.headersSent) res.writeHead(500);
    res.end();
  }
}).listen(PORT, HOST, () => console.log(`Đang chạy: http://${HOST}:${PORT}/   (dừng: Ctrl+C)`))
  .on('error', e => { console.error(e.code === 'EADDRINUSE' ? `Cổng ${PORT} đang được dùng. Đặt PORT khác trong .env.` : e.message); process.exit(1); });

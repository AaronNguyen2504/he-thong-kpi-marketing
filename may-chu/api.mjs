// API của trang: xem số liệu thì công khai, lưu số liệu thì phải đăng nhập. Dùng chung cho server.js (máy cá nhân) và Netlify.
import { createHash, createHmac, timingSafeEqual } from 'node:crypto';
import KPI from '../public/core.js';

const HOURS = 8, MAX_BODY = 4 * 1024 * 1024;
const json = (status, body, headers = {}) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...headers } });
const hash = s => createHash('sha256').update(String(s)).digest();
const same = (a, b) => timingSafeEqual(hash(a), hash(b));
const sign = (exp, env) => createHmac('sha256', env.ADMIN_PASSWORD).update(`${env.ADMIN_USER || 'admin'}.${exp}`).digest('hex');
// Mật khẩu ngắn hơn 12 ký tự coi như chưa cấu hình: khi đó không ai đăng nhập được, trang vẫn xem bình thường.
const enabled = env => (env.ADMIN_PASSWORD || '').length >= 12;

function loggedIn(req, env) {
  const [exp, mac] = (/(?:^|;\s*)kpi_session=(\d+\.[0-9a-f]{64})(?:;|$)/.exec(req.headers.get('cookie') || '')?.[1] || '').split('.');
  return enabled(env) && !!mac && Number(exp) > Date.now() && same(mac, sign(exp, env));
}
const cookie = (value, age, req) => ({ 'Set-Cookie': `kpi_session=${value}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${age}${new URL(req.url).protocol === 'https:' ? '; Secure' : ''}` });

// shortcut: đếm lần sai trong bộ nhớ của từng tiến trình, đủ cho một tài khoản; cần kho dùng chung nếu sau này có nhiều người dùng.
const fails = new Map();
function tooMany(ip) { const f = fails.get(ip); if (f && Date.now() > f.until) fails.delete(ip); return (fails.get(ip)?.n || 0) >= 5; }

async function readJson(req) {
  const raw = await req.text();
  if (raw.length > MAX_BODY) return null;
  try { return JSON.parse(raw); } catch { return null; }
}

/* store: read() -> {data, version} hoặc null; write(data, version) -> false nếu bản đang lưu đã đổi so với version. */
export async function handle(req, store, env, ip) {
  const route = `${req.method} ${new URL(req.url).pathname}`;
  if (route === 'GET /api/data') return json(200, (await store.read()) || { data: null, version: '' });
  if (route === 'GET /api/login') return json(200, { loggedIn: loggedIn(req, env), enabled: enabled(env) });
  if (route === 'POST /api/logout') return json(200, { ok: true }, cookie('', 0, req));
  if (route === 'POST /api/login') {
    if (!enabled(env)) return json(503, { error: env.ADMIN_PASSWORD ? 'ADMIN_PASSWORD trên máy chủ ngắn hơn 12 ký tự.' : 'Máy chủ chưa có khóa ADMIN_PASSWORD.' });
    if (tooMany(ip)) return json(429, { error: 'Sai quá 5 lần. Chờ 5 phút rồi thử lại.' });
    const b = await readJson(req);
    const userOk = same(b?.user ?? '', env.ADMIN_USER || 'admin'), passOk = same(b?.password ?? '', env.ADMIN_PASSWORD);
    if (!userOk || !passOk) {
      fails.set(ip, { n: (fails.get(ip)?.n || 0) + 1, until: Date.now() + 5 * 60e3 });
      return json(401, { error: 'Sai tên đăng nhập hoặc mật khẩu.' });
    }
    fails.delete(ip);
    const exp = Date.now() + HOURS * 3600e3;
    return json(200, { ok: true }, cookie(`${exp}.${sign(exp, env)}`, HOURS * 3600, req));
  }
  if (route === 'PUT /api/data') {
    if (!loggedIn(req, env)) return json(401, { error: 'Phiên đăng nhập đã hết. Đăng nhập lại để lưu.' });
    const b = await readJson(req), data = b?.data;
    if (KPI.validateSaved(data).length) return json(400, { error: 'Máy chủ từ chối vì dữ liệu sai cấu trúc.' });
    if (!(await store.write(data, String(b.version || '')))) return json(409, { error: 'Có người vừa cập nhật số liệu. Hãy tải lại trang và xem trước lại.' });
    return json(200, { ok: true });
  }
  return json(404, { error: 'Không có đường dẫn này.' });
}

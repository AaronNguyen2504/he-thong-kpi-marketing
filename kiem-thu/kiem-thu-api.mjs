// Kiểm thử đăng nhập và lưu số liệu: node kiem-thu/kiem-thu-api.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { handle } from '../may-chu/api.mjs';
const data = JSON.parse(readFileSync(new URL('../public/mau.json', import.meta.url)));
const env = { ADMIN_USER: 'admin', ADMIN_PASSWORD: 'mat-khau-kiem-thu' };
let saved = null, n = 0;
const store = { read: async () => saved, write: async (d, v) => ((saved?.version || '') === v ? (saved = { data: d, version: String(++n) }, true) : false) };
const call = (method, path, body, cookie, e = env, ip = '1') => handle(new Request('https://vi-du.invalid/api/' + path, { method, body: body && JSON.stringify(body), headers: cookie ? { cookie } : {} }), store, e, ip);
const login = (password, e, ip) => call('POST', 'login', { user: 'admin', password }, null, e, ip);

assert.deepEqual(await (await call('GET', 'data')).json(), { data: null, version: '' });          // xem không cần đăng nhập
assert.equal((await call('PUT', 'data', { data, version: '' })).status, 401);                        // chưa đăng nhập thì không lưu được
assert.equal((await login('sai')).status, 401);
assert.equal((await login('', { ADMIN_PASSWORD: '' })).status, 503);                                 // chưa đặt mật khẩu thì không ai vào được
const ok = await login(env.ADMIN_PASSWORD), set = ok.headers.get('set-cookie'), cookie = set.split(';')[0];
assert.equal(ok.status, 200); assert.match(set, /HttpOnly; SameSite=Strict; Max-Age=28800; Secure/);
assert.equal((await (await call('GET', 'login', null, cookie)).json()).loggedIn, true);
assert.equal((await call('PUT', 'data', { data, version: '' }, cookie)).status, 200);
assert.equal((await call('PUT', 'data', { data, version: '' }, cookie)).status, 409);                // bản đã đổi thì không ghi đè
assert.equal((await call('PUT', 'data', { data: { ...data, ten: 'x' }, version: '1' }, cookie)).status, 400);
assert.equal((await call('PUT', 'data', null, cookie)).status, 400);
const forged = cookie.replace(/=\d+/, '=' + (Date.now() + 9e9));
assert.equal((await call('PUT', 'data', { data, version: '1' }, forged)).status, 401);               // sửa hạn phiên thì chữ ký sai
assert.equal((await call('PUT', 'data', { data, version: '1' }, cookie, { ADMIN_PASSWORD: 'mat-khau-moi-khac' })).status, 401);   // đổi mật khẩu thì phiên cũ hết hiệu lực
for (let i = 0; i < 5; i++) await login('sai', env, '2');
assert.equal((await login(env.ADMIN_PASSWORD, env, '2')).status, 429);
console.log('API: đạt.');

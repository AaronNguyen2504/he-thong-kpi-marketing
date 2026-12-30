// Kiểm thử: node kiem-thu/kiem-thu.mjs   |   thêm --ghi để tạo lại public/mau.json (bản dữ liệu mẫu của trang).
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
const K = createRequire(import.meta.url)('../public/core.js');
const dir = new URL('../du-lieu-gia-lap/', import.meta.url), names = readdirSync(dir).filter(n => n.startsWith('CRM_')).sort();
const file = n => { const b = readFileSync(new URL(n, dir)); return { name: n, buf: b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) }; };
const [Lead, LeadConverted] = names.filter(n => n.includes('_Lead_')).map(file), pick = k => file(names.find(n => n.includes(`_${k}_`)));
const files = { Lead, LeadConverted, Opportunity: pick('Opportunity'), Account: pick('Account'), Saleorder: pick('Saleorder') };

const { crm, lists } = await K.analyzeFunnel(files);
const sum = (o, f) => Object.values(o).reduce((a, v) => a + f(v), 0);
const js = [...K.METRICS.map(k => sum(crm.months, m => m[k])), sum(crm.revenue, m => m.all), sum(crm.revenue, m => m.orders)].join(' ');
const python = process.env.PYTHON || (process.platform === 'win32' ? 'python' : 'python3');
const py = execFileSync(python, [fileURLToPath(new URL('tinh-doc-lap.py', import.meta.url)), fileURLToPath(dir)], { encoding: 'utf8' }).trim();
console.log('MQL SQL PO mua-lại doanh-thu đơn');
console.log('core.js :', js); console.log('openpyxl:', py);
assert.equal(js, py, 'core.js và chương trình Python độc lập phải ra cùng kết quả');
console.log('Dòng bị loại:', crm.diagnostics);

// danh sách mã khớp với số tổng hợp, từng tháng
for (const [ym, m] of Object.entries(crm.months)) for (const k of K.METRICS) assert.equal(lists[k].filter(r => r.ym === ym).length, m[k]);
for (const [ym, r] of Object.entries(crm.revenue)) assert.equal(lists.orders.filter(o => o.ym === ym).reduce((a, o) => a + o.value, 0), r.all);

// kiểm tra cấu trúc: đạt với bản đúng, từ chối khi thừa trường (tên khách) hoặc sai kiểu
const saved = { schema: 2, crm, lists, saved: '2026-12-29T03:00:00.000Z' }, bad = f => { const c = structuredClone(saved); f(c); return K.validateSaved(c).length > 0; };
assert.deepEqual(K.validateSaved(saved), []);
assert(bad(c => { c.lists.orders[0].name = 'Nguyễn Văn A'; }));
assert(bad(c => { c.lists.orders[0].code = 'a@b.c'; }));
assert(bad(c => { c.lists.orders[0].value = '5'; }));
assert(bad(c => { c.crm.months['2026-01'].mql = -1; }));
assert(bad(c => { c.ghichu = 'x'; }));
assert(bad(c => { delete c.lists.orders; }));

// chặn tệp thiếu dòng và tệp cũ hơn
assert.deepEqual(K.guard(crm, crm), []);
assert.equal(K.guard({ ...crm, stats: { ...crm.stats, Saleorder: 10 }, export_date: '2026-01-01' }, crm).length, 2);
await assert.rejects(K.analyzeFunnel({ ...files, LeadConverted: { ...files.LeadConverted, name: files.LeadConverted.name.replace('29.12', '28.12') } }), /cùng ngày/);

// bảng thực chi: đọc theo hạng mục, tổng phải khớp
const csv = (gt = 300) => `"THỰC CHI THEO THÁNG & NĂM 2026 HẠNG MỤC","","- Month Jan","Feb","Mar","Grand Total"\n"Quảng cáo","Facebook","1,000","2,000","","3,000"\n"In ấn/Design","x","","500","","500"\n"Grand Total","","1,000","2,500","0","${gt}"`;
const fin = K.parseFinance(csv('3,500'));
assert.deepEqual(fin.months['2026-02'], { cost: 2500, cats: { 'Quảng cáo': 2000, 'In ấn/Design': 500 } });
assert.equal(fin.months['2026-03'].cost, null); assert.equal(fin.last, '2026-02');
assert.throws(() => K.parseFinance(csv('3,400')), /không khớp/);
assert.throws(() => K.parseFinance(csv('3,500').replace('"500","","500"', '"năm trăm","","500"')), /không phải số/);

// công thức tài chính
const one = { export_date: '2026-12-29', months: { '2026-02': { mql: 0, sql: 0, first: 2, repeat: 0 } }, revenue: { '2026-02': { all: 10000, orders: 3 } }, revenue_by_source: { '2026-02': { Social: { revenue: 8000, orders: 2 } } } };
const f = K.finance(['2026-02'], one, fin);
assert.deepEqual([f.revenueOnCost, f.costOnRevenue, f.roi, f.roas, f.cpa], [4, 0.25, 3, 4, 1250]);
assert.equal(K.finance(['2026-02', '2026-03'], one, fin).roi, null);   // tháng 3 chưa có thực chi

if (process.argv.includes('--ghi')) writeFileSync(new URL('../public/mau.json', import.meta.url), JSON.stringify(saved));
console.log('Đạt.');

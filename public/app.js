'use strict';
// Google Sheet chi phí (phải bật "Bất kỳ ai có đường liên kết" đều xem được). Đổi sheet thì thay mã này.
const SHEET_ID = '1kO-53JnNAd2Fgw0UDOuSxOosNmrqqMnUlVJvMFPIzZE';
const REFRESH_MS = 5 * 60 * 1000, PAGE_SIZE = 10;

const $ = id => document.getElementById(id);
const esc = v => String(v).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const COLOR = { [KPI.GROUPS[0]]: '#11254a', [KPI.GROUPS[1]]: '#5b8def' };
const FUNNEL = ['#11254a', '#8650a0', '#ec1c24', '#e98b2a'];
const NAME = { mql: 'MQL', sql: 'SQL', first: 'KH có PO chính thức', repeat: 'KH mua lại ≤90 ngày' };
const nf = d => new Intl.NumberFormat('vi-VN', { maximumFractionDigits: d }), n0 = nf(0), n1 = nf(1), n2 = nf(2);
const show = (f, v) => (v === null || v === undefined ? '—' : f(v));
const vnd = v => show(x => n0.format(x), v), pct = v => show(x => n1.format(x * 100) + '%', v), times = v => show(x => n2.format(x) + '×', v), short = v => show(x => n1.format(x / 1e6) + 'tr', v);
const div = (a, b) => (b ? a / b : null);

const D = { crm: null, lists: null, version: '', fin: null };                                   // số liệu đang dùng
const S = { tab: 'kpi', q: 0, m: 0, metric: 'mql', codes: '', src: '', find: '', sort: -1, page: 0, open: new Set(), loggedIn: false };   // trạng thái màn hình

/* ---------- kỳ đang xem ---------- */
const year = () => D.crm?.export_date.slice(0, 4) || D.fin?.year || String(new Date().getFullYear());
const ym = m => `${year()}-${String(m).padStart(2, '0')}`, num = k => Number(k.slice(5));
const quarter = () => Array.from({ length: 12 }, (_, i) => i + 1).filter(m => !S.q || Math.ceil(m / 3) === S.q);
const period = () => (S.m ? [S.m] : quarter()).map(ym);
const periodName = () => (S.m ? `Tháng ${S.m}/${year()}` : S.q ? `Quý ${S.q}/${year()}` : `Cả năm ${year()}`);
const count = (k, yms, g) => yms.reduce((s, m) => s + ((g ? D.crm?.by_source[m]?.[g] : D.crm?.months[m])?.[k] || 0), 0);
function pickMonth(m) { S.m = S.m === m ? 0 : m; S.page = 0; if (S.m) S.open.add(ym(S.m)); draw(); }

/* ---------- vẽ ---------- */
const box = (title, value, note, cls = '') => `<div class="box ${cls}"><span>${title}</span><strong>${value}</strong><small>${note}</small></div>`;

/* Khung biểu đồ cột theo tháng dùng chung: bars(x, tâm cột, bề rộng cột, đáy, tỷ lệ cao) trả về SVG của một tháng. */
function monthChart(svg, items, max, label, bars) {
  const W = svg.clientWidth, H = 340, base = H - 34, top = 62; if (!W) return;
  const gw = W / items.length, bw = Math.min(38, gw * .36), h = v => (max ? v / max * (base - top) : 0);
  svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
  svg.innerHTML = `<line x1="0" x2="${W}" y1="${base}" y2="${base}" stroke="#b9c2d3"/>` + items.map((x, i) => {
    const c = gw * (i + .5), on = S.m === x.m;
    return `<g class="m ${on ? 'on' : ''}" data-m="${x.m}" tabindex="0" role="button" aria-pressed="${on}" aria-label="Tháng ${x.m}: ${label(x)}"><title>Tháng ${x.m}: ${label(x)}</title>
<rect class="hit" x="${c - gw / 2 + 2}" y="0" width="${gw - 4}" height="${H}" rx="6" fill="transparent"/><g opacity="${S.m && !on ? .3 : 1}">${bars(x, c, bw, base, h, W)}</g>
<text x="${c}" y="${H - 11}" text-anchor="middle" font-size="13" font-weight="${on ? 700 : 400}">T${x.m}</text></g>`;
  }).join('');
}
const rect = (x, y, w, h, fill) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="3" fill="${fill}"/>`;
const text = (x, y, t, size = 12) => `<text x="${x}" y="${y}" text-anchor="middle" font-size="${size}" font-weight="600">${t}</text>`;

function drawFinChart() {
  const items = quarter().map(m => ({ m, ...KPI.finance([ym(m)], D.crm, D.fin) }));
  const max = Math.max(...items.map(x => Math.max(x.revenue || 0, x.cost || 0)));
  monthChart($('finChart'), items, max, x => `doanh số ${short(x.revenue)}, chi phí ${short(x.cost)}, chi phí trên doanh số ${pct(x.costOnRevenue)}`, (x, c, bw, base, h, W) => {
    const a = base - h(x.revenue || 0), b = base - h(x.cost || 0), y = Math.min(a, b);
    return rect(c - bw - 1, a, bw, base - a, '#11254a') + rect(c + 1, b, bw, base - b, '#d3262d') + text(c - bw / 2 - 1, a - 7, short(x.revenue)) + text(Math.min(c + bw / 2 + 3, W - 20), b - 7, short(x.cost)) +
      (x.costOnRevenue === null ? '' : `<rect x="${c - 26}" y="${y - 46}" width="52" height="22" rx="5" fill="#ffe28a"/>` + text(c, y - 31, pct(x.costOnRevenue), 12.5));
  });
}
function drawKpiChart() {
  const items = quarter().map(m => ({ m, total: count(S.metric, [ym(m)]), parts: KPI.GROUPS.map(g => [g, count(S.metric, [ym(m)], g)]) }));
  monthChart($('kpiChart'), items, Math.max(...items.map(x => x.total)), x => `${NAME[S.metric]} ${x.total}, ` + x.parts.map(([g, v]) => `${g} ${v}`).join(', '), (x, c, bw, base, h) => {
    let y = base; const w = bw * 1.4;
    return x.parts.map(([g, v]) => { y -= h(v); return rect(c - w / 2, y, w, h(v), COLOR[g]); }).join('') + text(c, y - 7, x.total, 13);
  });
}
/* Phễu bốn bậc: đáy của mỗi bậc rộng bằng đỉnh bậc sau; giữ bề rộng tối thiểu để bậc nhỏ vẫn đọc được. */
function drawFunnel(v) {
  const top = Math.max(1, ...v), w = [...v.map(x => 176 + 284 * x / top), 160], C = 240, H = 58, STEP = 86;
  $('fn').innerHTML = v.map((x, i) => {
    const y = i * STEP, a = w[i] / 2, b = Math.min(w[i + 1], w[i]) / 2;
    return `<polygon points="${C - a},${y} ${C + a},${y} ${C + b},${y + H} ${C - b},${y + H}" fill="${FUNNEL[i]}"/>` +
      `<text x="${C}" y="${y + 28}" font-size="24" fill="#fff">${n0.format(x)}</text><text x="${C}" y="${y + 47}" font-size="13.5" fill="#fff">${NAME[KPI.METRICS[i]]}</text>` +
      (i ? `<text x="${C}" y="${y - 8}" font-size="16" fill="#d3262d">↓ ${pct(div(x, v[i - 1]))}</text>` : '');
  }).join('');
  $('fnTitle').textContent = `Phễu · ${periodName().replace('Cả năm', 'Năm')}`;
  $('fn').setAttribute('aria-label', v.map((x, i) => `${NAME[KPI.METRICS[i]]} ${x}`).join(', '));
}
function drawKpi() {
  const yms = period(), v = KPI.METRICS.map(k => count(k, yms));
  $('kpiBoxes').innerHTML = KPI.METRICS.map((k, i) => `<button type="button" class="box" data-k="${k}" aria-expanded="${S.codes === k}" aria-controls="codes"><span>${NAME[k]}</span><strong>${n0.format(v[i])}</strong>` +
    `<small>${KPI.GROUPS.map(g => `${g} ${count(k, yms, g)}`).join(' · ')}</small></button>`).join('');
  drawFunnel(v);
  $('kpiKey').innerHTML = KPI.GROUPS.map(g => `<span><i style="background:${COLOR[g]}"></i>${g}</span>`).join('');
  $('metric').innerHTML = KPI.METRICS.map(k => `<button type="button" class="btn btn-sm" data-k="${k}" aria-pressed="${S.metric === k}">${NAME[k]}</button>`).join('');
  $('kh').innerHTML = `<tr><th>Tháng</th>${KPI.METRICS.map(k => `<th>${NAME[k]}</th>`).join('')}</tr>`;
  $('kt').innerHTML = yms.map(m => `<tr><td>T${num(m)}</td>${KPI.METRICS.map(k => `<td>${count(k, [m])}</td>`).join('')}</tr>`).join('') + `<tr class="sum"><td>Tổng</td>${v.map(x => `<td>${n0.format(x)}</td>`).join('')}</tr>`;
  $('src').textContent = D.crm ? `Năm tệp CRM xuất ngày ${D.crm.export_date.split('-').reverse().join('/')}.` : 'Chưa có số liệu CRM.';
  drawKpiChart(); drawCodes();
}
const CODES = { mql: { code: 'Mã tiềm năng' }, sql: { code: 'Mã cơ hội', lead: 'Mã tiềm năng', cust: 'Mã khách' }, first: { code: 'Mã khách', lead: 'Mã tiềm năng', opp: 'Mã cơ hội' } };
CODES.repeat = CODES.first;
function drawCodes() {
  $('codes').hidden = !S.codes || !D.lists; if ($('codes').hidden) return;
  const cols = { ...CODES[S.codes], src: 'Nguồn' }, yms = new Set(period()), q = $('codesFind').value.trim().toLowerCase();
  const all = D.lists[S.codes].filter(r => yms.has(r.ym)), rows = all.filter(r => Object.keys(cols).some(c => String(r[c] ?? '').toLowerCase().includes(q)));
  $('codesTitle').textContent = `Danh sách ${NAME[S.codes]} · ${periodName()}`;
  $('codesHead').innerHTML = `<tr>${Object.values(cols).map(c => `<th>${c}</th>`).join('')}</tr>`;
  $('codesBody').innerHTML = rows.map(r => `<tr>${Object.keys(cols).map(c => `<td>${esc(r[c] ?? '—')}</td>`).join('')}</tr>`).join('');
  $('codesNote').textContent = `${rows.length}/${all.length} dòng`;
}
function drawFin() {
  const f = KPI.finance(period(), D.crm, D.fin);
  $('finBoxes').innerHTML = box('Doanh thu', show(v => `${vnd(v)} đ`, f.revenue), `${periodName()} · ${f.orders} đơn`) +
    box('Thực chi', show(v => `${vnd(v)} đ`, f.cost), f.cost === null ? 'Có tháng chưa ghi thực chi' : `Trong đó quảng cáo ${vnd(f.cats[KPI.ADS] || 0)} đ`) +
    box('% doanh thu trên thực chi', pct(f.revenueOnCost), f.revenueOnCost === null ? 'Chưa đủ số liệu để tính' : `1 đồng chi ra thu về ${n2.format(f.revenueOnCost)} đồng doanh thu`, 'main');
  drawFinChart(); drawDonut(f); drawOrders(); drawTable(f);
}
function drawDonut(f) {
  const total = f.revenue || 0, C = 2 * Math.PI * 78; let at = 0;
  $('dn').innerHTML = KPI.GROUPS.map(g => {
    const v = f.bySource[g] || 0, part = total ? v / total : 0, mid = (at + part / 2) * 2 * Math.PI, dim = S.src && S.src !== g, off = -at * C; at += part;
    return !part ? '' : `<circle data-s="${g}" cx="100" cy="100" r="78" fill="none" stroke="${COLOR[g]}" stroke-width="34" stroke-dasharray="${part === 1 ? C : Math.max(0, part * C - 2)} ${C}" stroke-dashoffset="${off}" transform="rotate(-90 100 100)" opacity="${dim ? .25 : 1}"><title>${g}: ${vnd(v)} đ</title></circle>` +
      (part < .06 ? '' : `<text x="${100 + 78 * Math.sin(mid)}" y="${104 - 78 * Math.cos(mid)}" text-anchor="middle" font-size="10" font-weight="700" fill="${dim ? '#1b2740' : '#fff'}">${pct(part)}</text>`);
  }).join('') + `<text x="100" y="100" text-anchor="middle" font-size="19" font-weight="700" fill="#11254a">${short(S.src ? f.bySource[S.src] : f.revenue)}</text><text x="100" y="117" text-anchor="middle" font-size="10.5" fill="#56637c">${S.src || `${f.orders} đơn`}</text>`;
  $('lg').innerHTML = KPI.GROUPS.map(g => `<button type="button" data-s="${g}" aria-pressed="${S.src === g}"><i style="background:${COLOR[g]}"></i><span>${g}</span><span>${show(v => `${vnd(v)} đ`, f.bySource[g])}</span></button>`).join('');
}
function drawOrders() {
  const yms = new Set(period()), q = S.find.trim().toLowerCase();
  const rows = (D.lists?.orders || []).filter(o => yms.has(o.ym) && (!S.src || o.src === S.src) && (!q || o.code.toLowerCase().includes(q) || (o.cust || '').toLowerCase().includes(q))).sort((a, b) => S.sort * (a.value - b.value));
  const pages = Math.max(1, Math.ceil(rows.length / PAGE_SIZE)); S.page = Math.min(S.page, pages - 1);
  $('ot').innerHTML = rows.slice(S.page * PAGE_SIZE, (S.page + 1) * PAGE_SIZE).map(o => `<tr><td>${esc(o.code)}</td><td>${esc(o.cust ?? '—')}</td><td>${vnd(o.value)}</td></tr>`).join('') || '<tr><td colspan="3" class="text-start fw-normal">Không có đơn nào khớp. Thử mã khác hoặc bỏ lọc.</td></tr>';
  $('oscope').textContent = `${S.src || 'Tất cả nguồn'} · ${vnd(rows.reduce((s, o) => s + o.value, 0))} đ`;
  $('pg').textContent = `${rows.length} đơn · trang ${S.page + 1}/${pages}`;
  $('prev').disabled = !S.page; $('nxt').disabled = S.page >= pages - 1;
  $('sort').textContent = `Doanh thu (đ) ${S.sort < 0 ? '↓' : '↑'}`;
}
function drawTable(total) {
  const yms = period(), row = (cls, cells) => `<tr class="${cls}">${cells.map(c => `<td>${c}</td>`).join('')}</tr>`;
  $('ft').innerHTML = yms.map(m => {
    const f = KPI.finance([m], D.crm, D.fin), open = S.open.has(m), names = [...new Set([...KPI.GROUPS, KPI.ADS, ...Object.keys(f.cats)])];
    return row('t', [`<button type="button" data-t="${m}" aria-expanded="${open}">T${num(m)}</button>`, vnd(f.revenue), vnd(f.cost), pct(f.roi), '', vnd(f.cpa)]) +
      (open ? names.map(c => row('s', [esc(c), c in f.bySource ? vnd(f.bySource[c]) : '', c in f.cats ? vnd(f.cats[c]) : c === KPI.ADS ? '—' : '', '', c === KPI.ADS ? times(f.roas) : '', ''])).join('') : '');
  }).join('') + row('sum', ['Tổng', vnd(total.revenue), vnd(total.cost), pct(total.roi), times(total.roas), vnd(total.cpa)]);
  $('all').textContent = yms.every(m => S.open.has(m)) ? 'Thu gọn tất cả' : 'Mở tất cả';
}
function draw() {
  $('q').innerHTML = `<option value="0">Cả năm ${year()}</option>` + [1, 2, 3, 4].map(q => `<option value="${q}">Quý ${q}</option>`).join(''); $('q').value = S.q;
  $('m').innerHTML = '<option value="0">Tất cả</option>' + quarter().map(m => `<option value="${m}">Tháng ${m}</option>`).join(''); $('m').value = S.m;
  for (const t of ['kpi', 'fin', 'adm']) { $(t).hidden = S.tab !== t; $(`t-${t}`).setAttribute('aria-selected', S.tab === t); }
  document.querySelectorAll('.flt').forEach(e => { e.hidden = S.tab === 'adm'; });
  $('login').hidden = S.loggedIn; $('upload').hidden = !S.loggedIn;
  if (S.tab === 'kpi') drawKpi(); else if (S.tab === 'fin') drawFin();
}

/* ---------- đọc số liệu ---------- */
async function api(method, path, body) {
  const r = await fetch(`/api/${path}`, { method, cache: 'no-store', headers: body ? { 'Content-Type': 'application/json' } : {}, body: body && JSON.stringify(body) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw Object.assign(new Error(j.error || `Máy chủ trả lỗi ${r.status}.`), { status: r.status });
  return j;
}
async function loadCrm() {
  const r = await api('GET', 'data');
  const data = r.data || await (await fetch('mau.json')).json();        // chưa ai nạp tệp thì dùng bộ mẫu đi kèm
  const bad = KPI.validateSaved(data); if (bad.length) throw Error(`Bản lưu không đạt kiểm tra (${bad[0]}).`);
  Object.assign(D, { crm: data.crm, lists: data.lists, version: r.version });
}
async function loadFinance() {
  const r = await fetch(KPI.financeUrl(SHEET_ID), { cache: 'no-store' }); if (!r.ok) throw Error(`Google Sheets trả lỗi ${r.status}.`);
  D.fin = KPI.parseFinance(await r.text());
}
let due = 0, loading = false;
async function refresh() {
  if (loading) return;
  loading = true; $('now').disabled = true;
  const [c, f] = await Promise.allSettled([loadCrm(), loadFinance()]), at = new Date().toLocaleTimeString('vi-VN');
  const why = e => (e instanceof TypeError ? 'mất kết nối.' : e.message);
  $('error').textContent = [c.reason && `Chưa đọc được số liệu CRM: ${why(c.reason)}`, f.reason && `Chưa đọc được Google Sheet chi phí: ${why(f.reason)}`, (c.reason || f.reason) && (D.crm || D.fin) && 'Phần đã đọc trước đó vẫn được giữ.'].filter(Boolean).join(' ');
  if (!c.reason && !f.reason) $('last').textContent = `Cập nhật lúc ${at}`; else $('last').textContent = `Lần thử gần nhất ${at}`;
  due = Date.now() + REFRESH_MS; loading = false; $('now').disabled = false; draw();
}
setInterval(() => {
  const s = Math.max(0, Math.round((due - Date.now()) / 1000));
  $('next').textContent = `Tự cập nhật sau ${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
  if (!s && !document.hidden) refresh();                                // tab đang ẩn thì đợi mở lại mới đọc
}, 1000);

/* ---------- đăng nhập và nạp tệp ---------- */
const LABEL = { Lead: 'Lead (chưa chuyển đổi)', LeadConverted: 'Lead đã chuyển đổi', Opportunity: 'Opportunity', Account: 'Account', Saleorder: 'Saleorder' };
$('files').innerHTML = KPI.KINDS.map(k => `<div><label class="form-label" for="f-${k}">${LABEL[k]}</label><input class="form-control" type="file" accept=".xlsx" id="f-${k}"></div>`).join('');
let candidate = null;
const say = t => { $('admMsg').textContent = t; };
function closePreview() { candidate = null; $('preview').hidden = true; }
async function run(button, work) {                                       // khóa nút khi đang chạy, lỗi thì báo ngay dưới biểu mẫu
  button.disabled = true;
  try { await work(); } catch (e) {
    say(e instanceof TypeError ? 'Mất kết nối tới máy chủ. Thử lại sau.' : e.message);
    if (e.status === 401) { S.loggedIn = false; draw(); }
  } finally { button.disabled = false; }
}
$('login').onsubmit = e => {
  e.preventDefault();
  run(e.submitter || $('login').querySelector('button'), async () => { await api('POST', 'login', { user: $('user').value, password: $('password').value }); $('password').value = ''; S.loggedIn = true; say(''); draw(); });
};
$('logout').onclick = e => run(e.target, async () => { await api('POST', 'logout'); S.loggedIn = false; closePreview(); $('files').reset(); say('Đã đăng xuất.'); draw(); });
$('files').onchange = closePreview;
$('read').onclick = e => run(e.target, async () => {
  closePreview();
  const files = {};
  for (const k of KPI.KINDS) { const f = $(`f-${k}`).files[0]; if (!f) throw Error(`Chưa chọn tệp ${LABEL[k]}.`); if (f.size > 60e6) throw Error(`Tệp ${LABEL[k]} lớn hơn 60 MB.`); files[k] = { name: f.name, buf: await f.arrayBuffer() }; }
  say('Đang đọc năm tệp…');
  const { crm, lists } = await KPI.analyzeFunnel(files);
  await loadCrm();                                                       // so với bản mới nhất trên máy chủ
  const sum = (c, k) => Object.values(c.months).reduce((s, m) => s + m[k], 0), rev = c => Object.values(c.revenue).reduce((s, r) => s + r.all, 0);
  $('pt').innerHTML = [...KPI.METRICS.map(k => [NAME[k], sum(crm, k), sum(D.crm, k)]), ['Doanh thu (đ)', rev(crm), rev(D.crm)]].map(([t, a, b]) => `<tr><td>${t}</td><td>${vnd(a)}</td><td>${vnd(b)}</td><td>${a > b ? '+' : ''}${vnd(a - b)}</td></tr>`).join('');
  const alerts = KPI.guard(crm, D.crm);
  $('guard').className = `alert msg ${alerts.length ? 'alert-danger' : 'alert-success'}`;
  $('guard').textContent = alerts.length ? `Không cho lưu: ${alerts.join(' ')}` : 'Không thấy dấu hiệu thiếu dữ liệu so với bản đang dùng.';
  $('diag').innerHTML = Object.entries(crm.diagnostics).map(([t, v]) => `<li>${esc(t)}: ${v}</li>`).join('');
  $('save').disabled = alerts.length > 0; candidate = { crm, lists, version: D.version }; $('preview').hidden = false; say('Đã đọc xong. Số liệu trên trang chưa thay đổi.');
});
$('save').onclick = e => run(e.target, async () => {
  const { crm, lists, version } = candidate;
  await api('PUT', 'data', { data: { schema: 2, crm, lists, saved: new Date().toISOString() }, version });
  closePreview(); $('files').reset(); await refresh(); say('Đã lưu. Trang đang dùng số liệu mới.');
});
$('cancel').onclick = () => { closePreview(); say('Đã hủy. Số liệu trên trang không đổi.'); };

/* ---------- tương tác ---------- */
for (const t of ['kpi', 'fin', 'adm']) $(`t-${t}`).onclick = () => { S.tab = t; draw(); };
$('q').onchange = e => { S.q = Number(e.target.value); S.m = S.page = 0; draw(); };
$('m').onchange = e => { S.m = 0; pickMonth(Number(e.target.value)); };
$('clear').onclick = () => { Object.assign(S, { q: 0, m: 0, page: 0, src: '', find: '' }); $('find').value = $('codesFind').value = ''; draw(); };
for (const id of ['finChart', 'kpiChart']) {
  $(id).onclick = e => { const g = e.target.closest('[data-m]'); if (g) pickMonth(Number(g.dataset.m)); };
  $(id).onkeydown = e => { const g = e.target.closest('[data-m]'); if (!g || !['Enter', ' '].includes(e.key)) return; e.preventDefault(); pickMonth(Number(g.dataset.m)); $(id).querySelector(`[data-m="${g.dataset.m}"]`).focus(); };
}
$('dn').onclick = $('lg').onclick = e => { const g = e.target.closest('[data-s]')?.dataset.s; if (!g) return; S.src = S.src === g ? '' : g; S.page = 0; drawFin(); $('lg').querySelector(`[data-s="${g}"]`).focus({ preventScroll: true }); };
$('kpiBoxes').onclick = e => { const k = e.target.closest('[data-k]')?.dataset.k; if (!k) return; S.codes = S.codes === k ? '' : k; $('codesFind').value = ''; drawKpi(); $('kpiBoxes').querySelector(`[data-k="${k}"]`).focus(); };
$('metric').onclick = e => { const k = e.target.closest('[data-k]')?.dataset.k; if (!k) return; S.metric = k; drawKpi(); $('metric').querySelector(`[data-k="${k}"]`).focus(); };
$('codesFind').oninput = drawCodes;
$('find').oninput = e => { S.find = e.target.value; S.page = 0; drawOrders(); };
$('sort').onclick = () => { S.sort *= -1; S.page = 0; drawOrders(); };
$('prev').onclick = () => { S.page--; drawOrders(); }; $('nxt').onclick = () => { S.page++; drawOrders(); };
$('ft').onclick = e => { const m = e.target.closest('[data-t]')?.dataset.t; if (!m) return; if (!S.open.delete(m)) S.open.add(m); drawTable(KPI.finance(period(), D.crm, D.fin)); $('ft').querySelector(`[data-t="${m}"]`).focus(); };
$('all').onclick = () => { const yms = period(), close = yms.every(m => S.open.has(m)); yms.forEach(m => (close ? S.open.delete(m) : S.open.add(m))); drawTable(KPI.finance(yms, D.crm, D.fin)); };
$('now').onclick = refresh;
new ResizeObserver(() => { if (S.tab === 'fin') drawFinChart(); else if (S.tab === 'kpi') drawKpiChart(); }).observe(document.querySelector('main'));

api('GET', 'login').then(r => { S.loggedIn = r.loggedIn; draw(); }, () => {});
refresh();

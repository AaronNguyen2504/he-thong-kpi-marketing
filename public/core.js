/* Lõi tính KPI. Chạy như nhau trong trình duyệt và trong Node, không đụng tới DOM.
   Tên, điện thoại, email của khách không bao giờ rời khỏi module này: kết quả chỉ có số tổng hợp và danh sách mã. */
(function (root) {
'use strict';

/* ---------- hằng số ---------- */
const FILENAME = /^CRM_(Account|Lead|Opportunity|Saleorder)_(\d{2}\.\d{2}\.\d{4})_\d{2}\.\d{2}\.\d{2}_\d{3}\.xlsx$/;
const KINDS = ['Lead', 'LeadConverted', 'Opportunity', 'Account', 'Saleorder'];
const METRICS = ['mql', 'sql', 'first', 'repeat'];
const GROUPS = ['Social', 'Sự kiện/Workshop'];
const SOCIAL_SRC = new Set(['Marketing', 'Facebook', 'Zalo']);
const EVENT_SRC = new Set(['Sự kiện', 'Sự kiện/workshop', 'Thông qua sự kiện, hội thảo, tập huấn']);
const groupOf = s => (SOCIAL_SRC.has(s) ? GROUPS[0] : EVENT_SRC.has(s) ? GROUPS[1] : '');
const PO_STATUS = new Set(['Đề nghị ghi', 'Đã ghi']);
// Cột cần đọc trong từng tệp, tìm theo TÊN ở dòng 1 nên thứ tự cột tùy ý. Cột đầu là khóa chính.
const FIELDS = {
  Lead: ['Mã tiềm năng', 'Ngày tạo', 'Nguồn gốc'],
  Opportunity: ['Mã cơ hội', 'Ngày tạo', 'Mã tiềm năng', 'Mã khách hàng'],
  Account: ['MÃ KHÁCH HÀNG', 'Mã tiềm năng'],
  Saleorder: ['Mã đơn hàng', 'Tình trạng ghi doanh số', 'Ngày đơn hàng', 'Giá trị đơn hàng', 'Loại tiền', 'Mã khách hàng'],
};
const MAX_UNZIPPED = 400e6, MAX_ENTRIES = 12000;
const fail = m => { throw new Error(m); };

/* ---------- helpers ---------- */
const key = x => typeof x === 'string' && x.trim() !== '' && !x.startsWith('=');
const isDate = x => x !== null && typeof x === 'object';
const dayOf = x => (isDate(x) ? x.date : null);
const colLetters = n => { let s = ''; while (n > 0) { const m = (n - 1) % 26; s = String.fromCharCode(65 + m) + s; n = Math.floor((n - 1) / 26); } return s; };
const colIndex = s => { let n = 0; for (const ch of s) n = n * 26 + ch.charCodeAt(0) - 64; return n; };
const unesc = s => (s.indexOf('&') < 0 ? s : s.replace(/&(#x[0-9a-fA-F]+|#\d+|amp|lt|gt|quot|apos);/g, (_, e) =>
  e === 'amp' ? '&' : e === 'lt' ? '<' : e === 'gt' ? '>' : e === 'quot' ? '"' : e === 'apos' ? "'" :
  String.fromCodePoint(e[1] === 'x' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10))));
const daysBetween = (a, b) => Math.round((Date.parse(b + 'T00:00:00Z') - Date.parse(a + 'T00:00:00Z')) / 86400000);
const serialToDate = v => new Date(Date.UTC(1899, 11, 30) + Math.floor(v) * 86400000).toISOString().slice(0, 10);
const BUILTIN_DATE = new Set([14, 15, 16, 17, 18, 19, 20, 21, 22, 45, 46, 47]);
const isDateFormat = f => { // same rule as openpyxl.styles.is_date_format
  if (f == null) return false;
  f = f.split(';')[0].replace(/\[[^\]]*\]|"[^"]*"|(?<=\\)(.)|[_*](.)/g, '');
  return /[^\\][dmhysDMHYS]/.test(f);
};

/* ---------- ZIP (central directory + streamed inflate) ---------- */
const u16 = (dv, o) => dv.getUint16(o, true), u32 = (dv, o) => dv.getUint32(o, true);
function zipEntries(buf) {
  const dv = new DataView(buf);
  let e = -1;
  for (let i = buf.byteLength - 22; i >= Math.max(0, buf.byteLength - 65600); i--) if (u32(dv, i) === 0x06054b50) { e = i; break; }
  if (e < 0) fail('File Excel không hợp lệ.');
  const n = u16(dv, e + 10); let p = u32(dv, e + 16); const out = new Map(); let total = 0;
  for (let i = 0; i < n; i++) {
    if (u32(dv, p) !== 0x02014b50) fail('File Excel không hợp lệ.');
    const method = u16(dv, p + 10), csize = u32(dv, p + 20), usize = u32(dv, p + 24), nl = u16(dv, p + 28), xl = u16(dv, p + 30), cl = u16(dv, p + 32), lo = u32(dv, p + 42);
    const name = new TextDecoder().decode(new Uint8Array(buf, p + 46, nl));
    out.set(name, { name, method, csize, usize, lo }); total += usize; p += 46 + nl + xl + cl;
  }
  if (total > MAX_UNZIPPED || n > MAX_ENTRIES) fail('File Excel vượt giới hạn xử lý.');
  return out;
}
function entryStream(buf, e) {
  const dv = new DataView(buf);
  if (u32(dv, e.lo) !== 0x04034b50) fail('File Excel không hợp lệ.');
  const start = e.lo + 30 + u16(dv, e.lo + 26) + u16(dv, e.lo + 28);
  const s = new Blob([new Uint8Array(buf, start, e.csize)]).stream();
  if (e.method === 0) return s;
  if (e.method !== 8) fail('File Excel không hợp lệ.');
  return s.pipeThrough(new DecompressionStream('deflate-raw'));
}
async function* textChunks(stream) {
  const r = stream.getReader(), dec = new TextDecoder();
  for (;;) { const { done, value } = await r.read(); if (done) break; yield dec.decode(value, { stream: true }); }
  const t = dec.decode(); if (t) yield t;
}
async function entryText(buf, e) { let t = ''; for await (const c of textChunks(entryStream(buf, e))) t += c; return t; }

/* ---------- workbook parts ---------- */
const attr = (s, name) => { const m = new RegExp('(?:^|\\s)' + name + '="([^"]*)"').exec(s); return m ? unesc(m[1]) : null; };
async function openWorkbook(buf, kind) {
  let ent;
  try { ent = zipEntries(buf); } catch (e) { fail(`${kind}: không đọc được tệp Excel.`); }
  try {
    const get = n => ent.get(n);
    const wbx = get('xl/workbook.xml'); if (!wbx) fail('x');
    const wb = await entryText(buf, wbx);
    const sheets = [...wb.matchAll(/<sheet\b([^>]*?)\/?>/g)].map(m => ({ name: attr(m[1], 'name'), rid: attr(m[1], 'r:id') }));
    if (sheets.length !== 1 || sheets[0].name !== 'Danh sách') return { bad: `${kind}: cần đúng một sheet Danh sách.` };
    const relx = get('xl/_rels/workbook.xml.rels'); if (!relx) fail('x');
    const rels = await entryText(buf, relx); let target = null;
    for (const m of rels.matchAll(/<Relationship\b([^>]*?)\/?>/g)) if (attr(m[1], 'Id') === sheets[0].rid) target = attr(m[1], 'Target');
    if (!target) fail('x');
    const sheetEntry = get(target.startsWith('/') ? target.slice(1) : 'xl/' + target); if (!sheetEntry) fail('x');
    // shared strings
    const sst = []; const sx = get('xl/sharedStrings.xml');
    if (sx) {
      const t = await entryText(buf, sx);
      for (const m of t.matchAll(/<si\b[^>]*?(?:\/>|>([\s\S]*?)<\/si>)/g)) {
        const inner = (m[1] || '').replace(/<rPh\b[\s\S]*?<\/rPh>/g, '');
        let s = ''; for (const x of inner.matchAll(/<t\b[^>]*?(?:\/>|>([^<]*)<\/t>)/g)) s += x[1] ? unesc(x[1]) : '';
        sst.push(s);
      }
    }
    // styles -> which style indexes are dates
    const dateStyle = []; const stx = get('xl/styles.xml');
    if (stx) {
      const t = await entryText(buf, stx); const fm = new Map();
      for (const m of t.matchAll(/<numFmt\b([^>]*?)\/?>/g)) fm.set(Number(attr(m[1], 'numFmtId')), attr(m[1], 'formatCode'));
      const blk = /<cellXfs\b[^>]*>([\s\S]*?)<\/cellXfs>/.exec(t);
      if (blk) for (const m of blk[1].matchAll(/<xf\b([^>]*?)\/?>/g)) {
        const id = Number(attr(m[1], 'numFmtId') || 0);
        dateStyle.push(BUILTIN_DATE.has(id) || (fm.has(id) && isDateFormat(fm.get(id))));
      }
    }
    const date1904 = /<workbookPr\b[^>]*date1904="(1|true)"/.test(wb);
    if (date1904) fail('x');
    return { buf, sheetEntry, sst, dateStyle };
  } catch (e) { if (e.message === 'x') fail(`${kind}: không đọc được tệp Excel.`); throw e; }
}

/* ---------- streamed rows ---------- */
const ROW_RE = /<row\b([^>]*?)(?:\/>|>([\s\S]*?)<\/row>)/g;
const CELL_RE = /<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g;
function cellValue(attrs, inner, wb) {
  if (!inner) return null;
  const t = attr(attrs, 't');
  if (t === 'inlineStr') { let s = ''; for (const x of inner.matchAll(/<t\b[^>]*?(?:\/>|>([^<]*)<\/t>)/g)) s += x[1] ? unesc(x[1]) : ''; return s; }
  const m = /<v>([^<]*)<\/v>/.exec(inner); if (!m || m[1] === '') return t === 'str' ? '' : null;
  if (t === 's') { const v = wb.sst[Number(m[1])]; return v === undefined ? fail('x') : v; }
  if (t === 'str' || t === 'e') return unesc(m[1]);
  if (t === 'b') return m[1] === '1';
  if (t === 'd') return { date: m[1].slice(0, 10) };
  const n = Number(m[1]); if (!Number.isFinite(n)) return null;
  const s = attr(attrs, 's');
  return s !== null && wb.dateStyle[Number(s)] ? { date: serialToDate(n) } : n;
}
async function* readRows(wb, need, all) { // yields {r, vals:{col:value}, blank}
  let tail = '';
  const emit = function* (seg) {
    ROW_RE.lastIndex = 0; let rm;
    while ((rm = ROW_RE.exec(seg))) {
      const r = Number(attr(rm[1], 'r')); const vals = {}; let blank = true;
      if (rm[2]) {
        CELL_RE.lastIndex = 0; let cm;
        while ((cm = CELL_RE.exec(rm[2]))) {
          const ref = /(?:^|\s)r="([A-Z]+)\d+"/.exec(cm[1]); if (!ref) fail('x');
          const c = colIndex(ref[1]);
          const v = cellValue(cm[1], cm[2], wb);
          if (v !== null && v !== '') blank = false;
          if (all || need.has(c)) vals[c] = v;
        }
      }
      yield { r, vals, blank };
    }
  };
  for await (const ch of textChunks(entryStream(wb.buf, wb.sheetEntry))) {
    tail += ch; const end = tail.lastIndexOf('</row>'); if (end < 0) continue;
    const seg = tail.slice(0, end + 6); tail = tail.slice(end + 6); yield* emit(seg);
  }
  yield* emit(tail);
}

/* ---------- đọc một tệp CRM ---------- */
/* Find the needed columns by their header text in row 1, wherever they are. Exact match (accents and case count).
   A name that is missing or appears more than once is refused with that name, never guessed. */
function columnsByName(kind, head, names) {
  const cells = Object.entries(head).filter(([, v]) => typeof v === 'string');
  const found = [];
  for (const nm of names) {
    const at = cells.filter(([, v]) => v === nm).map(([c]) => Number(c));
    if (at.length === 0) fail(`${kind}: thiếu cột "${nm}".`);
    if (at.length > 1) fail(`${kind}: cột "${nm}" bị trùng (${at.length} cột cùng tên).`);
    found.push(at[0]);
  }
  return found;
}
async function* readKind(kind, file, sources, lab = kind) {
  let idx = null;
  const wb = await openWorkbook(file.buf, lab);
  if (wb.bad) fail(wb.bad);
  const seen = new Set(); let head = null, last = 1;
  try {
    for await (const row of readRows(wb, new Set(), true)) {
      if (head === null) {
        if (row.r !== 1) fail(`${lab}: sai tiêu đề hoặc vị trí cột.`);
        head = row.vals;
        idx = columnsByName(lab, head, FIELDS[kind]);
        continue;
      }
      if (row.blank) continue;
      last = row.r;
      const vals = idx.map(i => (row.vals[i] === undefined ? null : row.vals[i]));
      if (key(vals[0])) { if (seen.has(vals[0])) fail(`${lab}: khóa chính trùng, dòng ${row.r}.`); seen.add(vals[0]); }
      yield vals;
    }
  } catch (e) { if (e.message === 'x') fail(`${lab}: không đọc được tệp Excel.`); throw e; }
  if (head === null) fail(`${lab}: sai tiêu đề hoặc vị trí cột.`);
  if (!seen.size) fail(`${lab}: không có dòng dữ liệu để xác thực.`);
  const name = FILENAME.test(file.name) ? file.name : kind + '.xlsx';
  sources.push(`${name} · Danh sách!` + idx.map(i => `${colLetters(i)}1:${colLetters(i)}${last}`).join(', '));
}

const rnd = x => (Number.isInteger(x) ? x : Number(x.toFixed(2)));
const GUARD_DROP = 0.10, dot = n => n.toLocaleString('vi-VN');

/* ---------- chi phí marketing từ Google Sheets ---------- */
const MONTH_EN = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const ADS = 'Quảng cáo';
function parseCsv(t) {
  const rows = []; let r = [], c = '', q = false;
  for (let i = 0; i < t.length; i++) {
    const ch = t[i];
    if (q) { if (ch === '"') { if (t[i + 1] === '"') { c += '"'; i++; } else q = false; } else c += ch; }
    else if (ch === '"') q = true; else if (ch === ',') { r.push(c); c = ''; }
    else if (ch === '\n') { r.push(c); rows.push(r); r = []; c = ''; } else if (ch !== '\r') c += ch;
  }
  if (c.length || r.length) { r.push(c); rows.push(r); }
  return rows;
}
function number(v) { // port of finance._number: whole numbers only, optional thousands separators and đ/₫/vnd
  if (v === null || v === undefined) return null;
  if (typeof v === 'number') return Number.isFinite(v) ? v : null;
  const m = /^([+-]?(?:\d{1,3}(?:\.\d{3})+|\d{1,3}(?:,\d{3})+|\d+))\s*(?:đ|₫|vnd)?$/i.exec(String(v).trim());
  return m ? Number(m[1].replace(/[.,]/g, '')) : null;
}
const cellOrNull = v => (v === undefined || v === '' ? null : v);
const txt = v => (typeof v === 'string' ? v.trim() : v);
// gviz gộp 6 dòng tiêu đề của sheet thành một dòng nhãn, nên dòng 0 = tên bảng + tên tháng.
const financeUrl = id => `https://docs.google.com/spreadsheets/d/${id}/gviz/tq?tqx=out:csv&headers=6&sheet=${encodeURIComponent('C.1. MONTHLY BUDGET PLAN')}&range=P1:AN200`;
/* Trả về {year, months: {'2026-01': {cost, cats: {hạng mục: số tiền}}}, last}. Tháng chưa ghi gì thì cost = null. */
function parseFinance(csv) {
  const g = parseCsv(csv), title = g.length ? String(g[0][0]).trim() : '';
  if (!title.startsWith('THỰC CHI THEO THÁNG')) fail('Thiếu bảng THỰC CHI THEO THÁNG');
  const year = (/\b(20\d{2})\b/.exec(title) || [])[1]; if (!year) fail('Tên bảng thực chi thiếu năm');
  const cols = {}; let gt = null;
  g[0].forEach((v, j) => {
    const k = MONTH_EN.indexOf((txt(v) || '').split(/\s+/).pop());
    if (k >= 0) cols[`${year}-${String(k + 1).padStart(2, '0')}`] = j; else if (txt(v) === 'Grand Total') gt = j;
  });
  if (!Object.keys(cols).length || gt === null) fail('Sai cấu trúc tiêu đề tháng của bảng thực chi');
  const end = g.findIndex((r, i) => i > 0 && txt(r[0]) === 'Grand Total');
  if (end < 0) fail('Thiếu dòng Grand Total của bảng thực chi');
  const cell = (r, j) => { const v = cellOrNull(r[j]), n = number(v); if (v !== null && n === null) fail(`Thực chi có ô không phải số: "${txt(r[0])}"`); return n; };
  const months = {}; let last = null, sum = 0;
  for (const [ym, j] of Object.entries(cols)) {
    const cats = {}; let cost = null;
    for (const r of g.slice(1, end)) {
      const n = cell(r, j); if (n === null) continue;
      const c = txt(r[0]) || 'Khác'; cats[c] = (cats[c] || 0) + n; cost = (cost || 0) + n;
    }
    if ((cell(g[end], j) || 0) !== (cost || 0)) fail(`Tổng thực chi tháng ${Number(ym.slice(5))} không khớp dòng Grand Total`);
    months[ym] = { cost, cats }; sum += cost || 0;
    if (cost !== null) last = ym;
  }
  if (cell(g[end], gt) !== sum) fail('Tổng thực chi các tháng không khớp ô Grand Total');
  return { year, months, last };
}
const ratio = (a, b) => (a === null || !b ? null : a / b);
/* Chỉ số tài chính của một kỳ (một hay nhiều tháng). Thiếu doanh thu hoặc thực chi của tháng nào thì tỷ lệ của kỳ là null, không đoán. */
function finance(yms, crm, fin) {
  const exportMonth = ((crm && crm.export_date) || '').slice(0, 7);
  const total = f => yms.reduce((s, m) => { const v = f(m); return v === null || s === null ? null : s + v; }, 0);
  const rev = (m, g) => (!crm || m > exportMonth ? null : g ? (((crm.revenue_by_source[m] || {})[g]) || {}).revenue || 0 : (crm.revenue[m] || {}).all || 0);
  const exp = m => ((fin && fin.months[m]) || {});
  const revenue = total(m => rev(m)), cost = total(m => exp(m).cost ?? null), cats = {};
  for (const m of yms) for (const [c, v] of Object.entries(exp(m).cats || {})) cats[c] = (cats[c] || 0) + v;
  const bySource = Object.fromEntries(GROUPS.map(g => [g, total(m => rev(m, g))]));
  const first = total(m => (!crm || m > exportMonth ? null : (crm.months[m] || {}).first || 0));
  return {
    revenue, cost, cats, bySource, first,
    orders: yms.reduce((s, m) => s + (((crm && crm.revenue[m]) || {}).orders || 0), 0),
    revenueOnCost: ratio(revenue, cost), costOnRevenue: ratio(cost, revenue),
    roi: revenue === null || !cost ? null : (revenue - cost) / cost,
    roas: cost === null ? null : ratio(bySource[GROUPS[0]], cats[ADS]),
    cpa: ratio(cost, first),
  };
}

/* ---------- kiểm tra dữ liệu trước khi lưu và sau khi đọc ----------
   Trả về danh sách lỗi; rỗng nghĩa là đạt. Thừa hay thiếu một khóa đều bị từ chối, nên tên, điện thoại, email không lọt được vào bản lưu. */
const isObj = v => v !== null && typeof v === 'object' && !Array.isArray(v);
const nonneg = v => typeof v === 'number' && Number.isFinite(v) && v >= 0, int = v => Number.isInteger(v) && v >= 0;
const YM = /^\d{4}-(0[1-9]|1[0-2])$/, YMD = /^\d{4}-\d{2}-\d{2}$/;
const keysAre = (o, keys) => isObj(o) && Object.keys(o).length === keys.length && keys.every(k => Object.prototype.hasOwnProperty.call(o, k));
const SOURCE = /^(CRM_(Account|Lead|Opportunity|Saleorder)_\d{2}\.\d{2}\.\d{4}_\d{2}\.\d{2}\.\d{2}_\d{3}|Account|Lead|Opportunity|Saleorder)\.xlsx · Danh sách!([A-Z]{1,3}1:[A-Z]{1,3}\d+)(, [A-Z]{1,3}1:[A-Z]{1,3}\d+)*$/;
function validateAggregate(crm) {
  if (!keysAre(crm, ['months', 'by_source', 'revenue', 'revenue_by_source', 'stats', 'export_date', 'diagnostics', 'sources'])) return ['crm: sai cấu trúc'];
  const errs = [];
  const each = (name, ok) => { if (!isObj(crm[name])) errs.push(name); else for (const [k, v] of Object.entries(crm[name])) if (!ok(k, v)) errs.push(`${name}.${k.slice(0, 10)}`); };
  const counts = v => keysAre(v, METRICS) && METRICS.every(m => int(v[m]));
  const byGroup = ok => (k, v) => YM.test(k) && isObj(v) && Object.entries(v).every(([g, x]) => GROUPS.includes(g) && ok(x));
  each('months', (k, v) => YM.test(k) && counts(v));
  each('by_source', byGroup(counts));
  each('revenue', (k, v) => YM.test(k) && keysAre(v, ['all', 'orders']) && nonneg(v.all) && int(v.orders));
  each('revenue_by_source', byGroup(x => keysAre(x, ['revenue', 'orders']) && nonneg(x.revenue) && int(x.orders)));
  each('diagnostics', (k, v) => k.length <= 160 && !/\d|@/.test(k) && int(v));
  if (!keysAre(crm.stats, KINDS) || !KINDS.every(k => int(crm.stats[k]))) errs.push('stats');
  if (typeof crm.export_date !== 'string' || !YMD.test(crm.export_date)) errs.push('export_date');
  if (!Array.isArray(crm.sources) || crm.sources.length !== 5 || !crm.sources.every(x => typeof x === 'string' && SOURCE.test(x))) errs.push('sources');
  return errs;
}
const LIST_FIELDS = {
  mql: ['ym', 'date', 'code', 'src'], sql: ['ym', 'date', 'code', 'lead', 'cust', 'src'],
  first: ['ym', 'date', 'code', 'lead', 'opp', 'src'], repeat: ['ym', 'date', 'code', 'lead', 'opp', 'src'],
  orders: ['ym', 'date', 'code', 'cust', 'src', 'value'],
};
function validateLists(d) {
  if (!keysAre(d, Object.keys(LIST_FIELDS))) return ['danh sách: sai cấu trúc'];
  const errs = [], code = v => typeof v === 'string' && v.length > 0 && v.length <= 64 && !/@/.test(v), optional = v => v === null || code(v);
  const rowOk = (r, f) => keysAre(r, f) && YMD.test(r.date) && r.date.slice(0, 7) === r.ym && YM.test(r.ym) && code(r.code) && GROUPS.includes(r.src) &&
    ['lead', 'opp', 'cust'].every(k => !(k in r) || optional(r[k])) && (!('value' in r) || nonneg(r.value));
  for (const [k, f] of Object.entries(LIST_FIELDS)) if (!Array.isArray(d[k]) || d[k].length > 5000 || !d[k].every(r => rowOk(r, f))) errs.push(k);
  return errs;
}
/* Bản lưu = {schema: 2, crm, lists, saved}. */
function validateSaved(d) {
  if (!keysAre(d, ['schema', 'crm', 'lists', 'saved']) || d.schema !== 2 || typeof d.saved !== 'string' || !/^\d{4}-\d{2}-\d{2}T[\d:.]+Z$/.test(d.saved)) return ['bản lưu: sai cấu trúc'];
  return validateAggregate(d.crm).concat(validateLists(d.lists));
}
/* Chặn lưu khi bộ tệp mới có dấu hiệu bị lọc bớt dòng, hoặc xuất trước bản đang dùng. Trả về danh sách cảnh báo; rỗng là đạt. */
function guard(neu, old) {
  if (!old) return [];
  const alerts = [], names = { LeadConverted: 'Lead đã chuyển đổi' };
  for (const k of KINDS) { const a = old.stats[k], b = neu.stats[k]; if (b < a * (1 - GUARD_DROP)) alerts.push(`${names[k] || k}: số dòng giảm từ ${dot(a)} xuống ${dot(b)} (giảm quá 10%). Có thể tệp đang bị lọc.`); }
  if (neu.export_date < old.export_date) alerts.push(`Ngày xuất của tệp mới (${neu.export_date}) cũ hơn bản đang lưu (${old.export_date}).`);
  return alerts;
}

/* ---------- tính phễu và doanh thu từ năm tệp CRM (xuất cùng một ngày) ----------
   MQL      = Lead thuộc hai nhóm nguồn, tạo trong năm báo cáo.
   SQL      = cơ hội tạo trong năm có Lead gốc là MQL, khách chưa bị xóa khỏi CRM.
   KH có PO = khách trong Account có đơn PO đầu tiên (Đề nghị ghi hoặc Đã ghi) rơi vào năm; nối khách -> cơ hội -> Lead,
              ưu tiên cơ hội có Lead là MQL rồi tới cơ hội tạo sớm nhất; không có cơ hội thì dùng Mã tiềm năng của Account.
   Mua lại  = KH có PO, có đơn PO khác sau đơn đầu 1..90 ngày; tính vào tháng của đơn đó.
   Doanh thu = giá trị đơn PO trong năm của mọi KH có PO, theo ngày đơn; nhóm nguồn là nhóm của Lead gốc. */
async function analyzeFunnel(files) {
  if (!files || Object.keys(files).length !== 5 || !KINDS.every(k => files[k])) fail('Cần đủ năm tệp: Lead, Lead đã chuyển đổi, Opportunity, Account và Saleorder.');
  const fnames = KINDS.map(k => files[k].name);
  if (new Set(fnames).size !== 5 || fnames.some(n => !/\.xlsx$/i.test(n))) fail('Cần năm tệp .xlsx khác nhau.');
  const stamps = new Set();
  for (const k of KINDS) {
    const m = FILENAME.exec(files[k].name), want = k === 'LeadConverted' ? 'Lead' : k;
    if (!m) fail(`${files[k].name}: tên tệp không đúng dạng CRM xuất ra, ví dụ CRM_Lead_31.12.2026_13.16.10_100.xlsx.`);
    if (m[1] !== want) fail(`Loại tệp không khớp: ô ${want} đang chọn tệp ${m[1]}.`);
    const [dd, mm, yy] = m[2].split('.').map(Number), d = new Date(Date.UTC(yy, mm - 1, dd));
    if (d.getUTCFullYear() !== yy || d.getUTCMonth() !== mm - 1 || d.getUTCDate() !== dd) fail('Ngày xuất không hợp lệ.');
    stamps.add(d.toISOString().slice(0, 10));
  }
  if (stamps.size > 1) fail('Năm tệp không cùng ngày xuất. Hãy xuất cả năm tệp trong cùng một ngày.');
  const stamp = [...stamps][0], ys = stamp.slice(0, 4), inYear = d => !!d && d.slice(0, 4) === ys;
  const sources = [], diag = {}, stats = Object.fromEntries(KINDS.map(k => [k, 0]));
  const bump = (k, n = 1) => { diag[k] = (diag[k] || 0) + n; };
  const code = v => (key(v) ? v.trim().slice(0, 64) : '');
  // ---- Leads (both files; a code in both is an error: two exports of the same file or exports from different days)
  const leads = new Map();
  for (const kind of ['Lead', 'LeadConverted']) {
    const label = kind === 'Lead' ? kind : 'Lead đã chuyển đổi';
    for await (const [ident, raw, src] of readKind('Lead', files[kind], sources, label)) {
      stats[kind]++;
      if (!key(ident)) { bump('Lead thiếu mã hoặc mã không hợp lệ'); continue; }
      const id = ident.trim();
      if (leads.has(id)) fail('Hai tệp Lead trùng mã tiềm năng: có thể đã chọn nhầm cùng một tệp hai lần, hoặc hai tệp xuất khác ngày.');
      const d = dayOf(raw);
      const g = groupOf(src);
      if (!d) bump('Lead thiếu hoặc sai ngày tạo');
      leads.set(id, { g, d, mql: !!(g && inYear(d)) });
    }
  }
  // ---- Opportunities
  const opps = [];
  for await (const [ident, raw, lead, cust] of readKind('Opportunity', files.Opportunity, sources)) {
    stats.Opportunity++;
    if (!key(ident)) { bump('Cơ hội thiếu mã hoặc mã không hợp lệ'); continue; }
    const d = dayOf(raw);
    if (!d) bump('Cơ hội thiếu hoặc sai ngày tạo');
    opps.push({ code: ident.trim(), d, lead: code(lead), cust: code(cust), idx: opps.length });
  }
  // ---- Accounts
  const accounts = new Map();
  for await (const [ident, lead] of readKind('Account', files.Account, sources)) {
    stats.Account++;
    if (!key(ident)) { bump('Account thiếu mã hoặc mã không hợp lệ'); continue; }
    accounts.set(ident.trim(), { lead: code(lead) });
  }
  // ---- Orders: only PO orders with a date of customers that exist in Account are kept
  const poBy = new Map(), gone = new Set(); let usd = 0;
  for await (const [ident, status, raw, amt, cur, cust] of readKind('Saleorder', files.Saleorder, sources)) {
    stats.Saleorder++;
    const d = dayOf(raw), c = code(cust);
    if (c && !accounts.has(c)) gone.add(c);
    if (!PO_STATUS.has(status)) continue;
    if (!d) { bump('Đơn PO thiếu hoặc sai ngày đơn, không tính'); continue; }
    if (!c) { bump('Đơn PO thiếu mã khách, không tính'); continue; }
    if (!accounts.has(c)) continue;
    if (!poBy.has(c)) poBy.set(c, []);
    if (typeof amt !== 'number') bump('Đơn PO có giá trị không phải số, tính bằng không');
    poBy.get(c).push({ code: code(ident) || '(thiếu mã)', d, v: typeof amt === 'number' ? amt : 0, usd: cur === 'USD' });
  }
  // ---- SQL
  const oppBy = new Map();
  for (const o of opps) {
    if (o.cust && !accounts.has(o.cust)) gone.add(o.cust);
    if (o.cust) { if (!oppBy.has(o.cust)) oppBy.set(o.cust, []); oppBy.get(o.cust).push(o); }
  }
  const months = {}, bySrc = {}, lists = { mql: [], sql: [], first: [], repeat: [], orders: [] };
  const blank = () => ({ mql: 0, sql: 0, first: 0, repeat: 0 });
  const add = (metric, d, g) => { const m = d.slice(0, 7); (months[m] = months[m] || blank())[metric]++; const bm = (bySrc[m] = bySrc[m] || {}); (bm[g] = bm[g] || blank())[metric]++; };
  for (const [id, l] of leads) if (l.mql) { add('mql', l.d, l.g); lists.mql.push({ ym: l.d.slice(0, 7), date: l.d, code: id, src: l.g }); }
  for (const o of opps) {
    const l = o.lead ? leads.get(o.lead) : null, deleted = !!o.cust && !accounts.has(o.cust);
    if (!o.lead) bump('Cơ hội không có mã tiềm năng, không nối được vào phễu');
    else if (!l) bump('Cơ hội có mã tiềm năng không nằm trong hai tệp Lead');
    else if (!l.g) bump('Cơ hội có Lead gốc ngoài các nguồn tính');
    if (l && l.mql && inYear(o.d) && !deleted) { add('sql', o.d, l.g); lists.sql.push({ ym: o.d.slice(0, 7), date: o.d, code: o.code, lead: o.lead, cust: o.cust || null, src: l.g }); }
  }
  // ---- KH có PO, mua lại, doanh thu
  const revenue = {}, revBy = {};
  for (const [cust, a] of accounts) {
    const cands = (oppBy.get(cust) || []).filter(o => o.lead && leads.has(o.lead)).sort((x, y) => (leads.get(x.lead).mql ? 0 : 1) - (leads.get(y.lead).mql ? 0 : 1) || (x.d || '9999-99-99').localeCompare(y.d || '9999-99-99') || x.idx - y.idx);
    let leadCode = '', oppCode = '', route = '';
    if (cands.length) { leadCode = cands[0].lead; oppCode = cands[0].code; route = 'R1'; }
    else if (a.lead && leads.has(a.lead)) { leadCode = a.lead; route = 'R3'; }
    const l = leadCode ? leads.get(leadCode) : null;
    const po = (poBy.get(cust) || []).slice().sort((x, y) => (x.d < y.d ? -1 : x.d > y.d ? 1 : 0));
    if (!l || !l.mql || !po.length) continue;
    const first = po[0].d;
    if (!inYear(first)) { if (po.some(p => inYear(p.d))) bump('Khách đã có đơn PO từ trước năm báo cáo, không tính là khách có PO mới'); continue; }
    add('first', first, l.g); lists.first.push({ ym: first.slice(0, 7), date: first, code: cust, lead: leadCode, opp: oppCode || null, src: l.g });
    if (route === 'R3') bump('Khách có PO nối qua mã tiềm năng của Account, không có cơ hội');
    const rep = po.find(p => { const n = daysBetween(first, p.d); return n >= 1 && n <= 90; });
    if (rep) { add('repeat', rep.d, l.g); lists.repeat.push({ ym: rep.d.slice(0, 7), date: rep.d, code: cust, lead: leadCode, opp: oppCode || null, src: l.g }); }
    for (const p of po) {
      if (!inYear(p.d)) continue;
      if (p.usd) usd++;
      const ym = p.d.slice(0, 7), r = (revenue[ym] = revenue[ym] || { all: 0, orders: 0 });
      r.all += p.v; r.orders++;
      const b = ((revBy[ym] = revBy[ym] || {})[l.g] = revBy[ym][l.g] || { revenue: 0, orders: 0 }); b.revenue += p.v; b.orders++;
      lists.orders.push({ ym, date: p.d, code: p.code, cust, src: l.g, value: rnd(p.v) });
    }
  }
  if (usd) bump('Đơn PO tiền USD cộng như VND', usd);
  if (gone.size) bump('Khách có đơn hoặc cơ hội nhưng đã bị xóa khỏi Account, loại khỏi phễu', gone.size);
  const sortObj = o => Object.fromEntries(Object.entries(o).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)));
  const rev = {}; for (const [k, v] of Object.entries(sortObj(revenue))) rev[k] = { all: rnd(v.all), orders: v.orders };
  const revSrc = {}; for (const [k, by] of Object.entries(sortObj(revBy))) { revSrc[k] = {}; for (const [g, v] of Object.entries(sortObj(by))) revSrc[k][g] = { revenue: rnd(v.revenue), orders: v.orders }; }
  const bySrcOut = Object.fromEntries(Object.entries(sortObj(bySrc)).map(([k, v]) => [k, sortObj(v)]));
  for (const k of Object.keys(lists)) lists[k].sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : a.code < b.code ? -1 : a.code > b.code ? 1 : 0));
  const crm = { months: sortObj(months), by_source: bySrcOut, revenue: rev, revenue_by_source: revSrc, stats, export_date: stamp, diagnostics: sortObj(diag), sources };
  return { crm, lists };
}

const api = { KINDS, METRICS, GROUPS, ADS, analyzeFunnel, guard, validateAggregate, validateLists, validateSaved, financeUrl, parseFinance, finance, parseCsv, number };
if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.KPI = api;
})(typeof self !== 'undefined' ? self : globalThis);

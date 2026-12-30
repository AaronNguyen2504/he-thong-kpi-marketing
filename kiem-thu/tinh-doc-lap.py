"""Tính lại phễu và doanh thu từ 5 tệp giả lập bằng openpyxl, không dùng core.js, để đối chiếu."""
import sys, datetime as dt
from pathlib import Path
import openpyxl
D = Path(sys.argv[1]); YEAR = int(sys.argv[2]) if len(sys.argv) > 2 else 2026
SOCIAL = {'Marketing', 'Facebook', 'Zalo'}; EVENT = {'Sự kiện', 'Sự kiện/workshop', 'Thông qua sự kiện, hội thảo, tập huấn'}
def rows(path):
    ws = openpyxl.load_workbook(path, read_only=True, data_only=True)['Danh sách']
    it = ws.iter_rows(values_only=True); h = list(next(it)); return h, [dict(zip(h, r)) for r in it if any(v not in (None, '') for v in r)]
files = sorted(D.glob('CRM_*.xlsx'))
by = {}
for f in files:
    h, r = rows(f); kind = f.name.split('_')[1]
    if kind == 'Lead': by['LeadConverted' if 'ĐT di động' in h else 'Lead'] = r
    else: by[kind] = r
grp = lambda s: 'Social' if s in SOCIAL else 'Sự kiện/Workshop' if s in EVENT else None
leads = {}
for r in by['Lead'] + by['LeadConverted']:
    d = r['Ngày tạo']; g = grp(r['Nguồn gốc']); leads[r['Mã tiềm năng']] = (g, d, bool(g and d and d.year == YEAR))
accounts = {r['MÃ KHÁCH HÀNG']: r['Mã tiềm năng'] for r in by['Account']}
mql = sum(1 for v in leads.values() if v[2])
opps = by['Opportunity']
sql = 0; oppby = {}
for i, o in enumerate(opps):
    l = leads.get(o['Mã tiềm năng']); c = o['Mã khách hàng']
    deleted = bool(c) and c not in accounts
    if l and l[2] and o['Ngày tạo'] and o['Ngày tạo'].year == YEAR and not deleted: sql += 1
    if c: oppby.setdefault(c, []).append((i, o))
po = {}
for r in by['Saleorder']:
    if r['Tình trạng ghi doanh số'] in ('Đề nghị ghi', 'Đã ghi') and r['Ngày đơn hàng'] and r['Mã khách hàng'] in accounts:
        po.setdefault(r['Mã khách hàng'], []).append((r['Ngày đơn hàng'].date(), r['Giá trị đơn hàng'] or 0))
first = rep = 0; rev = 0; orders = 0
for c, lc in accounts.items():
    cands = [(i, o) for i, o in oppby.get(c, []) if o['Mã tiềm năng'] in leads]
    cands.sort(key=lambda t: (0 if leads[t[1]['Mã tiềm năng']][2] else 1, t[1]['Ngày tạo'] or dt.datetime(9999, 1, 1), t[0]))
    lead = cands[0][1]['Mã tiềm năng'] if cands else (lc if lc in leads else None)
    if not lead or not leads[lead][2] or c not in po: continue
    p = sorted(po[c]); f = p[0][0]
    if f.year != YEAR: continue
    first += 1
    if any(1 <= (d - f).days <= 90 for d, _ in p): rep += 1
    for d, v in p:
        if d.year == YEAR: rev += v; orders += 1
print(mql, sql, first, rep, rev, orders)

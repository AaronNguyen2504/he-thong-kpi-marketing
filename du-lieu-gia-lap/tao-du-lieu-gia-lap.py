#!/usr/bin/env python3
"""
Sinh bộ dữ liệu GIẢ LẬP 12 tháng cho hệ thống KPI Marketing (không dùng dữ liệu thật của công ty).

Tạo 5 tệp CRM (.xlsx) cùng tên cột, tên sheet và định dạng như tệp xuất từ phần mềm CRM, và tệp
CHI-PHI-MARKETING-GIA-LAP.xlsx để nhập lên Google Sheets (tab "C.1. MONTHLY BUDGET PLAN").
Tên người, công ty, email, số điện thoại, mã khách, mã đơn đều là chuỗi bịa. Cùng --seed thì ra cùng dữ liệu.

Cài:   pip install -r requirements.txt
Chạy:  python du-lieu-gia-lap/tao-du-lieu-gia-lap.py [--out du-lieu-gia-lap] [--seed 2026] [--year 2026] [--export-date 2026-12-29]
"""
import argparse, datetime as dt, random, sys
from pathlib import Path
try:
    from openpyxl import Workbook
except ImportError:
    sys.exit('Thiếu thư viện openpyxl. Chạy:  pip install openpyxl')

SOCIAL = ['Marketing', 'Facebook', 'Zalo']
EVENT = ['Sự kiện/workshop']
STAGES = ['Mở đầu', 'Khách hàng quan tâm - Tìm hiểu thông tin/Phát triển SP', 'Demo/Giới thiệu - Gửi mẫu', 'Chờ test',
          'Đàm phán thương lượng - Gửi báo giá', 'Chờ kết quả', 'Pending', 'Kết thúc thành công - Chờ đơn hàng',
          'Kết thúc thành công - Đã ra đơn hàng', 'Kết thúc thất bại']
HO = ['Nguyễn', 'Trần', 'Lê', 'Phạm', 'Hoàng', 'Vũ', 'Đặng', 'Bùi', 'Đỗ', 'Ngô']
TEN = ['An', 'Bình', 'Chi', 'Dũng', 'Giang', 'Hà', 'Khoa', 'Linh', 'Minh', 'Nam', 'Phúc', 'Quân', 'Sơn', 'Trang', 'Vy']
CTY = ['Thực phẩm', 'Chế biến', 'Hải sản', 'Đồ uống', 'Bánh kẹo', 'Gia vị', 'Dinh dưỡng', 'Nông sản']
OWNERS = ['Nhân viên A', 'Nhân viên B', 'Nhân viên C']
LEAD_HDR = ['Mã tiềm năng', 'Ngày tạo', 'Nguồn gốc', 'Họ và tên', 'Tên công ty', 'Email cá nhân', 'ĐT cơ quan', 'Chủ sở hữu']
LEADC_HDR = ['Mã tiềm năng', 'Ngày tạo', 'Nguồn gốc', 'Họ và tên', 'Tên công ty', 'Email cá nhân', 'ĐT di động', 'ĐT cơ quan', 'Chủ sở hữu']
ACC_HDR = ['MÃ KHÁCH HÀNG', 'Mã tiềm năng', 'Nguồn KH', 'TÊN KHÁCH HÀNG', 'SỐ ĐIỆN THOẠI', 'Nhân viên phụ trách']
SO_HDR = ['Mã đơn hàng', 'Tình trạng ghi doanh số', 'Ngày đơn hàng', 'Giá trị đơn hàng', 'Loại tiền', 'Bố cục', 'Cơ hội', 'Mã khách hàng']
# Tệp Opportunity thật có 73 cột; hệ thống chỉ cần các cột dưới đây (đọc theo TÊN cột, không theo vị trí). Phần còn lại để cột giả.
OPP_HDR = (['Mã cơ hội', 'Người thực hiện', 'Người liên quan', 'Đơn vị', 'Ngày tạo', 'Ngày kỳ vọng/kết thúc', 'Giai đoạn', 'Nguồn gốc',
            'Tên cơ hội', 'Khách hàng', 'Mã tiềm năng', 'Mã khách hàng'] + [f'Cột phụ {i}' for i in range(1, 62)])  # tổng 73 cột


def fake_name(r):
    return f'{r.choice(HO)} {r.choice(TEN)}'


def fake_company(r):
    return f'Công ty {r.choice(CTY)} {r.choice("ABCDEFGHKLMNPQRSTVX")}{r.randint(1, 99)}'


def fake_phone(r):
    return '09' + ''.join(r.choice('0123456789') for _ in range(8))


def write_xlsx(path, header, rows, date_cols=(), money_cols=()):
    wb = Workbook(); ws = wb.active; ws.title = 'Danh sách'      # tên sheet bắt buộc: "Danh sách"
    ws.append(header)
    for r in rows:
        ws.append(r)
    for c in date_cols:
        for row in ws.iter_rows(min_row=2, min_col=c, max_col=c):
            row[0].number_format = 'dd/mm/yyyy hh:mm:ss'
    for c in money_cols:
        for row in ws.iter_rows(min_row=2, min_col=c, max_col=c):
            row[0].number_format = '#,##0'
    wb.save(path)


# Mùa vụ giả định: tháng 3, 8, 11 có hội chợ ngành F&B; tháng 7-9 là mùa bánh trung thu; tháng 11-1 là sản xuất hàng Tết; tháng 2 nghỉ Tết.
# tháng: (doanh thu mục tiêu triệu đồng, MQL, cơ hội, khách có PO đầu, tỷ lệ nguồn sự kiện)
SEASON = {1: (97, 41, 9, 5, .25), 2: (53, 22, 4, 1, .15), 3: (78, 46, 10, 4, .55), 4: (64, 30, 6, 2, .30), 5: (59, 28, 5, 2, .20), 6: (62, 29, 6, 2, .20),
          7: (83, 38, 8, 3, .25), 8: (127, 62, 14, 6, .60), 9: (94, 42, 8, 3, .35), 10: (81, 36, 7, 2, .20), 11: (119, 57, 12, 5, .55), 12: (136, 52, 11, 4, .30)}
# Chi phí theo tháng, đơn vị nghìn đồng. Quảng cáo gần như cố định; in ấn và sự kiện tăng ở tháng có hội chợ.
COST = [('Quảng cáo', 'Facebook', [3150, 3000, 3200, 3050, 3050, 3050, 3150, 3300, 3200, 3100, 3300, 3300]),
        ('Quảng cáo', 'Zalo', [1700, 1600, 1700, 1650, 1600, 1650, 1700, 1800, 1700, 1700, 1750, 1800]),
        ('In ấn/Design', 'Catalogue, tờ rơi', [1300, 500, 2100, 800, 700, 750, 1500, 3000, 1400, 1100, 2700, 2300]),
        ('In ấn/Design', 'Thiết kế ấn phẩm', [800, 400, 1500, 500, 400, 500, 900, 2200, 900, 800, 2000, 1600]),
        ('Media/Tool', 'Công cụ, phần mềm', [650] * 12),
        ('Media/Tool', 'Chụp ảnh, dựng video', [1000, 1000, 1000, 1000, 1000, 1000, 1000, 1250, 1000, 1000, 1250, 1250]),
        ('Sự kiện/Workshop', 'Hội chợ F&B', [0, 0, 6200, 0, 0, 0, 0, 9800, 0, 0, 8400, 0])]


def build(out, seed, year, export_date):
    r = random.Random(seed)
    out.mkdir(parents=True, exist_ok=True)
    at = lambda m, d: dt.datetime(year, m, d, r.randint(8, 17), r.randint(0, 59))
    days = lambda m: min(28, export_date.day - 1) if m == export_date.month else 28

    # ---------- Lead: đủ số MQL từng tháng, cộng một ít lead ngoài nguồn tính ----------
    leads = []        # [ngày tạo, nguồn]
    for m, (_, mql, _, _, ev) in SEASON.items():
        leads += [[at(m, r.randint(1, days(m))), r.choice(EVENT if r.random() < ev else SOCIAL)] for _ in range(mql)]
        leads += [[at(m, r.randint(1, days(m))), r.choice(['Website', 'Giới thiệu', 'Khác'])] for _ in range(r.randint(1, 3))]
    leads.sort(key=lambda x: x[0])
    code = lambda i: f'TN{i + 1:04d}.{year}'
    used = set()

    def take(lo, hi, group=None):
        pool = [i for i, (d, s) in enumerate(leads) if i not in used and lo <= d <= hi and s in (group or SOCIAL + EVENT)]
        i = r.choice(pool); used.add(i)
        return i

    # ---------- Khách, cơ hội, đơn hàng ----------
    accounts, opps, orders, regular = [], [], [], []

    def opp(li, created, stage, ccode):
        n = len(opps) + 1
        opps.append([f'CH{n:05d}', fake_name(r), '', '', created, created + dt.timedelta(days=30), stage, leads[li][1], f'Cơ hội {n}', fake_company(r), code(li), ccode] + [''] * 61)

    def order(ccode, d, value, status=None):
        orders.append([None, status or r.choice(['Đã ghi'] * 8 + ['Đề nghị ghi']), d, value, 'VND', 'Đơn hàng bán', '', ccode])

    for m, (rev, _, n_opp, n_first, ev) in SEASON.items():
        buyers = []
        for _ in range(n_first):
            k = len(accounts) + 1
            ccode = f'KH{k:04d}.{m:02d}.{year}'
            group = EVENT if r.random() < ev else SOCIAL
            li = take(at(m, 1).replace(hour=0), at(m, 9), None) if m == 1 else take(at(m - 1, 1), at(m, 8), group)
            first = at(m, r.randint(16, days(m)))
            opp(li, leads[li][0] + dt.timedelta(days=r.randint(1, 6)), 'Kết thúc thành công - Đã ra đơn hàng', ccode)
            accounts.append([ccode, code(li) if r.random() < .7 else None, r.choice(SOCIAL + EVENT), fake_company(r), fake_phone(r), r.choice(OWNERS)])
            buyers.append((ccode, first))
            if r.random() < .6 or m == 1: regular.append((ccode, first))
        for _ in range(max(0, round(rev / 9.5) - n_first)):              # đơn lặp lại của khách quen
            ccode, first = r.choice(regular)
            d = at(m, r.randint(first.day if first.month == m else 1, days(m)))
            buyers.append((ccode, max(d, first)))
        weight = [r.uniform(.45, 1.6) for _ in buyers]
        scale = rev * r.uniform(.985, 1.015) * 1e6 / sum(weight)
        for (ccode, d), w in zip(buyers, weight): order(ccode, d, round(w * scale / 500) * 500)
        for _ in range(n_opp - n_first):                                 # cơ hội chưa thành khách
            li = take(at(m, 1), at(m, 22))
            opp(li, min(leads[li][0] + dt.timedelta(days=r.randint(1, 5)), at(m, days(m))), r.choice(STAGES[:8]), None)

    # ---------- Dòng nhiễu để kiểm tra bước làm sạch: đều không được tính vào phễu và doanh thu ----------
    for k in range(40):                                                  # khách từ năm trước, chỉ có đơn nháp hoặc bị từ chối
        accounts.append([f'KH{len(accounts) + 1:04d}.{r.randint(1, 12):02d}.{year - 1}', None, r.choice(SOCIAL + EVENT + ['Khác']), fake_company(r), fake_phone(r), r.choice(OWNERS)])
    for _ in range(45): order(r.choice(accounts)[0], at(r.randint(1, 11), r.randint(1, 28)), r.randint(1, 50) * 100000, r.choice(['Bản nháp', 'Bản nháp', 'Từ chối ghi']))
    for _ in range(3): order(accounts[0][0], None, 1500000, 'Đã ghi')    # đơn PO thiếu ngày
    for k in range(2): order(f'KH90{k}.01.{year}', at(5, 10 + k), 2500000, 'Đã ghi')   # khách đã bị xóa khỏi Account
    for _ in range(4):                                                   # cơ hội không có mã tiềm năng
        opp(0, at(r.randint(2, 11), 12), STAGES[0], None); opps[-1][10] = None

    lead_rows, conv_rows, converted = [], [], {o[10] for o in opps}
    for i, (created, src) in enumerate(leads):
        base = [code(i), created, src, fake_name(r), fake_company(r), f'khach{i:04d}@vi-du.invalid']
        if code(i) in converted: conv_rows.append(base + [fake_phone(r), fake_phone(r), r.choice(OWNERS)])
        else: lead_rows.append(base + [fake_phone(r), r.choice(OWNERS)])
    orders.sort(key=lambda o: o[2] or dt.datetime(year, 6, 1))
    for i, o in enumerate(orders, 1): o[0] = f'DH{i:05d}'
    for rows in (lead_rows, conv_rows, accounts, opps, orders): r.shuffle(rows)

    nm = lambda kind, i: out / f'CRM_{kind}_{export_date:%d.%m.%Y}_13.{16 + i:02d}.{10 + i * 7:02d}_{100 + i * 13:03d}.xlsx'
    write_xlsx(nm('Lead', 0), LEAD_HDR, lead_rows, date_cols=(2,))
    write_xlsx(nm('Lead', 1), LEADC_HDR, conv_rows, date_cols=(2,))
    write_xlsx(nm('Opportunity', 2), OPP_HDR, opps, date_cols=(5, 6))
    write_xlsx(nm('Account', 3), ACC_HDR, accounts)
    write_xlsx(nm('Saleorder', 4), SO_HDR, orders, date_cols=(3,), money_cols=(4,))
    return {'lead': len(lead_rows), 'lead_da_chuyen': len(conv_rows), 'opportunity': len(opps), 'account': len(accounts), 'saleorder': len(orders)}


def cost_rows(year):
    """Bảng thực chi bắt đầu từ cột P: P = hạng mục, Q = chi tiết, R..AC = Jan..Dec, AD = Grand Total. Dòng 6 là nhãn tháng, dữ liệu từ dòng 7."""
    months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
    cols = [chr(82 + i) if i < 9 else 'A' + chr(56 + i) for i in range(12)]     # R..Z, AA..AC
    rows = [[], [], [f'THỰC CHI THEO THÁNG & NĂM {year} (DỮ LIỆU GIẢ LẬP)'], [], ['TỔNG TIỀN', '', ' - Month'], ['HẠNG MỤC', ''] + months + ['Grand Total']]
    for i, (cat, name, v) in enumerate(COST, 7): rows.append([cat, name] + [x * 1000 or '' for x in v] + [f'=SUM(R{i}:AC{i})'])
    last = len(rows)
    return rows + [['Grand Total', ''] + [f'=SUM({c}7:{c}{last})' for c in cols + ['AD']]]


def build_cost(out, year):
    wb = Workbook(); ws = wb.active; ws.title = 'C.1. MONTHLY BUDGET PLAN'
    ws['A1'] = 'DỮ LIỆU GIẢ LẬP - KHÔNG PHẢI SỐ LIỆU CỦA CÔNG TY'
    for i, row in enumerate(cost_rows(year), 1):
        for j, v in enumerate(row, 16):
            if v != '': ws.cell(i, j, v).number_format = '#,##0'
    wb.save(out / 'CHI-PHI-MARKETING-GIA-LAP.xlsx')
    return sum(sum(v) for _, _, v in COST) * 1000


if __name__ == '__main__':
    ap = argparse.ArgumentParser(description='Sinh dữ liệu giả lập (5 tệp CRM + 1 tệp chi phí marketing).')
    ap.add_argument('--out', default=Path(__file__).parent, help='thư mục ghi tệp')
    ap.add_argument('--seed', type=int, default=2026, help='cùng seed ra cùng dữ liệu')
    ap.add_argument('--year', type=int, default=2026)
    ap.add_argument('--export-date', default='2026-12-29', help='ngày xuất giả lập, yyyy-mm-dd, phải nằm trong tháng 12')
    a = ap.parse_args()
    out = Path(a.out)
    print('CRM           :', build(out, a.seed, a.year, dt.date.fromisoformat(a.export_date)))
    print('Tổng thực chi :', build_cost(out, a.year))
    print('Đã ghi vào    :', out.resolve())

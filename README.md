# Hệ thống báo cáo KPI Marketing

[![Kiểm thử](https://github.com/AaronNguyen2504/he-thong-kpi-marketing/actions/workflows/kiem-thu.yml/badge.svg)](https://github.com/AaronNguyen2504/he-thong-kpi-marketing/actions/workflows/kiem-thu.yml)

Sản phẩm của đợt thực tập Data Analyst tại AP PRO: một trang web theo dõi phễu Marketing và hiệu quả chi phí theo tháng, tính từ các tệp CRM xuất ra và bảng chi phí trên Google Sheets.

**Xem trang:** https://kpi-marketing-appro.netlify.app

> Toàn bộ số liệu trong kho mã này và trên trang là dữ liệu giả lập, không phải số liệu kinh doanh của công ty.

![Tab KPI Marketing](tai-lieu/tab-kpi.png)

## Bài toán

Lập báo cáo KPI bằng tay trên bảng tính tốn thời gian, và số liệu giữa các bảng dễ lệch nhau. Trang này đọc thẳng năm tệp CRM, áp dụng một bộ quy tắc duy nhất và cho kết quả giống nhau mỗi lần chạy.

## Chức năng

- **KPI Marketing:** phễu MQL → SQL → khách có PO → khách mua lại, chia theo nguồn, xem được danh sách mã của từng chỉ số.
- **Tài chính:** doanh thu, thực chi, ROI, ROAS, CPA theo tháng; danh sách đơn hàng lọc theo nguồn.
- **Tự cập nhật:** đọc lại bảng chi phí trên Google Sheets mỗi 5 phút.
- **Nạp số liệu:** đăng nhập, chọn năm tệp CRM, xem trước chênh lệch rồi mới lưu. Tệp thiếu dòng hoặc cũ hơn bản đang dùng bị chặn.

![Tab Tài chính](tai-lieu/tab-tai-chinh.png)

## Công nghệ

HTML, CSS (Tabler), JavaScript thuần · Node.js · Netlify Functions và Netlify Blobs · Python (openpyxl) để tạo dữ liệu và đối chiếu kết quả · GitHub Actions

## Chạy thử trên máy

Cần [Node.js](https://nodejs.org) 22.12 trở lên.

1. Chép `.env.example` thành `.env`, đặt `ADMIN_PASSWORD` từ 12 ký tự.
2. Chạy `npm start`.
3. Mở http://127.0.0.1:8765/

Muốn chạy kiểm thử thì cài thêm Python:

```
pip install -r requirements.txt
npm test
```

## Cấu trúc thư mục

| Thư mục | Nội dung |
|---|---|
| `public/` | Giao diện và phần tính toán (`core.js`) |
| `may-chu/` | Đăng nhập, đọc và lưu số liệu (`api.mjs`); máy chủ chạy trên máy cá nhân (`server.js`) |
| `netlify/` | Nối `api.mjs` với Netlify |
| `du-lieu-gia-lap/` | Năm tệp CRM, tệp chi phí giả lập và chương trình tạo ra chúng |
| `kiem-thu/` | Kiểm thử phần tính toán và máy chủ |
| `tai-lieu/` | [Tài liệu kỹ thuật](tai-lieu/ky-thuat.md): công thức, bố cục bảng chi phí, cách deploy |

## Quy trình cập nhật

Mỗi thay đổi làm trên một nhánh riêng rồi mở pull request vào `main`:

1. GitHub Actions chạy kiểm thử, Netlify dựng một bản xem trước.
2. Gộp pull request thì Netlify tự đưa bản mới lên trang chính. Kiểm thử không đạt thì trang giữ nguyên bản cũ.

## Hạn chế

- Tỷ lệ giữa các bậc của phễu là tỷ lệ thô: mỗi chỉ số tính theo ngày của chính nó, không theo dõi cùng một nhóm khách.
- Tệp CRM vẫn phải xuất và nạp bằng tay.
- Chỉ có một tài khoản nạp số liệu.

## Tác giả

**Nguyễn Hữu An** ([AaronNguyen2504](https://github.com/AaronNguyen2504)), thực tập sinh Data Analyst tại AP PRO

- Lớp: Đ23HT1, ngành Hệ thống thông tin quản lý
- Trường: Đại học Lao động – Xã hội, Cơ sở II – TP. Hồ Chí Minh

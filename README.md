# Hệ thống báo cáo KPI Marketing

Trang báo cáo phễu Marketing (MQL, SQL, khách có PO, khách mua lại) và tài chính (doanh thu, thực chi, ROI, ROAS, CPA) theo tháng. Đây là sản phẩm của báo cáo thực tập, **toàn bộ số liệu trong kho mã này là dữ liệu giả lập**.

Trang đang chạy: https://kpi-marketing-appro.netlify.app

- Phễu và doanh thu tính từ năm tệp CRM (`.xlsx`), đọc ngay trong trình duyệt.
- Chi phí đọc từ một Google Sheet, trang tự đọc lại mỗi 5 phút.
- Ai cũng xem được; muốn nạp tệp CRM mới thì phải đăng nhập.

## Chạy trên máy cá nhân

Cần [Node.js](https://nodejs.org) 22.12 trở lên. Chạy trên máy cá nhân không cần cài thêm thư viện nào.

1. Sao chép `.env.example` thành `.env`, đặt `ADMIN_PASSWORD` từ 12 ký tự trở lên.
2. Chạy `node server.js`.
3. Mở http://127.0.0.1:8765/

Số liệu đã nạp lưu trong `data/luu.json`. Xóa tệp này thì trang quay về bộ mẫu `public/mau.json`.

## Đưa lên mạng bằng Netlify

1. Trên Netlify chọn **Add new project → Import an existing project**, chọn kho mã này. Cấu hình có sẵn trong `netlify.toml`.
2. Vào **Project configuration → Environment variables**, thêm `ADMIN_USER` và `ADMIN_PASSWORD` (từ 12 ký tự), rồi deploy lại.

Số liệu nạp trên bản này lưu trong Netlify Blobs. Chưa đặt `ADMIN_PASSWORD` thì trang vẫn xem được nhưng không ai đăng nhập được.

Trang hiển thị công khai mã đơn, mã khách và doanh thu, vì vậy **không nạp dữ liệu thật của công ty** lên bản công khai.

## Google Sheet chi phí

Mã sheet nằm ở dòng `SHEET_ID` đầu tệp `public/app.js`. Sheet phải bật "Bất kỳ ai có đường liên kết" đều xem được và có tab `C.1. MONTHLY BUDGET PLAN` theo bố cục của `du-lieu-gia-lap/CHI-PHI-MARKETING-GIA-LAP.xlsx`:

| Vị trí | Nội dung |
|---|---|
| P3 | Tên bảng, bắt đầu bằng `THỰC CHI THEO THÁNG` và có năm |
| Dòng 6 | Tên tháng `Jan` đến `Dec` ở R đến AC, `Grand Total` ở AD |
| Từ dòng 7 | Cột P là hạng mục, cột Q là chi tiết, mỗi tháng một cột |
| Dòng cuối | `Grand Total` ở cột P và tổng từng tháng |

Trang từ chối bảng có ô không phải số hoặc có tổng không khớp. ROAS dùng hạng mục tên đúng là `Quảng cáo`.

## Công thức

| Chỉ số | Cách tính |
|---|---|
| MQL | Lead thuộc nhóm Social (Marketing, Facebook, Zalo) hoặc Sự kiện/Workshop, tạo trong kỳ |
| SQL | Cơ hội tạo trong kỳ, có Lead gốc là MQL |
| KH có PO chính thức | Khách có đơn PO đầu tiên trong kỳ; PO là đơn "Đề nghị ghi" hoặc "Đã ghi" |
| KH mua lại ≤90 ngày | Khách có PO, có thêm đơn PO sau đơn đầu 1 đến 90 ngày |
| % doanh thu trên thực chi | Doanh thu / thực chi |
| % chi phí / doanh số | Thực chi / doanh thu |
| ROI | (Doanh thu − thực chi) / thực chi |
| ROAS | Doanh thu nhóm Social / thực chi hạng mục Quảng cáo |
| CPA | Thực chi / số KH có PO chính thức |

## Dữ liệu giả lập và kiểm thử

```
pip install openpyxl
python tao-du-lieu-gia-lap.py          # tạo lại 5 tệp CRM và tệp chi phí
node kiem-thu/kiem-thu.mjs --ghi       # kiểm thử phần tính toán, ghi lại public/mau.json
node kiem-thu/kiem-thu-api.mjs         # kiểm thử đăng nhập và lưu số liệu
```

`kiem-thu.mjs` so kết quả của `core.js` với `tinh-doc-lap.py`, một chương trình Python tính lại từ đầu bằng openpyxl. Nếu lệnh Python trên máy có tên khác thì đặt biến `PYTHON` trước khi chạy.

## Các tệp

| Tệp | Vai trò |
|---|---|
| `public/core.js` | Đọc Excel, tính chỉ số, kiểm tra dữ liệu; dùng chung cho trình duyệt và máy chủ |
| `public/app.js`, `index.html`, `style.css` | Giao diện |
| `api.mjs` | Đăng nhập, đọc và lưu số liệu |
| `server.js` | Máy chủ chạy trên máy cá nhân |
| `netlify/functions/api.mjs` | Cùng API, chạy trên Netlify |

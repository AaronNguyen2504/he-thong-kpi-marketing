# Tài liệu kỹ thuật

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

## Bảng chi phí trên Google Sheets

Mã sheet nằm ở dòng `SHEET_ID` đầu tệp `public/app.js`. Sheet phải bật "Bất kỳ ai có đường liên kết" đều xem được và có tab `C.1. MONTHLY BUDGET PLAN` theo bố cục của `du-lieu-gia-lap/CHI-PHI-MARKETING-GIA-LAP.xlsx`:

| Vị trí | Nội dung |
|---|---|
| P3 | Tên bảng, bắt đầu bằng `THỰC CHI THEO THÁNG` và có năm |
| Dòng 6 | Tên tháng `Jan` đến `Dec` ở R đến AC, `Grand Total` ở AD |
| Từ dòng 7 | Cột P là hạng mục, cột Q là chi tiết, mỗi tháng một cột |
| Dòng cuối | `Grand Total` ở cột P và tổng từng tháng |

Trang từ chối bảng có ô không phải số hoặc có tổng không khớp. ROAS dùng hạng mục tên đúng là `Quảng cáo`.

## Dữ liệu giả lập và kiểm thử

```
python du-lieu-gia-lap/tao-du-lieu-gia-lap.py   # tạo lại 5 tệp CRM và tệp chi phí
node kiem-thu/kiem-thu.mjs --ghi                # kiểm thử phần tính toán, ghi lại public/mau.json
node kiem-thu/kiem-thu-api.mjs                  # kiểm thử đăng nhập và lưu số liệu
```

`kiem-thu.mjs` so kết quả của `core.js` với `tinh-doc-lap.py`, một chương trình Python tính lại từ đầu bằng openpyxl. Nếu lệnh Python trên máy có tên khác thì đặt biến `PYTHON` trước khi chạy.

## Deploy

Netlify nối với kho mã này và đọc cấu hình trong `netlify.toml`: chạy `npm test`, đạt thì mới đưa `public/` và hàm API lên mạng. Hai biến phải đặt trên Netlify là `ADMIN_USER` và `ADMIN_PASSWORD` (từ 12 ký tự); đổi giá trị xong phải deploy lại. Chưa đặt mật khẩu thì trang vẫn xem được nhưng không ai đăng nhập được.

Số liệu nạp trên trang lưu trong Netlify Blobs; khi chạy trên máy thì lưu ở `data/luu.json`. Bản xem trước của pull request dùng chung kho số liệu với trang chính, vì vậy không nạp tệp trên bản xem trước.

Trang hiện công khai mã đơn, mã khách và doanh thu, nên **không nạp dữ liệu thật của công ty**.

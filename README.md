# Lịch Trình

**A Vietnamese trip and date planner for two people.**

Lịch Trình brings timed itineraries, budgets, maps, and shared checklists into one workspace. It runs on Vercel Hobby with Supabase Free, Groq Free, and Tavily Free.

## What I built

- **Itinerary editor** with day-by-day scheduling, drag-and-drop stops, overlap warnings, budget estimates, and Markdown export.
- **Spreadsheet-style planning.** An initial private Google Sheets migration preserves budget rows, preparation checklists, original time notes, venue research, reviews, and links. The editable schedule table and timeline use the same activity records, so changes appear in both views.
- **Automatic cost calculation.** Unit price × quantity calculates each preparation line, highlights incomplete amounts, and combines the preparation subtotal with activity costs. Vietnamese currency notation and multiline quantities are supported.
- **Live collaboration** with shared checklists, presence, and view or edit links that require sign-in. Supabase row-level security enforces plan access, and the production Google sign-in is restricted to two accounts.
- **AI planning with web sources.** Tavily looks up opening hours and ticket prices, then Groq uses the results to draft an itinerary. The server matches source links to individual stops and saves them with the itinerary. If there is no suitable source, the draft flags details for review.
- **Interactive maps** with numbered stops, place search, and travel estimates using Leaflet and OpenStreetMap data.

**Stack** · Next.js App Router, React, TypeScript, Supabase PostgreSQL/Auth/Realtime/Storage, Groq, Tavily, Leaflet, and Vitest.

## Screenshots

Both screenshots show the built-in sample itineraries. You can try these previews locally without an account or API keys.

**Trip planner · Desktop**

![Vietnamese trip planner preview with a sample morning itinerary in Đà Lạt](docs/screenshots/travel-preview.png)

**Date planner · Mobile**

<img src="docs/screenshots/date-preview.png" alt="Mobile date planner preview with a sample evening itinerary by Hồ Tây" width="360">

## Quick start

Run `npm ci` and `npm run dev` with Node.js 24, then open [localhost:3000](http://localhost:3000). Follow the setup below to enable sign-in, saving, collaboration, and AI in your own instance.

## Chạy trên máy

Cài Node.js 24 và npm. Trong PowerShell, chạy từng dòng trong thư mục dự án.

```powershell
npm ci
if (!(Test-Path -LiteralPath '.env.local')) { Copy-Item -LiteralPath '.env.example' -Destination '.env.local' }
npm run dev
```

Mở [trang chủ](http://localhost:3000). Khi chưa cấu hình Supabase, trang chủ hiển thị lịch trình mẫu. Khởi động lại máy chủ sau khi chỉnh biến môi trường. Mở đường dẫn cũ có phần `#share=` trên tên miền mới, đăng nhập và chọn **Nhập lịch trình cũ** để tạo bản sao.

## Cấu hình Supabase Free

1. Tạo dự án trống. Trong SQL Editor, chạy lần lượt [001_init.sql](supabase/migrations/001_init.sql), [002_memories.sql](supabase/migrations/002_memories.sql) và [003_plan_tables.sql](supabase/migrations/003_plan_tables.sql). Nhập hai địa chỉ Google viết thường bằng lệnh `insert into private.planner_accounts(slot,email) values (1,'one@example.org'), (2,'two@example.org');` sau khi thay địa chỉ mẫu. Khi danh sách trống, mọi tài khoản đều bị chặn. Các migration tạo bảng với RLS, hàm chia sẻ, Realtime, kho ảnh riêng tư và bảng kế hoạch. Kiểm tra ba bảng trong publication `supabase_realtime`. Dùng kênh riêng tư cho trạng thái cùng xem.
2. Điền `NEXT_PUBLIC_SUPABASE_URL` và `NEXT_PUBLIC_SUPABASE_ANON_KEY` trong `.env.local`. Chỉ hai giá trị này được chia sẻ với trình duyệt.
3. Tạo ứng dụng OAuth dạng web trong Google Cloud. Thêm URI chuyển hướng `https://<mã-dự-án>.supabase.co/auth/v1/callback`. Tắt đăng nhập ẩn danh, email và các nhà cung cấp khác. Bật Google trong Supabase Authentication và nhập mã ứng dụng cùng khóa bí mật tại đó.
4. Trong URL Configuration, thêm `http://localhost:3000/auth/callback` và URL tương ứng của bản triển khai. Dùng tên miền chính thức làm Site URL. Kiểm tra đăng nhập từ trang chủ và từ liên kết mời.
5. Dùng tài khoản thứ hai để kiểm tra liên kết chỉnh sửa, thời gian đồng bộ và quyền thu hồi. Khi tạo lại liên kết mời, những thành viên đã tham gia vẫn có quyền truy cập. Liên kết xem yêu cầu đăng nhập bằng một trong hai tài khoản được cấp quyền và chia sẻ cả ghi chú và liên kết đặt chỗ. Mã đặt chỗ và ảnh chỉ dành cho thành viên.

## Dịch vụ và chi phí

### Bảng kế hoạch và dữ liệu Sheets

Mở **Bảng kế hoạch** trong mỗi chuyến để chỉnh lịch trình, dự toán và danh sách địa điểm. Lịch trình dạng bảng và timeline cùng lưu vào các hoạt động trong Postgres. Tổng dự kiến bằng tổng chuẩn bị cộng tổng hoạt động; chỉ nhập mỗi khoản một lần. Các dòng chưa đủ thông tin giá hoặc số lượng được đánh dấu để kiểm tra. Lịch gốc chưa chốt giờ vẫn có thể xem và đưa vào lịch chính.

Quá trình nhập Google Sheets hiện có là lần chuyển dữ liệu riêng vào Supabase; import trực tiếp từ URL Sheets chưa có trong giao diện. Kho mã công khai chỉ chứa schema, logic xử lý và dữ liệu kiểm thử mẫu. Không commit bản SQL nhập riêng, email, khóa hoặc lịch đã lưu.

- Để tra giờ mở cửa và giá vé khi tạo lịch trình, đặt `TAVILY_API_KEY` ở phía máy chủ bằng khóa Tavily Free. Mỗi lần tạo dùng tối đa hai lượt tìm kiếm cơ bản. Khi Tavily hết hạn mức hoặc thiếu dữ liệu, Groq vẫn tạo bản nháp với cảnh báo kiểm tra thông tin.

Chỉ sử dụng tài khoản miễn phí, không bật thanh toán. Đặt các biến sau ở phía máy chủ. Không gửi giá trị khóa qua tin nhắn hoặc đưa vào Git.

- Giữ `ENABLE_GEMINI_SEARCH=false` và để trống `GEMINI_API_KEY` để chỉ dùng Groq Free. `AI_PRIMARY_MODEL` mặc định là `gemini-2.5-flash`. Google [chuyển yêu cầu sang Gemini 3.5 Flash-Lite](https://ai.google.dev/gemini-api/docs/deprecations). [Bảng giá](https://aistudio.google.com/docs/pricing#gemini-3-5-flash-lite) ghi nhận gói API miễn phí hiện không hỗ trợ tra cứu Google Search. Các đề xuất từ Groq không có tra cứu trực tiếp.
- Thu hồi khóa cũ trong [Groq Console](https://console.groq.com/keys) trước khi điền khóa mới vào `GROQ_API_KEY`. Mô hình dự phòng `AI_FALLBACK_MODEL` mặc định là `qwen/qwen3.8-27b`. Mỗi tài khoản có tối đa 10 lượt tạo và 30 lượt chỉnh sửa hoặc đổi địa điểm trong một giờ.
- Để trống `ORS_API_KEY`. Khi thiếu dữ liệu đường đi, ứng dụng dùng OSRM cho xe và ước tính từ khoảng cách cho các trường hợp còn lại. Đường nét đứt nối các điểm theo thứ tự. Để xem đường đi thực tế, chọn **Chỉ đường**. Bản đồ dùng OpenStreetMap, tìm kiếm dùng Photon và Nominatim.
- `SUPABASE_SERVICE_ROLE_KEY` chỉ dùng cho kiểm tra kết nối. Đặt `HEALTH_CRON_SECRET` là chuỗi ngẫu nhiên ít nhất 32 ký tự. Có thể tạo bằng `node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"`.

## Kiểm tra và triển khai

Chạy lần lượt `npm run typecheck`, `npm run lint`, `npm test`, `npm run build`. Bộ kiểm thử sử dụng PostgreSQL nhúng với các vai trò mô phỏng của Supabase. Khi kiểm thử thực tế, tạo lịch trình Trạm Tấu 3 ngày 2 đêm, kiểm tra vị trí, đổi một bữa tối, đồng bộ danh sách chuẩn bị giữa hai tài khoản, thử tải và xóa ảnh, xuất Markdown và kiểm tra cửa sổ riêng tư yêu cầu đăng nhập khi mở liên kết chỉ xem. Thử tài khoản Google thứ ba để xác nhận bị chặn.

Dùng Vercel Hobby cho dự án cá nhân. Nhập kho Git vào Vercel, chọn Next.js và Node.js 24, đặt các biến môi trường theo `.env.example` trước khi triển khai. Có thể dùng `npx vercel --prod` trong dự án đã liên kết. Thêm URL sản xuất trong Supabase như trên. Trong GitHub Actions, đặt biến `SITE_URL` là URL HTTPS của ứng dụng và bí mật `HEALTH_CRON_SECRET` giống Vercel. Chạy thủ công quy trình **Kiểm tra kết nối** một lần để xác nhận quyền truy cập. Lịch tự động chạy lúc 03:00 UTC theo biểu thức `0 3 */4 * *`.

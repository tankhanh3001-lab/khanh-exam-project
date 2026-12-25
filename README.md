# KHANH EXAM

Website thi trực tuyến có trang quản trị và phòng thi công khai.

## Chức năng
- Quản trị bằng mật khẩu riêng.
- Tạo, sửa, xóa đề thi.
- Câu hỏi trắc nghiệm 4 lựa chọn, đúng/sai và trả lời ngắn.
- Chia sẻ đường link phòng thi cho người khác.
- Chấm điểm tự động theo đáp án đã nhập.
- Không giới hạn thời gian làm bài.
- Lưu bài thi và điểm vào PostgreSQL.

## Chạy thử trên máy tính
Cần cài Node.js 20+ và PostgreSQL.
1. Tạo database PostgreSQL tên `khanh_exam`.
2. Mở terminal tại thư mục dự án và chạy `npm install`.
3. Thiết lập biến môi trường:
   - `DATABASE_URL`: chuỗi kết nối PostgreSQL.
   - `ADMIN_PASSWORD`: mật khẩu quản trị do bạn tự đặt.
4. Chạy `npm start`.
5. Mở `http://localhost:3000`.

## Đưa website lên mạng bằng Render
1. Giải nén dự án và tải toàn bộ mã nguồn lên một GitHub repository riêng.
2. Đăng nhập Render, chọn **New → Blueprint** và kết nối repository.
3. Render đọc `render.yaml` để tạo web service và PostgreSQL.
4. Sau khi triển khai, mở trang web bằng URL Render được cấp.
5. Trong Render → Environment, đặt `ADMIN_PASSWORD` thành mật khẩu riêng đủ mạnh rồi lưu và redeploy nếu cần.
6. Vào `/admin` để quản trị. Chia sẻ link trang chủ hoặc link đề thi cho người dự thi.

Lưu ý:
- Không chia sẻ mật khẩu quản trị. Người dự thi không cần mật khẩu.
- Bản này chấm tự động theo đáp án chính xác; câu trả lời ngắn được so khớp sau khi chuẩn hóa chữ hoa/thường và khoảng trắng.
- Gói miễn phí của nhà cung cấp có thể có giới hạn hoặc thay đổi chính sách. Kiểm tra chi phí và trạng thái PostgreSQL trước khi dùng lâu dài.
- Đây là bản MVP khởi đầu; nên bổ sung sao lưu dữ liệu, giới hạn lượt gửi và các biện pháp chống gian lận trước khi dùng cho kỳ thi quan trọng.

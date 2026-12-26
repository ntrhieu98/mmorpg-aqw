# Ghi chú playtest — 12/2026

- **Nhân vật bị thủng**: `removeInteriorIslands` xoá mọi vùng sáng nằm kín bên trong hình, nên râu trắng của Orin bị trong suốt. Trên nền rừng nó trông như râu xanh, rất dễ tưởng nhầm là lỗi đổi màu. Cách soi nhanh: đặt sprite lên nền hồng `#ff00ff`.
- **Đo FPS**: pane trình duyệt đang ẩn thì `requestAnimationFrame` bị giới hạn (5–15 FPS). Hiện pane lên mới có số thật (115 FPS trên Apple M4).
- **Đừng để dấu `!` cố định**: người mới bấm vào NPC có `!` mà không nhận được gì. Dấu phải tính từ quest của người chơi (`npcMarker`).
- **Test chung một server**: test cuối của `ZoneRoom.test.ts` tắt server, nên test mới phải đặt phía trên nó.
- **Vite tạo hai bản module**: import `audio.ts` từ console khi URL có `?t=` sẽ ra một instance khác, trạng thái luôn rỗng. Phải import đúng URL trong `performance.getEntriesByType('resource')`.
- **`assets:build` không tái tạo từng byte**: chạy lại sẽ ghi lại hàng chục ảnh không đổi nội dung. Chỉ giữ file cần đổi và cập nhật manifest tương ứng.
- **`pnpm playthrough`**: mỗi quest một nhân vật yếu nhất được phép nhận, chạy song song nên khoảng 2,5 phút là xong 31 quest.

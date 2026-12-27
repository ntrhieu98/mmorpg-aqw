# Ghi chú playtest — 12/2026

- **Nhân vật bị thủng**: `removeInteriorIslands` xoá mọi vùng sáng nằm kín bên trong hình, nên râu trắng của Orin bị trong suốt. Trên nền rừng nó trông như râu xanh, rất dễ tưởng nhầm là lỗi đổi màu. Cách soi nhanh: đặt sprite lên nền hồng `#ff00ff`.
- **Đo FPS**: pane trình duyệt đang ẩn thì `requestAnimationFrame` bị giới hạn (5–15 FPS). Hiện pane lên mới có số thật (115 FPS trên Apple M4).
- **Đừng để dấu `!` cố định**: người mới bấm vào NPC có `!` mà không nhận được gì. Dấu phải tính từ quest của người chơi (`npcMarker`).
- **Test chung một server**: test cuối của `ZoneRoom.test.ts` tắt server, nên test mới phải đặt phía trên nó.
- **Vite tạo hai bản module**: import `audio.ts` từ console khi URL có `?t=` sẽ ra một instance khác, trạng thái luôn rỗng. Phải import đúng URL trong `performance.getEntriesByType('resource')`.
- **`assets:build` không tái tạo từng byte**: chạy lại sẽ ghi lại hàng chục ảnh không đổi nội dung. Chỉ giữ file cần đổi và cập nhật manifest tương ứng.
- **`pnpm playthrough`**: mỗi quest một nhân vật yếu nhất được phép nhận, chạy song song nên khoảng 2,5 phút là xong 31 quest.
- **Một lượt bot đạt chưa chứng minh được gì**: `q_heart_of_the_hollow` (Gnarlroot Warden, Lv8) có lượt xong trong 32 giây, có lượt chết 7–8 lần rồi hết giờ. Trượt 2/8 lượt trước khi gộp `main` và 4/8 lượt sau khi gộp. Bot chỉ có đồ khởi đầu, hết thuốc là chết liên tục. Muốn so hai bản thì chạy nhiều lượt, cùng lúc.
- **Kiểm tra `main` trước khi làm**: PR #17 đã có sẵn auto-attack ở server, nên bản viết lần hai phải bỏ.
- **Cân bằng Gnarlroot Warden**: boss hồi đầy máu khi người chơi chết, nên phải thắng được trong một lần đánh. Giảm máu 2200 → 1600 và sát thương 38–54 → 30–42 thì bot thắng 16/16 lượt, trong đó 6 lượt không chết lần nào.

## Di chuyển giật (2026-12-27)

- **Triệu chứng:** nhân vật chạy không đều, bấm bị trễ, thả WASD vẫn trôi thêm.
- **Nguyên nhân:** server cập nhật vị trí 10 lần/giây, client bám theo bằng easing (`1 - exp(-12·dt)`), nên tốc độ lên xuống theo từng nhịp 0,1 giây.
- **Cách sửa:** `apps/client/src/engine/walk-motion.ts` đi với tốc độ đều bằng server (`PLAYER_RUN_SPEED`). Nhân vật của mình chạy ngay khi ra lệnh, người khác đi sau server khoảng 40px.
- **Bài học:** easing hợp với camera, không hợp để nội suy vị trí nhận theo nhịp.

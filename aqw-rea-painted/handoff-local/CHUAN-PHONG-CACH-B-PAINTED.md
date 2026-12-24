# Chuẩn phong cách B — Painted ấm chiều
## Game REA cảm hứng AdventureQuest Worlds (aq.com) — chốt 24/12/2026

> Nguyên tắc gốc: chỉ học cơ chế công khai của AQW (2D side-view theo phòng, class gắn với bộ giáp, thời trang tách lớp, ra nội dung theo zone). Art, tên, lore, nhân vật đều gốc, không trích asset/code của game tham chiếu.
> Ảnh chuẩn: `mau-B-painted-am-chieu.webp` cùng thư mục.

## 1. Cảm giác tổng thể
- Tranh fantasy vẽ tay, màu sâu và rực, nắng vàng cuối buổi chiều, bóng dài mềm.
- Đẹp như key art nhưng vẫn đọc rõ ở kích thước gameplay trên mobile: silhouette nhân vật/quái phải nhận ra ở chiều cao hiển thị ~180px.
- Không chibi, không vector phẳng, không pixel.

## 2. Nhân vật
- Tỉ lệ: hero ~5,5 đầu, pháp sư/NPC ~5 đầu, boss 7–8 đầu. Dáng anime fantasy trưởng thành.
- Viền: mỏng, màu nâu tím sẫm, không viền đen dày; tách nhân vật khỏi nền bằng rim-light vàng phía nắng và bóng đổ dưới chân.
- Shading: 3 lớp (màu gốc → bóng ấm → highlight nắng), chất liệu giáp/vải/da phân biệt rõ nhưng không vẽ chi tiết li ti không thấy ở kích thước game.
- Tóc và cape là điểm nhấn chuyển động: vẽ thành lớp riêng, đung đưa theo animation.

## 3. Palette chuẩn
| Vai trò | Màu |
|---|---|
| Nắng vàng | `#F2B25C` |
| Đỏ crimson (cape/banner) | `#9E2B25` |
| Trắng ngà (giáp/vải) | `#F3E9D2` |
| Xanh trời | `#7FB2D9` |
| Xanh lá ấm | `#5F7D3A` |
| Đá ấm | `#B99B78` |
| Bóng tím nâu | `#4A3550` |

Zone khác được đổi palette chủ đạo (tuyết, dung nham, đêm tím...) nhưng giữ nguyên cách đổ bóng 3 lớp và rim-light để không lệch chuẩn.

## 4. Tách lớp để đổi giáp/thời trang (điều kiện sống còn của hướng B)
Painted đẹp nhưng đắt; khống chế chi phí bằng template, không vẽ lại nhân vật cho mỗi món đồ:
- Một base body + một bộ xương/animation dùng chung cho mọi class.
- Thứ tự lớp: aura sau → cape → tóc sau → chân → thân/giáp → tay sau → đầu/mặt → tóc trước → tay trước → vũ khí → pet/aura trước.
- Mỗi bộ giáp/class vẽ theo đúng template silhouette và điểm neo (anchor) của base; nhuộm màu bằng palette-swap/shader thay vì vẽ lại.
- Animation: rig cutout từ các part painted (idle, đi, đánh thường, 4 skill, hurt, death, cast) + frame-by-frame riêng cho cape, tóc và hiệu ứng skill. Không vẽ full-frame cho từng bộ giáp.
- Kiểm tra bắt buộc: mặc thử giáp mới lên base, chạy đủ bộ animation, soi ở kích thước mobile trước khi duyệt.

## 5. Map phòng (room)
- Mỗi phòng là một tranh vẽ tay 1920×1080, chia 5 lớp parallax: trời/núi xa → kiến trúc xa → nền chính → lớp nhân vật đứng → foreground (cỏ, đèn, cột) che nhẹ phía trước.
- Ánh sáng theo zone/giờ: cùng một phòng có bản ngày nắng ấm và bản đêm đèn lồng phát sáng.
- Điểm tương tác (NPC, cổng, rương, quest) có điểm nhấn sáng/động nhẹ để người chơi thấy ngay, không chìm vào tranh.

## 6. Quái, boss, skill
- Quái cùng chuẩn painted, silhouette khác biệt theo họ quái; boss lớn hơn hẳn, có idle/hurt/death và khung gồng tuyệt kỹ riêng.
- Skill: hiệu ứng vẽ tay frame-by-frame + particle, mỗi class một ngôn ngữ màu/hình riêng; hit-stop ngắn và rung nhẹ khi trúng đòn nặng.
- Số damage, thanh HP boss và icon skill vẽ cùng họ phong cách, không dùng UI mặc định.

## 7. UI và cutscene
- UI khung gỗ + viền vàng đồng, icon vẽ tay, font tiêu đề fantasy dễ đọc.
- Cutscene panel truyện tranh painted, portrait biểu cảm, nhân vật mặc đúng đồ người chơi đang mặc.

## 8. Pipeline sản xuất
1. Concept painted theo chuẩn này → duyệt bằng hình.
2. Cắt part theo template lớp/anchor → rig → atlas theo zone/class (WebP).
3. Lắp vào client Phaser, kiểm tra parallax, bóng, rim-light và độ đọc trên mobile.
4. Chỉ khi một bộ giáp qua được bước 3 mới nhân bản sang class/món tiếp theo.

## 9. Rủi ro đã biết
- Chi phí mỗi bộ giáp cao hơn hướng vector: bù bằng template, palette-swap và giới hạn chi tiết ở mức thấy được trong game.
- Lệch chuẩn giữa các đợt vẽ: mọi asset mới phải đặt cạnh ảnh chuẩn B và kiểm tra tỉ lệ/palette/rim-light trước khi vào game.

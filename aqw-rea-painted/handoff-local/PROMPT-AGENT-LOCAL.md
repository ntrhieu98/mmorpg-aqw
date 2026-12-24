# Prompt cho agent local — Bình Minh Giới (REA kiểu AQW, phong cách B painted ấm chiều)

Bạn là agent local tiếp quản dự án game này. Đọc toàn bộ file này và các file kèm theo trước khi sửa bất cứ thứ gì. Người dùng đã chơi thử vertical slice và phản hồi nguyên văn: **"ui không ổn lắm"** — nhiệm vụ đầu tiên của bạn là làm lại UI/UX và nâng đồ họa trong game cho xứng với mẫu painted, không phải thêm hệ thống mới.

## 1. Bối cảnh và quyết định đã chốt (không hỏi lại, không tự đổi)

- Dự án REA (reverse-engineer cơ chế công khai) từ aq.com / AdventureQuest Worlds. **Chỉ học cơ chế và cấu trúc. Art, code, tên, lore, items đều gốc.** Tuyệt đối không trích asset, tên item, mô tả hay code của AQW; không vẽ lại sát nhân vật/boss/class của AQW.
- Phong cách đã chốt: **hướng B painted ấm chiều thuần** (người dùng đã từ chối lai A+B). Chuẩn đầy đủ ở `CHUAN-PHONG-CACH-B-PAINTED.md`: hero ~5,5 đầu, viền mỏng nâu tím, shading 3 lớp, rim-light vàng, palette nắng vàng `#F2B25C` / crimson `#9E2B25` / trắng ngà `#F3E9D2` / xanh trời `#7FB2D9` / xanh ấm `#5F7D3A` / đá ấm `#B99B78` / bóng nâu tím `#4A3550`, boss 7–8 đầu, map phòng tranh vẽ tay 5 lớp parallax (tỉ lệ tốc độ 0.1/0.3/0.6/1.0/1.2), UI khung gỗ viền vàng, icon vẽ tay.
- Ảnh mẫu chuẩn trong gói: `mau-B-painted-am-chieu.webp` (chuẩn phong cách), `mau-nhan-vat-tach-lop-B.webp` (tách lớp), `mau-mot-base-ba-bo-giap-B.webp` (1 base 3 bộ giáp), `mau-animation-nen-B.webp` + `mau-animation-skill-B.webp` (animation hero), `mau-boss-animation-nen-B.webp` + `mau-boss-skill-enrage-B.webp` (boss đã được người dùng duyệt), `mau-map-phong-B.webp` + `mau-map-5-lop-parallax-B.webp` (map phòng). **Đây là concept sheet, chưa phải part nền trong suốt căn anchor để rig thật** — việc cắt part/căn anchor là của bạn nếu chọn đường sprite thật.
- Spec gameplay/class ở `SPEC-GAMEPLAY-CLASS.md`: thế giới chia zone/phòng, giáp là class đổi 1 chạm đổi cả 4 skill + tạo hình, rank class 1–10, 4 class khởi đầu Kiếm Sĩ Bình Minh / Pháp Sư Hỏa Diễm / Tu Sĩ Ánh Sáng / Thích Khách Bóng Đêm (mỗi class 4 skill đã liệt kê trong spec), thời trang tách ô không cộng sức mạnh, boss Hiệp Sĩ Xương có vùng cảnh báo né chiêu + phase 2 lửa tím, MVP 1 thành + 1 zone farm + 1 boss. Tên game tạm "Bình Minh Giới", tên boss/class là tên tạm gốc — giữ nguyên trừ khi người dùng đổi.
- Chưa chốt: online ngay hay local trước (bản hiện tại local 1 người), mức farm nhẹ hay cày sâu, tên chính thức. Đừng tự quyết các điểm này; làm tốt phần local trước và để kiến trúc sẵn cho Colyseus + PostgreSQL về sau.

## 2. Bộ items (đã build sẵn, dùng luôn)

Thư mục `items/` chứa catalog gốc **100.000 món**, kiểm chứng 100.000 id và 100.000 tên duy nhất:

| Hạng mục | Số lượng |
|---|---|
| Weapons (13 loại: axe, bow, dagger, gauntlet, gun, handgun, mace, polearm, rifle, staff, sword, wand, whip) | 38.000 |
| Armors | 13.000 |
| Helmets & Hoods | 12.500 |
| Capes & Back Items | 11.000 |
| Misc. Items | 8.000 |
| Pets | 6.000 |
| Housing | 3.500 |
| Necklaces | 3.000 |
| Grounds | 2.000 |
| Enhancements | 2.000 |
| Classes | 1.000 |

- `items/items.json` (~100MB): database đầy đủ. Mỗi item có `id`, `name_vi`, `category`, `subtype`, `subtype_vi`, `slot`, `level_req`, `rarity`, `rarity_vi`, `fashion_only`, `stats` (power/strength/intelligence/dexterity/endurance/luck), `damage_min/max`, `enhancement_slots`, `source_type` (shop/drop/quest/merge/event/boss_drop), `source_zone`, `price_gold`, `price_premium`, `sellback_gold`, `tradeable`, `seasonal`, `rare_flag`, `tags`, `art_template`, `palette`, `theme_vi`, `description_vi`, `hash`.
- `items/items.csv`: bản bảng gọn. `items/catalog.html`: catalog tìm/lọc offline. `items/generate_items.py`: script sinh lại (seed cố định 20261224, sửa counts trong `CATEGORIES` để đổi quy mô). `items/README-ITEMS.md`: giải thích và giới hạn.
- **Giới hạn phải nói thẳng, không thổi phồng:** 100.000 món là biến thể template + palette (2.520 template art = 72 mẫu × 35 loại con), **không phải 100.000 hình vẽ tay riêng**; 1.000 class mới là khung dữ liệu (chỉ 4 class khởi đầu có skill chi tiết); giá/chỉ số sinh theo công thức cấp + độ hiếm, chưa khóa ngân sách farm, cần playtest cân bằng.
- Cách dùng đúng: **không nạp 100.000 món vào client**. Lọc theo zone/cấp/độ hiếm ở build-time hoặc server, xuất subset cho từng zone (vertical slice hiện dùng 168 món cấp thấp), tải theo nhu cầu. Mở đồ dần theo zone/update, không tung hết một lúc. Đồ legendary/mythic/event cần vẽ tay riêng, không chỉ đổi palette.

## 3. Trạng thái vertical slice hiện tại

File `vertical-slice/binh-minh-gioi-vertical-slice.html` là bản chơi được local 1 người: 4 phòng (Thành Bình Minh, Đồng Cỏ Xương Trắng, Rừng Chiều Tà, Đấu Trường Hiệp Sĩ Xương), 4 class đổi giáp đổi 16 skill, quest diệt 8 lính xương rồi hạ boss (vùng cảnh báo, triệu hồi, phase 2 lửa tím dưới 30% HP), 168 món trích từ catalog cho rơi đồ/cửa hàng/túi/mặc đồ, tiến độ lưu bằng mã xuất/nhập.

Đã kiểm chứng: không lỗi console, mobile không tràn ngang, đổi class đổi thanh skill thật, mua đồ trừ vàng vào túi thật.
Chưa kiểm chứng bằng chơi thật: đánh boss tới phase 2, farm đủ 8 lính xương (mới kiểm qua code/mã lưu).
Phản hồi người dùng sau khi chơi: **UI không ổn**. Art trong game vẽ bằng code, chưa đạt chất painted của ảnh mẫu.

## 4. Nhiệm vụ theo thứ tự ưu tiên

### P0 — Làm lại UI/UX (việc chính)
1. Chụp màn hình bản hiện tại ở desktop và mobile (390×844), tự audit trước khi sửa: thứ bậc thông tin, độ rối của header/panel/thanh skill, kích thước nút chạm, độ đọc chữ trên nền tranh, khoảng trống, căn lề, màu sắc có đúng palette B không.
2. Thiết kế lại HUD theo chuẩn game 2D painted: khung gỗ viền vàng, thanh HP/mana/XP rõ ràng không chiếm màn hình, portrait nhân vật + cấp, quest tracker gọn, thanh skill lớn dễ chạm có icon vẽ tay + hồi chiêu + phím tắt, nút Đổi Class/Túi/Cửa hàng nhất quán một hệ icon.
3. Panel túi/cửa hàng/đổi class: lưới item có icon màu theo palette + độ hiếm viền màu, lọc theo hạng mục, xem trước mặc đồ lên nhân vật, so sánh chỉ số, tìm kiếm. Không để panel che toàn màn hình trên mobile nếu không cần.
4. Màn hình đầu: chọn class + đặt tên nhân vật, hướng dẫn 30 giây đầu (di chuyển, đánh, đổi class) ngay trong game, không cần đọc tài liệu.
5. Mọi chữ tiếng Việt gọn, mượt, tránh lặp ý. Font đọc rõ trên mobile, tương phản đủ trên nền sáng ấm chiều.

### P0 — Nâng đồ họa trong game tiến gần mẫu B
- Nhân vật/quái/boss/map hiện vẽ bằng code còn thô. Chọn một đường và làm tới nơi: (a) cắt part từ concept sheet thành sprite nền trong suốt căn anchor theo thứ tự lớp `back aura → cape → back hair → legs → torso armor → back arm → head → front hair → front arm → weapon → front aura`, rig animation idle/đi/đánh/hurt; hoặc (b) vẽ lại bằng canvas/SVG nhiều lớp shading + rim-light cho gần mẫu. Ghi rõ đường đã chọn và giới hạn còn lại.
- Map 4 phòng theo mẫu 5 lớp parallax, sân đá trống để di chuyển, foreground không che quái/vật tương tác, tránh cảm giác nhân vật trượt trên tranh.
- Hiệu ứng skill, số sát thương, vùng cảnh báo boss phải đọc rõ trên mobile ở chiều cao nhân vật ~180px.

### P1 — Kiểm chứng gameplay còn thiếu
- Chơi thật từ đầu tới cuối: quest 8 lính xương, vào boss, né vùng cảnh báo, phase 2 kích hoạt dưới 30% HP, boss rơi đồ hiếm, chết hồi sinh không mất đồ. Ghi bằng chứng (screenshot/video ngắn/log) cho từng mốc, không chỉ đọc code.
- Cân bằng vòng farm 30 phút: cấp/rank/vàng/nguyên liệu tăng rõ, không lạm phát vàng; khóa ngân sách farm trước khi mở thêm zone.
- Lưu tiến độ tự động (localStorage/IndexedDB) thay mã xuất/nhập thủ công, giữ mã xuất/nhập làm sao lưu.

### P2 — Chỉ khi người dùng yêu cầu
- Online nhiều người cùng phòng (Colyseus theo phòng + PostgreSQL, server quyết định sát thương/rơi đồ/kinh tế), thêm zone/quái/quest, guild/nhà/PvP/chợ người chơi. Không tự mở rộng khi P0 chưa được người dùng duyệt.

## 5. Chuẩn báo cáo và nghiệm thu

- Báo cáo ngắn, tiếng Việt: đã làm gì, bằng chứng kiểm chứng (screenshot desktop + mobile, kết quả chơi thật từng mốc), giới hạn còn lại nói thẳng (sprite gốc vs biến thể palette, phần chưa test).
- Không tuyên bố đạt chuẩn khi chưa có bằng chứng; điểm tự chấm không thay nghiệm thu của người dùng. Người dùng quyết định bằng cách nhìn và chơi thử: gửi bản chơi được + ảnh chụp trước/sau UI để duyệt.
- Mỗi vòng sửa UI gửi kèm 3 ảnh: HUD trong phòng farm, panel túi/cửa hàng, trận boss phase 2 — cả desktop và mobile.
- Giữ nguyên quyết định đã chốt ở mục 1. Nếu muốn đổi hướng (phong cách, online, mức farm), hỏi người dùng trước, kèm mẫu/demo nhỏ để chọn bằng mắt.

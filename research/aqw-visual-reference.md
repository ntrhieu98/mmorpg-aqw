# AQW Wiki Visual Reference & Clean-Room Style Bible (~90% Structural Parity)

> **Phạm vi & Bản quyền**: Tổng hợp từ nguồn công khai (`aq.com`, `aqwwiki.wikidot.com`, `adventurequest.fandom.com`).
> **Không** trích xuất `.swf`, **không** sao chép nguyên bản art/nhân vật/logo có bản quyền của Artix Entertainment.
> Mục tiêu: đạt ~90% **ngôn ngữ thị giác** (tỷ lệ, góc nhìn, nét ink, cel-shading, bố cục map, HUD, nhịp class) bằng thiết kế sạch tự vẽ.

---

## 1. Bảng đối chiếu: Đã kiểm chứng vs Thiết kế Clean-Room

| Trụ cột | AQW gốc (Wiki / nguồn công khai) | Hiện tại trong repo (chưa sát) | Mục tiêu Clean-Room mới |
|---|---|---|---|
| **Tỷ lệ nhân vật** | ~**6–6.5 đầu**, vai/pauldron/vũ khí/áo choàng phóng đại (tổng hợp cộng đồng, cần đo thêm nếu muốn chính xác tuyệt đối) | ~4.6 đầu, khối vuông trực diện ([hero_base.png](../apps/client/public/assets/spine/hero_base.png)) | **6.0 đầu**, thân trên chữ V thon eo, boot cao ôm chân, giáp vai & vũ khí phóng đại 1.2–1.4× thân |
| **Góc nhìn & tư thế** | **3/4 heroic view**, tay/chân trước-sau so le, đứng hơi nghiêng đối mặt phải | Phẳng trực diện đối xứng như robot xếp hình | Nghiêng **3/4 facing right**; vai sau khuất nhẹ sau ngực, mũi boot trước/sau tạo chiều sâu |
| **Nét vẽ (Linework)** | Flash vector sạch, viền ngoài đậm tối nổi bật trên nền, nét chi tiết trong mảnh hơn | Outline đồng đều 5–6.5px thô cứng cho cả trong lẫn ngoài | Calligraphic ink `#120f1c`: viền ngoài **3.5–4.5px**, nếp giáp/vải bên trong **1.2–2.0px**, đầu nét vuốt nhọn |
| **Tô màu (Shading)** | **Hard-edged cel shading** (2–3 mảng màu cắt dứt khoát, không gradient nhòe); đồ mới thêm glow chọn lọc | 3 cục xám phẳng đơn giản, màu mask chroma-key dễ pha vàng/hồng ở mép | Cel shading 3 bậc sắc nét (Base + Core Shadow lạnh hơn ~15° + Specular wedge cứng); mask **ID nearest-neighbor** không anti-alias |
| **Rig & Paper-Doll** | MovieClip phân lớp: Cape → Back Hair → Offhand → Back Arm → Legs → Torso → Front Arm/Weapon → Head/Helm | 1 bone rigid/chi, không khuỷu/gối, không IK, 3 set giáp | 2-bone arm/leg (khuỷu + gối), 3-bone cape, 2-bone hair, IK foot plant, Body Type A/B khác silhouette thật |
| **Bố cục Town Hub** | Battleon: trung tâm quảng trường có giếng/đài phun nước, tháp cao phía bắc, Quán trọ (Inn) 1 bên, Lò rèn (Forge) bên kia, các nhà phép/bank/pet nối tiếp (đã kiểm chứng: `aqwwiki.wikidot.com`) | 2 nhà phẳng đối xứng + đài phun nước hình thang trên lưới gạch phẳng | `citadel-hub`: bất đối xứng — tháp canh xa phía sau, quán trọ gỗ-đá góc trái, đài phun nước tượng hiệp sĩ hơi lệch tâm, lò rèn lửa đỏ góc phải, bank/cổng phía sau |
| **Nền 5 Biome** | Greenguard (rừng xanh ấm, slime/frogzard/boar), Swordhaven (thành xanh dương–vàng–trắng), Shadowfall (đen–tím–đỏ gothic, xương/bóng tối), Lair (hang núi lửa cam–đỏ–xám đá, rồng/draconian) (đã kiểm chứng: `aqwwiki.wikidot.com`) | Lặp 4–5 cây tròn/cột đá y hệt nhau, 1 map dùng chung 1 ảnh nền cho mọi cell | **Mỗi cell 1 backdrop riêng**; nền xa low-contrast bỏ viền đen dày; mặt đất có **perspective thu nhỏ** về đường chân trời; prop bất đối xứng |
| **4 Starter Class Archetypes** | Warrior (Default Sword / giáp đấu sĩ), Mage (Default Staff / áo choàng phép), Rogue (Default Dagger / giáp nhẹ tốc độ), Healer (Default Staff / áo choàng sáng) (đã kiểm chứng: `aqwwiki.wikidot.com`) | 3 visual set chia cho 6 class, thiếu offhand set Dreadlord | Ít nhất **4–6 silhouette riêng biệt** rõ ràng ngay từ xa (Vanguard, Arcanist, Shadowblade, Luminar + Templar, Soulbinder) |
| **Stage & HUD** | Stage gốc **960×550**; khung Portrait góc trên-trái (avatar, tên, Lv, class/rank, HP đỏ, MP xanh); Action Bar đáy (slot 1 auto + 2–5 skill + potion + nút Rest); thanh XP/CP (đã kiểm chứng: `aq.com`) | UI dark-slate SaaS, ô skill chỉ ghi chữ, portrait là sao xoay SVG | Khung **gothic-gold bevel metallic** (9-slice), headshot render thật từ rig nhân vật, icon skill minh hoạ vẽ riêng, thanh **XP tím + CP vàng** chạy sát đáy màn hình |

---

## 2. Quy chuẩn Production để chuyển Concept → Asset chạy thật

1. **Bước duyệt Style Target**: So sánh 3 ảnh target tại `docs/concepts/` ở đúng kích thước hiển thị trong game (`~140–170px` cho hero trên stage `1280×720`) trước khi vẽ bộ 20 slot parts.
2. **Tách part chuẩn Paper-Doll (sau khi duyệt target)**:
   - Không cắt thẳng từ 1 ảnh full-body bằng tool tự động rồi gắn khớp — phải vẽ phần bị che (vùng vai dưới áo giáp, mặt sau đùi, cổ dưới cằm) để khi xoay tay/chân không hở lỗ.
   - Pivot chuẩn: vai (tâm cầu), khuỷu tay, cổ tay/chuôi vũ khí, hông, đầu gối, mắt cá chân, cổ.
   - Export từng bộ: `diffuse.png` (greyscale-calibrated hoặc màu gốc sạch) + `mask_id.png` (nearest-neighbor, **tắt anti-aliasing**) + `atlas` có `extrudePx: 4`.
3. **Nền Map tách lớp Parallax**:
   - `L0` (sky): opaque gradient + mây vẽ tay (không viền đen).
   - `L1` (far landmark/mountains): alpha, màu nhạt pha không khí xa, không viền đen đậm.
   - `L2` (mid buildings/trees/props): alpha, viền mảnh `#1b1629`, tạo kể chuyện bất đối xứng.
   - `L3` (walkable lane): dải **30–34% đáy**, có perspective lát đá/đường đất, ít chi tiết vụn tương phản cao để nhân vật + target ring + telegraph bật rõ.
   - `L4` (foreground occlusion/light): rìa lá cây/cột góc màn hình + light shaft additive.

---

## Tóm tắt 5 dòng

- **What**: Đặc tả thị giác clean-room bám ~90% ngữ pháp đồ hoạ AQW gốc (tỷ lệ 6 đầu, góc 3/4, Flash inked cel-shading, bố cục Battleon/4 biome, HUD 960×550).
- **Why**: Sửa đúng lỗi gốc khiến bản hiện tại giống hình học cơ bản (4.6 đầu đối xứng, nền lặp cột/cây, 1 map chung 1 nền, UI chữ thuần).
- **Trade-off**: Công sản xuất art/rig cao hơn nhiều so với SVG sinh bằng code, đổi lại nhận diện thị giác gần AQW thật và giữ nguyên pipeline PixiJS v8 + Spine 4.3.
- **Khi nào không dùng**: Không áp dụng nếu dự án không có nguồn vẽ/clean-up part thủ công hoặc muốn sao chép nguyên bản art của Artix (vi phạm bản quyền/ToS).
- **Nguồn**: Đã kiểm chứng từ `aq.com`, `aqwwiki.wikidot.com` (Battleon, 4 starter classes, Greenguard/Swordhaven/Shadowfall/Lair), `adventurequest.fandom.com`; tỷ lệ chính xác 6–6.5 đầu và chi tiết line weight = tổng hợp cộng đồng, cần đối chiếu trực quan thêm khi chốt style board.

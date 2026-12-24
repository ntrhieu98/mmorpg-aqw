# Engineering Notes — Realm of Aethelore (PixiJS v8 + Authoritative Node WS)

## Kiến trúc & Bài học rút ra

1. **PixiJS v8 khớp tự nhiên với DisplayList paper-doll của AQW**:
   - Tổ chức mỗi nhân vật thành cây `Container` có pivot theo khớp (`capePivot`, `backArmPivot`, `leftLegPivot`, `rightLegPivot`, `torsoPivot`, `frontArmPivot`, `headPivot`) cho phép đổi `weapon / armor / helm / cape` realtime ngay khi mua ở Shop hoặc nhặt Drop mà không cần render hàng trăm sprite sheet tổ hợp.
   - `entitiesLayer.sortableChildren = true` kết hợp `zIndex = ry` xử lý depth-sort 2.5D tự động.
   - Chú ý PixiJS v8: chỉ `Container` mới nhận `addChild`; API `Graphics` là shape-first (`.roundRect(...).fill(...).stroke(...)`); và `Assets.load()` phải chạy trước khi dựng `Sprite`.

2. **Hybrid Art Pipeline (Painted 2D Backdrops + Inked Vector Rigs)**:
   - Khoá 1 seed backdrop (`valorhold_square.jpg`) trước, duyệt góc nhìn orthographic + dải đi bộ phẳng 30% đáy màn hình, rồi sinh 5 nền còn lại cùng reference giúp 6 cảnh giữ nguyên cùng nét ink + cel-shading.
   - Rút kinh nghiệm từ ảnh playtest pass 1:
     - **Bug phát hiện bằng mắt**: `PaperDollActor` bỏ qua `npc.look.classId` nên Archmage Lyra mặc nhầm giáp đỏ Warrior → đã sửa sang truyền `resolvedClass` để Lyra mặc áo choàng xanh Mage + gậy Starlight Staff.
     - **Tỷ lệ & căn chỉnh landmark**: Đưa 4 NPC về đúng vị trí kiến trúc của `valorhold_square.jpg` (Sir Aldric trước quán trọ, Pip & Lyra hai bên đài phun nước, Bram trước lò rèn) và đẩy hero spawn ra `y = 482` để nameplate không bao giờ chồng nhau.
     - **HUD wrapping & staging**: Cố định `white-space: nowrap` cho `.room-pill` và `.target-badge`, hạ `#modal-panel` xuống `top: 90px` khỏi khung Portrait, và đổi `startPad: 'Left'` cho 3 map chiến đấu để hero luôn vào bên trái đối mặt quái bên phải đúng chất AQW.

3. **Cân bằng RPG kiểm bằng script (`server/balance.js`)**:
   - Kiểm tra đối xứng `equip` → `unequip` trên toàn bộ item × 4 class đảm bảo modifier stack không rò rỉ stat và không hồi đầy HP khi đổi đồ.
   - Phát hiện ban đầu boss cuối **Ignis the Red Dragon** (`3800 HP`) bị hạ chỉ trong 15 auto-hit ở Lv 15 → nâng lên `6400 HP` (24–30 auto-hit, đạt chuẩn boss 25–60 hit).

4. **Server authoritative & Cell AoI**:
   - Tách `tick` 10 Hz (broadcast chỉ trong từng `Cell`) và `self` private packet; client bù lệch đồng hồ qua `serverOffsetMs` cho đếm ngược cooldown/GCD.
   - `pnpm` v12 đọc quyền build script từ `pnpm-workspace.yaml` (`allowBuilds: { esbuild: true }`) thay vì field `pnpm` trong `package.json`.

## Giới hạn hiện tại (Cố tình cắt theo YAGNI)

- Chưa có database/persistence (refresh tạo session mới; tên hero lưu `localStorage`).
- Chưa có tài khoản/auth, PvP, guild, hay rate-limit anti-cheat production.
- `server/ws.js` là RFC 6455 zero-dep gọn cho local demo (bỏ qua fragmented frames, TLS, compression).
- Âm thanh Web Audio đã nối bus `Master → SFX / UI` và kiểm tra khởi tạo không lỗi trên Chrome headless; chất lượng mix thực tế trên loa/tai nghe cần nghe trực tiếp khi chơi.

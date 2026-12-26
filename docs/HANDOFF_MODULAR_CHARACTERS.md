# Handoff: nhân vật ghép theo từng món đồ (modular character)

> **Tài liệu thiết kế cũ, chỉ để tham khảo.** Phần này đã có code. Quyết định hiện hành nằm ở ADR 0004 và 0005 trong `docs/adr/`; việc còn lại nằm ở GitHub Issues.

Ngày: 2026-12-24. Trạng thái lúc viết: **tạm dừng, chưa viết code**. Đây là bản thiết kế đề xuất, chưa phải quyết định đã duyệt.

## 1. Tóm tắt

- **Vấn đề:** mỗi bộ trang bị hiện là một ảnh vẽ cả người. Đổi helm, cape hay weapon không làm nhân vật trông khác đi. Thêm món mới gần như phải vẽ lại cả người.
- **Hướng đề xuất:** mọi nhân vật dùng chung một skeleton và một tư thế chuẩn. Mỗi món đồ là một file ảnh riêng, gắn vào skeleton theo slot.
- **Tiết kiệm art:** vẽ ít hình dáng, tạo nhiều biến thể bằng màu và hoa văn. Đồ hiếm và Legend mới có hình riêng.
- **Bước đầu:** pilot 2 weapon, 2 helm, 2 cape, 2 armor thay lẫn nhau được, mỗi món có thêm một biến thể màu.
- **Việc của DevNTH trước khi code:** chốt mục 8 và chuẩn bị ảnh theo mục 5.

## 2. AQW tổ chức phần này như thế nào

Chỉ dùng trang công khai. Không tải hay decompile `.swf`, không lấy ảnh. Phần "suy ra" là suy luận, không phải điều AQW công bố.

| Quan sát | Suy ra cho game này |
|---|---|
| [Trang nhân vật](https://account.aq.com/CharPage) nhận một danh sách field phẳng. Armor/class, weapon, cape và helm đều có `File`, `Link` và tên. Hair có file riêng, chia theo gender. | Mỗi món là một file cộng một tên để gắn. Ngoại hình chỉ là danh sách id nhỏ. |
| Có sáu field màu: hair, skin, eye, base, trim, accessory. | Trùng với `HeroColors` hiện có, giữ nguyên. |
| Có nhóm field `strCust...` riêng cho đồ cosmetic. | Tách món cho stats khỏi món để hiển thị. |
| [Bài về cosmetic](https://www.artix.com/posts/aqw-3nov22-cosmeticloadouts): cosmetic chỉ áp dụng cho weapon, armor, helmet, cape. PvP hiện đồ thật. | Bốn slot này là phạm vi đủ dùng. |
| [Bài về chuyển armor sang Infinity](https://aq2d.com/posts/armor_conversion_test): khoảng 16.600 bản armor (8.300 × 2 vì có bản nam và nữ), hơn 1.000.000 file khi tách mảnh. Import từng ảnh kèm pivot rất chậm, RAM trên 90%. | Tránh vẽ hai bản theo gender. Gộp các mảnh của một món vào một atlas. Pivot nằm ở skeleton chung, không khai báo lại ở từng ảnh. |

Tham khảo kỹ thuật tương tự: [Toca Boca](https://unity.com/blog/how-toca-boca-built-a-high-performance-scalable-rendering-backend) dùng 17 skinned mesh cho avatar, chung một skeleton.

**Không tìm thấy nguồn công khai:** danh sách mảnh chính xác, cách chia sẻ animation, luật helm che tóc, kích thước texture, template cho artist.

## 3. Hiện trạng code

| Chỗ | Đang làm gì |
|---|---|
| `packages/shared/src/data/preview-catalog.ts:599` `gearSetForAppearance` | Chọn cả bộ theo armor, không có thì theo weapon. Đây là lý do helm, cape, weapon không hiện riêng. |
| cùng file, `PREVIEW_ITEMS` | Đã có `slotAttachments`, `hideHairFront/Back`, `recolorable`, nhưng client chưa đọc `slotAttachments` và `hideHair*`. |
| `apps/client/src/spine/paperdoll-rig.ts:47` `loadHeroAssetBundle` | Tải ảnh và mask của tất cả các bộ ngay khi vào game. |
| cùng file, `:156` `applyAppearance` | Bake màu ra một texture cho mỗi hero. Có rig thì dùng `SkeletalHero`, không thì dùng ảnh phẳng. |
| `apps/client/src/spine/skeletal-hero.ts:20` | Một mesh và một texture cho mỗi hero, nhiều hero dùng chung draw call. |
| `apps/client/src/spine/skeleton.ts:112` `buildMesh` | Ghép các layer từ **một** ảnh nguồn. |
| `apps/client/src/spine/rigs/vanguard-rig.ts` | Rig duy nhất hiện có: 18 bone, 14 layer. Đầu, thân và hông đang là một layer. |
| `apps/client/src/spine/humanoid-animations.ts:25` | `HUMANOID_CLIPS`, dùng lại được cho skeleton chung. |
| `apps/client/src/spine/recolor-shader.ts` | Mask: R base, G trim, B accessory, R+G hair, R+B skin, G+B eye, đen là giữ màu gốc. |
| `packages/shared/src/schemas/appearance.ts` | `CANONICAL_SLOTS` (20 slot, từ sau ra trước), `HeroAppearanceSchema`. |
| `apps/server/src/rooms/ZoneRoom.ts` `handleEquipItem` | Đã đồng bộ id của từng slot cho người chơi khác. |
| `apps/client/src/ui/hud/HeroFrame.tsx:24` | Chân dung lấy theo cả bộ. |

Nơi dùng rig: `apps/client/src/engine/world-scene.ts` và `preview-scene.ts`.

Rig Vanguard được cắt từ ảnh đã vẽ liền, nên phần bị che không có hình. Khung và clip dùng lại được, còn art thì cần vẽ lại theo lớp.

`apps/client/public/assets/spine/hero_base.*` là bản cũ, client không dùng.

**Dung lượng:** 8 ảnh hero PNG 1.736 KB. Chuyển WebP lossless còn 1.172 KB, WebP q90 còn 460 KB (chưa so chất lượng bằng mắt).

## 4. Thiết kế đề xuất

### 4.1 Skeleton và layer

- Một skeleton `humanoid`, lấy 18 bone của Vanguard làm gốc và thêm `head` tách khỏi `torso` ở phần layer.
- Thêm socket: `weaponMain` theo `forearmL`, `weaponOff` theo `shieldArm`, `helm` theo `head`, `cape` theo `capeA`. Xác nhận lại tay cầm vũ khí khi vẽ template.
- Thứ tự vẽ theo `CANONICAL_SLOTS`. Item không tự đổi thứ tự.
- Body type A/B: giữ cách scale hiện tại trong pilot, không vẽ hai bản armor.

### 4.2 Dữ liệu cho mỗi món

Phác thảo, chưa phải API cuối:

```ts
interface ItemVisualDef {
  id: string;                 // e.g. 'helm_oakwarden'
  slot: 'armor' | 'helm' | 'cape' | 'weapon' | 'hair';
  atlas: string;              // one diffuse + one mask per item
  parts: Array<{
    slot: CanonicalSlot;      // draw order
    bone: string;             // bone or socket on the shared skeleton
    src: [x: number, y: number, w: number, h: number];
    at: [x: number, y: number]; // position in the standard pose
  }>;
  hideHairFront?: boolean;
  hideHairBack?: boolean;
  variantOf?: string;         // same shapes, other colours or pattern
}
```

Nên mở rộng `ItemVisualSchema` và `slotAttachments` sẵn có, không tạo hệ thứ hai.

### 4.3 Luật hiển thị

- `showHelm = false`: hiện lại tóc đầy đủ. `showCape = false`: bỏ layer cape.
- Helm kín che cả tóc trước và sau. Mũ hở chỉ che tóc trước. Luật nằm ở item, không viết riêng trong code.
- Thiếu file hoặc id lạ: dùng món mặc định của slot đó, không làm mất cả nhân vật.
- Weapon hai tay và off-hand: để sau pilot.

### 4.4 Hiệu năng và tải

- Khi đổi đồ, bake các món đang mặc vào một texture cho mỗi hero. Khi chạy vẫn giữ một mesh và một texture như hiện nay.
- Hero cùng đồ và cùng màu dùng chung texture bằng key gồm id các món và màu.
- Chỉ tải món đang hiện trên màn hình. Bỏ texture khi không còn hero nào dùng.
- Ảnh màu dùng WebP. Mask bắt buộc lossless và lấy mẫu `nearest`.

### 4.5 Phần không cần đổi

- Server và giao thức mạng: id từng slot đã được đồng bộ.
- Database: không cần migration cho pilot.
- Cosmetic slot kiểu AQW là tính năng khác, sẽ cần thêm dữ liệu lưu.

## 5. Yêu cầu cho ảnh

1. Một template chung: cùng canvas, tư thế, tỉ lệ, hướng nhìn 3/4 sang phải. Vẽ và duyệt template trước mọi món khác.
2. Mỗi mảnh là một layer nền trong suốt, giữ đúng vị trí trên template.
3. Vẽ đủ phần bị che, nhất là khớp vai, khuỷu, hông, gối, và phần thân sau cape hoặc tay.
4. Thân, đầu, tóc trước, tóc sau là các layer riêng, không dính vào armor hay helm.
5. Mỗi món có mask cùng kích thước, màu theo bảng ở mục 3, viền không khử răng cưa.
6. Kích thước tham khảo trong `docs/specs/ASSET_SCHEMA.md`: mảnh armor 512×512, weapon 512×1024 với pivot ở chuôi.
7. Art phải là bản gốc hoặc có license. Không dùng ảnh, tên, nhân vật của AQW.

Công cụ tạo ảnh thường không giữ đúng tư thế giữa các lần tạo. Nên kiểm tra từng ảnh bằng cách đặt chồng lên template.

## 6. Các bước làm

| Bước | Việc | Xong khi |
|---|---|---|
| 0 | Chốt mục 8, duyệt template | Có một thân trần trong tư thế chuẩn, đủ layer |
| 1 | Skeleton chung, `buildMesh` nhận nhiều nguồn ảnh | Thân trần chạy đủ các clip, không hở khớp |
| 2 | Weapon | 2 weapon đổi qua lại trên cùng thân, đúng tay khi đánh |
| 3 | Helm và tóc | 2 helm đúng luật che tóc, bật/tắt `showHelm` đúng |
| 4 | Cape | 2 cape đung đưa theo bone, bật/tắt `showCape` đúng |
| 5 | Armor | Đủ 16 tổ hợp của pilot (2×2×2×2) hiện đúng |
| 6 | Tải theo món, cache, chân dung | Không tải món không ai mặc; `HeroFrame` khớp đồ đang mặc |
| 7 | Chuyển dần 8 bộ cũ | Xóa được `gearSetForAppearance` và ảnh cả người |

Trong lúc chuyển, bộ chưa có layer vẫn vẽ bằng ảnh cả người như cũ.

## 7. Kiểm tra

- **Dữ liệu:** mỗi item có file tồn tại; `bone` và `slot` hợp lệ; `src` nằm trong atlas; mask cùng kích thước.
- **Logic:** test cho luật che tóc, `showHelm`, `showCape`, món thiếu file, key của cache.
- **Skeleton:** giữ `apps/client/src/spine/skeleton.check.ts`, thêm skeleton chung.
- **Test sẽ phải sửa:** `packages/shared/src/data/catalog.test.ts:67` đang dựa vào `gearSetForAppearance`.
- **Bằng mắt:** chụp 16 tổ hợp ở idle, chạy, đánh; xem trên desktop và cỡ 390×844.
- **Hiệu năng:** đo cảnh đông người trước và sau. Mục tiêu là không tăng draw call mỗi hero và không chậm hơn bản hiện tại.

## 8. Cần chốt trước khi làm

1. Thay hai quyết định cũ: "armor quyết định cả ngoại hình" và "mỗi class một rig riêng". Đề xuất: thay bằng skeleton chung.
2. Một thân dùng chung cho body type A/B hay hai thân. Đề xuất: một thân trong pilot.
3. Chất lượng WebP cho ảnh màu. Đề xuất: so q90 với PNG bằng mắt rồi chọn.
4. Có làm cosmetic slot không. Đề xuất: để sau.

## 9. Các việc khác đang dang dở

- **Khu Oakwood** đã nằm trong project: 8 quest chính, 3 quest phụ, 3 NPC, boss hai giai đoạn, bộ Oakwarden, HUD mới.
- **Kiểm tra cuối (2026-12-24):** type check, build client và load test đều qua. Test: shared 226, server 112, db 54 qua; 58 test Postgres bị bỏ qua vì chưa có database test.
- **Art tạm:** bộ Oakwarden đang mượn hình Gravebound; ba NPC mới dùng hình vẽ bằng code; Glade và khu boss dùng chung nền Oakwood cũ.
- **Hai ảnh chưa có trong `docs/concepts`:** `target_oakwood_glade.png` và `target_npc_maren.png`.
- **Giới hạn đã thấy:** thời lượng ước tính 20–35 phút, thấp hơn mục tiêu 60–90. Trên màn 390×844 cảnh bị kéo dọc. Chữ chat mờ trên nền sáng. Một số class đứng yên trong vòng đỏ của boss vẫn sống.
- **Chưa làm:** âm thanh; khoảng 300 item mới (cần kế hoạch riêng).
- **Trước khi merge:** chạy test Postgres trên database test trống và chạy `/security-review`, vì thay đổi có chạm phần thưởng và lưu nhân vật.

```powershell
$env:TEST_DATABASE_URL='postgres://USER:PASS@127.0.0.1:5432/TEN_DB_TEST'
pnpm --filter @aethelore/db test
```

# AdventureQuest Worlds (AQW) — research cho clean-room clone

> Phạm vi: chỉ dùng nguồn công khai (aq.com design notes, AQW wiki, fandom, reddit).
> **Không** decompile client, **không** dùng asset/code của Artix. ToS của AQW cấm reverse engineer client và private server; demo chỉ mô phỏng *cơ chế gameplay* bằng code + art tự viết.
> REA không dùng ở bước này: không có artifact local, và user chọn hướng clean-room.

## 1. Tech stack gốc

| Thành phần | Mô tả | Trạng thái |
|---|---|---|
| Client | ActionScript 3 / Flash `.swf`, chạy qua Artix Games Launcher (Harman AIR) sau khi Flash bị khai tử | Đã kiểm chứng (nhiều nguồn: artix.com, reddit, github loader) |
| Server | SmartFoxServer (room/zone, user session, extension message `xt`) | Đã kiểm chứng ở mức "dùng SFS"; chi tiết wire format = **suy đoán** từ cộng đồng, không verify |
| Mô hình | Server authoritative: client gửi intent (move, skill), server tính damage/drop | Suy luận từ hành vi (drop/XP do server quyết) |

## 2. World model: Map → Instance → Cell → Pad

- **Map**: một khu vực (`battleon`, `lair`...). `/join battleon` → server chọn instance còn chỗ.
- **Instance (room)**: bản sao map với cap người chơi (~6–20 tuỳ map). Đầy thì overflow sang `-002`, `-003`. `/join battleon-99` ép vào instance cụ thể. (Đã kiểm chứng: aq.com, blog guide)
- **Cell**: "màn hình" con trong map (`Enter`, `r2`, `Boss`). Chỉ thấy player/quái cùng cell → cell chính là **Area of Interest (AoI)** cho broadcast.
- **Pad**: điểm spawn trong cell (`Left`, `Right`, `Top`, `Bottom`, `Center`). Đi qua cửa phải của cell A → xuất hiện ở pad `Left` của cell B.

**System design takeaway**: AoI theo cell rời rạc rẻ hơn rất nhiều so với spatial grid liên tục. Broadcast O(players_in_cell) thay vì O(players_in_room).

## 3. Combat (realtime, tab-target)

| Cơ chế | Giá trị/ghi chú | Trạng thái |
|---|---|---|
| Action bar | Slot 1 = auto attack, slot 2–5 = skill; phím 1–5 | Đã kiểm chứng |
| Auto attack | Lặp liên tục khi có target, ~2s/lần | Đã kiểm chứng (giá trị 2s: nguồn tổng hợp, chưa verify chính thức) |
| Auto-target | Dùng skill không chọn target → snap vào quái gần nhất | Đã kiểm chứng |
| Mana | Max 100 cho mọi class; cách hồi mana tuỳ class model (warrior: hồi khi auto/crit; caster: khi đánh/bị đánh) | Đã kiểm chứng |
| Cooldown | Mỗi skill có CD riêng + **Global Cooldown** ngắn sau mỗi skill | Đã kiểm chứng (độ dài GCD chưa rõ) |
| Haste | Giảm CD + tăng tốc auto, cap 50% | Đã kiểm chứng (reddit, wiki) |
| Crit | Mặc định x1.5 damage; LUK tăng crit chance | Đã kiểm chứng |
| Rest | Ngoài combat, bấm tim → hồi HP/MP nhanh | Đã kiểm chứng |
| Quái | Đứng yên tại chỗ, player đi tới đánh; aggro khi bị đánh | Quan sát gameplay phổ biến, chưa có nguồn chính thức |

## 4. Progression

- **Level** (XP) và **Class Rank 1–10** (Class Points, chỉ nhận cho class đang mặc).
- Rank 2–5 mở dần skill active; rank 4 mở passive; một số class có passive rank 10.
- Stats: STR (phys dmg, crit cho melee), INT (magic dmg), END (HP), DEX (hit/dodge), WIS (dodge, crit caster), LUK (crit chance + crit dmg).
- Enhancement (Fighter/Wizard/Thief/Lucky...) phân phối stat lên gear.
- **Drop**: quái chết → roll drop table **riêng từng player**; item hiện popup Accept/Decline. Rate từ 100% đến <0.1%.
- **Quest**: Accept → kill X / collect Y (quest item chỉ drop khi quest active) → Turn In → XP/gold/rep.
- **Reputation** rank 1–10 theo faction, mở shop.

## 5. Map sang bản dựng sạch tại root

| AQW | Realm of Aethelore (root repo) |
|---|---|
| SmartFoxServer + AS3 Flash DisplayList | Node `http` + RFC 6455 WebSocket (`server/`) + **PixiJS v8** WebGL (`src/`) + 6 nền 2D cel-shaded (`public/assets/backgrounds/`) |
| Map/instance/cell/pad | 4 vùng (`valorhold`, `greenguard`, `shadowcrypt`, `dragonspire`), instance cap 6, 11 cell, pad Left/Right/Center |
| Combat | Auto + 4 skill/class, mana 100, CD + GCD, haste (cap 50%), crit x1.55, dodge, combo (Frozen Blood + Fireball, Venom + Opportunity) |
| Class | Đủ 4 starter classes: Warrior, Mage, Rogue, Healer; rank 1–10 (passive rank 4) |
| Drop/Quest/NPC/Shop | 4 NPC trong town + Waystone, Shop đổi ngoại hình paper-doll realtime, Drop popup Accept/Decline, 4 quest theo vùng |
| Không làm | Persistence (DB), auth, PvP, reputation shop riêng, anti-cheat nâng cao, asset gốc của Artix |

> Xem phân tích artifact chi tiết (paper-doll layer order, UI 960×550, kit 4 class, trade-off PixiJS v8 vs Phaser 4) tại [aqw-artifacts.md](./aqw-artifacts.md).

## Tóm tắt 5 dòng

- **What**: AQW là MMORPG 2D side-view; world chia Map → Instance (cap người) → Cell (AoI) → Pad; combat realtime tab-target auto + 4 skill.
- **Why**: Instance + cell giữ mỗi broadcast group nhỏ (≤ vài chục người), server authoritative đơn giản, chạy được trên SmartFoxServer từ 2008.
- **Trade-off**: Cell rời rạc = rẻ + dễ shard, nhưng thế giới cảm giác "rời rạc", không có open world liên tục; instance cap làm tách cộng đồng.
- **Khi nào không dùng**: game cần open world liên tục, physics/hitbox chính xác, hoặc PvP cạnh tranh cần lag compensation — khi đó cần spatial grid + client prediction.
- **Nguồn**: aq.com (design notes, stats guide), adventurequest.fandom.com, aqwwiki.wikidot.com, reddit r/AQW, artix.com (launcher/AIR); chi tiết wire protocol SFS = suy đoán cộng đồng, chưa kiểm chứng.

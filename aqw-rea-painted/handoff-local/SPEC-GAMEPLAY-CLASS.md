# Spec gameplay & class — Game REA cảm hứng AQW, phong cách B painted ấm chiều
## Bản thảo 24/12/2026 — chờ duyệt, chưa build

> Nguyên tắc gốc: học cơ chế công khai của AdventureQuest Worlds (aq.com): 2D side-view theo phòng, đổi class bằng bộ giáp, farm quái/quest lấy đồ và thời trang, ra zone mới theo đợt. Art, tên, lore, class, quái đều gốc; không dùng asset/code/tên của AQW.
> Chuẩn hình ảnh: xem `CHUAN-PHONG-CACH-B-PAINTED.md` và các ảnh mẫu cùng thư mục (nhân vật tách lớp, animation, boss đã duyệt, map phòng 5 lớp parallax).

## 1. Trụ cột thiết kế
1. **Đổi class trong 1 chạm**: nhân vật không khóa nghề; mặc bộ giáp class nào thì dùng skill class đó.
2. **Thời trang là phần thưởng chính**: sức mạnh tăng vừa phải, đẹp và hiếm mới là thứ người chơi khoe.
3. **Phòng nhỏ, nội dung dày**: mỗi phòng là một tranh painted, đi qua lại nhanh, quái/quest/NPC rõ ràng.
4. **Chơi cùng nhau dễ**: vào cùng phòng là thấy nhau, đánh chung quái, không cần lập đội phức tạp ở nội dung thường.
5. **Ra nội dung theo đợt nhỏ**: một zone mới gồm vài phòng, một boss, một bộ giáp và vài món thời trang là đủ một đợt cập nhật.

## 2. Vòng lặp chính
Vào game → chọn zone/phòng → nhận quest từ NPC → đánh quái/boss trong phòng → nhận vàng, kinh nghiệm, nguyên liệu và đồ rơi → mua/rèn giáp class, vũ khí, thời trang → mở zone và class cao hơn → farm bộ hiếm, đánh boss khó, khoe tạo hình ở phòng thành phố.

## 3. Thế giới theo phòng
- Mỗi **zone** gồm 5–10 **phòng** nối nhau bằng cổng/mũi tên ở hai đầu; lệnh nhảy nhanh kiểu `/join ten-zone` để tới thẳng phòng.
- Phòng thành phố: NPC bán hàng, rèn, ngân hàng/kho, bảng quest, chỗ người chơi tụ tập khoe đồ; không có quái.
- Phòng farm: 3–6 quái hồi sinh theo nhịp, phù hợp đánh một mình hoặc nhóm nhỏ.
- Phòng boss: một boss chính, có thể kèm quái triệu hồi; vào phòng là thấy thanh HP boss và vùng cảnh báo chiêu.
- Mỗi phòng tối đa khoảng 20 người chơi để giữ đọc rõ hình và hiệu năng; đầy thì tự tách sang bản sao phòng (instance) khác.
- Map painted 5 lớp parallax theo chuẩn B; vùng đi lại là dải sân ở phần ba dưới màn hình, nhân vật di chuyển ngang và tiến/lùi nhẹ theo chiều sâu (Y-sorting theo vị trí đứng).

## 4. Điều khiển và chiến đấu
- Di chuyển: click/chạm vào điểm đến, hoặc phím A/D và mũi tên; mobile dùng chạm và nút skill lớn.
- Chọn mục tiêu bằng click/chạm vào quái; đánh thường tự lặp khi đã khóa mục tiêu và đủ tầm.
- Thanh skill 5 ô: đánh thường + 4 skill class (phím 1–4), mỗi skill có hồi chiêu và tốn mana/năng lượng riêng của class.
- Chiến đấu thời gian thực, không theo lượt. Quái có tầm đánh, tốc độ và chiêu riêng; boss có khung lấy đà (telegraph) và vùng cảnh báo dưới đất trước chiêu mạnh để người chơi né bằng cách di chuyển khỏi vùng.
- Chết: hồi sinh tại đầu phòng sau vài giây, mất một phần nhỏ vàng hoặc chờ lâu hơn nếu chết liên tục; không mất đồ.
- Chống lạm phát và farm vô hạn: quái thường cho vàng/kinh nghiệm giảm dần khi chênh lệch cấp quá lớn; đồ hiếm khóa theo tỉ lệ rơi và giới hạn đổi thưởng mỗi ngày ở nội dung lặp.

## 5. Hệ class — giáp là class
### 5.1 Quy tắc chung
- Mỗi class gắn với một **bộ giáp class**; mặc vào là đổi toàn bộ 4 skill, chỉ số nền và tạo hình giáp/cape.
- Cấp nhân vật dùng chung; mỗi class có **hạng class (rank 1–10)** riêng, tăng khi dùng class đó đánh quái/quest. Rank mở dần skill 2, 3, 4 và nội tại.
- Đổi class tự do ngoài chiến đấu; trong lúc đánh boss chỉ đổi khi rời phòng hoặc hết lượt.
- Vũ khí, mũ, cape thời trang, pet, aura tách khỏi giáp class: mặc đẹp không làm mất skill, và đồ thời trang không cộng sức mạnh trực tiếp.
- Mỗi class phải khác nhau ở nhịp chơi, không chỉ khác màu hiệu ứng: một class đánh lan farm nhanh, một class đơn mục tiêu giết boss, một class hồi phục/hỗ trợ đội, một class né tránh/đánh nhanh.

### 5.2 Bốn class khởi đầu (tên gốc, chờ duyệt)
| Class | Vai trò | Đánh thường | Skill 1 | Skill 2 | Skill 3 | Skill 4 |
|---|---|---|---|---|---|---|
| Kiếm Sĩ Bình Minh | Cận chiến cân bằng | Chém kiếm | Kiếm khí ngang | Vũ kiếm xoáy (lan quanh người) | Nhảy bổ nứt đất (choáng ngắn) | Mưa kiếm ánh sáng (tuyệt kỹ) |
| Pháp Sư Hỏa Diễm | Pháp thuật lan | Cầu lửa | Hỏa tiễn | Vòng lửa dưới đất | Mưa thiên thạch | Phượng hoàng lửa |
| Tu Sĩ Ánh Sáng | Hồi phục/hỗ trợ | Ánh sáng thánh | Hồi máu đồng đội thấp nhất | Khiên sáng | Xua tan debuff + hồi mana | Hồi sinh đồng đội trong phòng |
| Thích Khách Bóng Đêm | Sát thương nhanh, né | Song đao | Đâm xuyên | Ẩn thân tăng chí mạng | Bóng phân thân | Ám sát sau lưng boss |

### 5.3 Class nâng cao (mở bằng quest/farm, ví dụ hướng)
- **Thánh Kỵ Sĩ Mặt Trời**: từ Kiếm Sĩ + Tu Sĩ, giáp trắng vàng khiên mặt trời như mẫu một base ba giáp; tank/hồi phục, chiêu dựng tường sáng chặn đòn boss.
- **Chúa Tể Bóng Đêm**: từ Thích Khách, giáp tím đen; hút máu, triệu hồi bóng, mạnh khi đánh boss một mình.
- **Pháp Vương Băng Hỏa**: từ Pháp Sư, đổi nguyên tố theo skill, đóng băng rồi nổ lửa.
- **Thợ Săn Rồng**: tầm xa cung/nỏ, đặt bẫy, pet rồng con hỗ trợ.
- Class sự kiện/giới hạn theo mùa: tạo hình đặc biệt, sức mạnh ngang class thường để không phá cân bằng.

### 5.4 Chỉ số
Sức mạnh, Trí tuệ, Nhanh nhẹn, Thể lực, May mắn; dẫn xuất: HP, mana, sát thương vật lý/phép, chí mạng, né, tốc độ đánh. Giáp class quyết định trọng số chỉ số; vũ khí cộng sát thương nền; phụ kiện cộng chỉ số phụ nhỏ. Tránh để một class vừa farm nhanh nhất vừa giết boss nhanh nhất vừa bất tử.

## 6. Trang bị, thời trang và kinh tế
- Ô trang bị sức mạnh: giáp class, vũ khí, phụ kiện.
- Ô thời trang tách riêng: mũ/tóc, giáp ngoại hình, cape/cánh, vũ khí ngoại hình, pet, aura chân, danh hiệu. Mặc thời trang không đổi chỉ số.
- Nguồn đồ: rơi từ quái/boss, mua bằng vàng, rèn bằng nguyên liệu farm, đổi bằng huy hiệu quest/zone, bộ giới hạn theo sự kiện.
- Kho đồ và kho chứa tách nhau; đồ hiếm có nhãn nguồn gốc (boss/zone/sự kiện) để giá trị sưu tầm rõ ràng.
- Chợ người chơi và giao dịch trực tiếp để giai đoạn sau; MVP chỉ có NPC mua/bán và rèn để khống chế lạm phát và gian lận.

## 7. Quest, cốt truyện và boss
- Mỗi zone có chuỗi quest ngắn kể chuyện bằng cutscene panel painted, NPC portrait biểu cảm, nhân vật mặc đúng đồ đang mặc.
- Quest thường: đánh quái, nhặt nguyên liệu, hộ tống NPC qua phòng, mở cổng, đánh mini-boss.
- Boss mẫu đã duyệt: **Hiệp Sĩ Xương** (tên tạm, cần đặt tên gốc riêng) — bổ rìu có vùng cảnh báo, xoáy rìu, triệu hồi lính xương, lao bổ sóng xung kích; dưới 30% HP vào phase 2 lửa tím, nhanh và mạnh hơn, đổi màu lửa làm tín hiệu.
- Phần thưởng boss: nguyên liệu rèn giáp, tỉ lệ rơi vũ khí/cape hiếm, huy hiệu đổi đồ; đánh theo nhóm vẫn tính thưởng cho người tham gia đủ đóng góp, tránh tranh last-hit.

## 8. Xã hội
- Chat theo phòng, chat riêng, biểu cảm/pose khoe đồ ở thành phố.
- Tổ đội tối đa 5 người cho boss khó, chia thưởng theo đóng góp.
- Bang hội, nhà riêng trang trí, PvP đấu trường: giai đoạn sau MVP, chỉ làm khi vòng lặp farm/class/thời trang đã vui.

## 9. Kỹ thuật đề xuất
- Client web Phaser, nhân vật rig từ part painted tách lớp theo template/anchor, atlas theo zone/class, map 5 lớp parallax.
- Server phòng theo zone bằng Colyseus (mỗi phòng một room), PostgreSQL lưu tài khoản/nhân vật/đồ; server quyết định sát thương, rơi đồ và kinh tế để chống hack.
- Chơi khách trước, đăng nhập để lưu nhân vật; đồng bộ vị trí/skill của người chơi cùng phòng, quái/boss do server điều khiển.

## 10. Phạm vi MVP — vertical slice đầu tiên
Chỉ làm đủ để kiểm chứng vui hay không, không làm mọi hệ thống:
1. Một phòng thành phố (cổng thành mẫu B) + một zone farm 3 phòng + một phòng boss Hiệp Sĩ Xương.
2. Tạo nhân vật, di chuyển, chat phòng, thấy người chơi khác cùng phòng.
3. Bốn class khởi đầu, đổi class bằng giáp, rank class, 4 skill mỗi class.
4. Quái thường 3 loại, boss đủ chiêu và phase 2, vùng cảnh báo né chiêu.
5. Quest chuỗi đầu tiên, NPC bán/rèn, vàng/kinh nghiệm/đồ rơi, kho đồ, thời trang tách ô.
6. Lưu nhân vật và đồ vào database; chơi lại không mất tiến trình.

Ngoài MVP: bang hội, nhà riêng, PvP, chợ người chơi, thú cưỡi, nhiều zone, class sự kiện.

## 11. Cổng nghiệm thu MVP
- Người chơi mới vào game, hiểu cách di chuyển/đánh/đổi class trong 3 phút đầu không cần hướng dẫn dài.
- Đổi qua lại 4 class không lệch tạo hình, không vỡ animation, skill đọc rõ trên mobile.
- Đánh boss theo nhóm 3–5 người: thấy rõ chiêu sắp ra, né được, phase 2 nhận biết được, thưởng chia công bằng.
- Farm 30 phút có tiến trình rõ: lên cấp/rank, đủ vàng hoặc nguyên liệu cho món đồ tiếp theo, không lạm phát vàng.
- Hai người chơi cùng phòng thấy nhau di chuyển/đánh đúng vị trí, không giật hình nghiêm trọng.

## 12. Việc cần user chốt
1. Tên game và tên boss/class chính thức.
2. Bốn class khởi đầu ở mục 5.2 có đúng ý không, hay đổi vai trò/class nào.
3. MVP làm online thật ngay (Colyseus + database) hay bản local một người chơi trước để duyệt gameplay nhanh.
4. Mức độ farm: nhẹ kiểu chơi giải trí hay cày sâu lấy đồ hiếm như AQW.
